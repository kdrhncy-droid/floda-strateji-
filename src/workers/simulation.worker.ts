import { computeGameTick } from '../engine/tickEngine';
import {
  buildWorkerSnapshotFromTickOutput,
  decodeWorkerTickInput,
  encodeWorkerTickOutput,
  type WorkerTickInputEnvelope,
  type WorkerTickOutputEnvelope,
  type WorkerSyncSnapshot,
} from './simulationWorkerDeltaSync';

interface SimulationWorkerRequest {
  requestId: number;
  generation: number;
  envelope: WorkerTickInputEnvelope;
}

interface SimulationWorkerResponse {
  requestId: number;
  generation: number;
  envelope?: WorkerTickOutputEnvelope;
  error?: string;
}

let workerGeneration = -1;
let workerSnapshot: WorkerSyncSnapshot = {};

self.onmessage = (event: MessageEvent<SimulationWorkerRequest>) => {
  const { requestId, generation, envelope } = event.data;
  try {
    if (generation !== workerGeneration) {
      workerGeneration = generation;
      workerSnapshot = {};
    }
    const input = decodeWorkerTickInput(envelope, workerSnapshot);
    const output = computeGameTick(input);
    workerSnapshot = buildWorkerSnapshotFromTickOutput(input, output);
    const outEnvelope = encodeWorkerTickOutput(input, output);
    const response: SimulationWorkerResponse = {
      requestId,
      generation,
      envelope: outEnvelope,
    };
    self.postMessage(response);
  } catch (err) {
    workerSnapshot = {};
    const response: SimulationWorkerResponse = {
      requestId,
      generation,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
