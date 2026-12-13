import { computeGameTick, type GameTickInput, type GameTickOutput } from '../engine/tickEngine';

interface SimulationWorkerRequest {
  requestId: number;
  generation: number;
  input: GameTickInput;
}

interface SimulationWorkerResponse {
  requestId: number;
  generation: number;
  output?: GameTickOutput;
  error?: string;
}

self.onmessage = (event: MessageEvent<SimulationWorkerRequest>) => {
  const { requestId, generation, input } = event.data;
  try {
    const output = computeGameTick(input);
    const response: SimulationWorkerResponse = {
      requestId,
      generation,
      output,
    };
    self.postMessage(response);
  } catch (err) {
    const response: SimulationWorkerResponse = {
      requestId,
      generation,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
