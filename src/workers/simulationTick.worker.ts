import { computeGameTick } from '../engine/tickEngine';
import {
  SimulationWorkerMirrorState,
  SimulationWorkerRequest,
  SimulationWorkerResponse,
  applyMirrorDeltaPatch,
  buildTickOutputDelta,
} from './simulationWorkerProtocol';

interface WorkerScopeLike {
  postMessage(message: SimulationWorkerResponse): void;
  onmessage: ((ev: MessageEvent<SimulationWorkerRequest>) => void) | null;
}

const workerScope = globalThis as unknown as WorkerScopeLike;

let currentEpoch = -1;
let mirrorState: SimulationWorkerMirrorState | null = null;

workerScope.onmessage = (ev: MessageEvent<SimulationWorkerRequest>) => {
  const msg = ev.data;
  if (!msg) return;

  if (msg.type === 'RESET') {
    currentEpoch = msg.epoch;
    mirrorState = null;
    return;
  }

  if (msg.type === 'COMPUTE_TICK') {
    const { requestId, epoch, syncMode, fullState, deltaPatch, stepParams } = msg;
    try {
      if (syncMode === 'FULL' || !mirrorState || epoch !== currentEpoch) {
        if (!fullState) {
          throw new Error(
            'Simulation worker expected fullState for initial/epoch sync.'
          );
        }
        mirrorState = fullState;
        currentEpoch = epoch;
      } else if (deltaPatch) {
        mirrorState = applyMirrorDeltaPatch(mirrorState, deltaPatch);
      }

      const activeState = mirrorState;
      const out = computeGameTick({
        tick: stepParams.tick,
        hour: stepParams.hour,
        hoursStep: stepParams.hoursStep,
        speed: stepParams.speed,
        gameMode: activeState.gameMode,
        playerNationId: activeState.playerNationId,
        humanNationIds: activeState.humanNationIds,
        nations: activeState.nations,
        territories: activeState.territories,
        relations: activeState.relations,
        wars: activeState.wars,
        battles: activeState.battles,
        movements: activeState.movements,
        seaArmies: activeState.seaArmies,
        navalFleets: activeState.navalFleets,
        navalBattles: activeState.navalBattles,
        newsEvents: activeState.newsEvents,
        settings: activeState.settings,
        aiCommanderEnabled: stepParams.aiCommanderEnabled,
        aiCommanderStance: stepParams.aiCommanderStance,
        aiCommanderScope: stepParams.aiCommanderScope,
        activeIncomingOffer: stepParams.activeIncomingOffer,
        activeIncomingOffers: stepParams.activeIncomingOffers,
        activeEnemyPeaceDictate: stepParams.activeEnemyPeaceDictate,
        diplomaticEnvoys: activeState.diplomaticEnvoys,
        warJustifications: activeState.warJustifications,
        previousAnnualNewspaper: stepParams.previousAnnualNewspaper,
        worldSeed: activeState.worldSeed,
        campaignDifficulty: activeState.campaignDifficulty,
      });

      const outputDelta = buildTickOutputDelta(activeState, out);

      // Advance worker's internal mirror state so subsequent ticks only ship diffs
      mirrorState = {
        ...activeState,
        nations: out.nations,
        territories: out.territories,
        relations: out.relations,
        wars: out.wars,
        battles: out.battles,
        movements: out.movements,
        seaArmies: out.seaArmies,
        navalFleets: out.navalFleets,
        navalBattles: out.navalBattles,
        newsEvents: out.newsEvents,
        diplomaticEnvoys: out.diplomaticEnvoys ?? activeState.diplomaticEnvoys,
        warJustifications: out.warJustifications ?? activeState.warJustifications,
      };

      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId,
        epoch,
        ok: true,
        outputDelta,
      });
    } catch (err) {
      mirrorState = null;
      workerScope.postMessage({
        type: 'TICK_RESULT',
        requestId,
        epoch,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
};
