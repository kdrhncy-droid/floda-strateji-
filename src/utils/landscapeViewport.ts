/**
 * Pure viewport orientation helpers for strict landscape-only mode.
 */

export function isPortraitViewport(width: number, height: number): boolean {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return false;
  }
  return height > width;
}

export function readWindowPortraitState(): boolean {
  if (typeof window === 'undefined') return false;
  return isPortraitViewport(window.innerWidth, window.innerHeight);
}
