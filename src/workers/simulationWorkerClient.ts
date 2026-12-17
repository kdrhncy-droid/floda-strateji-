import { computeGameTick, type GameTickInput, type GameTickOutput } from '../engine/tickEngine';
import {
  buildWorkerSnapshotFromTickOutput,
  decodeWorkerTickOutput,
  encodeWorkerTickInput,
  type WorkerSyncSnapshot,
  type WorkerTickInputEnvelope,
  type WorkerTickOutputEnvelope,
} from './simulationWorkerDeltaSync';

interface SimulationWorkerResponse {
  requestId: number;
  generation: number;
  envelope?: WorkerTickOutputEnvelope;
  error?: string;
}

let workerGeneration = 0;
let nextRequestId = 1;
let workerInstance: Worker | null = null;
let workerUnavailable = false;
let mainSyncSnapshot: WorkerSyncSnapshot = {};

const pendingRequests = new Map<
  number,
  {
    generation: number;
    input: GameTickInput;
    resolve: (output: GameTickOutput) => void;
  }
>();

function getSimulationWorker(): Worker | null {
  if (
    workerUnavailable ||
    typeof Worker === 'undefined' ||
    typeof window === 'undefined'
  ) {
    return null;
  }
  if (workerInstance) return workerInstance;
  try {
    const worker = new Worker(
      new URL('./simulation.worker.ts', import.meta.url),
      { type: 'module' }
    );
    worker.onmessage = (event: MessageEvent<SimulationWorkerResponse>) => {
      const data = event.data;
      if (!data) return;
      const pending = pendingRequests.get(data.requestId);
      if (!pending) return;
      pendingRequests.delete(data.requestId);
      if (data.generation !== workerGeneration) {
        pending.resolve(computeGameTick(pending.input));
        return;
      }
      if (data.envelope) {
        try {
          const output = decodeWorkerTickOutput(pending.input, data.envelope);
          mainSyncSnapshot = buildWorkerSnapshotFromTickOutput(pending.input, output);
          pending.resolve(output);
          return;
        } catch {
          mainSyncSnapshot = {};
        }
      }
      mainSyncSnapshot = {};
      pending.resolve(computeGameTick(pending.input));
    };
    worker.onerror = () => {
      workerUnavailable = true;
      workerInstance = null;
      mainSyncSnapshot = {};
      for (const [id, pending] of pendingRequests.entries()) {
        pendingRequests.delete(id);
        pending.resolve(computeGameTick(pending.input));
      }
    };
    workerInstance = worker;
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

export function resetSimulationWorker(): void {
  workerGeneration += 1;
  mainSyncSnapshot = {};
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  for (const [id, pending] of pendingRequests.entries()) {
    pendingRequests.delete(id);
    pending.resolve(computeGameTick(pending.input));
  }
}

export async function computeGameTickInWorker(
  input: GameTickInput
): Promise<GameTickOutput> {
  const worker = getSimulationWorker();
  if (!worker) {
    return computeGameTick(input);
  }
  const requestId = nextRequestId++;
  const generation = workerGeneration;
  const { envelope, nextSnapshot } = encodeWorkerTickInput(input, mainSyncSnapshot);
  mainSyncSnapshot = nextSnapshot;
  return new Promise<GameTickOutput>((resolve) => {
    pendingRequests.set(requestId, { generation, input, resolve });
    worker.postMessage({ requestId, generation, envelope } as {
      requestId: number;
      generation: number;
      envelope: WorkerTickInputEnvelope;
    });
  });
}
