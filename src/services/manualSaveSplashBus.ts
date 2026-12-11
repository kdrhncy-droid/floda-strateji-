export interface ManualSaveSplashEvent {
  label: string;
}

type Listener = (event: ManualSaveSplashEvent) => void;

const listeners = new Set<Listener>();

/** Notifies the verified save overlay when the player saves manually to a slot. */
export function emitManualSaveSplash(label: string): void {
  for (const listener of listeners) {
    listener({ label });
  }
}

export function subscribeManualSaveSplash(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
