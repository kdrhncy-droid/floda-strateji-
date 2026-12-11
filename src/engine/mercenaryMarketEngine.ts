import {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  QueuedArmyRecruitment,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import type { AiAggressivenessLevel } from './gameSettings';
import {
  getArmyGenerationInfo,
  getNationModernizedTier,
  TECH_TREE_1440,
} from '../data/world2026Data';
import { cleanNationName, cleanProvinceName } from '../utils/formatters';
import {
  MERCENARY_COMPANIES,
  calculateMercenaryGoldCostForTroops,
  getMercenaryCompanyDisplayName,
} from './actions/recruitment/mercenaryAndCommandActions';
import { getTreatyArmyCapViolation } from './actions/recruitment/unitRecruitmentActions';
import { getOrCreateRelation, isAtWar, relationKey } from './simulationEngine';
import type { EmpireActionPatch } from './actions/empireActionTypes';

export const FOREIGN_MERCENARY_COOLDOWN_DAYS = 10;
export const AI_MERCENARY_HIRE_COOLDOWN_DAYS = 12;
const FOREIGN_MERC_SELLER_SHARE = 0.65;
const AI_MERC_TREASURY_FLOOR = 650;

export interface ForeignMercenaryOffer {
  sellerNationId: string;
  sellerName: string;
  sellerFlagCode: string;
  sellerColor: string;
  sellerTier: number;
  sellerTierLabel: string;
  sellerEraTitle: string;
  sellerTechCount: number;
  relationScore: number;
  troops: number;
  composition: { infantry: number; armor: number; airDrone: number };
  goldCost: number;
  sellerRevenue: number;
  musterDays: number;
  cooldownRemainingDays: number;
  canHire: boolean;
  blockReason: string | null;
}

function clampTroopAmount(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return 3000;
  }
  return Math.max(500, Math.min(50_000, Math.round(raw / 500) * 500));
}

function countMilitaryTechs(nation: Pick<Nation, 'unlockedTechs'>): number {
  const milIds = new Set(
    TECH_TREE_1440.filter((t) => t.branch === 'MILITARY').map((t) => t.id)
  );
  let count = 0;
  for (const id of nation.unlockedTechs || []) {
    if (milIds.has(id) || id.startsWith('mil_')) {
      count++;
    }
  }
  return count;
}

/**
 * AoH3-style tech-scaled mercenary pricing:
 * higher seller military tier and technology count produce better-equipped brigades
 * at proportionally higher gold contracts, while the seller loses ZERO standing soldiers.
 */
export function computeTechScaledForeignMercenaryPrice(params: {
  troops: number;
  sellerNation: Pick<Nation, 'unlockedTechs' | 'modernizedArmyTier'>;
  buyerWarExhaustion?: number;
  relationScore?: number;
}): {
  goldCost: number;
  sellerRevenue: number;
  sellerTier: number;
  sellerMilTechCount: number;
  composition: { infantry: number; armor: number; airDrone: number };
} {
  const safeTroops = clampTroopAmount(params.troops);
  const sellerTier = getNationModernizedTier(params.sellerNation);
  const sellerMilTechCount = countMilitaryTechs(params.sellerNation);
  const warEx = Math.max(0, Math.min(100, params.buyerWarExhaustion ?? 0));
  const rel = params.relationScore ?? 0;

  const basePer1k = 460;
  const techMult =
    1 + sellerTier * 0.22 + Math.min(0.45, sellerMilTechCount * 0.03);
  const relationMult = rel >= 35 ? 0.9 : rel < 0 ? 1.15 : 1.0;
  const exhaustionMult = 1 + warEx * 0.006;

  const goldCost = Math.max(
    180,
    Math.ceil((safeTroops / 1000) * basePer1k * techMult * relationMult * exhaustionMult)
  );
  const sellerRevenue = Math.max(80, Math.round(goldCost * FOREIGN_MERC_SELLER_SHARE));

  const infShare = Math.max(0.48, 0.72 - sellerTier * 0.06);
  const armShare = Math.min(0.32, 0.2 + sellerTier * 0.03);
  const infantry = Math.round(safeTroops * infShare);
  const armor = Math.round(safeTroops * armShare);
  const airDrone = Math.max(0, safeTroops - infantry - armor);

  return {
    goldCost,
    sellerRevenue,
    sellerTier,
    sellerMilTechCount,
    composition: { infantry, armor, airDrone },
  };
}

export function buildForeignMercenaryOffers(params: {
  buyerNation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  tick: number;
  requestedTroops?: number;
  limit?: number;
}): ForeignMercenaryOffer[] {
  const {
    buyerNation,
    nations,
    territories,
    relations,
    wars,
    gameMode,
    tick,
    requestedTroops = 3000,
    limit = 16,
  } = params;
  const safeTroops = clampTroopAmount(requestedTroops);

  const ownedProvinceCount = new Map<string, number>();
  for (const t of Object.values(territories)) {
    if (!t || t.isOccupied || t.rebelHeld) continue;
    ownedProvinceCount.set(t.ownerId, (ownedProvinceCount.get(t.ownerId) || 0) + 1);
  }

  const offers: ForeignMercenaryOffer[] = [];
  for (const seller of Object.values(nations)) {
    if (!seller || seller.isEliminated || seller.id === buyerNation.id) continue;
    if ((ownedProvinceCount.get(seller.id) || 0) <= 0) continue;

    const atWar = Boolean(isAtWar(wars, buyerNation.id, seller.id));
    if (atWar) continue;

    const relKey = relationKey(buyerNation.id, seller.id);
    const rel = relations[relKey];
    const relationScore = rel?.score ?? 0;
    const isEmbargoed = Boolean(rel?.hasEmbargo);
    const lastSaleTick = seller.lastMercenarySaleTickByBuyer?.[buyerNation.id] ?? -9999;
    const cooldownRemainingDays = Math.max(
      0,
      lastSaleTick + FOREIGN_MERCENARY_COOLDOWN_DAYS - tick
    );

    const pricing = computeTechScaledForeignMercenaryPrice({
      troops: safeTroops,
      sellerNation: seller,
      buyerWarExhaustion: buyerNation.warExhaustion || 0,
      relationScore,
    });
    const genInfo = getArmyGenerationInfo(gameMode, pricing.sellerTier);
    const musterDays = Math.max(
      2,
      Math.min(5, Math.round(2 + (safeTroops / 5000) * 1.1))
    );

    let blockReason: string | null = null;
    if (isEmbargoed) {
      blockReason = 'Ticaret ambargosu aktif';
    } else if (relationScore < -25) {
      blockReason = 'İlişki -25 altında (düşmanca)';
    } else if (cooldownRemainingDays > 0) {
      blockReason = `Sözleşme bekleme süresi (${cooldownRemainingDays}g)`;
    } else if (buyerNation.treasury < pricing.goldCost) {
      blockReason = 'Yetersiz hazine';
    }

    offers.push({
      sellerNationId: seller.id,
      sellerName: cleanNationName(seller.name),
      sellerFlagCode: seller.flagCode,
      sellerColor: seller.color,
      sellerTier: pricing.sellerTier,
      sellerTierLabel: genInfo.generationLabel,
      sellerEraTitle: genInfo.eraTitle,
      sellerTechCount: (seller.unlockedTechs || []).length,
      relationScore,
      troops: safeTroops,
      composition: pricing.composition,
      goldCost: pricing.goldCost,
      sellerRevenue: pricing.sellerRevenue,
      musterDays,
      cooldownRemainingDays,
      canHire: blockReason === null,
      blockReason,
    });
  }

  return offers
    .sort(
      (a, b) =>
        Number(b.canHire) - Number(a.canHire) ||
        b.sellerTier - a.sellerTier ||
        b.relationScore - a.relationScore ||
        b.sellerTechCount - a.sellerTechCount
    )
    .slice(0, limit);
}

export function hireForeignNationMercenaryDomain(params: {
  territoryId: string;
  sellerNationId: string;
  customTroops?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerNationId: string;
  gameMode?: GameModeId;
  tick?: number;
  newsEvents?: WorldNewsEvent[];
}): EmpireActionPatch {
  const {
    territoryId,
    sellerNationId,
    customTroops,
    territories,
    nations,
    relations,
    wars,
    playerNationId,
    gameMode = 'EMPIRES_1440',
    tick = 0,
  } = params;

  const targetTerr = territories[territoryId];
  const buyer = nations[playerNationId];
  const seller = nations[sellerNationId];
  if (!targetTerr || !buyer || !seller || seller.isEliminated || seller.id === buyer.id) {
    return {};
  }
  if (targetTerr.ownerId !== playerNationId || targetTerr.isOccupied || targetTerr.rebelHeld) {
    return {
      toastMessage: `${cleanProvinceName(targetTerr.name)} şehrinde yabancı paralı asker toplanamaz.`,
    };
  }
  if (isAtWar(wars, playerNationId, sellerNationId)) {
    return {
      toastMessage: `${cleanNationName(seller.name)} ile savaş halindeyken paralı asker kiralanamaz.`,
    };
  }

  const relKey = relationKey(playerNationId, sellerNationId);
  const rel = relations[relKey];
  if (rel?.hasEmbargo) {
    return {
      toastMessage: `${cleanNationName(seller.name)} ile ambargo yürürlükte; paralı sözleşme imzalanamaz.`,
    };
  }
  const relScore = rel?.score ?? 0;
  if (relScore < -25) {
    return {
      toastMessage: `${cleanNationName(seller.name)} ile ilişkiler çok düşük (${Math.round(relScore)}). En az -25 ilişki gerekli.`,
    };
  }

  const lastSaleTick = seller.lastMercenarySaleTickByBuyer?.[playerNationId] ?? -9999;
  const remCooldown = Math.max(0, lastSaleTick + FOREIGN_MERCENARY_COOLDOWN_DAYS - tick);
  if (remCooldown > 0) {
    return {
      toastMessage: `${cleanNationName(seller.name)} ile yeni sözleşme için ${remCooldown} gün beklemelisiniz.`,
    };
  }

  const troops = clampTroopAmount(customTroops);
  const capErr = getTreatyArmyCapViolation(buyer, territories, troops, tick);
  if (capErr) {
    return { toastMessage: capErr };
  }

  const pricing = computeTechScaledForeignMercenaryPrice({
    troops,
    sellerNation: seller,
    buyerWarExhaustion: buyer.warExhaustion || 0,
    relationScore: relScore,
  });
  if (buyer.treasury < pricing.goldCost) {
    return {
      toastMessage: `${cleanNationName(seller.name)} paralı birliği için ${pricing.goldCost.toLocaleString('tr-TR')} Altın gerekli.`,
    };
  }

  const genInfo = getArmyGenerationInfo(gameMode, pricing.sellerTier);
  const hearthLvl = targetTerr.buildings?.armyHearth || 0;
  const baseDays = Math.max(2, Math.min(5, Math.round(2 + (troops / 5000) * 1.1)));
  const totalDays = Math.max(1, Math.round(baseDays * (1 - Math.min(0.45, hearthLvl * 0.1))));
  const sellerLabel = cleanNationName(seller.name);
  const brigadeLabel = `${sellerLabel} Paralı Tugayı (${genInfo.generationLabel})`;

  const queuedItem: QueuedArmyRecruitment = {
    id: `fmerc_${tick}_${seller.id}_${Math.random().toString(36).slice(2, 6)}`,
    unitMode: 'MIXED',
    troops,
    units: pricing.composition,
    label: brigadeLabel,
    startedTick: tick,
    progressDays: 0,
    totalDays,
    goldCost: pricing.goldCost,
  };

  // Seller nation receives gold commission and loses ZERO standing troops or manpower
  const nextBuyer: Nation = {
    ...buyer,
    treasury: buyer.treasury - pricing.goldCost,
  };
  const nextSeller: Nation = {
    ...seller,
    treasury: seller.treasury + pricing.sellerRevenue,
    lastMercenarySaleTickByBuyer: {
      ...(seller.lastMercenarySaleTickByBuyer || {}),
      [playerNationId]: tick,
    },
  };

  let nextRelations = relations;
  const improveLocked =
    typeof rel?.improveLockedUntilTick === 'number' && tick < rel.improveLockedUntilTick;
  if (!improveLocked) {
    const baseRel = getOrCreateRelation(relations, playerNationId, sellerNationId);
    nextRelations = {
      ...relations,
      [relKey]: {
        ...baseRel,
        score: Math.min(100, (baseRel.score || 0) + 4),
      },
    };
  }

  return {
    nations: {
      ...nations,
      [playerNationId]: nextBuyer,
      [sellerNationId]: nextSeller,
    },
    territories: {
      ...territories,
      [territoryId]: {
        ...targetTerr,
        recruitmentQueue: [...(targetTerr.recruitmentQueue || []), queuedItem],
      },
    },
    relations: nextRelations,
    recruitFeedback: {
      id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      troopsAdded: troops,
      goldSpent: pricing.goldCost,
      label: `${cleanProvinceName(targetTerr.name)}: +${troops.toLocaleString('tr-TR')} ${sellerLabel} (${totalDays}g)`,
      timestamp: Date.now(),
    },
    soundCue: 'warHorn',
    toastMessage: `${sellerLabel} ile paralı asker sözleşmesi: +${troops.toLocaleString('tr-TR')} asker (${genInfo.generationLabel}) ${totalDays} günde ${cleanProvinceName(targetTerr.name)} garnizonuna katılacak (-${pricing.goldCost.toLocaleString('tr-TR')} Altın, satıcı asker kaybetmedi).`,
  };
}

/**
 * Lets wartime AI nations contract foreign or guild mercenaries when manpower runs low
 * or homelands/capitals face sieges, paying market gold without draining seller garrisons.
 */
export function runAiMercenaryHiringPass(params: {
  actorNation: Nation;
  nextTick: number;
  nextNations: Record<string, Nation>;
  nextTerritories: Record<string, Territory>;
  nextRelations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  aiAggressiveness: AiAggressivenessLevel;
  ownedProvs: Territory[];
  threatenedProvs: Territory[];
  actorEnemies: Set<string>;
  gameMode: GameModeId;
  writeNation: (id: string, nation: Nation) => void;
  writeTerritory: (id: string, terr: Territory) => void;
}): Nation {
  const {
    actorNation,
    nextTick,
    nextNations,
    nextTerritories,
    nextRelations,
    wars,
    aiAggressiveness,
    ownedProvs,
    threatenedProvs,
    actorEnemies,
    gameMode,
    writeNation,
    writeTerritory,
  } = params;

  const cooldown = aiAggressiveness === 'REALISTIC' ? AI_MERCENARY_HIRE_COOLDOWN_DAYS : 10;
  if (nextTick - (actorNation.lastAiMercenaryTick ?? -999) < cooldown) {
    return actorNation;
  }

  const liveOwnedProvs = ownedProvs.map((p) => nextTerritories[p.id] ?? p);
  const liveThreatenedProvs = threatenedProvs.map((p) => nextTerritories[p.id] ?? p);

  const hasSiegeOrDeficit =
    actorNation.manpower < 3800 ||
    liveOwnedProvs.some((p) => Boolean(p.siege)) ||
    liveThreatenedProvs.some((p) => {
      let enemyAdj = 0;
      for (const nId of p.neighbors) {
        const nb = nextTerritories[nId];
        if (nb && actorEnemies.has(nb.ownerId)) enemyAdj += nb.garrison || 0;
      }
      return enemyAdj > (p.garrison || 0) * 1.15;
    });
  if (!hasSiegeOrDeficit) return actorNation;

  const deployTarget =
    liveThreatenedProvs.find(
      (p) => !p.siege && !p.isOccupied && !p.rebelHeld && (p.recruitmentQueue?.length || 0) === 0
    ) ||
    liveOwnedProvs.find(
      (p) => !p.siege && !p.isOccupied && !p.rebelHeld && (p.recruitmentQueue?.length || 0) === 0
    );
  if (!deployTarget) return actorNation;

  const spendableGold = actorNation.treasury - AI_MERC_TREASURY_FLOOR;
  if (spendableGold < 500) return actorNation;

  const desiredTroops = spendableGold >= 2600 ? 3000 : spendableGold >= 1500 ? 2000 : 1000;
  const foreignOffers = buildForeignMercenaryOffers({
    buyerNation: actorNation,
    nations: nextNations,
    territories: nextTerritories,
    relations: nextRelations,
    wars,
    gameMode,
    tick: nextTick,
    requestedTroops: desiredTroops,
    limit: 6,
  }).filter((o) => o.canHire && spendableGold >= o.goldCost);

  if (foreignOffers.length > 0) {
    const picked = foreignOffers[0];
    const seller = nextNations[picked.sellerNationId];
    if (seller && !seller.isEliminated) {
      const updatedBuyer: Nation = {
        ...actorNation,
        treasury: Math.max(0, actorNation.treasury - picked.goldCost),
        lastAiMercenaryTick: nextTick,
      };
      const updatedSeller: Nation = {
        ...seller,
        treasury: seller.treasury + picked.sellerRevenue,
        lastMercenarySaleTickByBuyer: {
          ...(seller.lastMercenarySaleTickByBuyer || {}),
          [actorNation.id]: nextTick,
        },
      };
      writeNation(actorNation.id, updatedBuyer);
      writeNation(seller.id, updatedSeller);
      const item: QueuedArmyRecruitment = {
        id: `ai_fmerc_${nextTick}_${actorNation.id}_${deployTarget.id}`,
        unitMode: 'MIXED',
        troops: picked.troops,
        units: picked.composition,
        label: `${picked.sellerName} Paralı Tugayı`,
        startedTick: nextTick,
        progressDays: 0,
        totalDays: picked.musterDays,
        goldCost: picked.goldCost,
      };
      writeTerritory(deployTarget.id, {
        ...deployTarget,
        recruitmentQueue: [...(deployTarget.recruitmentQueue || []), item],
      });
      return updatedBuyer;
    }
  }

  // Fallback to domestic mercenary company when no foreign contract fits
  const guild = MERCENARY_COMPANIES[0];
  const guildCost = calculateMercenaryGoldCostForTroops(
    guild,
    desiredTroops,
    actorNation.warExhaustion || 0
  );
  if (spendableGold < guildCost) return actorNation;

  const ratio = desiredTroops / guild.troops;
  const inf = Math.round(guild.composition.infantry * ratio);
  const arm = Math.round(guild.composition.armor * ratio);
  const air = Math.max(0, desiredTroops - inf - arm);
  const updatedBuyer: Nation = {
    ...actorNation,
    treasury: Math.max(0, actorNation.treasury - guildCost),
    lastAiMercenaryTick: nextTick,
  };
  writeNation(actorNation.id, updatedBuyer);
  const item: QueuedArmyRecruitment = {
    id: `ai_gmerc_${nextTick}_${actorNation.id}_${deployTarget.id}`,
    unitMode: 'MIXED',
    troops: desiredTroops,
    units: { infantry: inf, armor: arm, airDrone: air },
    label: getMercenaryCompanyDisplayName(guild, gameMode),
    startedTick: nextTick,
    progressDays: 0,
    totalDays: Math.max(2, guild.musterDays),
    goldCost: guildCost,
  };
  writeTerritory(deployTarget.id, {
    ...deployTarget,
    recruitmentQueue: [...(deployTarget.recruitmentQueue || []), item],
  });
  return updatedBuyer;
}
