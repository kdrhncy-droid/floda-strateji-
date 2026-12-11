import type { ProjectionInverseLut } from './terrainElevationField';
import type { SnowWorkerRequest, SnowWorkerResponse } from './terrainWorker';

export interface SnowBakeJob {
  requestId: string;
  texW: number;
  texH: number;
  month: number;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  lut: ProjectionInverseLut;
  landAlphaMask: Uint8Array | null;
  onComplete: (result: SnowWorkerResponse) => void;
}

let workerInstance: Worker | null = null;
let workerFailed = false;
const pendingCallbacks = new Map<string, (result: SnowWorkerResponse) => void>();
const listeners = new Set<() => void>();

export function isSnowWorkerSupported(): boolean {
  return typeof Worker !== 'undefined' && typeof window !== 'undefined' && !workerFailed;
}

function getWorker(): Worker | null {
  if (!isSnowWorkerSupported()) return null;
  if (workerInstance) return workerInstance;
  try {
    const w = new Worker(new URL('./terrainWorker.ts', import.meta.url), {
      type: 'module',
    });
    w.onmessage = (ev: MessageEvent<SnowWorkerResponse>) => {
      const res = ev.data;
      if (!res || res.type !== 'SNOW_READY') return;
      const cb = pendingCallbacks.get(res.requestId);
      pendingCallbacks.delete(res.requestId);
      if (cb) {
        cb(res);
      }
      listeners.forEach((fn) => fn());
    };
    w.onerror = () => {
      workerFailed = true;
      pendingCallbacks.clear();
      workerInstance = null;
    };
    workerInstance = w;
    return w;
  } catch {
    workerFailed = true;
    return null;
  }
}

export function subscribeSnowWorkerReady(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function requestBackgroundSnowBake(job: SnowBakeJob): boolean {
  if (pendingCallbacks.has(job.requestId)) return true;
  const worker = getWorker();
  if (!worker) return false;

  pendingCallbacks.set(job.requestId, job.onComplete);

  const req: SnowWorkerRequest = {
    type: 'BAKE_SNOW',
    requestId: job.requestId,
    texW: job.texW,
    texH: job.texH,
    month: job.month,
    minX: job.minX,
    minY: job.minY,
    spanW: job.spanW,
    spanH: job.spanH,
    lut: {
      gridW: job.lut.gridW,
      gridH: job.lut.gridH,
      lon: new Float32Array(job.lut.lon),
      lat: new Float32Array(job.lut.lat),
      ok: new Uint8Array(job.lut.ok),
    },
    landAlphaMask: job.landAlphaMask ? new Uint8Array(job.landAlphaMask) : null,
  };

  const transfers: Transferable[] = [
    req.lut.lon.buffer as ArrayBuffer,
    req.lut.lat.buffer as ArrayBuffer,
    req.lut.ok.buffer as ArrayBuffer,
  ];
  if (req.landAlphaMask) {
    transfers.push(req.landAlphaMask.buffer as ArrayBuffer);
  }
  worker.postMessage(req, transfers);
  return true;
}
