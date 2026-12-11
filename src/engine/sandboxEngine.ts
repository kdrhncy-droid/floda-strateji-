import { TECH_TREE } from '../data/world2026Data';
import {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import { UNCLAIMED_OWNER_ID } from './colonizationEngine';
import {
  evaluateWorldCoalitionAt100AE,
  PEACE_TRUCE_TICKS,
  relationKey,
} from './core/diplomacyHelpers';
import { addUnitCompositions } from './core/unitHelpers';

export type SandboxPaintMode =
  | 'NONE'
  | 'TRANSFER_TO_TARGET'
  | 'MAKE_UNCLAIMED'
  | 'ADD_GARRISON';

export type SandboxResourcePreset =
  | 'GOLD_50K'
  | 'MANPOWER_100K'
  | 'UNLOCK_ALL_TECHS'
  | 'STABILITY_AND_CLEAR_AE';

export type SandboxCustomResourceType =
  | 'GOLD'
  | 'MANPOWER'
  | 'GARRISON'
  | 'LEGACY'
  | 'TECH_POINTS';

export type SandboxCustomResourceMode = 'ADD' | 'SET';

export type SandboxDiplomacyOverride =
  | 'FORCE_WAR'
  | 'FORCE_PEACE_ALL'
  | 'FORCE_ALLIANCE'
  | 'FORCE_VASSAL'
  | 'TRIGGER_COALITION';

/**
 * Applies a Sandbox map-paint click on `territoryId` when `paintMode !== 'NONE'`.
 */
export function applySandboxTerritoryPaint(params: {
  territoryId: string;
  paintMode: SandboxPaintMode;
  targetNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
}): {
  applied: boolean;
  toast: string;
  updatedNations?: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
} {
  const { territoryId, paintMode, targetNationId, nations, territories } = params;
  const terr = territories[territoryId];
  if (!terr || paintMode === 'NONE') return { applied: false, toast: '' };

  if (paintMode === 'TRANSFER_TO_TARGET') {
    const targetNation = nations[targetNationId];
    if (!targetNation) return { applied: false, toast: 'Hedef devlet seçilmedi.' };
    const previousOwnerId = terr.ownerId;
    const nextTerritories: Record<string, Territory> = {
      ...territories,
      [territoryId]: {
        ...terr,
        ownerId: targetNationId,
        coreOwnerId: targetNationId,
        isUnclaimed: false,
        isUnexplored: false,
        explorationProgress: null,
        colonizationProgress: null,
        isOccupied: false,
        occupiedById: undefined,
        occupiedFromId: undefined,
        rebelHeld: false,
        siege: null,
        assimilation: 100,
        isAssimilating: false,
        unrest: 0,
        garrison: Math.max(1500, terr.garrison || 1500),
        units: terr.garrison > 0 ? terr.units : { infantry: 1500, armor: 0, airDrone: 0 },
      },
    };

    const nextNations: Record<string, Nation> = { ...nations };
    if (targetNation.isEliminated) {
      nextNations[targetNationId] = { ...targetNation, isEliminated: false, capitalTerritoryId: territoryId };
      nextTerritories[territoryId] = { ...nextTerritories[territoryId], isCapital: true };
    }

    if (
      previousOwnerId &&
      previousOwnerId !== targetNationId &&
      previousOwnerId !== UNCLAIMED_OWNER_ID &&
      nextNations[previousOwnerId]
    ) {
      const remainingPrev = Object.values(nextTerritories).filter((t) => t && t.ownerId === previousOwnerId);
      if (remainingPrev.length === 0) {
        nextNations[previousOwnerId] = { ...nextNations[previousOwnerId], isEliminated: true };
      } else if (nextNations[previousOwnerId].capitalTerritoryId === territoryId) {
        const newCap = remainingPrev[0];
        nextNations[previousOwnerId] = { ...nextNations[previousOwnerId], capitalTerritoryId: newCap.id };
        nextTerritories[newCap.id] = { ...newCap, isCapital: true };
      }
    }

    return {
      applied: true,
      toast: `[Sandbox] ${terr.name} → ${targetNation.name} devredildi.`,
      updatedNations: nextNations,
      updatedTerritories: nextTerritories,
    };
  }

  if (paintMode === 'MAKE_UNCLAIMED') {
    const nextTerritories: Record<string, Territory> = {
      ...territories,
      [territoryId]: {
        ...terr,
        ownerId: UNCLAIMED_OWNER_ID,
        coreOwnerId: UNCLAIMED_OWNER_ID,
        isCapital: false,
        isUnclaimed: true,
        isUnexplored: false,
        explorationProgress: null,
        colonizationProgress: null,
        isOccupied: false,
        occupiedById: undefined,
        occupiedFromId: undefined,
        rebelHeld: false,
        siege: null,
        garrison: 0,
        units: { infantry: 0, armor: 0, airDrone: 0 },
        ownArmies: undefined,
        stationedArmies: undefined,
      },
    };
    return {
      applied: true,
      toast: `[Sandbox] ${terr.name} sahipsiz toprağa dönüştürüldü.`,
      updatedTerritories: nextTerritories,
    };
  }

  if (paintMode === 'ADD_GARRISON') {
    const bonusTroops = 10000;
    const bonusUnits = { infantry: 7000, armor: 2000, airDrone: 1000 };
    const nextTerritories: Record<string, Territory> = {
      ...territories,
      [territoryId]: {
        ...terr,
        garrison: terr.garrison + bonusTroops,
        units: addUnitCompositions(
          terr.units || { infantry: terr.garrison, armor: 0, airDrone: 0 },
          bonusUnits
        ),
      },
    };
    return {
      applied: true,
      toast: `[Sandbox] ${terr.name} garnizonuna +10.000 seçkin asker eklendi.`,
      updatedTerritories: nextTerritories,
    };
  }

  return { applied: false, toast: '' };
}

/**
 * Directly adds (`ADD`) or sets (`SET`) an exact user-typed numeric amount of
 * Gold, Manpower, Garrison Troops, Legacy Points, or Tech/Research Points for `targetNationId`.
 */
export function applySandboxCustomResource(params: {
  targetNationId: string;
  territoryId?: string | null;
  resourceType: SandboxCustomResourceType;
  mode: SandboxCustomResourceMode;
  amount: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
}): {
  toast: string;
  updatedNations: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
} {
  const { targetNationId, territoryId, resourceType, mode, amount, nations, territories } = params;
  const nat = nations[targetNationId];
  if (!nat) return { toast: 'Hedef devlet bulunamadı.', updatedNations: nations };
  const cleanAmount = Math.max(-999_999_999, Math.min(999_999_999, Math.round(Number(amount) || 0)));
  const fmt = Math.abs(cleanAmount).toLocaleString('tr-TR');

  if (resourceType === 'GOLD') {
    const nextVal = mode === 'SET' ? Math.max(0, cleanAmount) : Math.max(0, nat.treasury + cleanAmount);
    return {
      toast: `[Sandbox] ${nat.name} hazinesi ${mode === 'SET' ? `${nextVal.toLocaleString('tr-TR')} Altın olarak sabitlendi` : `${cleanAmount >= 0 ? '+' : '-'}${fmt} Altın güncellendi (Yeni: ${nextVal.toLocaleString('tr-TR')})`}.`,
      updatedNations: { ...nations, [targetNationId]: { ...nat, treasury: nextVal } },
    };
  }

  if (resourceType === 'MANPOWER') {
    const nextVal = mode === 'SET' ? Math.max(0, cleanAmount) : Math.max(0, nat.manpower + cleanAmount);
    return {
      toast: `[Sandbox] ${nat.name} insan gücü ${mode === 'SET' ? `${nextVal.toLocaleString('tr-TR')} olarak sabitlendi` : `${cleanAmount >= 0 ? '+' : '-'}${fmt} güncellendi (Yeni: ${nextVal.toLocaleString('tr-TR')})`}.`,
      updatedNations: { ...nations, [targetNationId]: { ...nat, manpower: nextVal } },
    };
  }

  if (resourceType === 'GARRISON') {
    const pickedTerr =
      (territoryId && territories[territoryId]?.ownerId === targetNationId ? territories[territoryId] : null) ||
      (nat.capitalTerritoryId && territories[nat.capitalTerritoryId] ? territories[nat.capitalTerritoryId] : null) ||
      Object.values(territories).find((t) => t && t.ownerId === targetNationId);
    if (!pickedTerr) return { toast: `${nat.name} için aktif eyalet bulunamadı.`, updatedNations: nations };
    const nextGarrison = mode === 'SET' ? Math.max(0, cleanAmount) : Math.max(0, pickedTerr.garrison + cleanAmount);
    const inf = Math.round(nextGarrison * 0.7);
    const arm = Math.round(nextGarrison * 0.2);
    const air = Math.max(0, nextGarrison - inf - arm);
    return {
      toast: `[Sandbox] ${pickedTerr.name} (${nat.name}) garnizonu ${nextGarrison.toLocaleString('tr-TR')} askere güncellendi.`,
      updatedNations: nations,
      updatedTerritories: {
        ...territories,
        [pickedTerr.id]: { ...pickedTerr, garrison: nextGarrison, units: { infantry: inf, armor: arm, airDrone: air } },
      },
    };
  }

  if (resourceType === 'LEGACY') {
    const cur = nat.legacyPoints ?? 0;
    const nextVal = mode === 'SET' ? Math.max(0, cleanAmount) : Math.max(0, cur + cleanAmount);
    return {
      toast: `[Sandbox] ${nat.name} Miras Puanı ${nextVal.toLocaleString('tr-TR')} olarak güncellendi.`,
      updatedNations: { ...nations, [targetNationId]: { ...nat, legacyPoints: nextVal } },
    };
  }

  // TECH_POINTS
  const curAdv = nat.techAdvantagePoints ?? 0;
  const nextAdv = mode === 'SET' ? Math.max(0, cleanAmount) : Math.max(0, curAdv + cleanAmount);
  const nextRp = mode === 'SET' ? Math.max(0, cleanAmount * 10) : Math.max(0, (nat.researchPoints || 0) + cleanAmount * 10);
  return {
    toast: `[Sandbox] ${nat.name} Teknoloji Avantaj Puanı ${nextAdv.toLocaleString('tr-TR')} olarak güncellendi.`,
    updatedNations: {
      ...nations,
      [targetNationId]: { ...nat, techAdvantagePoints: nextAdv, researchPoints: nextRp },
    },
  };
}

/**
 * Injects gold, manpower, all technologies, or max stability & 0 AE into `targetNationId`.
 */
export function applySandboxResourceInjection(params: {
  targetNationId: string;
  preset: SandboxResourcePreset;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
}): {
  toast: string;
  updatedNations: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
} {
  const { targetNationId, preset, nations, territories } = params;
  const nat = nations[targetNationId];
  if (!nat) return { toast: 'Hedef devlet bulunamadı.', updatedNations: nations };

  if (preset === 'GOLD_50K') {
    return {
      toast: `[Sandbox] ${nat.name} hazinesine +50.000 Altın eklendi.`,
      updatedNations: { ...nations, [targetNationId]: { ...nat, treasury: nat.treasury + 50000 } },
    };
  }

  if (preset === 'MANPOWER_100K') {
    return {
      toast: `[Sandbox] ${nat.name} ordusuna +100.000 İnsangücü eklendi.`,
      updatedNations: { ...nations, [targetNationId]: { ...nat, manpower: nat.manpower + 100000 } },
    };
  }

  if (preset === 'UNLOCK_ALL_TECHS') {
    const allTechIds = TECH_TREE.map((t) => t.id);
    return {
      toast: `[Sandbox] ${nat.name} için tüm teknolojiler açıldı, +25 Avantaj ve +250 Miras Puanı eklendi.`,
      updatedNations: {
        ...nations,
        [targetNationId]: {
          ...nat,
          unlockedTechs: allTechIds,
          activeResearch: null,
          researchQueue: [],
          researchPoints: nat.researchPoints + 500,
          techAdvantagePoints: (nat.techAdvantagePoints ?? 0) + 25,
          legacyPoints: (nat.legacyPoints ?? 0) + 250,
          modernizedArmyTier: 4,
          modernizedNavalTier: 3,
        },
      },
    };
  }

  // STABILITY_AND_CLEAR_AE
  const nextTerritories: Record<string, Territory> = { ...territories };
  for (const t of Object.values(nextTerritories)) {
    if (t && t.ownerId === targetNationId) {
      nextTerritories[t.id] = {
        ...t,
        unrest: 0,
        rebelHeld: false,
        rebelHeldSinceTick: undefined,
        assimilation: 100,
        isAssimilating: false,
      };
    }
  }

  return {
    toast: `[Sandbox] ${nat.name} istikrarı %100 yapıldı, Agresiflik ve isyanlar sıfırlandı.`,
    updatedNations: {
      ...nations,
      [targetNationId]: {
        ...nat,
        stability: 100,
        inflation: 0,
        warExhaustion: 0,
        aggressiveExpansion: 0,
        diplomacyPoints: 100,
      },
    },
    updatedTerritories: nextTerritories,
  };
}

/**
 * Instantly completes all active construction, recruitment, assimilation, exploration, and colonization
 * across all territories owned or targeted by `targetNationId`.
 */
export function applySandboxInstantCompleteQueues(params: {
  targetNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
}): {
  toast: string;
  updatedTerritories: Record<string, Territory>;
} {
  const { targetNationId, nations, territories } = params;
  const natName = nations[targetNationId]?.name || targetNationId;
  const nextTerritories: Record<string, Territory> = { ...territories };
  let completedCount = 0;

  for (const t of Object.values(nextTerritories)) {
    if (!t) continue;
    let mod = false;
    let nextT = { ...t };

    if (nextT.explorationProgress?.nationId === targetNationId) {
      nextT.isUnexplored = false;
      nextT.explorationProgress = null;
      mod = true;
      completedCount++;
    }

    if (nextT.colonizationProgress?.nationId === targetNationId) {
      const troops = Math.max(1500, nextT.colonizationProgress.expeditionTroops);
      nextT.ownerId = targetNationId;
      nextT.coreOwnerId = targetNationId;
      nextT.isUnclaimed = false;
      nextT.isUnexplored = false;
      nextT.colonizationProgress = null;
      nextT.garrison = troops;
      nextT.units = { infantry: troops, armor: 0, airDrone: 0 };
      nextT.assimilation = 100;
      mod = true;
      completedCount++;
    }

    if (nextT.ownerId === targetNationId) {
      if (nextT.constructionQueue && nextT.constructionQueue.length > 0) {
        const nextBlds = { ...nextT.buildings };
        let gdpAdd = 0;
        for (const q of nextT.constructionQueue) {
          nextBlds[q.building] = Math.max(
            nextBlds[q.building] || 0,
            q.targetLevel
          );
          gdpAdd += q.gdpBonus || 0;
          completedCount++;
        }
        nextT.buildings = nextBlds;
        nextT.baseGdp = nextT.baseGdp + gdpAdd;
        nextT.constructionQueue = [];
        mod = true;
      }

      if (nextT.recruitmentQueue && nextT.recruitmentQueue.length > 0) {
        let addedTroops = 0;
        let nextUnits = nextT.units || {
          infantry: nextT.garrison,
          armor: 0,
          airDrone: 0,
        };
        for (const r of nextT.recruitmentQueue) {
          addedTroops += r.troops;
          nextUnits = addUnitCompositions(nextUnits, r.units);
          completedCount++;
        }
        nextT.garrison = nextT.garrison + addedTroops;
        nextT.units = nextUnits;
        nextT.recruitmentQueue = [];
        mod = true;
      }

      if ((nextT.assimilation ?? 100) < 100) {
        nextT.assimilation = 100;
        nextT.isAssimilating = false;
        nextT.coreOwnerId = targetNationId;
        mod = true;
        completedCount++;
      }
    }

    if (mod) {
      nextTerritories[t.id] = nextT;
    }
  }

  return {
    toast: `[Sandbox] ${natName} için ${completedCount} inşaat, ordu, asimilasyon ve koloni emri anında tamamlandı!`,
    updatedTerritories: nextTerritories,
  };
}

/**
 * Reveals all `isUnexplored` Terra Incognita territories across the entire world map.
 */
export function applySandboxRevealAllWorld(
  territories: Record<string, Territory>
): {
  revealedCount: number;
  updatedTerritories: Record<string, Territory>;
} {
  const nextTerritories: Record<string, Territory> = { ...territories };
  let revealedCount = 0;
  for (const t of Object.values(nextTerritories)) {
    if (t && t.isUnexplored) {
      nextTerritories[t.id] = {
        ...t,
        isUnexplored: false,
        explorationProgress: null,
      };
      revealedCount++;
    }
  }
  return { revealedCount, updatedTerritories: nextTerritories };
}

/**
 * Applies Sandbox Diplomacy & War overrides (Force War, Force Peace All, Force Alliance, Force Vassal, Trigger Coalition).
 */
export function applySandboxDiplomacyOverride(params: {
  actorNationId: string;
  targetNationId: string;
  override: SandboxDiplomacyOverride;
  tick: number;
  gameMode: GameModeId;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
}): {
  toast: string;
  updatedNations: Record<string, Nation>;
  updatedTerritories: Record<string, Territory>;
  updatedRelations: Record<string, DiplomaticRelation>;
  updatedWars: ActiveWar[];
  updatedNewsEvents: WorldNewsEvent[];
} {
  const {
    actorNationId, targetNationId, override, tick, gameMode,
    playerNationId, nations, territories, relations, wars, newsEvents,
  } = params;

  const actor = nations[actorNationId];
  const target = nations[targetNationId];
  const nextNations = { ...nations };
  const nextTerritories = { ...territories };
  const nextRelations = { ...relations };
  let nextWars = [...wars];
  const nextNews = [...newsEvents];
  const makeResult = (toast: string, overrides?: Partial<{
    updatedRelations: Record<string, DiplomaticRelation>;
    updatedWars: ActiveWar[];
    updatedNewsEvents: WorldNewsEvent[];
  }>) => ({
    toast,
    updatedNations: nextNations,
    updatedTerritories: nextTerritories,
    updatedRelations: overrides?.updatedRelations ?? nextRelations,
    updatedWars: overrides?.updatedWars ?? nextWars,
    updatedNewsEvents: overrides?.updatedNewsEvents ?? nextNews,
  });

  if (override === 'FORCE_PEACE_ALL') {
    for (const t of Object.values(nextTerritories)) {
      if (t && (t.isOccupied || t.siege)) {
        nextTerritories[t.id] = {
          ...t,
          ownerId: t.occupiedFromId ?? t.coreOwnerId ?? t.ownerId,
          isOccupied: false,
          occupiedById: undefined,
          occupiedFromId: undefined,
          siege: null,
        };
      }
    }
    nextWars = [];
    return makeResult('[Sandbox] Dünyadaki tüm aktif savaşlar bitirildi ve işgaller kaldırıldı.');
  }

  if (!actor || !target || actorNationId === targetNationId) {
    return makeResult('Lütfen iki farklı devlet seçin.');
  }

  const rKey = relationKey(actorNationId, targetNationId);
  const nationA = actorNationId < targetNationId ? actorNationId : targetNationId;
  const nationB = actorNationId < targetNationId ? targetNationId : actorNationId;

  if (override === 'FORCE_WAR') {
    const alreadyAtWar = nextWars.some(
      (w) =>
        (w.attackers.includes(actorNationId) && w.defenders.includes(targetNationId)) ||
        (w.attackers.includes(targetNationId) && w.defenders.includes(actorNationId))
    );
    if (!alreadyAtWar) {
      nextWars.push({
        id: `war_sandbox_${tick}_${actorNationId}_${targetNationId}`,
        name: `${actor.name} - ${target.name} Savaşı`,
        attackerId: actorNationId,
        defenderId: targetNationId,
        attackers: [actorNationId],
        defenders: [targetNationId],
        startedTick: tick,
        attackerWarScore: 0,
        casualtiesAttacker: 0,
        casualtiesDefender: 0,
      });
    }
    nextRelations[rKey] = {
      ...(nextRelations[rKey] || {
        nationA, nationB, score: -100, isAllied: false, hasNonAggression: false,
        hasTradeAgreement: false, hasEmbargo: true, hasMilitaryAccess: false, truceUntilTick: 0,
      }),
      score: -100, isAllied: false, allianceType: null, hasNonAggression: false, truceUntilTick: 0,
    };
    return makeResult(`[Sandbox] ${actor.name} ile ${target.name} arasında anında savaş başlatıldı!`);
  }

  if (override === 'FORCE_ALLIANCE') {
    nextWars = nextWars.filter(
      (w) =>
        !(
          (w.attackers.includes(actorNationId) && w.defenders.includes(targetNationId)) ||
          (w.attackers.includes(targetNationId) && w.defenders.includes(actorNationId))
        )
    );
    nextRelations[rKey] = {
      nationA, nationB, score: 100, isAllied: true, allianceType: 'OFFENSIVE',
      allianceExpiresAtTick: tick + 1825, hasNonAggression: true, hasTradeAgreement: true,
      hasEmbargo: false, embargoingNationIds: [], hasMilitaryAccess: true,
      truceUntilTick: tick + PEACE_TRUCE_TICKS,
    };
    return makeResult(`[Sandbox] ${actor.name} ile ${target.name} arasında Tam İttifak kuruldu!`);
  }

  if (override === 'FORCE_VASSAL') {
    nextNations[targetNationId] = { ...target, vassalOf: actorNationId };
    nextRelations[rKey] = {
      nationA, nationB, score: 85, isAllied: false, allianceType: null,
      hasNonAggression: true, hasTradeAgreement: true, hasEmbargo: false,
      embargoingNationIds: [], hasMilitaryAccess: true, truceUntilTick: tick + PEACE_TRUCE_TICKS,
    };
    return makeResult(`[Sandbox] ${target.name}, ${actor.name} devletinin vasalı yapıldı!`);
  }

  // TRIGGER_COALITION against targetNationId
  nextNations[targetNationId] = { ...target, aggressiveExpansion: 105 };
  const coalRes = evaluateWorldCoalitionAt100AE({
    targetNationId, nations: nextNations, territories: nextTerritories,
    relations: nextRelations, wars: nextWars, tick, gameMode, newsEvents: nextNews, playerNationId,
  });
  return makeResult(
    coalRes.toast || `[Sandbox] ${target.name} agresifliği 105 yapıldı ve Dünya Koalisyonu tetiklendi!`,
    { updatedRelations: coalRes.relations, updatedWars: coalRes.wars, updatedNewsEvents: coalRes.newsEvents }
  );
}
