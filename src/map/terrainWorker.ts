import { bakeSnowReliefImageBytes } from './snowReliefRaster';
import type { ProjectionInverseLut } from './terrainElevationField';

export interface SnowWorkerRequest {
  type: 'BAKE_SNOW';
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
}

export interface SnowWorkerResponse {
  type: 'SNOW_READY';
  requestId: string;
  texW: number;
  texH: number;
  rgba: Uint8ClampedArray;
}

self.onmessage = (event: MessageEvent<SnowWorkerRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'BAKE_SNOW') return;

  const rgba = bakeSnowReliefImageBytes({
    texW: msg.texW,
    texH: msg.texH,
    month: msg.month,
    minX: msg.minX,
    minY: msg.minY,
    spanW: msg.spanW,
    spanH: msg.spanH,
    lut: msg.lut,
    landAlphaMask: msg.landAlphaMask,
  });

  const payload: SnowWorkerResponse = {
    type: 'SNOW_READY',
    requestId: msg.requestId,
    texW: msg.texW,
    texH: msg.texH,
    rgba,
  };
  const transferableBuffer: ArrayBuffer =
    rgba.buffer instanceof ArrayBuffer
      ? rgba.buffer
      : new Uint8ClampedArray(rgba).buffer;

  const workerScope = self as unknown as {
    postMessage: (message: SnowWorkerResponse, transfer: Transferable[]) => void;
  };
  workerScope.postMessage(payload, [transferableBuffer]);
};
