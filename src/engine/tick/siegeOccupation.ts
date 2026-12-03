import { ActiveBattle, Territory } from '../../types/game';

/** Only the immediate, undefended homeland of the siege's current defender can fall.
 * Never chain out from provinces taken this way, or bypass a capital, army or active fight.
 */
export function getSiegeOccupationNeighbors(
  target: Territory,
  territories: Record<string, Territory>,
  battles: ActiveBattle[],
  defenderCapitalId?: string
): Territory[] {
  const fighting = new Set(battles.map((battle) => battle.territoryId));
  return [...new Set(target.neighbors || [])]
    .map((id) => territories[id])
    .filter((t): t is Territory => Boolean(
      t && t.id !== target.id && t.ownerId === target.ownerId &&
      t.coreOwnerId === target.ownerId && !t.isOccupied && !t.rebelHeld &&
      !t.isCapital && t.id !== defenderCapitalId &&
      (t.buildings?.fortress ?? 0) <= 0 && (t.garrison ?? 0) <= 0 &&
      !(t.ownArmies || []).some((army) => army.troops > 0) &&
      !(t.stationedArmies || []).some((army) => army.troops > 0) &&
      !t.siege && !fighting.has(t.id)
    ));
}

/** A 35% slower siege, with the same daily rate at every simulation speed. */
export function computeSiegeStep(baseDailyAdvance: number, hoursStep: number): number {
  return Math.max(4.5, baseDailyAdvance) * 0.65 * Math.max(0, hoursStep) / 24;
}
