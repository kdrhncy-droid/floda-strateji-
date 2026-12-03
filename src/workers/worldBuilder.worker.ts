import {
  InitialWorldBundle,
  initializeWorld2026,
} from '../engine/worldBuilder';
import type { GameModeId } from '../types/game';

export interface WorldBuilderWorkerRequest {
  type: 'BUILD_WORLD';
  requestId: number;
  modeId: GameModeId;
}

export type WorldBuilderWorkerResponse =
  | {
      type: 'WORLD_BUILT';
      requestId: number;
      modeId: GameModeId;
      ok: true;
      bundle: InitialWorldBundle;
    }
  | {
      type: 'WORLD_BUILT';
      requestId: number;
      modeId: GameModeId;
      ok: false;
      error: string;
    };

interface WorkerScopeLike {
  postMessage(message: WorldBuilderWorkerResponse): void;
  onmessage: ((ev: MessageEvent<WorldBuilderWorkerRequest>) => void) | null;
}

const workerScope = globalThis as unknown as WorkerScopeLike;
const workerBundleCache = new Map<GameModeId, InitialWorldBundle>();

workerScope.onmessage = (ev: MessageEvent<WorldBuilderWorkerRequest>) => {
  const msg = ev.data;
  if (!msg || msg.type !== 'BUILD_WORLD') return;

  try {
    let bundle = workerBundleCache.get(msg.modeId);
    if (!bundle) {
      bundle = initializeWorld2026(msg.modeId);
      workerBundleCache.set(msg.modeId, bundle);
    }
    workerScope.postMessage({
      type: 'WORLD_BUILT',
      requestId: msg.requestId,
      modeId: msg.modeId,
      ok: true,
      bundle,
    });
  } catch (err) {
    workerScope.postMessage({
      type: 'WORLD_BUILT',
      requestId: msg.requestId,
      modeId: msg.modeId,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
