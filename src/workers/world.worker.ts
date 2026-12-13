import { initializeWorld2026 } from '../engine/worldBuilder';
import type { InitialWorldBundle } from '../engine/core/worldTypes';
import type { GameModeId } from '../types/game';

interface WorldWorkerRequest {
  requestId: number;
  modeId: GameModeId;
}

interface WorldWorkerResponse {
  requestId: number;
  modeId: GameModeId;
  bundle?: InitialWorldBundle;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorldWorkerRequest>) => {
  const { requestId, modeId } = event.data;
  try {
    const bundle = initializeWorld2026(modeId);
    const response: WorldWorkerResponse = {
      requestId,
      modeId,
      bundle,
    };
    self.postMessage(response);
  } catch (err) {
    const response: WorldWorkerResponse = {
      requestId,
      modeId,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
