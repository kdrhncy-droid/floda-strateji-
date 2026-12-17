import {
  ActiveBattle,
  ArmyMovement,
  Territory,
  UnitComposition,
  UnitType,
} from '../../types/game';
import {
  computeSupplyMoraleAndCombatPenalty,
  getTerritorySupplyGraceDays,
} from '../../engine/supplyLineEngine';
import { getProvinceOwnArmies } from '../../engine/core/separateArmiesHelpers';
import { cleanProvinceName } from '../../utils/formatters';

export type InspectedLandArmy =
  | {
      kind: 'MARCHING';
      movement: ArmyMovement;
    }
  | {
      kind: 'PROVINCE_STACK';
      territory: Territory;
      stackId: string | null;
    };

export const ORDERED_UNIT_TYPES: UnitType[] = [
  'infantry',
  'pikeGuard',
  'skirmisher',
  'lightCavalry',
  'heavyCavalry',
  'armor',
  'siegeEngine',
  'airDrone',
  'fieldMedic',
  'commando',
  'airDefenseUnit',
];

export function resolvePrimaryUnitType(units?: UnitComposition): UnitType {
  if (!units) return 'infantry';
  let best: UnitType = 'infantry';
  let bestCount = -1;
  for (const key of ORDERED_UNIT_TYPES) {
    const val = units[key] || 0;
    if (val > bestCount) {
      bestCount = val;
      best = key;
    }
  }
  return best;
}

export interface SelectedArmyViewModel {
  ownerId: string;
  title: string;
  statusLabel: string;
  statusTone: 'rose' | 'amber' | 'sky' | 'emerald' | 'neutral';
  routeSummary: string;
  troops: number;
  units?: UnitComposition;
  moralePct: number;
  isInBattle: boolean;
  supplyStatus: 'OK' | 'LOW' | 'CRITICAL';
  supplyShort: string;
  territory: Territory | null;
  territoryId: string | null;
  stackId: string | null;
  isMarching: boolean;
  isDefender: boolean;
  canSplit: boolean;
  canMerge: boolean;
  canMove: boolean;
  focusTargetCoords: [number, number] | null;
  extraHops: number;
}

export function resolveSelectedArmyViewModel(params: {
  inspected: InspectedLandArmy;
  territories: Record<string, Territory>;
  battles: ActiveBattle[];
  playerNationId: string;
}): SelectedArmyViewModel {
  const { inspected, territories, battles, playerNationId } = params;

  if (inspected.kind === 'MARCHING') {
    const mv = inspected.movement;
    const fromT = territories[mv.fromTerritoryId];
    const toT = territories[mv.toTerritoryId];
    const fromName = fromT ? cleanProvinceName(fromT.name) : 'Deniz';
    const toName = toT ? cleanProvinceName(toT.name) : 'Hedef';
    const moralePct = mv.isRetreating ? 42 : 100;
    return {
      ownerId: mv.ownerId,
      title: mv.isRetreating
        ? 'Ricat Ordusu'
        : mv.isAttack
        ? 'Taarruz Ordusu'
        : 'Yürüyen Ordu',
      statusLabel: mv.isRetreating
        ? 'Ricat'
        : mv.isAttack
        ? 'Taarruz'
        : 'İntikal',
      statusTone: mv.isRetreating ? 'amber' : mv.isAttack ? 'rose' : 'sky',
      routeSummary: `${fromName} → ${toName} (%${Math.round(mv.progress)})`,
      troops: mv.troops,
      units: mv.units,
      moralePct,
      isInBattle: false,
      supplyStatus: mv.isRetreating ? 'LOW' : 'OK',
      supplyShort: mv.isRetreating ? 'Ricat' : 'Tam',
      territory: toT || fromT || null,
      territoryId: toT?.id || fromT?.id || null,
      stackId: null,
      isMarching: true,
      isDefender: false,
      canSplit: false,
      canMerge: false,
      canMove: false,
      focusTargetCoords: toT?.centroid || mv.toCoords || null,
      extraHops: mv.routeQueue?.length || 0,
    };
  }

  const t = inspected.territory;
  const ownStacks = getProvinceOwnArmies(t);
  const stationedMatch = inspected.stackId
    ? (t.stationedArmies || []).find((s) => s.id === inspected.stackId)
    : undefined;

  const matchingBattle = battles.find(
    (b) =>
      b.territoryId === t.id &&
      (b.attackerId === (stationedMatch?.ownerId ?? t.ownerId) ||
        b.defenderId === (stationedMatch?.ownerId ?? t.ownerId))
  );

  if (stationedMatch) {
    const grace = getTerritorySupplyGraceDays(t);
    const unsup = stationedMatch.unsuppliedDays || 0;
    const supplyProf =
      unsup > 0 ? computeSupplyMoraleAndCombatPenalty(unsup, grace) : null;
    const baseMorale = supplyProf ? Math.round(supplyProf.moraleCap) : 100;
    const liveBattleMorale = matchingBattle
      ? matchingBattle.attackerId === stationedMatch.ownerId
        ? matchingBattle.attackerMorale
        : matchingBattle.defenderMorale
      : undefined;
    const moralePct =
      typeof liveBattleMorale === 'number' ? Math.round(liveBattleMorale) : baseMorale;
    return {
      ownerId: stationedMatch.ownerId,
      title: `${cleanProvinceName(t.name)} Ordusu`,
      statusLabel: matchingBattle ? 'Muharebede' : 'Konuşlu',
      statusTone: matchingBattle ? 'rose' : 'neutral',
      routeSummary: cleanProvinceName(t.name),
      troops: stationedMatch.troops,
      units: stationedMatch.units,
      moralePct,
      isInBattle: Boolean(matchingBattle),
      supplyStatus: !supplyProf
        ? 'OK'
        : supplyProf.status === 'STARVING'
        ? 'CRITICAL'
        : 'LOW',
      supplyShort: !supplyProf
        ? stationedMatch.supplySource === 'NAVAL'
          ? 'Deniz'
          : 'Tam'
        : supplyProf.status === 'STARVING'
        ? `Çember (${unsup}g)`
        : `Kesik ${unsup}/${grace}g`,
      territory: t,
      territoryId: t.id,
      stackId: stationedMatch.id,
      isMarching: false,
      isDefender: Boolean(matchingBattle && matchingBattle.defenderId === stationedMatch.ownerId),
      canSplit: false,
      canMerge: false,
      canMove: false,
      focusTargetCoords: t.centroid,
      extraHops: 0,
    };
  }

  const stackIdx = inspected.stackId
    ? Math.max(
        0,
        ownStacks.findIndex((s) => s.id === inspected.stackId)
      )
    : 0;
  const activeStack = ownStacks[stackIdx] || ownStacks[0];
  const troops = activeStack ? activeStack.troops : t.garrison || 0;
  const units = activeStack ? activeStack.units : t.units;
  const unsup = t.unsuppliedDays || 0;
  const grace = getTerritorySupplyGraceDays(t);
  const supplyProf =
    unsup > 0 ? computeSupplyMoraleAndCombatPenalty(unsup, grace) : null;
  const baseMorale = supplyProf ? Math.round(supplyProf.moraleCap) : 100;
  const liveBattleMorale = matchingBattle
    ? matchingBattle.attackerId === t.ownerId
      ? matchingBattle.attackerMorale
      : matchingBattle.defenderMorale
    : undefined;
  const moralePct =
    typeof liveBattleMorale === 'number' ? Math.round(liveBattleMorale) : baseMorale;
  const isPlayerOwn = t.ownerId === playerNationId;

  return {
    ownerId: t.ownerId,
    title:
      activeStack?.name ||
      (ownStacks.length > 1
        ? `${stackIdx + 1}. Ordu · ${cleanProvinceName(t.name)}`
        : `${cleanProvinceName(t.name)} Ordusu`),
    statusLabel: matchingBattle
      ? 'Muharebede'
      : isPlayerOwn
      ? 'Hazır'
      : 'Yabancı Ordu',
    statusTone: matchingBattle ? 'rose' : isPlayerOwn ? 'emerald' : 'neutral',
    routeSummary:
      ownStacks.length > 1
        ? `${cleanProvinceName(t.name)} · ${stackIdx + 1}/${ownStacks.length}`
        : cleanProvinceName(t.name),
    troops,
    units,
    moralePct,
    isInBattle: Boolean(matchingBattle),
    supplyStatus: !supplyProf
      ? 'OK'
      : supplyProf.status === 'STARVING'
      ? 'CRITICAL'
      : 'LOW',
    supplyShort: !supplyProf
      ? 'Tam'
      : supplyProf.status === 'STARVING'
      ? `Çember (${unsup}g)`
      : `Kesik ${unsup}/${grace}g`,
    territory: t,
    territoryId: t.id,
    stackId: activeStack?.id ?? null,
    isMarching: false,
    isDefender: Boolean(matchingBattle ? matchingBattle.defenderId === t.ownerId : true),
    canSplit: isPlayerOwn && troops >= 1000,
    canMerge: isPlayerOwn && ownStacks.length >= 2,
    canMove: isPlayerOwn && troops > 0,
    focusTargetCoords: t.centroid,
    extraHops: 0,
  };
}
