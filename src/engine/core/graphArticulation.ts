/**
 * Iterative Tarjan articulation-point (cut-vertex) detector on an undirected subgraph.
 *
 * When multiple root vertices are supplied (`rootIds.length > 1`), a virtual root is
 * connected bidirectionally to every root so a vertex is flagged as an articulation point
 * if and only if removing it disconnects at least one vertex in `allowedSet` from ALL roots.
 */
export function findGraphArticulationPoints(
  rootIds: string[],
  allowedSet: Set<string>,
  getVertexNeighbors: (id: string) => readonly string[]
): Set<string> {
  const articulations = new Set<string>();
  const validRoots: string[] = [];
  const rootSet = new Set<string>();
  for (const id of rootIds) {
    if (allowedSet.has(id) && !rootSet.has(id)) {
      rootSet.add(id);
      validRoots.push(id);
    }
  }
  if (validRoots.length === 0) return articulations;

  const VIRTUAL_ROOT = '__VIRTUAL_GRAPH_ROOT__';
  const useVirtual = validRoots.length > 1;
  const startNode = useVirtual ? VIRTUAL_ROOT : validRoots[0];

  const getNeighbors = (id: string): readonly string[] => {
    if (id === VIRTUAL_ROOT) return validRoots;
    const base = getVertexNeighbors(id);
    if (!useVirtual || !rootSet.has(id)) return base;
    return [...base, VIRTUAL_ROOT];
  };

  const disc = new Map<string, number>();
  const low = new Map<string, number>();
  const parent = new Map<string, string | null>();
  const childCount = new Map<string, number>();
  let timer = 0;

  const stack: Array<{ u: string; nbs: readonly string[]; idx: number }> = [];
  disc.set(startNode, ++timer);
  low.set(startNode, timer);
  parent.set(startNode, null);
  childCount.set(startNode, 0);
  stack.push({ u: startNode, nbs: getNeighbors(startNode), idx: 0 });

  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const u = top.u;
    if (top.idx < top.nbs.length) {
      const v = top.nbs[top.idx++];
      if (v !== VIRTUAL_ROOT && !allowedSet.has(v)) continue;
      if (!disc.has(v)) {
        parent.set(v, u);
        childCount.set(u, (childCount.get(u) || 0) + 1);
        disc.set(v, ++timer);
        low.set(v, timer);
        childCount.set(v, 0);
        stack.push({ u: v, nbs: getNeighbors(v), idx: 0 });
      } else if (v !== parent.get(u)) {
        const vDisc = disc.get(v)!;
        if (vDisc < low.get(u)!) low.set(u, vDisc);
      }
    } else {
      stack.pop();
      const p = parent.get(u);
      if (p !== null && p !== undefined) {
        const uLow = low.get(u)!;
        if (uLow < low.get(p)!) low.set(p, uLow);
        const pParent = parent.get(p);
        if (pParent !== null && pParent !== undefined && uLow >= disc.get(p)!) {
          if (p !== VIRTUAL_ROOT) articulations.add(p);
        }
      } else if (u !== VIRTUAL_ROOT && (childCount.get(u) || 0) > 1) {
        articulations.add(u);
      }
    }
  }

  return articulations;
}
