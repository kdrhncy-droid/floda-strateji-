let installed = false;

/**
 * Prevents Safari/Chrome auto-translation or browser extensions from crashing React
 * reconciliation when text nodes are reparented outside React's virtual DOM.
 */
export function installSafeDomMutationGuard(): void {
  if (installed || typeof Node === 'undefined') return;
  installed = true;

  const origRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child && child.parentNode !== this) {
      return child;
    }
    return origRemoveChild.call(this, child) as T;
  };

  const origInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(
    this: Node,
    newNode: T,
    referenceNode: Node | null
  ): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      return origInsertBefore.call(this, newNode, null) as T;
    }
    return origInsertBefore.call(this, newNode, referenceNode) as T;
  };
}
