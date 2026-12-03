import {
  ActiveBattle,
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  UnitComposition,
  WorldNewsEvent,
} from '../../types/game';
import { getNationModernizedTier } from '../../data/world2026Data';
import { cleanNationName, cleanProvinceName } from '../../utils/formatters';
import {
  formatGameDate,
  getOrCreateRelation,
  isAtWar,
  relationKey,
} from '../simulationEngine';
import { computeArmyCombatQualityProfile } from '../core/combatAndNavalCalc';
import {
  appendOwnArmyStackToTerritory,
  deductFromProvinceOwnArmy,
  getProvinceOwnArmies,
} from '../core/separateArmiesHelpers';

export interface SelectableMilitaryAidArmy {
  key: string;
  territoryId: string;
  territoryName: string;
  armyStackId: string;
  armyName: string;
  troops: number;
  units: UnitComposition;
  techMultiplier: number;
  modernizedTier: number;
  donorNationId?: string;
}

/**
 * Exact relation gain rule: Every 1,000 troops sent grants +1 Relation (minimum +1 for valid aid).
 */
export function computeMilitaryAidRelationGain(troops: number): number {
  const safe = Math.max(0, Math.round(troops || 0));
  if (safe <= 0) return 0;
  return Math.max(1, Math.floor(safe / 1000));
}

/**
 * Lists every individual army stack owned by `donorNationId` (including separate stacks in the same city)
 * that is eligible to be dispatched as Military Aid.
 */
export function getSelectableMilitaryAidArmies(params: {
  donorNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  battles?: ActiveBattle[];
}): SelectableMilitaryAidArmy[] {
  const { donorNationId, nations, territories, battles = [] } = params;
  const donorNation = nations[donorNationId];
  if (!donorNation || donorNation.isEliminated) return [];

  const battleTerrIds = new Set(battles.map((b) => b.territoryId));
  const baseModTier = getNationModernizedTier(donorNation);
  const result: SelectableMilitaryAidArmy[] = [];

  for (const terr of Object.values(territories)) {
    if (!terr || terr.ownerId !== donorNationId || terr.isOccupied) continue;
    if (terr.siege || battleTerrIds.has(terr.id)) continue;
    if ((terr.garrison || 0) <= 0) continue;

    const stacks = getProvinceOwnArmies(terr);
    stacks.forEach((st, idx) => {
      if (st.troops <= 0) return;
      const profile = computeArmyCombatQualityProfile({
        nation: donorNation,
        units: st.units,
        territory: terr,
        isDefender: false,
      });
      const effectiveTechMult = Math.max(
        profile.techMultiplier,
        st.techMultiplierOverride ?? 1
      );
      const effectiveModTier = Math.max(
        baseModTier,
        st.modernizedTierOverride ?? 0
      );
      const provClean = cleanProvinceName(terr.name);
      const stackLabel = st.name
        ? st.name
        : stacks.length > 1
        ? `${idx + 1}. Ordu`
        : 'Garnizon Ordusu';

      result.push({
        key: `${terr.id}::${st.id}`,
        territoryId: terr.id,
        territoryName: provClean,
        armyStackId: st.id,
        armyName: `${provClean} · ${stackLabel}`,
        troops: st.troops,
        units: st.units,
        techMultiplier: Number(effectiveTechMult.toFixed(3)),
        modernizedTier: effectiveModTier,
        ...(st.donorNationId ? { donorNationId: st.donorNationId } : {}),
      });
    });
  }

  result.sort((a, b) => b.troops - a.troops);
  return result;
}

export function pickRecipientAidDestinationProvince(params: {
  targetNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
}): Territory | null {
  const { targetNationId, territories, nations, wars } = params;
  const targetNation = nations[targetNationId];
  const ownedUnoccupied = Object.values(territories).filter(
    (t) => t && t.ownerId === targetNationId && !t.isOccupied && !t.siege
  );
  const candidates =
    ownedUnoccupied.length > 0
      ? ownedUnoccupied
      : Object.values(territories).filter(
          (t) => t && t.ownerId === targetNationId && !t.isOccupied
        );
  if (candidates.length === 0) return null;

  const targetAtWar = wars.some(
    (w) =>
      w.attackers.includes(targetNationId) ||
      w.defenders.includes(targetNationId)
  );
  if (targetAtWar) {
    const frontCandidates = candidates.filter((t) =>
      (t.neighbors || []).some((nbId) => {
        const nb = territories[nbId];
        return Boolean(
          nb &&
            nb.ownerId !== targetNationId &&
            isAtWar(wars, targetNationId, nb.ownerId)
        );
      })
    );
    if (frontCandidates.length > 0) {
      frontCandidates.sort((a, b) => (b.population || 0) - (a.population || 0));
      return frontCandidates[0];
    }
  }

  const cap =
    (targetNation?.capitalTerritoryId &&
      candidates.find((t) => t.id === targetNation.capitalTerritoryId)) ||
    candidates.find((t) => t.isCapital);
  if (cap) return cap;

  candidates.sort((a, b) => (b.population || 0) - (a.population || 0));
  return candidates[0];
}

export interface MilitaryAidActionResult {
  ok: boolean;
  sentTroops?: number;
  relationGain?: number;
  destinationProvinceId?: string;
  nations?: Record<string, Nation>;
  territories?: Record<string, Territory>;
  relations?: Record<string, DiplomaticRelation>;
  newsEvents?: WorldNewsEvent[];
  toastMessage: string;
}

/**
 * Executes zero-cooldown Military Aid from `senderNationId` to `targetNationId`.
 * - Deducts exact `UnitComposition` from the chosen army stack in `sourceTerritoryId`.
 * - Preserves donor military technology quality (`techMultiplierOverride` & `modernizedTierOverride`).
 * - Places the expeditionary corps as a separate army stack in the recipient's province.
 * - Grants `+1 Relation` per `1,000` troops sent (`computeMilitaryAidRelationGain`).
 */
export function sendMilitaryAidDomain(params: {
  senderNationId: string;
  targetNationId: string;
  sourceTerritoryId: string;
  armyStackId?: string | null;
  troopsToSend: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  newsEvents: WorldNewsEvent[];
  tick: number;
  gameMode: GameModeId;
}): MilitaryAidActionResult {
  const {
    senderNationId,
    targetNationId,
    sourceTerritoryId,
    armyStackId = null,
    troopsToSend,
    nations,
    territories,
    relations,
    wars,
    battles = [],
    newsEvents,
    tick,
    gameMode,
  } = params;

  if (!senderNationId || !targetNationId || senderNationId === targetNationId) {
    return {
      ok: false,
      toastMessage: 'Geçerli bir hedef ülke seçilmelidir.',
    };
  }

  const senderNation = nations[senderNationId];
  const targetNation = nations[targetNationId];
  if (
    !senderNation ||
    !targetNation ||
    senderNation.isEliminated ||
    targetNation.isEliminated
  ) {
    return {
      ok: false,
      toastMessage: 'Hedef devlet aktif değil.',
    };
  }

  if (isAtWar(wars, senderNationId, targetNationId)) {
    return {
      ok: false,
      toastMessage: 'Savaş halinde olduğunuz bir devlete askerî destek gönderemezsiniz!',
    };
  }

  const sourceTerr = territories[sourceTerritoryId];
  if (!sourceTerr || sourceTerr.ownerId !== senderNationId || sourceTerr.isOccupied) {
    return {
      ok: false,
      toastMessage: 'Seçilen kaynak ordu artık kontrolünüzde değil.',
    };
  }

  if (
    sourceTerr.siege ||
    battles.some((b) => b.territoryId === sourceTerritoryId)
  ) {
    return {
      ok: false,
      toastMessage: 'Aktif muharebe veya kuşatma altındaki bir ordu destek olarak gönderilemez!',
    };
  }

  const destTerr = pickRecipientAidDestinationProvince({
    targetNationId,
    territories,
    nations,
    wars,
  });
  if (!destTerr) {
    return {
      ok: false,
      toastMessage: `${cleanNationName(targetNation.name)} için uygun bir intikal şehri bulunamadı.`,
    };
  }

  const requested = Math.max(1, Math.round(troopsToSend || 0));
  const deducted = deductFromProvinceOwnArmy(sourceTerr, requested, armyStackId);
  if (deducted.movedTroops <= 0) {
    return {
      ok: false,
      toastMessage: 'Seçilen orduda gönderilecek asker bulunmuyor.',
    };
  }

  const donorQuality = computeArmyCombatQualityProfile({
    nation: senderNation,
    units: deducted.sentUnits,
    territory: sourceTerr,
    isDefender: false,
  });
  const effectiveTechMult = Math.max(
    donorQuality.techMultiplier,
    deducted.techMultiplierOverride ?? 1
  );
  const effectiveModTier = Math.max(
    getNationModernizedTier(senderNation),
    deducted.modernizedTierOverride ?? 0
  );

  const senderClean = cleanNationName(senderNation.name);
  const targetClean = cleanNationName(targetNation.name);
  const updatedDestTerr = appendOwnArmyStackToTerritory(destTerr, {
    name: `${senderClean} Destek Kolordusu`,
    troops: deducted.movedTroops,
    units: deducted.sentUnits,
    donorNationId: deducted.donorNationId || senderNationId,
    techMultiplierOverride: effectiveTechMult,
    modernizedTierOverride: effectiveModTier,
    mergeIntoExisting: false,
  });

  const relGain = computeMilitaryAidRelationGain(deducted.movedTroops);
  const rKey = relationKey(senderNationId, targetNationId);
  const curRel = getOrCreateRelation(relations, senderNationId, targetNationId);
  const nextScore = Math.max(-100, Math.min(100, curRel.score + relGain));

  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [rKey]: {
      ...curRel,
      score: nextScore,
    },
  };

  const nextNations: Record<string, Nation> = {
    ...nations,
    [senderNationId]: {
      ...senderNation,
      lastMilitaryAidSentTick: tick,
    },
  };

  const nextTerritories: Record<string, Territory> = {
    ...territories,
    [sourceTerr.id]: deducted.updatedTerritory,
    [updatedDestTerr.id]: updatedDestTerr,
  };

  const nextNews: WorldNewsEvent[] = [
    {
      id: `news_milaid_${tick}_${senderNationId}_${targetNationId}_${deducted.movedTroops}`,
      tick,
      dateStr: formatGameDate(tick, gameMode),
      title: `${senderClean} Askerî Destek Sevkiyatı`,
      description: `${senderClean}, ${targetClean} ordusuna ${deducted.movedTroops.toLocaleString('tr-TR')} kişilik tam teçhizatlı destek kolordusu gönderdi (+${relGain} İlişki).`,
      type: 'REFORM',
    },
    ...newsEvents.slice(0, 39),
  ];

  return {
    ok: true,
    sentTroops: deducted.movedTroops,
    relationGain: relGain,
    destinationProvinceId: updatedDestTerr.id,
    nations: nextNations,
    territories: nextTerritories,
    relations: nextRelations,
    newsEvents: nextNews,
    toastMessage: `${targetClean} devletine ${deducted.movedTroops.toLocaleString('tr-TR')} kişilik destek ordusu (${cleanProvinceName(updatedDestTerr.name)}) gönderildi! (+${relGain} İlişki)`,
  };
}

function deterministicScoreHash(seedStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

/**
 * Periodic AI Military Aid dispatcher:
 * Friendly/allied AI nations (or rivals of an aggressor) send real expeditionary forces
 * from their own provinces to embattled allies/friends (including the player!).
 */
export function evaluateAiMilitaryAidOnTick(params: {
  nextTick: number;
  gameMode: GameModeId;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles: ActiveBattle[];
  newsEvents: WorldNewsEvent[];
}): {
  changed: boolean;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  newsEvents: WorldNewsEvent[];
  playerToasts: string[];
} {
  const {
    nextTick,
    gameMode,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    battles,
    newsEvents,
  } = params;

  if (wars.length === 0) {
    return {
      changed: false,
      nations,
      territories,
      relations,
      newsEvents,
      playerToasts: [],
    };
  }

  let curNations = nations;
  let curTerritories = territories;
  let curRelations = relations;
  let curNews = newsEvents;
  let changed = false;
  const playerToasts: string[] = [];

  // Collect active war belligerents and their main opponents
  const warTargets = new Map<string, Set<string>>();
  for (const w of wars) {
    for (const att of w.attackers) {
      if (!warTargets.has(att)) warTargets.set(att, new Set());
      for (const def of w.defenders) warTargets.get(att)!.add(def);
    }
    for (const def of w.defenders) {
      if (!warTargets.has(def)) warTargets.set(def, new Set());
      for (const att of w.attackers) warTargets.get(def)!.add(att);
    }
  }

  if (warTargets.size === 0) {
    return {
      changed: false,
      nations,
      territories,
      relations,
      newsEvents,
      playerToasts: [],
    };
  }

  // Group unoccupied provinces by owner for fast eligibility checks
  const provsByOwner = new Map<string, Territory[]>();
  for (const t of Object.values(curTerritories)) {
    if (!t || t.isOccupied || !t.ownerId) continue;
    const arr = provsByOwner.get(t.ownerId);
    if (arr) arr.push(t);
    else provsByOwner.set(t.ownerId, [t]);
  }

  let dispatchesThisTick = 0;
  const maxDispatchesPerPass = 2;

  const sortedDonorIds = Object.keys(curNations)
    .filter((id) => id !== playerNationId && !curNations[id]?.isEliminated)
    .sort(
      (a, b) =>
        deterministicScoreHash(`${nextTick}_${a}`) -
        deterministicScoreHash(`${nextTick}_${b}`)
    );

  for (const donorId of sortedDonorIds) {
    if (dispatchesThisTick >= maxDispatchesPerPass) break;
    const donor = curNations[donorId];
    if (!donor || donor.isEliminated) continue;
    if (nextTick - (donor.lastMilitaryAidSentTick ?? -999) < 35) continue;

    // Skip donors currently fighting their own war or under siege
    if (warTargets.has(donorId)) continue;

    const donorProvs = provsByOwner.get(donorId) || [];
    if (donorProvs.length < 2) continue;
    if (donorProvs.some((p) => Boolean(p.siege))) continue;

    const totalDonorGarrison = donorProvs.reduce(
      (s, p) => s + (p.garrison || 0),
      0
    );
    if (totalDonorGarrison < 16000) continue;

    // Find best recipient currently at war
    let bestRecipientId: string | null = null;
    let bestPriority = -999;

    for (const [recipientId, enemies] of warTargets.entries()) {
      if (recipientId === donorId) continue;
      const recipient = curNations[recipientId];
      if (!recipient || recipient.isEliminated) continue;
      if ((provsByOwner.get(recipientId)?.length || 0) === 0) continue;
      if (isAtWar(wars, donorId, recipientId)) continue;

      const rel = getOrCreateRelation(curRelations, donorId, recipientId);
      if (rel.hasEmbargo || rel.score < 15) continue;

      // Never aid someone fighting against donor's own ally/overlord/vassal
      let fightingDonorFriend = false;
      let worstEnemyRel = 100;
      for (const enemyId of enemies) {
        const eRel = getOrCreateRelation(curRelations, donorId, enemyId);
        if (
          eRel.isAllied ||
          Boolean(eRel.allianceType) ||
          donor.vassalOf === enemyId ||
          curNations[enemyId]?.vassalOf === donorId
        ) {
          fightingDonorFriend = true;
          break;
        }
        if (eRel.score < worstEnemyRel) worstEnemyRel = eRel.score;
      }
      if (fightingDonorFriend) continue;

      const isCloseBond =
        rel.isAllied ||
        Boolean(rel.allianceType) ||
        donor.vassalOf === recipientId ||
        recipient.vassalOf === donorId;
      const isFriendlySympathy = rel.score >= 48;
      const isSharedRivalry = rel.score >= 20 && worstEnemyRel <= -40;

      if (!isCloseBond && !isFriendlySympathy && !isSharedRivalry) continue;

      const priority =
        rel.score +
        (isCloseBond ? 45 : 0) +
        (isSharedRivalry ? 20 : 0) +
        (recipientId === playerNationId ? 8 : 0);

      if (priority > bestPriority) {
        bestPriority = priority;
        bestRecipientId = recipientId;
      }
    }

    if (!bestRecipientId) continue;

    const selectable = getSelectableMilitaryAidArmies({
      donorNationId: donorId,
      nations: curNations,
      territories: curTerritories,
      battles,
    });
    if (selectable.length === 0) continue;

    const sourceArmy = selectable[0];
    if (sourceArmy.troops < 4000) continue;

    const rawSend = Math.min(
      15000,
      Math.floor(totalDonorGarrison * 0.25),
      Math.floor(sourceArmy.troops * 0.5)
    );
    const sendTroops = Math.max(1000, Math.floor(rawSend / 1000) * 1000);
    if (sendTroops < 2000 || sourceArmy.troops - sendTroops < 1500) continue;

    const aidRes = sendMilitaryAidDomain({
      senderNationId: donorId,
      targetNationId: bestRecipientId,
      sourceTerritoryId: sourceArmy.territoryId,
      armyStackId: sourceArmy.armyStackId,
      troopsToSend: sendTroops,
      nations: curNations,
      territories: curTerritories,
      relations: curRelations,
      wars,
      battles,
      newsEvents: curNews,
      tick: nextTick,
      gameMode,
    });

    if (aidRes.ok && aidRes.nations && aidRes.territories && aidRes.relations) {
      curNations = aidRes.nations;
      curTerritories = aidRes.territories;
      curRelations = aidRes.relations;
      if (aidRes.newsEvents) curNews = aidRes.newsEvents;
      changed = true;
      dispatchesThisTick += 1;

      if (bestRecipientId === playerNationId && aidRes.sentTroops) {
        playerToasts.push(
          `ASKERÎ DESTEK: ${cleanNationName(donor.name)}, ordumuza ${aidRes.sentTroops.toLocaleString('tr-TR')} kişilik destek kuvveti gönderdi! (+${aidRes.relationGain || 1} İlişki)`
        );
      }
    }
  }

  return {
    changed,
    nations: curNations,
    territories: curTerritories,
    relations: curRelations,
    newsEvents: curNews,
    playerToasts,
  };
}
