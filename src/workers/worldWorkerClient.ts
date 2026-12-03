import {
  InitialWorldBundle,
  initializeWorld2026,
} from '../engine/worldBuilder';
import type { GameModeId } from '../types/game';
import type {
  WorldBuilderWorkerRequest,
  WorldBuilderWorkerResponse,
} from './worldBuilder.worker';

const worldBundleCache = new Map<GameModeId, InitialWorldBundle>();
const inFlightRequests = new Map<GameModeId, Promise<InitialWorldBundle>>();

let worldWorker: Worker | null = null;
let worldWorkerDisabled = false;
let nextRequestId = 1;

interface PendingWorkerJob {
  resolve: (bundle: InitialWorldBundle) => void;
  reject: (err: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

const pendingJobs = new Map<number, PendingWorkerJob>();

function cloneMutableData<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Returns a fresh campaign-ready world bundle from a cached master template.
 * GeoJSON `features` polygons are immutable and shared by reference (zero copy cost),
 * while mutable `nations`, `territories`, and `relations` are cleanly cloned.
 */
export function cloneWorldBundleForCampaign(
  template: InitialWorldBundle
): InitialWorldBundle {
  return {
    features: template.features,
    nations: cloneMutableData(template.nations),
    territories: cloneMutableData(template.territories),
    relations: cloneMutableData(template.relations),
  };
}

/**
 * Seeds the master world cache with an already-built bundle (e.g. initial 1440 boot bundle)
 * so starting a new campaign never recomputes polygon subdivision from scratch.
 */
export function seedWorldBundleCache(
  modeId: GameModeId,
  bundle: InitialWorldBundle
): void {
  if (!worldBundleCache.has(modeId)) {
    worldBundleCache.set(modeId, cloneWorldBundleForCampaign(bundle));
  }
}

export function hasCachedWorldBundle(modeId: GameModeId): boolean {
  return worldBundleCache.has(modeId);
}

function failAllPendingWorldJobs(reason: string): void {
  for (const [id, job] of pendingJobs.entries()) {
    clearTimeout(job.timeoutId);
    job.reject(new Error(reason));
    pendingJobs.delete(id);
  }
}

function getOrCreateWorldWorker(): Worker | null {
  if (worldWorkerDisabled || typeof Worker === 'undefined') {
    return null;
  }
  if (worldWorker) return worldWorker;

  try {
    const worker = new Worker(
      new URL('./worldBuilder.worker.ts', import.meta.url),
      { type: 'module' }
    );
    worker.onmessage = (ev: MessageEvent<WorldBuilderWorkerResponse>) => {
      const msg = ev.data;
      if (!msg || msg.type !== 'WORLD_BUILT') return;
      const job = pendingJobs.get(msg.requestId);
      if (!job) return;
      clearTimeout(job.timeoutId);
      pendingJobs.delete(msg.requestId);
      if (msg.ok) {
        worldBundleCache.set(msg.modeId, msg.bundle);
        job.resolve(msg.bundle);
      } else {
        job.reject(new Error(msg.error));
      }
    };
    worker.onerror = () => {
      worldWorkerDisabled = true;
      worker.terminate();
      worldWorker = null;
      failAllPendingWorldJobs('World builder worker encountered an error.');
    };
    worldWorker = worker;
    return worker;
  } catch {
    worldWorkerDisabled = true;
    return null;
  }
}

/**
 * Synchronous accessor used by unit tests and synchronous store actions:
 * serves from the worker-populated cache in ~3ms when available, otherwise builds synchronously.
 */
export function getOrBuildWorldBundleSync(
  modeId: GameModeId
): InitialWorldBundle {
  const cached = worldBundleCache.get(modeId);
  if (cached) {
    return cloneWorldBundleForCampaign(cached);
  }
  const built = initializeWorld2026(modeId);
  worldBundleCache.set(modeId, cloneWorldBundleForCampaign(built));
  return built;
}

/**
 * Asynchronous off-main-thread world generator:
 * - Cache hit -> immediate fresh clone (~3ms).
 * - Cache miss in browser -> executes `initializeWorld2026` inside `worldBuilder.worker.ts`.
 * - Fallback in Node/SSR/restricted environments -> executes synchronously.
 */
export async function buildWorldBundleAsync(
  modeId: GameModeId
): Promise<InitialWorldBundle> {
  const cached = worldBundleCache.get(modeId);
  if (cached) {
    return cloneWorldBundleForCampaign(cached);
  }

  const existingInFlight = inFlightRequests.get(modeId);
  if (existingInFlight) {
    const resolved = await existingInFlight;
    return cloneWorldBundleForCampaign(resolved);
  }

  const worker = getOrCreateWorldWorker();
  if (!worker) {
    return getOrBuildWorldBundleSync(modeId);
  }

  const promise = new Promise<InitialWorldBundle>((resolve, reject) => {
    const requestId = nextRequestId++;
    const timeoutId = setTimeout(() => {
      pendingJobs.delete(requestId);
      reject(new Error(`World builder worker timed out for mode ${modeId}.`));
    }, 15_000);

    pendingJobs.set(requestId, { resolve, reject, timeoutId });
    const req: WorldBuilderWorkerRequest = {
      type: 'BUILD_WORLD',
      requestId,
      modeId,
    };
    worker.postMessage(req);
  })
    .catch(() => {
      const built = initializeWorld2026(modeId);
      worldBundleCache.set(modeId, cloneWorldBundleForCampaign(built));
      return built;
    })
    .finally(() => {
      inFlightRequests.delete(modeId);
    });

  inFlightRequests.set(modeId, promise);
  const template = await promise;
  return cloneWorldBundleForCampaign(template);
}

/**
 * Quietly pre-builds additional scenario worlds sequentially inside the background Web Worker
 * during browser idle time so switching eras in the Title Menu is instant (0ms freeze).
 */
export function prewarmScenarioWorldsInWorker(modes: GameModeId[]): void {
  if (typeof Worker === 'undefined' || worldWorkerDisabled) return;

  const queue = modes.filter((m) => !worldBundleCache.has(m));
  if (queue.length === 0) return;

  void (async () => {
    for (const modeId of queue) {
      if (worldWorkerDisabled) break;
      if (worldBundleCache.has(modeId)) continue;
      try {
        await buildWorldBundleAsync(modeId);
      } catch {
        break;
      }
    }
  })();
}

export function isWorldWorkerActive(): boolean {
  return worldWorker !== null && !worldWorkerDisabled;
}
