import test from 'node:test';
import assert from 'node:assert/strict';
import { importWithRetry, isModuleScriptLoadError } from './lazyWithRetry';

test('isModuleScriptLoadError detects Safari and Chromium dynamic import failures', () => {
  assert.equal(
    isModuleScriptLoadError(new TypeError('Importing a module script failed.')),
    true
  );
  assert.equal(
    isModuleScriptLoadError('Failed to fetch dynamically imported module: https://example.com/chunk.js'),
    true
  );
  assert.equal(
    isModuleScriptLoadError(new Error('ChunkLoadError: Loading chunk 12 failed.')),
    true
  );
  assert.equal(
    isModuleScriptLoadError(new Error('Cannot read properties of undefined')),
    false
  );
});

test('importWithRetry retries transient Safari module errors and succeeds', async () => {
  let attempts = 0;
  const waits: number[] = [];

  const result = await importWithRetry(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new TypeError('Importing a module script failed.');
      }
      return { ok: true };
    },
    {
      retries: 2,
      baseDelayMs: 100,
      waitFn: async (ms) => {
        waits.push(ms);
      },
    }
  );

  assert.deepEqual(result, { ok: true });
  assert.equal(attempts, 3);
  assert.deepEqual(waits, [100, 200]);
});

test('importWithRetry does not retry non-module runtime errors', async () => {
  let attempts = 0;
  await assert.rejects(
    () =>
      importWithRetry(
        async () => {
          attempts += 1;
          throw new ReferenceError('Some unrelated reference error');
        },
        {
          retries: 2,
          waitFn: async () => {},
        }
      ),
    /Some unrelated reference error/
  );
  assert.equal(attempts, 1);
});
