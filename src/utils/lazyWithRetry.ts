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
