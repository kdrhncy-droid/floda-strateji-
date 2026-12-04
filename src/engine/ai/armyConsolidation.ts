import type { ArmyMovement, Territory } from '../../types/game';

/** Soft target, not a hard cap: defending separate provinces remains possible. */
export const AI_ARMY_SOFT_TARGET = 10;

export function countAiLandArmies(ownerId: string, territories: Iterable<Territory>, movements: ArmyMovement[] = []): number {
  let count = movements.filter((m) => m.ownerId === ownerId && !m.isNaval && m.troops > 0).length;
  for (const t of territories) {
    if (t.ownerId === ownerId && !t.rebelHeld && t.garrison > 0) {
      count += t.ownArmies?.length || 1;
    }
    count += (t.stationedArmies || []).filter((s) => s.ownerId === ownerId && s.troops > 0).length;
  }
  return count;
}

export function isSimpleAiStack(stack: NonNullable<Territory['ownArmies']>[number]): boolean {
  return !stack.name && !stack.donorNationId && !stack.techMultiplierOverride &&
    !stack.modernizedTierOverride && !stack.recoverTargetTroops;
}
