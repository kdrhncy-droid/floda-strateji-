import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const MODULE_ERROR_PATTERNS = [
  'failed to fetch dynamically imported module',
  'importing a module script failed',
  'error loading dynamically imported module',
  'loading chunk',
  'chunkloaderror',
  'dynamically imported module',
];

export function isModuleScriptLoadError(error: unknown): boolean {
  if (!error) return false;
  const name = error instanceof Error ? error.name.toLowerCase() : '';
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  return MODULE_ERROR_PATTERNS.some(
    (pattern) => name.includes(pattern) || msg.includes(pattern)
  );
}

export interface ImportWithRetryOptions {
  /** Number of retries after the initial import attempt. */
  retries?: number;
  /** Delay before the first retry; subsequent delays are linearly increased. */
  baseDelayMs?: number;
  waitFn?: (ms: number) => Promise<void> | void;
}

/** Retries only transient dynamic-import failures; application errors fail immediately. */
export async function importWithRetry<T>(
  factory: () => Promise<T>,
  options: ImportWithRetryOptions = {}
): Promise<T> {
  const retries = Math.max(0, Math.floor(options.retries ?? 1));
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 250);
  const waitFn = options.waitFn ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  for (let attempt = 0; ; attempt += 1) {
    try {
      return await factory();
    } catch (error) {
      if (!isModuleScriptLoadError(error) || attempt >= retries) throw error;
      await waitFn(baseDelayMs * (attempt + 1));
    }
  }
}

type LazyComponent = Awaited<ReturnType<Parameters<typeof lazy>[0]>>['default'];

export function lazyWithRetry<T extends LazyComponent>(
  factory: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      if (!isModuleScriptLoadError(err)) {
        throw err;
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 250));
      return await factory();
    }
  });
}
