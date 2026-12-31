import { initializeWorld2026 } from '../engine/worldBuilder';
import type { InitialWorldBundle } from '../engine/core/worldTypes';
import type { GameModeId } from '../types/game';

interface WorldWorkerResponse {
  requestId: number;
  modeId: GameModeId;
  bundle?: InitialWorldBundle;
  error?: string;
}

const bundleCache = new Map<GameModeId, InitialWorldBundle>();
const inflightBuilds = new Map<GameModeId, Promise<InitialWorldBundle>>();
let nextRequestId = 1;
let workerInstance: Worker | null = null;
let workerUnavailable = false;
const pendingRequests = new Map<
  number,
  {
    resolve: (bundle: InitialWorldBundle) => void;
    reject: (err: Error) => void;
  }
>();

function cloneMutable<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Shares immutable GeoJSON features while isolating campaign-owned mutable state. */
export function cloneWorldBundleForCampaign(bundle: InitialWorldBundle): InitialWorldBundle {
  return {
    features: bundle.features,
    nations: cloneMutable(bundle.nations),
    territories: cloneMutable(bundle.territories),
    relations: cloneMutable(bundle.relations),
  };
}

function getWorldWorker(): Worker | null {
  if (
    workerUnavailable ||
    typeof Worker === 'undefined' ||
    typeof window === 'undefined'
  ) {
    return null;
  }
  if (workerInstance) return workerInstance;
  try {
    const worker = new Worker(new URL('./world.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<WorldWorkerResponse>) => {
      const data = event.data;
      if (!data) return;
      const pending = pendingRequests.get(data.requestId);
      if (!pending) return;
      pendingRequests.delete(data.requestId);
      if (data.bundle) {
        bundleCache.set(data.modeId, data.bundle);
        pending.resolve(cloneWorldBundleForCampaign(data.bundle));
      } else {
        pending.reject(new Error(data.error || 'World worker build failed'));
      }
    };
    worker.onerror = () => {
      workerUnavailable = true;
      try {
        worker.terminate();
      } catch {
        // ignore
      }
      workerInstance = null;
      for (const [id, pending] of pendingRequests.entries()) {
        pendingRequests.delete(id);
        pending.reject(new Error('World worker failed'));
      }
    };
    workerInstance = worker;
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

export function seedWorldBundleCache(
  modeId: GameModeId,
  bundle: InitialWorldBundle
): void {
  bundleCache.set(modeId, bundle);
}

export function hasCachedWorldBundle(modeId: GameModeId): boolean {
  return bundleCache.has(modeId);
}

export function getOrBuildWorldBundleSync(modeId: GameModeId): InitialWorldBundle {
  const cached = bundleCache.get(modeId);
  if (cached) return cloneWorldBundleForCampaign(cached);
  const built = initializeWorld2026(modeId);
  bundleCache.set(modeId, built);
  return cloneWorldBundleForCampaign(built);
}

export async function buildWorldBundleAsync(
  modeId: GameModeId
): Promise<InitialWorldBundle> {
  const cached = bundleCache.get(modeId);
  if (cached) return cloneWorldBundleForCampaign(cached);

  const existing = inflightBuilds.get(modeId);
  if (existing) return existing.then((bundle) => cloneWorldBundleForCampaign(bundle));

  const worker = getWorldWorker();
  if (!worker) {
    return getOrBuildWorldBundleSync(modeId);
  }

  const promise = new Promise<InitialWorldBundle>((resolve) => {
    const requestId = nextRequestId++;
    pendingRequests.set(requestId, {
      resolve,
      reject: () => {
        resolve(getOrBuildWorldBundleSync(modeId));
      },
    });
    worker.postMessage({ requestId, modeId });
  }).finally(() => {
    inflightBuilds.delete(modeId);
  });

  inflightBuilds.set(modeId, promise);
  return promise;
}

let prewarmStarted = false;

export function prewarmScenarioWorldsInWorker(modes: GameModeId[]): void {
  if (prewarmStarted || typeof window === 'undefined') return;
  prewarmStarted = true;
  const remaining = modes.filter((m) => !hasCachedWorldBundle(m));
  if (remaining.length === 0) return;

  const runNext = (idx: number) => {
    if (idx >= remaining.length) return;
    const modeId = remaining[idx];
    const trigger = () => {
      void buildWorldBundleAsync(modeId)
        .catch(() => {})
        .finally(() => {
          setTimeout(() => runNext(idx + 1), 150);
        });
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(trigger, { timeout: 2500 });
    } else {
      setTimeout(trigger, 250);
    }
  };

  setTimeout(() => runNext(0), 600);
}
