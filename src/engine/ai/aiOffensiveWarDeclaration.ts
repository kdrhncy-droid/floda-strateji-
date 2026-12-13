import {
  ActiveWar,
  AiPersonality,
  ArmyMovement,
  CampaignDifficulty,
  DiplomaticRelation,
  IncomingDiplomaticOffer,
  Nation,
  Territory,
  WarJustification,
} from '../../types/game';
import { WAR_DECLARATION_BASE_AE } from '../core/diplomacyHelpers';
import { clearOpposingWarPacts } from '../core/warPactCleanup';
import { adjustAggressiveExpansionGain } from '../core/riseAndAssimilationHelpers';
import {
  applyRealisticWarDeclarationFallout,
  getRealisticGeopoliticsModifiers,
} from '../realisticGeopolitics';
import {
  canStartWarJustification,
  computeJustificationDurationDays,
} from '../warJustificationEngine';
import { AiAggressivenessLevel } from '../gameSettings';
import { AI_PERSONALITY_META } from '../seasonSupplyAndAiProfile';
import {
  getOrCreateRelation,
  isAtWar,
  resolveWarParticipants,
} from '../simulationEngine';
import {
  AiTurnResult,
  computeRealmTotalTroops,
  seededHash,
  seededShuffle,
} from './aiSharedUtils';

/**
 * v1.7.0 Fırsatçı Yapay Zekâ (Opportunistic AI): how weak or distracted a potential target is right now.
 * The returned multiplier (<1 = easier prey) relaxes BOTH the empire-coalition and the border-garrison
 * thresholds. A healthy, peaceful, stable target yields exactly 1.0 — opportunism never makes a strong
 * neighbour more attractive, it only rewards striking while the iron is hot.
 */
export const OPPORTUNISTIC_MIN_MULT = 0.5;
export const OPPORTUNISTIC_LOW_STABILITY = 45;
export const OPPORTUNISTIC_WAR_EXHAUSTION = 35;

export function computeOpportunisticWeaknessMultiplier(params: {
  targetNation: Nation;
  targetActiveWarCount: number;
  targetRebelProvinceCount: number;
  targetSiegedProvinceCount: number;
  /** 0..1 — target manpower relative to its cap (optional) */
  targetManpowerRatio?: number;
}): { multiplier: number; reasons: string[] } {
  const {
    targetNation,
    targetActiveWarCount,
    targetRebelProvinceCount,
    targetSiegedProvinceCount,
    targetManpowerRatio,
  } = params;
  let mult = 1;
  const reasons: string[] = [];
  if (targetActiveWarCount > 0) {
    mult *= Math.max(0.6, 1 - targetActiveWarCount * 0.15);
    reasons.push(`${targetActiveWarCount} aktif savaş`);
  }
  if (targetRebelProvinceCount > 0) {
    mult *= Math.max(0.76, 1 - targetRebelProvinceCount * 0.08);
    reasons.push(`${targetRebelProvinceCount} isyancı eyaleti`);
  }
  if (targetSiegedProvinceCount > 0) {
    mult *= Math.max(0.8, 1 - targetSiegedProvinceCount * 0.07);
    reasons.push(`${targetSiegedProvinceCount} kuşatma altındaki şehir`);
  }
  const stability = targetNation.stability ?? 50;
  if (stability < OPPORTUNISTIC_LOW_STABILITY) {
    mult *=
      1 -
      Math.min(
        0.2,
        ((OPPORTUNISTIC_LOW_STABILITY - stability) / OPPORTUNISTIC_LOW_STABILITY) * 0.2
      );
    reasons.push(`istikrarsızlık (%${Math.round(stability)})`);
  }
  const we = targetNation.warExhaustion ?? 0;
  if (we >= OPPORTUNISTIC_WAR_EXHAUSTION) {
    mult *= 1 - Math.min(0.25, ((we - OPPORTUNISTIC_WAR_EXHAUSTION) / 65) * 0.25);
    reasons.push(`savaş yorgunluğu (%${Math.round(we)})`);
  }
  if (targetManpowerRatio !== undefined && targetManpowerRatio < 0.3) {
    mult *= 0.88;
    reasons.push('tükenmiş insan gücü');
  }
  return {
    multiplier: Math.max(OPPORTUNISTIC_MIN_MULT, Math.min(1, mult)),
    reasons,
  };
}

/**
 * Step 5: Strategic coalition-aware war evaluation and declaration.
 */
export function evaluateAiOffensiveWarDeclaration(params: {
  actorId: string;
  actorNation: Nation;
  playerNationId: string;
  humanNationIds?: string[];
  ownedProvinces: Territory[];
  activeTerrs: Record<string, Territory>;
  nations: Record<string, Nation>;
  updatedNations?: Record<string, Nation>;
  updatedTerritories?: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  updatedRelations?: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  nextTick: number;
  aiAggressiveness: AiAggressivenessLevel;
  campaignDifficulty?: CampaignDifficulty;
  actorPersonality: AiPersonality;
  actorInAnyWar: boolean;
  worldSeed?: number;
  warJustifications?: WarJustification[];
  precomputedTotalTroopsByNation?: ReadonlyMap<string, number>;
  precomputedPressureByOwner?: Map<string, { rebels: number; sieged: number }>;
  precomputedLivingAiNationCount?: number;
}): AiTurnResult | null {
  const {
    actorId,
    actorNation,
    playerNationId,
    humanNationIds,
    ownedProvinces,
    activeTerrs,
    nations,
    updatedNations,
    updatedTerritories,
    relations,
    updatedRelations,
    wars,
    movements,
    nextTick,
    aiAggressiveness,
    campaignDifficulty,
    actorPersonality,
    actorInAnyWar,
    worldSeed,
    warJustifications,
    precomputedTotalTroopsByNation,
    precomputedPressureByOwner,
    precomputedLivingAiNationCount,
  } = params;

  const humanSet = new Set<string>(
    [playerNationId, ...(humanNationIds ?? [])].filter(Boolean)
  );

  const realisticMods = getRealisticGeopoliticsModifiers(
    campaignDifficulty,
    aiAggressiveness
  );
  const personalityMeta = AI_PERSONALITY_META[actorPersonality];
  const isMasterAiDifficulty =
    aiAggressiveness === 'REALISTIC' ||
    aiAggressiveness === 'AGGRESSIVE' ||
    aiAggressiveness === 'CHAOS' ||
    campaignDifficulty === 'REALISTIC' ||
    campaignDifficulty === 'LEGENDARY';
  const effectiveCoalitionAe = realisticMods.coalitionAeThreshold;

  const livingAiNationCount =
    precomputedLivingAiNationCount ??
    Object.values(nations).filter(
      (n) => n && !n.isEliminated && !humanSet.has(n.id)
    ).length;
  const maxAllowedGlobalWars =
    (aiAggressiveness === 'PASSIVE'
      ? 2
      : aiAggressiveness === 'NORMAL' || aiAggressiveness === 'REALISTIC'
      ? 3
      : aiAggressiveness === 'AGGRESSIVE'
      ? 4
      : 6) + Math.floor(livingAiNationCount / 22);

  const localRatioThreshold =
    aiAggressiveness === 'PASSIVE'
      ? 1.85
      : aiAggressiveness === 'NORMAL'
      ? realisticMods.isRealistic
        ? 1.24
        : 1.32
      : aiAggressiveness === 'REALISTIC'
      ? 1.24
      : aiAggressiveness === 'AGGRESSIVE'
      ? 1.22
      : 1.15;

  const coalitionRatioThreshold =
    aiAggressiveness === 'PASSIVE'
      ? 1.5
      : aiAggressiveness === 'NORMAL'
      ? realisticMods.isRealistic
        ? 0.96
        : 1.1
      : aiAggressiveness === 'REALISTIC'
      ? 0.94
      : aiAggressiveness === 'AGGRESSIVE'
      ? 1.12
      : 1.06;

  const minWarStability = isMasterAiDifficulty ? 52 : 42;
  const minWarManpower = isMasterAiDifficulty ? 7000 : 3500;
  const minWarTreasury = isMasterAiDifficulty ? 450 : 150;

  const actorReadyForOffensiveWar =
    !actorInAnyWar &&
    actorNation.stability >= minWarStability &&
    actorNation.manpower >= minWarManpower &&
    actorNation.treasury >= minWarTreasury &&
    wars.length < maxAllowedGlobalWars;

  if (!actorReadyForOffensiveWar) return null;

  // v1.7.0 Fırsatçı YZ: domestic pressure per owner (rebel-held provinces + cities under siege), built lazily or reused from world index
  let pressureByOwner: Map<string, { rebels: number; sieged: number }> | null =
    precomputedPressureByOwner ?? null;
  const getPressureByOwner = (): Map<string, { rebels: number; sieged: number }> => {
    if (pressureByOwner) return pressureByOwner;
    const map = new Map<string, { rebels: number; sieged: number }>();
    for (const t of Object.values(activeTerrs)) {
      if (!t) continue;
      const entry = map.get(t.ownerId) ?? { rebels: 0, sieged: 0 };
      if (t.rebelHeld) entry.rebels += 1;
      if (t.siege && t.siege.attackerId !== t.ownerId) entry.sieged += 1;
      map.set(t.ownerId, entry);
    }
    pressureByOwner = map;
    return map;
  };
  const troopLookup = (nationId: string): number =>
    precomputedTotalTroopsByNation?.get(nationId) ??
    computeRealmTotalTroops(nationId, activeTerrs, movements);

  const candidateProvs =
    worldSeed !== undefined
      ? seededShuffle(
          ownedProvinces,
          worldSeed,
          `war_prov_${nextTick}_${actorId}`
        )
      : ownedProvinces;

  for (const prov of candidateProvs) {
    const currProv = activeTerrs[prov.id];
    if (!currProv || currProv.garrison < 4500) continue;

    const candidateNeighbors =
      worldSeed !== undefined
        ? seededShuffle(
            currProv.neighbors,
            worldSeed,
            `war_nb_${nextTick}_${currProv.id}`
          )
        : currProv.neighbors;

    // (holder object: TS cannot see assignments made inside the `find` callback below)
    const opportunityHolder: {
      value: { multiplier: number; reasons: string[] } | null;
    } = { value: null };
    const candidateTargetId = candidateNeighbors.find((nId) => {
      const nTerr = activeTerrs[nId];
      if (!nTerr || nTerr.ownerId === actorId) return false;
      const targetOwner = nations[nTerr.ownerId];
      if (
        !targetOwner ||
        targetOwner.isEliminated ||
        targetOwner.vassalOf === actorId ||
        actorNation.vassalOf === targetOwner.id
      ) {
        return false;
      }
      if (isAtWar(wars, actorId, targetOwner.id)) return false;

      const rel = getOrCreateRelation(
        updatedRelations || relations,
        actorId,
        targetOwner.id
      );
      if (
        rel.isAllied ||
        rel.hasNonAggression ||
        rel.truceUntilTick > nextTick ||
        rel.score > 25
      ) {
        return false;
      }

      // Human-targeted non-coalition attacks require a justification first.
      if (
        humanSet.has(targetOwner.id) &&
        targetOwner.aggressiveExpansion < effectiveCoalitionAe &&
        warJustifications !== undefined &&
        !canStartWarJustification(rel.score)
      ) {
        return false;
      }

      const simParticipants = resolveWarParticipants(
        actorId,
        targetOwner.id,
        updatedRelations || relations,
        nations,
        undefined,
        nextTick
      );
      const attackerCoalitionTroops = simParticipants.attackers.reduce(
        (sum, id) => sum + troopLookup(id),
        0
      );
      const defenderCoalitionTroops = simParticipants.defenders.reduce(
        (sum, id) => sum + troopLookup(id),
        0
      );

      const targetDistractedWars = wars.filter(
        (w) =>
          w.attackers.includes(targetOwner.id) ||
          w.defenders.includes(targetOwner.id)
      ).length;
      const targetPressure = getPressureByOwner().get(targetOwner.id) ?? {
        rebels: 0,
        sieged: 0,
      };
      // v1.7.0 Fırsatçı YZ: distracted / unstable / exhausted / rebellion-ridden targets need far
      // less superiority before the AI strikes.
      const opportunity = computeOpportunisticWeaknessMultiplier({
        targetNation: targetOwner,
        targetActiveWarCount: targetDistractedWars,
        targetRebelProvinceCount: targetPressure.rebels,
        targetSiegedProvinceCount: targetPressure.sieged,
      });
      const distractionDiscount = opportunity.multiplier;

      const isRevanchistCoreClaim =
        actorPersonality === 'REVANCHIST' && nTerr.coreOwnerId === actorId;
      const baseWarMod = isRevanchistCoreClaim
        ? 0.75
        : personalityMeta.warReadinessMod;
      const seedJitter =
        worldSeed !== undefined
          ? 0.9 +
            seededHash(
              worldSeed,
              `war_mod_${nextTick}_${actorId}_${targetOwner.id}`
            ) *
              0.22
          : 1;
      const pWarMod = baseWarMod * seedJitter;

      const isHighAeCoalition =
        targetOwner.aggressiveExpansion >= effectiveCoalitionAe &&
        attackerCoalitionTroops >= defenderCoalitionTroops * 0.75;
      const hasEmpireAdvantage =
        attackerCoalitionTroops >=
        defenderCoalitionTroops *
          coalitionRatioThreshold *
          distractionDiscount *
          pWarMod;
      const hasBorderAdvantage =
        currProv.garrison >=
        nTerr.garrison * localRatioThreshold * distractionDiscount * pWarMod;

      if (isHighAeCoalition || (hasEmpireAdvantage && hasBorderAdvantage)) {
        opportunityHolder.value =
          opportunity.multiplier < 0.92 && opportunity.reasons.length > 0
            ? opportunity
            : null;
      }
      return isHighAeCoalition || (hasEmpireAdvantage && hasBorderAdvantage);
    });

    const candidateOpportunity = opportunityHolder.value;
    if (candidateTargetId) {
      const targetTerr = activeTerrs[candidateTargetId];
      const targetOwner = nations[targetTerr.ownerId];
      if (targetOwner) {
        const isCoalition = targetOwner.aggressiveExpansion >= effectiveCoalitionAe;

        // When AI prepares to attack a human player (non-coalition), start a 2-month War Justification
        // so the player receives an intelligence warning, the game auto-pauses, and they have time to prepare defenses or diplomacy!
        if (
          humanSet.has(targetOwner.id) &&
          !isCoalition &&
          warJustifications !== undefined
        ) {
          const targetHumanId = targetOwner.id;
          const alreadyJustifying = warJustifications.some(
            (j) =>
              j.attackerId === actorId && j.targetNationId === targetHumanId
          );
          if (alreadyJustifying) {
            return null;
          }
          const relToPlayer = getOrCreateRelation(
            updatedRelations || relations,
            actorId,
            targetHumanId
          );
          const durationDays = computeJustificationDurationDays({
            attacker: actorNation,
            relationScore: relToPlayer.score,
            isAi: true,
          });
          const justification: WarJustification = {
            id: `ai_just_${nextTick}_${actorId}_${targetHumanId}`,
            attackerId: actorId,
            targetNationId: targetHumanId,
            startedTick: nextTick,
            durationDays,
            readyTick: nextTick + durationDays,
            calledAllyIds: [],
            status: 'PREPARING',
          };
          return {
            updatedNations,
            updatedTerritories,
            updatedRelations,
            startWarJustification: justification,
            newsItem: {
              title: `Savaş Tehdidi: ${actorNation.name}`,
              description: `İstihbarat raporları ${actorNation.name} devletinin ${targetOwner.name} sınırında savaş sebebi hazırladığını tespit etti. Yaklaşık ${durationDays} gün içinde savaş ilan edebilir!${
                candidateOpportunity
                  ? ` Bizi zayıf gördüler: ${candidateOpportunity.reasons.join(', ')}.`
                  : ''
              }`,
              type: 'WAR',
            },
            playerAlert: `SAVAŞ TEHDİDİ: ${actorNation.name} bize karşı savaş sebebi arıyor! Yaklaşık ${durationDays} gün içinde savaş açabilir.${
              candidateOpportunity
                ? ` (Fırsatçı değerlendirme: ${candidateOpportunity.reasons.join(', ')})`
                : ''
            }`,
          };
        }

        const resolution = resolveWarParticipants(
          actorId,
          targetOwner.id,
          updatedRelations || relations,
          nations,
          undefined,
          nextTick
        );

        const playerNation = nations[playerNationId];
        const playerIsSubject =
          playerNation?.vassalOf === actorId ||
          playerNation?.vassalOf === targetOwner.id;

        const playerInvitedOffensive =
          targetOwner.id !== playerNationId &&
          !playerIsSubject &&
          resolution.attackers.includes(playerNationId);
        const playerInvitedDefensive =
          targetOwner.id !== playerNationId &&
          !playerIsSubject &&
          resolution.defenders.includes(playerNationId);

        const initialAttackers = playerInvitedOffensive
          ? resolution.attackers.filter((id) => id !== playerNationId)
          : resolution.attackers;
        const initialDefenders = playerInvitedDefensive
          ? resolution.defenders.filter((id) => id !== playerNationId)
          : resolution.defenders;

        const defAllyNames = resolution.defensiveAlliesCalled
          .filter((id) => !playerInvitedDefensive || id !== playerNationId)
          .map((id) => nations[id]?.name)
          .filter(Boolean);
        const attAllyNames = resolution.offensiveAlliesCalled
          .filter((id) => !playerInvitedOffensive || id !== playerNationId)
          .map((id) => nations[id]?.name)
          .filter(Boolean);

        let allyDesc = '';
        if (defAllyNames.length > 0) {
          allyDesc += ` Savunma paktı uyarınca (${defAllyNames.join(', ')}) savunmaya katıldı.`;
        }
        if (attAllyNames.length > 0) {
          allyDesc += ` Saldırı paktı müttefikleri (${attAllyNames.join(', ')}) taarruza katıldı.`;
        }

        const newWar: ActiveWar = {
          id: `ai_war_${nextTick}_${actorId}`,
          name: isCoalition
            ? `${actorNation.name} Koalisyon Müdahalesi (${targetOwner.name})`
            : `${actorNation.name} - ${targetOwner.name} Savaşı`,
          attackerId: actorId,
          defenderId: targetOwner.id,
          attackers: initialAttackers,
          defenders: initialDefenders,
          startedTick: nextTick,
          attackerWarScore: 0,
          casualtiesAttacker: 0,
          casualtiesDefender: 0,
        };

        let callToArmsOffer: IncomingDiplomaticOffer | undefined;
        let alertMessage: string | undefined;
        if (targetOwner.id === playerNationId) {
          alertMessage = `DİKKAT: ${actorNation.name} devletimize savaş ilan etti!`;
        } else if (playerInvitedDefensive) {
          callToArmsOffer = {
            id: `cta_def_${nextTick}_${targetOwner.id}_${actorId}`,
            fromNationId: targetOwner.id,
            kind: 'CALL_TO_ARMS_DEFENSIVE',
            warId: newWar.id,
            targetNationId: actorId,
            createdTick: nextTick,
            expiresTick: nextTick + 14,
            message: `Müttefikiniz ${targetOwner.name}, ${actorNation.name} saldırısına uğradı! Savunma paktı gereği savaşa katılmak istiyor musunuz?`,
          };
          alertMessage = `SAVAŞ ÇAĞRISI: Müttefikiniz ${targetOwner.name}, ${actorNation.name} karşısında savunma desteği talep ediyor!`;
        } else if (playerInvitedOffensive) {
          callToArmsOffer = {
            id: `cta_off_${nextTick}_${actorId}_${targetOwner.id}`,
            fromNationId: actorId,
            kind: 'CALL_TO_ARMS_OFFENSIVE',
            warId: newWar.id,
            targetNationId: targetOwner.id,
            createdTick: nextTick,
            expiresTick: nextTick + 14,
            message: `Müttefikiniz ${actorNation.name}, ${targetOwner.name} devletine savaş açtı ve taarruza katılmanızı teklif ediyor.`,
          };
          alertMessage = `SAVAŞ DAVETİ: Müttefikiniz ${actorNation.name}, ${targetOwner.name} savaşına katılmanızı istiyor.`;
        } else if (initialDefenders.includes(playerNationId)) {
          alertMessage = `HİMAYE SAVAŞI: Metbu devletiniz ${targetOwner.name} yanında savaşa dahil oldunuz.`;
        } else if (initialAttackers.includes(playerNationId)) {
          alertMessage = `HİMAYE SAVAŞI: Metbu devletiniz ${actorNation.name} yanında savaşa dahil oldunuz.`;
        }

        const aiWarAeGain = isCoalition
          ? 0
          : adjustAggressiveExpansionGain(
              actorNation,
              Math.max(
                2,
                Math.round(WAR_DECLARATION_BASE_AE * realisticMods.aeGainMultiplier)
              )
            );
        const nextNationsAfterWarAe: Record<string, Nation> | undefined =
          aiWarAeGain > 0
            ? {
                ...(updatedNations || nations),
                [actorId]: {
                  ...actorNation,
                  aggressiveExpansion: Math.min(
                    100,
                    Number(
                      ((actorNation.aggressiveExpansion || 0) + aiWarAeGain).toFixed(1)
                    )
                  ),
                },
              }
            : updatedNations;

        const baseRelations = clearOpposingWarPacts(
          updatedRelations || relations,
          initialAttackers,
          initialDefenders
        );
        const nextRelationsAfterFallout = isCoalition
          ? baseRelations
          : realisticMods.isRealistic
          ? applyRealisticWarDeclarationFallout({
              attackerId: actorId,
              defenderId: targetOwner.id,
              nations: nextNationsAfterWarAe || nations,
              territories: activeTerrs,
              relations: baseRelations,
              tick: nextTick,
              mods: realisticMods,
            }).relations
          : baseRelations;

        return {
          updatedNations: nextNationsAfterWarAe,
          updatedTerritories,
          updatedRelations: nextRelationsAfterFallout,
          newWar,
          ...(callToArmsOffer ? { incomingOffer: callToArmsOffer } : {}),
          newsItem: {
            title: newWar.name,
            description:
              (isCoalition
                ? `${actorNation.name}, aşırı genişleyen ${targetOwner.name} devletine karşı Koalisyon Savaşı başlattı!`
                : `${actorNation.name}, sınır komşusu ${targetOwner.name} devletine (${targetTerr.name} cephesinden) savaş ilan etti.`) +
              (candidateOpportunity
                ? ` Fırsatçı saldırı: ${targetOwner.name} şu anda zayıf (${candidateOpportunity.reasons.join(', ')}).`
                : '') +
              allyDesc,
            type: isCoalition ? 'COALITION' : 'WAR',
          },
          playerAlert: alertMessage,
        };
      }
    }
  }

  return null;
}
