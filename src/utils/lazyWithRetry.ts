import { lazy, type LazyExoticComponent } from 'react';

const MODULE_LOAD_ERROR_PATTERNS = [
  'importing a module script failed',
  'failed to fetch dynamically imported module',
  'error loading dynamically imported module',
  'loading chunk',
  'loading css chunk',
  'dynamically imported module',
  'unable to preload css',
];

export function isModuleScriptLoadError(error: unknown): boolean {
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
      ? `${error.name} ${error.message}`
      : String(error ?? '');
  const lower = message.toLowerCase();
  return MODULE_LOAD_ERROR_PATTERNS.some((pattern) => lower.includes(pattern));
}

export interface RetryImportOptions {
  retries?: number;
  baseDelayMs?: number;
  waitFn?: (ms: number) => Promise<void>;
}

const defaultWait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export async function importWithRetry<T>(
  loader: () => Promise<T>,
  options: RetryImportOptions = {}
): Promise<T> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 250;
  const waitFn = options.waitFn ?? defaultWait;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await loader();
    } catch (error) {
      lastError = error;
      if (!isModuleScriptLoadError(error) || attempt >= retries) {
        throw error;
      }
      await waitFn(baseDelayMs * (attempt + 1));
    }
  }
  throw lastError;
}

type LazyFactory = Parameters<typeof lazy>[0];
type LazyComponentConstraint = Awaited<ReturnType<LazyFactory>>['default'];

export function lazyWithRetry<TComponent extends LazyComponentConstraint>(
  loader: () => Promise<{ default: TComponent }>,
  options?: RetryImportOptions
): LazyExoticComponent<TComponent> {
  return lazy(() => importWithRetry(loader, options));
}
