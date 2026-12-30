import { Nation, Territory } from '../../types/game';
import { adjustOccupiedUnrestDrift } from '../simulationEngine';
import { RebellionCheckResult, scaleUnitComp } from './aiSharedUtils';
import {
  REBEL_SPREAD_UNREST_THRESHOLD,
  REBEL_WEEKLY_GROWTH,
  REBELLION_CRUSH_GARRISON,
  REBELLION_UNREST_THRESHOLD,
  applyRebelTakeover,
  computeRebelMilitiaSize,
  isRebelHeld,
  rebelMilitiaUnits,
} from '../core/rebelHelpers';

/** Provincial rebellions and balanced covert incite-rebellion operations are enabled. */
export const REBELLIONS_ENABLED = true;
export const INCITE_REBELLION_ENABLED = true;
export const REBELLION_WEEKLY_MAX_CHANCE = 0.005;
export const REBELLION_NATION_COOLDOWN_DAYS = 180;

/** Stable roll avoids multiplayer desynchronisation and does not depend on iteration order. */
export function rebellionRoll(ownerId: string, territoryId: string, tick: number, kind: 'uprising' | 'spread'): number {
  const input = `${ownerId}|${territoryId}|${tick}|${kind}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
  hash ^= hash >>> 16; hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15; hash = Math.imul(hash, 0x846ca68b); hash ^= hash >>> 16;
  return (hash >>> 0) / 0x100000000;
}

/** Weekly unrest remains deterministic; new uprisings and spread are rare, bounded and save-safe. */
export function evaluateWeeklyUnrestAndRebellions(
  territories: Record<string, Territory>,
  nations: Record<string, Nation>,
  tick = 0,
  rebellionsEnabled = true,
  options: { battleTerritoryIds?: ReadonlySet<string>; roll?: typeof rebellionRoll } = {},
): RebellionCheckResult {
  const nextTerrs: Record<string, Territory> = { ...territories };
  const rebellionEvents: RebellionCheckResult['rebellionEvents'] = [];
  const lastEvent = new Map<string, number>();
  const roll = options.roll || rebellionRoll;
  for (const t of Object.values(territories)) {
    if (t.lastRebellionOwnerId === t.ownerId && typeof t.lastRebellionTick === 'number' && t.lastRebellionTick <= tick) {
      lastEvent.set(t.ownerId, Math.max(lastEvent.get(t.ownerId) ?? -Infinity, t.lastRebellionTick));
    }
    // Old saves did not have a cooldown marker; use the active uprising date when available.
    if (t.rebelHeld && typeof t.rebelHeldSinceTick === 'number' && t.rebelHeldSinceTick <= tick) {
      lastEvent.set(t.ownerId, Math.max(lastEvent.get(t.ownerId) ?? -Infinity, t.rebelHeldSinceTick));
    }
  }
  const canAct = (t: Territory) => tick - (lastEvent.get(t.ownerId) ?? -Infinity) >= REBELLION_NATION_COOLDOWN_DAYS;
  const safeToTrigger = (t: Territory) => !t.isOccupied && !t.siege && !options.battleTerritoryIds?.has(t.id) &&
    !(t.stationedArmies || []).some((army) => army.troops > 0);
  const markEvent = (t: Territory) => {
    lastEvent.set(t.ownerId, tick);
    return { lastRebellionTick: tick, lastRebellionOwnerId: t.ownerId };
  };

  for (const t of Object.values(territories)) {
    const owner = nations[t.ownerId];
    if (!owner) continue;
    if (isRebelHeld(t)) {
      if (rebellionsEnabled) {
        const { cap } = computeRebelMilitiaSize(t);
        const grown = Math.min(cap, Math.round(t.garrison * (1 + REBEL_WEEKLY_GROWTH)));
        if (grown !== t.garrison) nextTerrs[t.id] = { ...t, garrison: grown, units: rebelMilitiaUnits(grown) };
      }
      continue;
    }
    const isCore = t.coreOwnerId === t.ownerId;
    // Yapısal denge (2026-12-17): assimilmemiş illerde haftalık artış 4.2 → 3.0 ve
    // adliye/süpürge rahatlaması güçlendirildi (1.5/1.2 → 2.4/1.5). Artış ayrıca
    // huzursuzluk doyumuyla sınırlanır: rahatlaması tabanı aşan iller sakinleşir
    // (adliye1+süpürge1 veya adliye1+welfare≥30), kısmi polislik hızı ciddi keser,
    // ihmalkâr iller yıllar içinde yükselir. Fransa/Britanya Y6 iflası ile Portekiz'in
    // negatif açılışı suç/htl yükselişine bağlıydı (econDiag).
    const welfareRelief = Math.max(0, ((owner.budget?.welfare ?? 15) - 20) * 0.08);
    const depotRelief = (t.buildings?.supplyDepot ?? 0) * 1.5 + (t.buildings?.courthouse ?? 0) * 2.4;
    const taxPressure = Math.max(0, ((owner.taxRate ?? 30) - 30) * 0.15);
    const nonCoreBase = 3.0 + taxPressure - depotRelief - welfareRelief;
    const nonCoreDrift =
      nonCoreBase > 0 ? nonCoreBase * Math.max(0.2, 1 - t.unrest / 100) : nonCoreBase;
    const drift = isCore ? taxPressure - depotRelief - welfareRelief - 2 :
      adjustOccupiedUnrestDrift(owner, nonCoreDrift);
    const nextUnrest = Math.max(isCore ? 0 : 5, Math.min(100, Math.round(t.unrest + drift)));
    if (nextUnrest !== t.unrest) nextTerrs[t.id] = { ...t, unrest: nextUnrest };
  }

  if (rebellionsEnabled) {
    // Sort by stable random score, so object insertion order cannot favour a province.
    const candidates = Object.values(nextTerrs).filter((t) => nations[t.ownerId] && !t.rebelHeld &&
      t.coreOwnerId !== t.ownerId && t.unrest >= REBELLION_UNREST_THRESHOLD && safeToTrigger(t))
      .map((t) => ({ t, score: roll(t.ownerId, t.id, tick, 'uprising') }))
      .sort((a, b) => a.score - b.score || (a.t.id < b.t.id ? -1 : a.t.id > b.t.id ? 1 : 0));
    for (const { t, score } of candidates) {
      if (!canAct(t) || score >= REBELLION_WEEKLY_MAX_CHANCE) continue;
      // Do not erase small surviving garrisons: an understrength force cannot safely be
      // converted into rebels. A large force can still crush an attempted uprising.
      if (t.garrison > 0 && t.garrison < REBELLION_CRUSH_GARRISON) continue;
      const marker = markEvent(t);
      const crushed = t.garrison >= REBELLION_CRUSH_GARRISON;
      if (crushed) {
        const ratio = (t.garrison - 2500) / t.garrison;
        nextTerrs[t.id] = { ...t, ...marker, garrison: t.garrison - 2500, units: scaleUnitComp(t.units, ratio), unrest: 48 };
      } else {
        nextTerrs[t.id] = { ...applyRebelTakeover(t, tick), ...marker };
      }
      rebellionEvents.push({ territoryId: t.id, territoryName: t.name, ownerId: t.ownerId, restoredOwnerId: t.ownerId, crushed });
    }

    const spreadIds = new Set<string>();
    for (const t of Object.values(nextTerrs)) {
      if (!isRebelHeld(t)) continue;
      for (const id of t.neighbors || []) spreadIds.add(id);
    }
    const candidatesForSpread = [...spreadIds].map((id) => nextTerrs[id]).filter((t): t is Territory => Boolean(t) &&
      !t.rebelHeld && t.coreOwnerId !== t.ownerId && t.unrest >= Math.max(REBEL_SPREAD_UNREST_THRESHOLD, REBELLION_UNREST_THRESHOLD) &&
      t.garrison <= 0 && safeToTrigger(t) && t.neighbors.some((id) => nextTerrs[id]?.rebelHeld && nextTerrs[id]?.ownerId === t.ownerId))
      .map((t) => ({ t, score: roll(t.ownerId, t.id, tick, 'spread') }))
      .sort((a, b) => a.score - b.score || (a.t.id < b.t.id ? -1 : a.t.id > b.t.id ? 1 : 0));
    for (const { t, score } of candidatesForSpread) {
      if (!canAct(t) || score >= REBELLION_WEEKLY_MAX_CHANCE) continue;
      nextTerrs[t.id] = { ...applyRebelTakeover(t, tick), ...markEvent(t) };
      rebellionEvents.push({ territoryId: t.id, territoryName: t.name, ownerId: t.ownerId, restoredOwnerId: t.ownerId, crushed: false, spread: true });
    }
  }
  return { updatedTerritories: nextTerrs, rebellionEvents };
}
