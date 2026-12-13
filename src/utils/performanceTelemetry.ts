export type InteractionKind = 'idle' | 'pan' | 'zoom';

class PerformanceTelemetry {
  private running = false;
  private rafId: number | null = null;
  private lastFrameAt = 0;
  private interaction: InteractionKind = 'idle';
  private interactionTimer: ReturnType<typeof setTimeout> | null = null;
  private frameCount = 0;
  private tickCount = 0;
  private avgFps = 60;

  start(): void {
    if (this.running || typeof window === 'undefined') return;
    this.running = true;
    this.lastFrameAt = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = now - this.lastFrameAt;
      this.lastFrameAt = now;
      this.frameCount += 1;
      if (dt > 0 && dt < 2000) {
        const instantFps = 1000 / dt;
        this.avgFps = this.avgFps * 0.9 + instantFps * 0.1;
      }
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.interactionTimer !== null) {
      clearTimeout(this.interactionTimer);
      this.interactionTimer = null;
    }
  }

  setInteraction(kind: InteractionKind): void {
    this.interaction = kind;
    if (this.interactionTimer !== null) {
      clearTimeout(this.interactionTimer);
    }
    if (kind !== 'idle') {
      this.interactionTimer = setTimeout(() => {
        this.interaction = 'idle';
      }, 180);
    }
  }

  recordSimulationTick(): void {
    this.tickCount += 1;
  }

  getSnapshot(): {
    avgFps: number;
    frameCount: number;
    tickCount: number;
    interaction: InteractionKind;
  } {
    return {
      avgFps: Math.round(this.avgFps),
      frameCount: this.frameCount,
      tickCount: this.tickCount,
      interaction: this.interaction,
    };
  }
}

export const performanceTelemetry = new PerformanceTelemetry();
