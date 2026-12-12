/**
 * Lightweight runtime state flag indicating whether the HOI4 x AoH3 Hybrid Trial mod
 * cartography & battlefield drawing style is currently active.
 * Kept dependency-free inside `src/map/` so all canvas renderers and hash caches can read it
 * without circular imports.
 */

let hoi4HybridMapActive = false;
const hoi4HybridListeners = new Set<() => void>();

export function isHoi4HybridMapActive(): boolean {
  return hoi4HybridMapActive;
}

export function setHoi4HybridMapActive(active: boolean): void {
  const next = Boolean(active);
  if (hoi4HybridMapActive === next) return;
  hoi4HybridMapActive = next;
  hoi4HybridListeners.forEach((cb) => cb());
}

export function subscribeHoi4HybridMapChange(cb: () => void): () => void {
  hoi4HybridListeners.add(cb);
  return () => {
    hoi4HybridListeners.delete(cb);
  };
}
