const installedNodes = new WeakSet<object>();

/**
 * Prevents Safari/Chrome auto-translation or browser extensions from crashing React
 * reconciliation when text nodes are reparented outside React's virtual DOM.
 *
 * A Node constructor can be supplied for iframe/happy-dom realms; the function
 * returns true only when that realm was patched for the first time.
 */
export function installSafeDomMutationGuard(nodeCtor?: typeof Node): boolean {
  const HostNode =
    nodeCtor ?? (typeof Node !== 'undefined' ? Node : undefined);
  if (!HostNode || installedNodes.has(HostNode)) return false;
  installedNodes.add(HostNode);

  const origRemoveChild = HostNode.prototype.removeChild;
  HostNode.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (!child || child.parentNode === this) {
      return origRemoveChild.call(this, child) as T;
    }
    // React may still hold a reference to a text node that a translator wrapped.
    // Remove it from its real parent instead of throwing NotFoundError.
    if (child.parentNode) {
      return child.parentNode.removeChild(child) as T;
    }
    return child;
  };

  const origInsertBefore = HostNode.prototype.insertBefore;
  HostNode.prototype.insertBefore = function <T extends Node>(
    this: Node,
    newNode: T,
    referenceNode: Node | null
  ): T {
    if (!referenceNode || referenceNode.parentNode === this) {
      return origInsertBefore.call(this, newNode, referenceNode) as T;
    }
    // Insert before the translator-created wrapper that contains the stale
    // React reference, preserving the expected position in the parent.
    let anchor: Node | null = referenceNode;
    while (anchor?.parentNode && anchor.parentNode !== this) {
      anchor = anchor.parentNode;
    }
    if (anchor?.parentNode === this) {
      return origInsertBefore.call(this, newNode, anchor) as T;
    }
    return origInsertBefore.call(this, newNode, null) as T;
  };

  return true;
}
