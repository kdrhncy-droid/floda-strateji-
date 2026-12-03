/**
 * Guards React's DOM commit mutations (`removeChild` and `insertBefore`) against
 * external DOM rewrites performed by Safari/Chrome Page Translate or browser extensions
 * (which wrap React-tracked text nodes inside `<font>` tags and cause NotFoundError crashes).
 */

const GUARD_FLAG = '__flodaSafeDomMutationGuardInstalled';

function findDirectChildAncestor(parent: Node, node: Node): Node | null {
  let current: Node | null = node.parentNode;
  let depth = 0;
  while (current && depth < 4) {
    if (current.parentNode === parent) {
      return current;
    }
    current = current.parentNode;
    depth += 1;
  }
  return null;
}

export function installSafeDomMutationGuard(
  nodeCtor: typeof Node | undefined = typeof Node !== 'undefined' ? Node : undefined
): boolean {
  if (!nodeCtor || !nodeCtor.prototype) return false;
  const proto = nodeCtor.prototype as Node & Record<string, unknown>;
  if (proto[GUARD_FLAG]) return false;

  const originalRemoveChild = proto.removeChild;
  const originalInsertBefore = proto.insertBefore;

  if (typeof originalRemoveChild === 'function') {
    proto.removeChild = function safeRemoveChild<T extends Node>(this: Node, child: T): T {
      if (child && child.parentNode !== this) {
        const directWrapper = findDirectChildAncestor(this, child);
        if (directWrapper && child.parentNode) {
          originalRemoveChild.call(child.parentNode, child);
          if (directWrapper.childNodes.length === 0 && directWrapper.parentNode === this) {
            originalRemoveChild.call(this, directWrapper);
          }
        }
        return child;
      }
      return originalRemoveChild.call(this, child) as T;
    };
  }

  if (typeof originalInsertBefore === 'function') {
    proto.insertBefore = function safeInsertBefore<T extends Node>(
      this: Node,
      newNode: T,
      referenceNode: Node | null
    ): T {
      if (referenceNode && referenceNode.parentNode !== this) {
        const directWrapper = findDirectChildAncestor(this, referenceNode);
        if (directWrapper) {
          return originalInsertBefore.call(this, newNode, directWrapper) as T;
        }
        return originalInsertBefore.call(this, newNode, null) as T;
      }
      return originalInsertBefore.call(this, newNode, referenceNode) as T;
    };
  }

  proto[GUARD_FLAG] = true;
  return true;
}
