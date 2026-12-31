import type { Territory } from '../types/game';
import type { ClassifiedBorderMap } from './borderClassifier';
import type { MapCameraTransform } from './worldAtlasViewport';

/**
 * Collects pre-built outer frontier + coastal Path2D geometry for all provinces
 * owned by a specific nation so setup selection highlights its full sovereign shape.
 */
export function collectSelectedNationFrontierPaths(
  nationId: string,
  classifiedBorders: ClassifiedBorderMap,
  territories: Record<string, Territory>
): Path2D[] {
  if (!nationId) return [];
  const out: Path2D[] = [];
  for (const [tid, paths] of classifiedBorders.entries()) {
    if (territories[tid]?.ownerId !== nationId) continue;
    if (paths.playerFrontier) out.push(paths.playerFrontier);
    else if (paths.international) out.push(paths.international);
    if (paths.coastline) out.push(paths.coastline);
  }
  return out;
}

/**
 * Renders a luminous bright gold frontier outline around the selected nation
 * on the live world map during New Game country selection so the player's
 * chosen empire is unmistakably framed across continents and islands.
 */
export function renderSelectedNationGoldBorderPass(params: {
  ctx: CanvasRenderingContext2D;
  transform: MapCameraTransform;
  nationId: string;
  classifiedBorders: ClassifiedBorderMap | null;
  territories: Record<string, Territory>;
  borderThicknessMultiplier: number;
}): void {
  const {
    ctx,
    transform,
    nationId,
    classifiedBorders,
    territories,
    borderThicknessMultiplier,
  } = params;
  if (!nationId || !classifiedBorders) return;
  const paths = collectSelectedNationFrontierPaths(nationId, classifiedBorders, territories);
  if (paths.length === 0) return;

  const invK = 1 / Math.max(0.25, transform.k);
  const scale = borderThicknessMultiplier * invK;

  ctx.save();
  ctx.translate(transform.x, transform.y);
  ctx.scale(transform.k, transform.k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Warm sovereign golden outer halo
  ctx.lineWidth = 6.4 * scale;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
  for (let i = 0; i < paths.length; i++) ctx.stroke(paths[i]);

  // 2. Crisp dark ink framing so gold pops over bright & dark neighbors alike
  ctx.lineWidth = 3.9 * scale;
  ctx.strokeStyle = 'rgba(18, 12, 5, 0.94)';
  for (let i = 0; i < paths.length; i++) ctx.stroke(paths[i]);

  // 3. Bright sovereign gold primary frontier stroke
  ctx.lineWidth = 2.4 * scale;
  ctx.strokeStyle = '#FDE047';
  for (let i = 0; i < paths.length; i++) ctx.stroke(paths[i]);

  ctx.restore();
}
