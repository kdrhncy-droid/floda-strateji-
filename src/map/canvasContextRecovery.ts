type Context2DWithLossCheck = CanvasRenderingContext2D & {
  isContextLost?: () => boolean;
};

/**
 * Safely checks whether a 2D canvas context has been evicted/lost by the browser GPU compositor.
 */
export function isCanvas2dContextLost(
  canvas: HTMLCanvasElement | null | undefined
): boolean {
  if (!canvas) return false;
  if (canvas.width <= 0 || canvas.height <= 0) return false;
  try {
    const ctx = canvas.getContext('2d') as Context2DWithLossCheck | null;
    if (!ctx) return true;
    return typeof ctx.isContextLost === 'function' && ctx.isContextLost();
  } catch {
    return false;
  }
}

/**
 * Attaches Canvas2D `contextlost` / `contextrestored` recovery listeners (plus safe foreground
 * verification on `visibilitychange`) so map layers and flag sprites automatically rebuild
 * instead of staying blank/corrupted after GPU memory pressure or heavy modal transitions.
 */
export function bindCanvasContextRecovery(params: {
  canvas: HTMLCanvasElement;
  getTrackedCanvases?: () => Array<HTMLCanvasElement | null | undefined>;
  onRecover: () => void;
}): () => void {
  const { canvas, getTrackedCanvases, onRecover } = params;
  const handleContextLost = (ev: Event) => {
    if (typeof ev.preventDefault === 'function') {
      ev.preventDefault();
    }
    onRecover();
  };
  const handleContextRestored = () => {
    onRecover();
  };
  const handleVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const tracked = [canvas, ...(getTrackedCanvases?.() ?? [])];
    if (tracked.some((c) => isCanvas2dContextLost(c))) {
      onRecover();
    }
  };

  canvas.addEventListener?.('contextlost', handleContextLost);
  canvas.addEventListener?.('contextrestored', handleContextRestored);
  if (typeof document !== 'undefined') {
    document.addEventListener?.('visibilitychange', handleVisibilityChange);
  }

  return () => {
    canvas.removeEventListener?.('contextlost', handleContextLost);
    canvas.removeEventListener?.('contextrestored', handleContextRestored);
    if (typeof document !== 'undefined') {
      document.removeEventListener?.('visibilitychange', handleVisibilityChange);
    }
  };
}
