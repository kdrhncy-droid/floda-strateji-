import test from 'node:test';
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { installSafeDomMutationGuard } from './safeDomMutationGuard';

test('safeDomMutationGuard prevents removeChild and insertBefore NotFoundError when text nodes are wrapped by browser translation', () => {
  const win = new Window();
  const doc = win.document;

  const installed = installSafeDomMutationGuard(win.Node as unknown as typeof Node);
  assert.equal(installed, true);
  // Idempotent on second call
  assert.equal(installSafeDomMutationGuard(win.Node as unknown as typeof Node), false);

  const container = doc.createElement('div');
  const textNode = doc.createTextNode('Oyun Metni');
  container.appendChild(textNode);

  // Simulate Safari/Google Translate wrapping the React-tracked textNode in <font><font>...</font></font>
  const outerFont = doc.createElement('font');
  const innerFont = doc.createElement('font');
  container.removeChild(textNode);
  innerFont.appendChild(textNode);
  outerFont.appendChild(innerFont);
  container.appendChild(outerFont);

  // 1. React calls insertBefore(newSpan, textNode) expecting textNode to be a direct child of container
  const badge = doc.createElement('span');
  badge.textContent = 'Yeni';
  assert.doesNotThrow(() => {
    container.insertBefore(badge, textNode);
  });
  assert.equal(container.firstChild, badge);
  assert.equal(container.childNodes.length, 2);

  // 2. React calls removeChild(textNode) during unmount/reconciliation
  assert.doesNotThrow(() => {
    container.removeChild(textNode);
  });
  assert.equal(textNode.parentNode, null);

  // 3. Detached node whose parent is unrelated also does not throw
  const orphan = doc.createElement('p');
  assert.doesNotThrow(() => {
    container.removeChild(orphan);
  });
  const appended = doc.createElement('em');
  assert.doesNotThrow(() => {
    container.insertBefore(appended, orphan);
  });
  assert.equal(container.lastChild, appended);
});
