import {
  computeGameTick,
  GameTickInput,
  GameTickOutput,
} from '../engine/tickEngine';
import {
  SimulationWorkerMirrorState,
  SimulationWorkerRequest,
  SimulationWorkerResponse,
  buildMirrorDeltaPatch,
  extractMirrorStateFromInput,
  reconstructTickOutput,
} from './simulationWorkerProtocol';

interface PendingTickJob {
  requestId: number;
  input: GameTickInput;
  expectedEpoch: number;
  resolve: (out: GameTickOutput) => void;
  reject: (err: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

let simWorker: Worker | null = null;
let simWorkerDisabled = false;
let currentEpoch = 1;
let nextRequestId = 1;
let lastSyncedMirror: SimulationWorkerMirrorState | null = null;
let activePendingJob: PendingTickJob | null = null;

function clearActivePendingJob(reason: string): void {
  if (!activePendingJob) return;
  const job = activePendingJob;
  activePendingJob = null;
  clearTimeout(job.timeoutId);
  job.reject(new Error(reason));
}

function ensureWorkerInitialized(): Worker | null {
  if (simWorkerDisabled || typeof Worker === 'undefined') {
    return null;
  }
  if (simWorker) return simWorker;

  try {
    const worker = new Worker(
      new URL('./simulationTick.worker.ts', import.meta.url),
      { type: 'module' }
    );
    worker.onmessage = (ev: MessageEvent<SimulationWorkerResponse>) => {
      const msg = ev.data;
      if (!msg || msg.type !== 'TICK_RESULT') return;
      const job = activePendingJob;
      if (
        !job ||
        job.requestId !== msg.requestId ||
        job.expectedEpoch !== msg.epoch
      ) {
        return;
      }
      activePendingJob = null;
      clearTimeout(job.timeoutId);

      if (!msg.ok) {
        lastSyncedMirror = null;
        job.reject(new Error(msg.error));
        return;
      }

      const reconstructed = reconstructTickOutput(job.input, msg.outputDelta);
      lastSyncedMirror = {
        ...extractMirrorStateFromInput(job.input),
        nations: reconstructed.nations,
        territories: reconstructed.territories,
        relations: reconstructed.relations,
        wars: reconstructed.wars,
        battles: reconstructed.battles,
        movements: reconstructed.movements,
        seaArmies: reconstructed.seaArmies,
        navalFleets: reconstructed.navalFleets,
        navalBattles: reconstructed.navalBattles,
        newsEvents: reconstructed.newsEvents,
        diplomaticEnvoys:
          reconstructed.diplomaticEnvoys ?? job.input.diplomaticEnvoys ?? [],
        warJustifications:
          reconstructed.warJustifications ?? job.input.warJustifications ?? [],
      };
      job.resolve(reconstructed);
    };
    worker.onerror = () => {
      simWorkerDisabled = true;
      lastSyncedMirror = null;
      worker.terminate();
      simWorker = null;
      clearActivePendingJob('Simulation tick worker crashed.');
    };
    simWorker = worker;
    return worker;
  } catch {
    simWorkerDisabled = true;
    return null;
  }
}

/**
 * Resets the worker's stateful mirror (e.g. on new campaign, loaded save, or scenario switch).
 */
export function resetSimulationWorker(): void {
  currentEpoch += 1;
  lastSyncedMirror = null;
  clearActivePendingJob('Simulation worker reset due to campaign transition.');
  if (simWorker && !simWorkerDisabled) {
    const req: SimulationWorkerRequest = {
      type: 'RESET',
      epoch: currentEpoch,
    };
    simWorker.postMessage(req);
  }
}

/**
 * Runs `computeGameTick` off the main thread inside the stateful delta Web Worker
 * when running in a browser, automatically falling back to synchronous execution
 * in headless Node/tests or if the worker encounters an error.
 */
export async function computeGameTickInWorker(
  input: GameTickInput
): Promise<GameTickOutput> {
  const worker = ensureWorkerInitialized();
  if (!worker) {
    return computeGameTick(input);
  }

  // Only one simulation tick may be in flight at a time; if somehow re-entered, fall back safely
  if (activePendingJob) {
    return computeGameTick(input);
  }

  const nextMirror = extractMirrorStateFromInput(input);
  const needsFullSync =
    !lastSyncedMirror ||
    lastSyncedMirror.gameMode !== nextMirror.gameMode ||
    lastSyncedMirror.worldSeed !== nextMirror.worldSeed;

  const epochForReq = currentEpoch;
  const requestId = nextRequestId++;

  const req: SimulationWorkerRequest = {
    type: 'COMPUTE_TICK',
    requestId,
    epoch: epochForReq,
    syncMode: needsFullSync ? 'FULL' : 'DELTA',
    ...(needsFullSync
      ? { fullState: nextMirror }
      : { deltaPatch: buildMirrorDeltaPatch(lastSyncedMirror!, nextMirror) }),
    stepParams: {
      tick: input.tick,
      hour: input.hour,
      hoursStep: input.hoursStep,
      speed: input.speed,
      aiCommanderEnabled: input.aiCommanderEnabled,
      aiCommanderStance: input.aiCommanderStance,
      aiCommanderScope: input.aiCommanderScope,
      activeIncomingOffer: input.activeIncomingOffer,
      activeIncomingOffers: input.activeIncomingOffers,
      activeEnemyPeaceDictate: input.activeEnemyPeaceDictate,
      previousAnnualNewspaper: input.previousAnnualNewspaper,
    },
  };

  try {
    return await new Promise<GameTickOutput>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        if (activePendingJob?.requestId === requestId) {
          activePendingJob = null;
        }
        lastSyncedMirror = null;
        reject(new Error('Simulation worker tick timed out.'));
      }, 6_000);

      activePendingJob = {
        requestId,
        input,
        expectedEpoch: epochForReq,
        resolve,
        reject,
        timeoutId,
      };
      worker.postMessage(req);
    });
  } catch {
    // Seamless main-thread fallback if worker errors or times out
    return computeGameTick(input);
  }
}

export function isSimulationWorkerActive(): boolean {
  return simWorker !== null && !simWorkerDisabled;
}
