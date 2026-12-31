import type { ActiveBattle, ActiveNavalBattle, Territory } from '../types/game';
import { computeSpatialBattleAudio, type SpatialBattleCueKind } from '../utils/spatialCombatAudio';
import { sound } from '../utils/soundEngine';

let lastSpatialTriggerAtMs = 0;

export function resetSpatialBattleSoundCooldown(): void {
  lastSpatialTriggerAtMs = 0;
}

export function resolveSpatialBattleCueKind(
  battle: ActiveBattle,
  territory?: Territory
): SpatialBattleCueKind {
  if ((territory?.buildings?.fortress ?? 0) > 0) return 'SIEGE';
  if (battle.attackerBombardUsed || (battle.round ?? 0) % 3 === 2) return 'ARTILLERY';
  return 'CLASH';
}

export function maybePlaySpatialBattleSound(params: {
  enabled: boolean;
  speed: number;
  battles: ActiveBattle[];
  navalBattles?: ActiveNavalBattle[];
  territories: Record<string, Territory>;
  width: number;
  height: number;
  transform: { x: number; y: number; k: number };
  project: (coords: [number, number]) => [number, number] | null;
  wrapOffsets?: number[];
  nowMs?: number;
}): void {
  const {
    enabled,
    speed,
    battles,
    navalBattles = [],
    territories,
    width,
    height,
    transform,
    project,
    wrapOffsets = [0],
    nowMs = Date.now(),
  } = params;

  if (
    !enabled ||
    !sound.enabled ||
    speed <= 0 ||
    transform.k < 1.6 ||
    (battles.length === 0 && navalBattles.length === 0)
  ) {
    return;
  }
  if (nowMs >= lastSpatialTriggerAtMs && nowMs - lastSpatialTriggerAtMs < 2600) return;

  let bestGain = 0;
  let bestPan = 0;
  let bestKind: SpatialBattleCueKind = 'CLASH';

  const considerCoords = (coords: [number, number], kind: SpatialBattleCueKind) => {
    const pt = project(coords);
    if (!pt) return;
    for (let w = 0; w < wrapOffsets.length; w += 1) {
      const off = wrapOffsets[w];
      const screenX = pt[0] * transform.k + (transform.x + off * transform.k);
      const screenY = pt[1] * transform.k + transform.y;
      const spatial = computeSpatialBattleAudio({
        screenX,
        screenY,
        viewportWidth: width,
        viewportHeight: height,
        zoomK: transform.k,
      });
      if (spatial.audible && spatial.gainScale > bestGain) {
        bestGain = spatial.gainScale;
        bestPan = spatial.pan;
        bestKind = kind;
      }
    }
  };

  for (let i = 0; i < battles.length; i += 1) {
    const battle = battles[i];
    const terr = territories[battle.territoryId];
    if (!terr?.centroid) continue;
    considerCoords(terr.centroid, resolveSpatialBattleCueKind(battle, terr));
  }

  for (let i = 0; i < navalBattles.length; i += 1) {
    const navalBattle = navalBattles[i];
    if (!navalBattle?.coords) continue;
    considerCoords(navalBattle.coords, (navalBattle.round ?? 0) % 2 === 1 ? 'ARTILLERY' : 'CLASH');
  }

  if (bestGain >= 0.08) {
    lastSpatialTriggerAtMs = nowMs;
    sound.playSpatialBattleCue(bestKind, bestPan, bestGain);
  }
}
