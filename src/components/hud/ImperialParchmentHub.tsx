import React, { useEffect, useMemo, useRef } from 'react';
import {
  Anchor, Building2, Check, Coins, Crown, FlaskConical, Hammer, Handshake, Landmark,
  ScrollText, Shield, ShieldAlert, Sparkles, Swords, UserPlus, Users, X,
} from 'lucide-react';
import {
  ActiveWar, BottomDrawerTab, BuildingType, DiplomaticRelation, EnemyWarJustificationAlert,
  GameModeId, IncomingDiplomaticOffer, Nation, NavalBlockadeDisasterAlert, NavalFleet,
  PostPeaceAssimilationPrompt, SupplyOverflowAlert, Territory, WarJustification, WorldNewsEvent,
} from '../../types/game';
import {
  CIVILIZATION_LEGACY_MAX_TIER, computeCapitalInvestmentCost, computeConstructionOfficeInvestmentCost,
  computeJusticePalaceInvestmentCost, computeLogisticsInvestmentCost, computeMilitaryAcademyInvestmentCost,
  computeNationalTaxInfrastructureCost, computeResearchAcademyInvestmentCost,
  getAffordableCivilizationLegacies, getNationLegacyPoints,
} from '../../engine/civilizationLegacyEngine';
import { ADVISOR_SLOTS, getAdvisorSlotTitle } from '../../engine/courtAdvisorsEngine';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import { calculateNavyModernizationCost } from '../../engine/navalFleetEngine';
import {
  canQuickPassFormableCheck,
  evaluateCivilizationFormation,
  listFormableCivilizationsFor,
} from '../../engine/actions/formableCivilizations';
import { OFFER_KIND_LABEL } from '../../engine/diplomaticOfferPreview';
import type { detectThreatenedPlayerSupplyChokepoint } from '../../engine/supplyLineEngine';
import {
  calculateArmyModernizationCost, getNationModernizedTier, getNationUnlockedMilTier, getReformsForMode,
} from '../../data/tech/armyTiersAndReforms';

type SupplyLineThreat = NonNullable<
  ReturnType<typeof detectThreatenedPlayerSupplyChokepoint>
>;
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import {
  isDiplomaticIncidentStillActive, isEnemyWarJustificationStillActive,
  isNavalBlockadeAlertStillActive, isSupplyOverflowAlertStillActive, lookupPairRelation,
} from './parchmentAlertResolution';

export type ParchmentAlertCategory =
  | 'URGENT'
  | 'DIPLOMACY'
  | 'STATE'
  | 'OPPORTUNITIES';

export type ParchmentAlertKind =
  | 'SUPPLY_LINE_THREAT'
  | 'NATIONAL_SUPPLY_OVERAGE'
  | 'NAVAL_BLOCKADE'
  | 'SUPPLY_OVERFLOW'
  | 'ENEMY_WAR_JUSTIFICATION'
  | 'DIPLOMATIC_INCIDENT'
  | 'DIPLOMATIC_OFFER'
  | 'PLAYER_WAR_JUSTIFICATION'
  | 'POST_PEACE_ASSIMILATION'
  | 'MISSING_ADVISORS'
  | 'LEGACY_READY'
  | 'TECH_ADVANTAGE_READY'
  | 'IDLE_RESEARCH'
  | 'FORMABLE_READY'
  | 'PERMANENT_INVESTMENT'
  | 'ARMY_MODERNIZATION'
  | 'NAVY_MODERNIZATION'
  | 'REFORM_AVAILABLE'
  | 'TREASURY_DEVELOPMENT'
  | 'BUILDING_COMPLETED';

export interface ParchmentAlertItem {
  id: string;
  category: ParchmentAlertCategory;
  kind: ParchmentAlertKind;
  urgent?: boolean;
  title: string;
  subtitle: string;
  meta?: string;
  flagNationId?: string;
  offer?: IncomingDiplomaticOffer;
  justification?: WarJustification;
  territoryId?: string;
  territoryCoords?: [number, number];
  suggestedBuilding?: BuildingType;
  nationId?: string;
  incidentTick?: number;
}

export interface BuildParchmentAlertsInput {
  playerNation: Nation | undefined;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  navalFleets: NavalFleet[];
  gameMode: GameModeId;
  tick: number;
  supplyLineThreat: SupplyLineThreat | null;
  activeNavalBlockadeAlert: NavalBlockadeDisasterAlert | null;
  activeSupplyOverflowAlert: SupplyOverflowAlert | null;
  activeEnemyWarJustificationAlert: EnemyWarJustificationAlert | null;
  incomingOffers: IncomingDiplomaticOffer[];
  warJustifications: WarJustification[];
  postPeaceAssimilationPrompt: PostPeaceAssimilationPrompt | null;
  newsEvents?: WorldNewsEvent[];
  dismissedIncidents?: Record<string, number>;
}

export interface ParchmentAlertSummary {
  items: ParchmentAlertItem[];
  totalCount: number;
  /** Numeric HUD badge count; opportunity reminders remain visible in the hub without badge noise. */
  notificationCount: number;
  urgentCount: number;
  hasUrgent: boolean;
}

export function buildImperialParchmentAlerts(
  input: BuildParchmentAlertsInput
): ParchmentAlertSummary {
  const {
    playerNation,
    playerNationId,
    playerEconomy,
    nations,
    territories,
    wars,
    navalFleets,
    gameMode,
    tick,
    supplyLineThreat,
    activeNavalBlockadeAlert,
    activeSupplyOverflowAlert,
    activeEnemyWarJustificationAlert,
    incomingOffers,
    warJustifications,
    postPeaceAssimilationPrompt,
    newsEvents = [],
    dismissedIncidents = {},
    relations,
  } = input;

  if (!playerNation) {
    return { items: [], totalCount: 0, notificationCount: 0, urgentCount: 0, hasUrgent: false };
  }

  const items: ParchmentAlertItem[] = [];

  // ── 1. URGENT ALERTS ────────────────────────────────────────────────────────
  if (supplyLineThreat) {
    const terr = territories[supplyLineThreat.territoryId];
    items.push({
      id: `supply-threat:${supplyLineThreat.territoryId}`,
      category: 'URGENT',
      kind: 'SUPPLY_LINE_THREAT',
      urgent: true,
      title: 'İkmal Hattı Tehdit Altında',
      subtitle: supplyLineThreat.warningText,
      meta: terr ? cleanNationName(terr.name) : undefined,
      territoryId: supplyLineThreat.territoryId,
      territoryCoords: terr?.centroid,
    });
  }

  if (activeNavalBlockadeAlert && isNavalBlockadeAlertStillActive(activeNavalBlockadeAlert, playerNationId, nations, territories, wars)) {
    items.push({
      id: `naval-blockade:${activeNavalBlockadeAlert.id}`,
      category: 'URGENT',
      kind: 'NAVAL_BLOCKADE',
      urgent: true,
      title: `Deniz Ablukası · ${activeNavalBlockadeAlert.territoryName}`,
      subtitle: `${cleanNationName(activeNavalBlockadeAlert.enemyNationName)} (${activeNavalBlockadeAlert.enemyFleetName}) deniz ikmalini vurdu · −${activeNavalBlockadeAlert.troopsLost.toLocaleString('tr-TR')} asker`,
      meta: `%${activeNavalBlockadeAlert.lossPct} kayıp`,
      flagNationId: activeNavalBlockadeAlert.enemyNationId,
      territoryId: activeNavalBlockadeAlert.territoryId,
    });
  }

  const natSupply = playerEconomy.nationalSupply;
  if (natSupply && (natSupply.overagePct > 0 || natSupply.disconnectedProvinceCount > 0)) {
    const isCriticalOverage = natSupply.status === 'CRITICAL' || natSupply.capitalFallen;
    items.push({
      id: `national-supply:${natSupply.status}:${natSupply.disconnectedProvinceCount}`,
      category: 'URGENT',
      kind: 'NATIONAL_SUPPLY_OVERAGE',
      urgent: isCriticalOverage || natSupply.overagePct > 0,
      title:
        natSupply.overagePct > 0
          ? `Ulusal İkmal Kapasitesi Aşıldı (+%${natSupply.overagePct})`
          : `Başkent İkmal Ağı Kesintisi (${natSupply.disconnectedProvinceCount} Şehir)`,
      subtitle:
        natSupply.overagePct > 0
          ? `${Math.round(natSupply.activeTroops / 1000)}B / ${Math.round(
              natSupply.totalCapacity / 1000
            )}B ikmal · Ordulara +%${natSupply.upkeepSurchargePct} bakım ve moral tavanı %${
              natSupply.overCapacityMoraleCap
            }.`
          : `${natSupply.disconnectedProvinceCount} şehrin başkent bağı kesik; ${Math.round(
              natSupply.severedPotentialCapacity / 1000
            )}B ikmal havuza toplanamıyor.`,
      meta:
        natSupply.overagePct > 0
          ? `+%${natSupply.upkeepSurchargePct} bakım`
          : `−${Math.round(natSupply.severedPotentialCapacity / 1000)}B`,
    });
  }

  if (activeSupplyOverflowAlert && isSupplyOverflowAlertStillActive(activeSupplyOverflowAlert, playerNationId, territories)) {
    const recommended =
      activeSupplyOverflowAlert.upgradeOptions.find((o) => o.recommended) ||
      activeSupplyOverflowAlert.upgradeOptions[0];
    items.push({
      id: `supply-overflow:${activeSupplyOverflowAlert.id}`,
      category: 'URGENT',
      kind: 'SUPPLY_OVERFLOW',
      urgent: true,
      title: `İkmal Sınırı Aşıldı · ${activeSupplyOverflowAlert.territoryName}`,
      subtitle: `${activeSupplyOverflowAlert.currentTroops.toLocaleString('tr-TR')} / ${activeSupplyOverflowAlert.supplyLimit.toLocaleString('tr-TR')} asker · +${activeSupplyOverflowAlert.excessTroops.toLocaleString('tr-TR')} taşma`,
      meta: activeSupplyOverflowAlert.weatherLabel,
      territoryId: activeSupplyOverflowAlert.territoryId,
      territoryCoords: activeSupplyOverflowAlert.coords,
      suggestedBuilding: recommended?.buildingId ?? 'supplyDepot',
    });
  }

  const enemyJustifications = warJustifications.filter(
    (j) =>
      j.targetNationId === playerNationId &&
      j.attackerId !== playerNationId &&
      Boolean(nations[j.attackerId]) &&
      !nations[j.attackerId].isEliminated
  );

  const seenEnemyAttackerIds = new Set<string>();
  if (
    activeEnemyWarJustificationAlert &&
    tick - activeEnemyWarJustificationAlert.startedTick <= 23 &&
    isEnemyWarJustificationStillActive(activeEnemyWarJustificationAlert.attackerNationId, playerNationId, tick, nations, relations, wars)
  ) {
    seenEnemyAttackerIds.add(activeEnemyWarJustificationAlert.attackerNationId);
    const remainingDays = Math.max(
      1,
      activeEnemyWarJustificationAlert.readyTick - tick
    );
    items.push({
      id: `enemy-just-alert:${activeEnemyWarJustificationAlert.attackerNationId}`,
      category: 'URGENT',
      kind: 'ENEMY_WAR_JUSTIFICATION',
      urgent: true,
      title: `${cleanNationName(activeEnemyWarJustificationAlert.attackerNationName)} Savaş Sebebi Hazırlıyor`,
      subtitle: 'Sınır savunmasını güçlendirin veya diplomasi ile saldırmazlık sağlayın.',
      meta: `~${remainingDays} gün`,
      flagNationId: activeEnemyWarJustificationAlert.attackerNationId,
      nationId: activeEnemyWarJustificationAlert.attackerNationId,
      incidentTick: activeEnemyWarJustificationAlert.startedTick,
    });
  }

  for (const just of enemyJustifications) {
    if (seenEnemyAttackerIds.has(just.attackerId) || tick - just.startedTick > 23) continue;
    if (!isEnemyWarJustificationStillActive(just.attackerId, playerNationId, tick, nations, relations, wars)) continue;
    seenEnemyAttackerIds.add(just.attackerId);
    const attacker = nations[just.attackerId];
    if (!attacker) continue;
    const remainingDays = Math.max(1, just.readyTick - tick);
    items.push({
      id: `enemy-just:${just.id}`,
      category: 'URGENT',
      kind: 'ENEMY_WAR_JUSTIFICATION',
      urgent: true,
      title: `${cleanNationName(attacker.name)} Savaş Hazırlığında`,
      subtitle: 'Devletimize karşı savaş sebebi araştırması sürüyor.',
      meta: `~${remainingDays} gün`,
      flagNationId: attacker.id,
      nationId: attacker.id,
      incidentTick: just.startedTick,
    });
  }

  // ── 2. DIPLOMACY & WAR ──────────────────────────────────────────────────────
  const validOffers = incomingOffers.filter(
    (o) =>
      Boolean(nations[o.fromNationId]) &&
      !nations[o.fromNationId].isEliminated &&
      o.expiresTick > tick &&
      (o.createdTick === undefined || tick - o.createdTick <= 23)
  );
  for (const offer of validOffers) {
    const sender = nations[offer.fromNationId];
    if (!sender) continue;
    const remainingDays = Math.max(1, offer.expiresTick - tick);
    const isCallToArms =
      offer.kind === 'CALL_TO_ARMS_DEFENSIVE' ||
      offer.kind === 'CALL_TO_ARMS_OFFENSIVE';
    const goldSuffix =
      (offer.kind === 'TRIBUTE_GIFT' || offer.kind === 'MILITARY_ACCESS') &&
      offer.goldGift
        ? ` (+${offer.goldGift.toLocaleString('tr-TR')} Altın)`
        : '';
    items.push({
      id: `offer:${offer.id}`,
      category: 'DIPLOMACY',
      kind: 'DIPLOMATIC_OFFER',
      urgent: isCallToArms,
      title: `${cleanNationName(sender.name)} · ${OFFER_KIND_LABEL[offer.kind]}`,
      subtitle: `${offer.message}${goldSuffix}`,
      meta: `${remainingDays} gün`,
      flagNationId: sender.id,
      nationId: sender.id,
      offer,
    });
  }

  // One latest incident per country/type; auto-expires after 23 days if unopened.
  const seenIncidents = new Set<string>();
  for (const event of newsEvents) {
    const incident = event.diplomaticIncident;
    if (!incident || incident.targetId !== playerNationId || incident.actorId === playerNationId) continue;
    const actor = nations[incident.actorId];
    if (!actor || actor.isEliminated || event.tick > tick || tick - event.tick > 23) continue;
    const key = `${incident.kind}:${incident.actorId}`;
    if (seenIncidents.has(key)) continue;
    seenIncidents.add(key);
    const dismissedAt = dismissedIncidents[key];
    if (dismissedAt !== undefined && event.tick <= dismissedAt + 60) continue;
    if (!isDiplomaticIncidentStillActive(actor.id, playerNationId, relations, wars)) continue;
    const rel = lookupPairRelation(relations, playerNationId, actor.id);
    const deltaText = typeof incident.relationDelta === 'number'
      ? `Son olay: ${incident.relationDelta > 0 ? '+' : ''}${incident.relationDelta} ilişki. `
      : '';
    items.push({
      id: `incident:${key}`, category: 'DIPLOMACY', kind: 'DIPLOMATIC_INCIDENT',
      title: incident.kind === 'INSULT' ? `${cleanNationName(actor.name)} Hakaret Etti` : `${cleanNationName(actor.name)} sizinle ilişkilerini düşürmeye başladı`,
      subtitle: deltaText + (incident.kind === 'INSULT' ? 'Hakaret içeren nota gönderildi. Diplomasiye bakabilir veya savaş koşullarını inceleyebilirsiniz.' : 'Diplomatik ilişkileri düşürmeye başladı; bu tek başına savaş ilanı veya kesin savaş hazırlığı değildir.'),
      meta: rel ? `İlişki ${rel.score > 0 ? '+' : ''}${rel.score}` : undefined,
      flagNationId: actor.id, nationId: actor.id, incidentTick: event.tick,
    });
  }

  const playerJustifications = warJustifications.filter(
    (j) =>
      j.attackerId === playerNationId &&
      Boolean(nations[j.targetNationId]) &&
      !nations[j.targetNationId].isEliminated
  );
  for (const just of playerJustifications) {
    const target = nations[just.targetNationId];
    if (!target) continue;
    const isReady = just.status === 'READY';
    const remainingDays = Math.max(0, just.readyTick - tick);
    items.push({
      id: `player-just:${just.id}`,
      category: 'DIPLOMACY',
      kind: 'PLAYER_WAR_JUSTIFICATION',
      urgent: isReady,
      title: isReady
        ? `Savaş Sebebi Hazır · ${cleanNationName(target.name)}`
        : `Savaş Sebebi Aranıyor · ${cleanNationName(target.name)}`,
      subtitle: isReady
        ? 'Casus Belli tamamlandı, savaş gerekçesini seçip ilan edebilirsiniz.'
        : 'Diplomatlar savaş gerekçesini hazırlıyor.',
      meta: isReady ? 'Hazır' : `${remainingDays} gün`,
      flagNationId: target.id,
      nationId: target.id,
      justification: just,
    });
  }

  if (postPeaceAssimilationPrompt) {
    const pendingCount = postPeaceAssimilationPrompt.territoryIds.filter((id) => {
      const t = territories[id];
      return t && t.ownerId === playerNationId && !t.isAssimilating && (t.assimilation ?? 100) < 100;
    }).length;
    if (pendingCount > 0) {
      items.push({
        id: `post-peace-assim:${postPeaceAssimilationPrompt.id}`,
        category: 'DIPLOMACY',
        kind: 'POST_PEACE_ASSIMILATION',
        title: `Asimilasyon Bekleyen Eyaletler (${pendingCount})`,
        subtitle: `${cleanNationName(postPeaceAssimilationPrompt.enemyName)} barışı sonrası yeni topraklar entegrasyon bekliyor.`,
        meta: `${pendingCount} şehir`,
      });
    }
  }

  // ── 3. STATE, ADVISORS, LEGACY & FORMABLES ──────────────────────────────────
  const advisorMap = playerNation.advisors ?? {};
  const missingSlots = ADVISOR_SLOTS.filter((slot) => !advisorMap[slot]);
  if (missingSlots.length > 0) {
    const firstMissingTitle = getAdvisorSlotTitle(missingSlots[0], gameMode);
    items.push({
      id: `missing-advisors:${missingSlots.length}`,
      category: 'STATE',
      kind: 'MISSING_ADVISORS',
      title: `Danışman Eksik (${missingSlots.length}/4 Boş)`,
      subtitle: `${firstMissingTitle} koltuğu boş. Divan'dan atama yapın.`,
      meta: `${missingSlots.length} boş`,
    });
  }

  const affordableLegacies = getAffordableCivilizationLegacies(playerNation);
  if (affordableLegacies.length > 0) {
    const topLegacy = affordableLegacies[0];
    const currentLegacy = Math.floor(getNationLegacyPoints(playerNation));
    items.push({
      id: `legacy-ready:${topLegacy.id}:${topLegacy.nextTier}`,
      category: 'STATE',
      kind: 'LEGACY_READY',
      title: `Medeniyet Mirası Açılabilir (${affordableLegacies.length})`,
      subtitle: `${topLegacy.name} (Kademe ${topLegacy.nextTier}/${CIVILIZATION_LEGACY_MAX_TIER})`,
      meta: `${currentLegacy} / ${topLegacy.cost} Miras`,
    });
  }

  const advantagePoints = Math.max(
    0,
    Math.floor(playerNation.techAdvantagePoints ?? 0)
  );
  if (advantagePoints > 0) {
    items.push({
      id: `tech-advantages:${advantagePoints}`,
      category: 'STATE',
      kind: 'TECH_ADVANTAGE_READY',
      title: `Teknoloji Avantaj Puanı Hazır (${advantagePoints})`,
      subtitle: 'Kalıcı teknoloji avantajı seçerek devlet kapasitenizi artırın.',
      meta: `${advantagePoints} puan`,
    });
  }

  if (!playerNation.activeResearch) {
    items.push({
      id: 'idle-research',
      category: 'STATE',
      kind: 'IDLE_RESEARCH',
      title: 'Aktif Araştırma Seçilmedi',
      subtitle: 'Teknoloji puanlarınız boşa gitmemesi için yeni bir araştırma başlatın.',
      meta: `+${Math.round(playerEconomy.effectiveMonthlyResearch)}/ay`,
    });
  }

  const isAtPeace = !wars.some((w) => w.attackers.includes(playerNationId) || w.defenders.includes(playerNationId));
  const readyFormables = listFormableCivilizationsFor(playerNationId, gameMode).filter(
    (civ) =>
      canQuickPassFormableCheck({ civ, nation: playerNation, territories, ownedProvinceCount: playerEconomy.territoryCount, isAtPeace }) &&
      evaluateCivilizationFormation({ civ, nation: playerNation, nations, territories, wars, gameMode }).ok
  );
  if (readyFormables.length > 0) {
    const topFormable = readyFormables[0];
    items.push({
      id: `formable-ready:${topFormable.id}`,
      category: 'STATE',
      kind: 'FORMABLE_READY',
      title: `Şekillendirilebilir Medeniyet Hazır`,
      subtitle: `${topFormable.name} kurulabilir${readyFormables.length > 1 ? ` (+${readyFormables.length - 1} diğer)` : ''}.`,
      meta: 'İlan Edilebilir',
    });
  }

  // ── 4. OPPORTUNITIES, INVESTMENTS & UPGRADES ────────────────────────────────
  const treasury = Math.floor(playerNation.treasury ?? 0);
  const legacyPoints = getNationLegacyPoints(playerNation);

  const permanentCandidates = [
    { label: 'Vergi Altyapısı', ...computeNationalTaxInfrastructureCost(playerNation) },
    { label: 'Araştırma Akademisi', ...computeResearchAcademyInvestmentCost(playerNation) },
    { label: 'Askeri Akademi', ...computeMilitaryAcademyInvestmentCost(playerNation) },
    { label: 'Lojistik Ağı', ...computeLogisticsInvestmentCost(playerNation) },
    { label: 'Başkent Sarayı', ...computeCapitalInvestmentCost(playerNation) },
    { label: 'Adalet Sarayı', ...computeJusticePalaceInvestmentCost(playerNation) },
    { label: 'Şantiye Teşkilatı', ...computeConstructionOfficeInvestmentCost(playerNation) },
  ].filter(
    (c) =>
      c.currentTier < c.maxTier &&
      treasury >= c.goldCost &&
      legacyPoints >= c.legacyCost
  );

  if (permanentCandidates.length > 0) {
    permanentCandidates.sort((a, b) => a.goldCost - b.goldCost);
    const cheapest = permanentCandidates[0];
    items.push({
      id: `permanent-investments:${permanentCandidates.length}`,
      category: 'OPPORTUNITIES',
      kind: 'PERMANENT_INVESTMENT',
      title: `Kalıcı Devlet Yatırımı Müsait (${permanentCandidates.length})`,
      subtitle: `${cheapest.label} (Sv.${cheapest.currentTier + 1}) ve diğer kalıcı kurumlar yükseltilebilir.`,
      meta: `${cheapest.goldCost.toLocaleString('tr-TR')} Altın · ${cheapest.legacyCost} Miras`,
    });
  }

  const unlockedMilTier = getNationUnlockedMilTier(playerNation);
  const currentMilTier = getNationModernizedTier(playerNation);
  if (unlockedMilTier > currentMilTier) {
    const armyModCost = calculateArmyModernizationCost(
      playerNation,
      playerEconomy.totalGarrison
    );
    if (treasury >= armyModCost) {
      items.push({
        id: `army-modernization:${unlockedMilTier}`,
        category: 'OPPORTUNITIES',
        kind: 'ARMY_MODERNIZATION',
        title: `Kara Ordusu Modernizasyonu Hazır`,
        subtitle: `Ordularınızı yeni askeri nesle (Kademe ${unlockedMilTier}) terfi ettirebilirsiniz.`,
        meta: `${armyModCost.toLocaleString('tr-TR')} Altın`,
      });
    }
  }

  const navyMod = calculateNavyModernizationCost(playerNation, navalFleets, gameMode);
  if (navyMod.canUpgrade && treasury >= navyMod.goldCost) {
    items.push({
      id: `navy-modernization:${navyMod.targetTier}`,
      category: 'OPPORTUNITIES',
      kind: 'NAVY_MODERNIZATION',
      title: `Donanma Modernizasyonu Hazır`,
      subtitle: `Filolarınızı yeni denizcilik kademesine yükseltebilirsiniz.`,
      meta: `${navyMod.goldCost.toLocaleString('tr-TR')} Altın`,
    });
  }

  const enactedReforms = new Set(playerNation.enactedReforms ?? []);
  const availableReforms = getReformsForMode(gameMode).filter(
    (r) =>
      !enactedReforms.has(r.id) &&
      treasury >= r.costGold &&
      (playerNation.researchPoints ?? 0) >= r.costResearch
  );
  if (availableReforms.length > 0) {
    availableReforms.sort((a, b) => a.costGold - b.costGold);
    const cheapestReform = availableReforms[0];
    items.push({
      id: `reform-available:${availableReforms.length}`,
      category: 'OPPORTUNITIES',
      kind: 'REFORM_AVAILABLE',
      title: `Devlet Reformu Uygulanabilir (${availableReforms.length})`,
      subtitle: `${cheapestReform.name} yürürlüğe alınabilir.`,
      meta: `${cheapestReform.costGold.toLocaleString('tr-TR')} Altın`,
    });
  }

  // Surplus treasury reminder for city buildings & province development
  let activePlayerBuilds = 0;
  for (const t of Object.values(territories)) {
    if (
      t.ownerId === playerNationId &&
      t.constructionQueue &&
      t.constructionQueue.length > 0
    ) {
      activePlayerBuilds++;
    }
  }
  const surplusThreshold = Math.max(
    1200,
    Math.round(Math.max(0, playerEconomy.netDailyGold) * 20)
  );
  if (treasury >= surplusThreshold && activePlayerBuilds === 0) {
    items.push({
      id: 'treasury-development', category: 'OPPORTUNITIES', kind: 'TREASURY_DEVELOPMENT',
      title: 'Hazine Fazlası · İnşaat & Geliştirme',
      subtitle: 'Hazinede biriken altınla şehir binaları inşa edebilir veya insan gücü yatırımı yapabilirsiniz.',
      meta: `${treasury.toLocaleString('tr-TR')} Altın`,
    });
  }

  for (const event of newsEvents) {
    const bc = event.buildingCompletion;
    if (!bc || bc.nationId !== playerNationId || event.tick > tick || tick - event.tick > 15) continue;
    const dismissKey = `BUILDING:${event.id}`;
    if (dismissedIncidents[dismissKey] !== undefined) continue;
    const terr = territories[bc.territoryId];
    if (terr && terr.ownerId === playerNationId && (terr.constructionQueue?.length ?? 0) > 0) continue;
    items.push({
      id: `building:${dismissKey}`, category: 'OPPORTUNITIES', kind: 'BUILDING_COMPLETED',
      title: `${terr ? cleanNationName(terr.name) : bc.territoryId} · ${bc.facilityLabel} Tamamlandı`,
      subtitle: `${event.dateStr ? `${event.dateStr} tarihinde ` : ''}Seviye ${bc.level} inşaatı hizmete girdi.`,
      meta: `Sv.${bc.level}`, territoryId: bc.territoryId, territoryCoords: terr?.centroid, incidentTick: event.tick,
    });
  }

  const urgentCount = items.filter((i) => i.urgent).length;
  const notificationCount = items.filter((i) => i.category !== 'OPPORTUNITIES').length;
  return {
    items,
    totalCount: items.length,
    notificationCount,
    urgentCount,
    hasUrgent: urgentCount > 0,
  };
}

interface ImperialParchmentHubProps {
  open: boolean;
  summary: ParchmentAlertSummary;
  territoryCount: number;
  nations: Record<string, Nation>;
  onClose: () => void;
  onFocusTerritory: (territoryId: string, coords?: [number, number]) => void;
  onOpenConstructionForProvince: (
    territoryId: string,
    building: BuildingType,
    coords?: [number, number]
  ) => void;
  onDismissNavalBlockade: () => void;
  onDismissSupplyOverflow: () => void;
  onDismissEnemyWarJustification: () => void;
  onInspectNation: (nationId: string) => void;
  onOpenWarForIncident: (nationId: string) => void;
  onDismissIncident: (key: string, tick: number) => void;
  onRespondOffer: (accept: boolean, offerId: string) => void;
  onOpenCasusBelliChoice: (justificationId: string) => void;
  onCancelWarJustification: (justificationId: string) => void;
  onOpenAssimilationScreen: () => void;
  onBatchAssimilateNow: () => void;
  onOpenCouncilAdvisors: () => void;
  onOpenLegacyModal: () => void;
  onOpenAdvantages: () => void;
  onOpenTechTree: () => void;
  onOpenFormables: () => void;
  onOpenPlayerInvestments: () => void;
  onOpenManpowerModal: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

const CATEGORY_ORDER: Array<{
  key: ParchmentAlertCategory;
  label: string;
  accentClass: string;
}> = [
  { key: 'URGENT', label: 'Acil Durumlar', accentClass: 'text-rose-300' },
  { key: 'DIPLOMACY', label: 'Diplomasi & Savaş', accentClass: 'text-[#f3d48c]' },
  { key: 'STATE', label: 'Divan, Miras & Medeniyet', accentClass: 'text-[#e0b86e]' },
  {
    key: 'OPPORTUNITIES',
    label: 'Yatırımlar & Geliştirmeler',
    accentClass: 'text-emerald-300',
  },
];

function renderItemIcon(kind: ParchmentAlertKind) {
  switch (kind) {
    case 'SUPPLY_LINE_THREAT':
    case 'NATIONAL_SUPPLY_OVERAGE':
    case 'SUPPLY_OVERFLOW':
    case 'ENEMY_WAR_JUSTIFICATION':
      return <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" />;
    case 'NAVAL_BLOCKADE':
      return <Anchor className="w-4 h-4 text-rose-300 shrink-0" />;
    case 'DIPLOMATIC_INCIDENT':
      return <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />;
    case 'DIPLOMATIC_OFFER':
      return <Handshake className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'PLAYER_WAR_JUSTIFICATION':
      return <Swords className="w-4 h-4 text-amber-300 shrink-0" />;
    case 'POST_PEACE_ASSIMILATION':
      return <Landmark className="w-4 h-4 text-[#e0b86e] shrink-0" />;
    case 'MISSING_ADVISORS':
      return <UserPlus className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'LEGACY_READY':
      return <Crown className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'TECH_ADVANTAGE_READY':
      return <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />;
    case 'IDLE_RESEARCH':
      return <FlaskConical className="w-4 h-4 text-sky-300 shrink-0" />;
    case 'FORMABLE_READY':
      return <Shield className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'PERMANENT_INVESTMENT':
      return <Building2 className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'ARMY_MODERNIZATION':
      return <Swords className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'NAVY_MODERNIZATION':
      return <Anchor className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'REFORM_AVAILABLE':
      return <ScrollText className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'TREASURY_DEVELOPMENT':
      return <Coins className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'BUILDING_COMPLETED':
      return <Hammer className="w-4 h-4 text-emerald-300 shrink-0" />;
  }
}

export const ImperialParchmentHub: React.FC<ImperialParchmentHubProps> = ({
  open,
  summary,
  territoryCount,
  nations,
  onClose,
  onFocusTerritory,
  onOpenConstructionForProvince,
  onDismissNavalBlockade,
  onDismissSupplyOverflow,
  onDismissEnemyWarJustification,
  onInspectNation,
  onOpenWarForIncident,
  onDismissIncident,
  onRespondOffer,
  onOpenCasusBelliChoice,
  onCancelWarJustification,
  onOpenAssimilationScreen,
  onBatchAssimilateNow,
  onOpenCouncilAdvisors,
  onOpenLegacyModal,
  onOpenAdvantages,
  onOpenTechTree,
  onOpenFormables,
  onOpenPlayerInvestments,
  onOpenManpowerModal,
  onSetActiveTab,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (
        target.closest('[data-testid="hud-parchment-btn"]') ||
        target.closest('[data-testid="hud-parchment-landscape-btn"]')
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, onClose]);

  const grouped = useMemo(() => {
    const map: Record<ParchmentAlertCategory, ParchmentAlertItem[]> = {
      URGENT: [],
      DIPLOMACY: [],
      STATE: [],
      OPPORTUNITIES: [],
    };
    for (const item of summary.items) {
      map[item.category].push(item);
    }
    return map;
  }, [summary.items]);

  if (!open) return null;

  return (
    <aside
      ref={panelRef}
      role="dialog"
      aria-label="Devlet Parşömeni — Görevler ve Bildirimler"
      data-testid="imperial-parchment-hub"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      className="fixed top-[calc(env(safe-area-inset-top,0px)+6.35rem)] sm:top-[58px] left-2 sm:left-3 z-[64] w-[min(calc(100vw-1rem),400px)] max-h-[calc(100dvh-10.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[min(74dvh,560px)] [@media(max-height:540px)_and_(orientation:landscape)]:top-[calc(env(safe-area-inset-top,0px)+3.05rem)] [@media(max-height:540px)_and_(orientation:landscape)]:left-[4.55rem] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-3.75rem-env(safe-area-inset-bottom,0px))] flex flex-col rounded-xl border border-[#caa15a]/75 bg-gradient-to-b from-[#211910]/98 via-[#17120c]/98 to-[#110d09]/98 shadow-[0_22px_54px_rgba(0,0,0,0.88)] text-[#f3ead7] pointer-events-auto overflow-hidden"
    >
      {/* Antique brass & vellum scroll header */}
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#2c2115] via-[#241b11] to-[#1a140d] border-b border-[#caa15a]/45 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <AoH3PaintedEmblem id="notif_scroll" size="sm" />
          <div className="min-w-0">
            <h2 className="font-display text-xs sm:text-[13px] font-bold tracking-[0.06em] uppercase text-[#f6e3b6] truncate">
              Devlet Parşömeni
            </h2>
            <p className="text-[10.5px] text-[#b9a98e] font-mono-num truncate">
              {territoryCount} Eyalet · {summary.totalCount} Bekleyen Madde
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="close-parchment-hub-btn"
          aria-label="Devlet Parşömenini kapat"
          onClick={() => {
            sound.playClick();
            onClose();
          }}
          className="w-7 h-7 rounded-lg bg-black/35 hover:bg-[#33271a] border border-[#caa15a]/35 text-[#cbbba2] hover:text-[#faf2e2] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable categorized items */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] px-3 py-2.5 space-y-3 custom-scrollbar">
        {summary.totalCount === 0 ? (
          <div
            data-testid="parchment-empty-state"
            className="py-8 px-4 text-center space-y-2"
          >
            <AoH3PaintedEmblem id="notif_scroll" size="lg" className="mx-auto" />
            <div className="text-xs font-bold text-[#e5d8bf]">
              Devlet İşleri Yolunda
            </div>
            <p className="text-[11px] text-[#a7977e] leading-relaxed">
              Bekleyen uyarı, diplomatik teklif veya acil görev bulunmuyor.
            </p>
          </div>
        ) : (
          CATEGORY_ORDER.map(({ key, label, accentClass }) => {
            const list = grouped[key];
            if (list.length === 0) return null;
            return (
              <section key={key} className="space-y-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span
                    className={`text-[10px] font-display font-bold uppercase tracking-[0.12em] ${accentClass}`}
                  >
                    {label}
                  </span>
                  <span className="text-[10px] font-mono-num text-[#9f8f75]">
                    {list.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {list.map((item) => {
                    const flagNation = item.flagNationId
                      ? nations[item.flagNationId]
                      : undefined;
                    return (
                      <div
                        key={item.id}
                        data-testid={`parchment-item-${item.kind}`}
                        className={`rounded-lg border px-2.5 py-2 transition-colors ${
                          item.category === 'URGENT'
                            ? 'bg-[#251213]/85 border-rose-500/45'
                            : 'bg-[#1b150f]/90 border-[#caa15a]/28 hover:border-[#caa15a]/50'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <div className="mt-0.5 shrink-0">
                            {flagNation ? (
                              <NationFlagCanvasBadge
                                nationId={flagNation.id}
                                flagCode={flagNation.flagCode}
                                color={flagNation.color}
                                width={26}
                                height={18}
                              />
                            ) : (
                              renderItemIcon(item.kind)
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[11.5px] font-bold text-[#f6ecd7] leading-snug">
                                {item.title}
                              </span>
                              {item.meta && (
                                <span className="text-[10px] font-mono-num font-semibold text-[#d9ba7b] shrink-0">
                                  {item.meta}
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-[#c7b89e] leading-snug mt-0.5">
                              {item.subtitle}
                            </p>

                            {/* Action row */}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {item.kind === 'SUPPLY_LINE_THREAT' &&
                                item.territoryId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onFocusTerritory(
                                        item.territoryId!,
                                        item.territoryCoords
                                      );
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-rose-700/80 hover:bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer"
                                  >
                                    Bölgeye Odaklan
                                  </button>
                                )}

                              {item.kind === 'NATIONAL_SUPPLY_OVERAGE' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onOpenPlayerInvestments();
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#b6892d] hover:bg-[#caa143] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Hammer className="w-3 h-3" />
                                    <span>Lojistik Yatırımı</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onSetActiveTab('MILITARY');
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/40 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Ordu &amp; İkmal
                                  </button>
                                </>
                              )}

                              {item.kind === 'NAVAL_BLOCKADE' && (
                                <>
                                  {item.territoryId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onFocusTerritory(item.territoryId!);
                                        onClose();
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer"
                                    >
                                      Limana Bak
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onDismissNavalBlockade();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#d7c8ae] text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Okundu
                                  </button>
                                </>
                              )}

                              {item.kind === 'SUPPLY_OVERFLOW' &&
                                item.territoryId && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onOpenConstructionForProvince(
                                          item.territoryId!,
                                          item.suggestedBuilding || 'supplyDepot',
                                          item.territoryCoords
                                        );
                                        onClose();
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-[#b6892d] hover:bg-[#caa143] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <Hammer className="w-3 h-3" />
                                      <span>İkmal İnşa Et</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onFocusTerritory(
                                          item.territoryId!,
                                          item.territoryCoords
                                        );
                                        onClose();
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/40 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer"
                                    >
                                      Odaklan
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onDismissSupplyOverflow();
                                      }}
                                      className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#cbbca3] text-[10.5px] cursor-pointer"
                                    >
                                      Kapat
                                    </button>
                                  </>
                                )}

                              {item.kind === 'ENEMY_WAR_JUSTIFICATION' &&
                                item.nationId && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onInspectNation(item.nationId!);
                                        onDismissEnemyWarJustification();
                                        onClose();
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-rose-700/85 hover:bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer"
                                    >
                                      Diplomasiye Bak
                                    </button>
                                    {item.id.startsWith('enemy-just-alert:') && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          sound.playClick();
                                          onDismissEnemyWarJustification();
                                        }}
                                        className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#d7c8ae] text-[10.5px] cursor-pointer"
                                      >
                                        Anlaşıldı
                                      </button>
                                    )}
                                  </>
                                )}

                              {item.kind === 'DIPLOMATIC_INCIDENT' && item.nationId && (
                                <>
                                  <button type="button" data-testid={`parchment-incident-diplomacy-${item.nationId}`}
                                    onClick={() => { sound.playClick(); onInspectNation(item.nationId!); onClose(); }}
                                    className="min-h-9 px-2.5 py-1 rounded-md bg-[#3a2b19] hover:bg-[#513b20] text-[#f5e3bf] text-[11px] font-bold cursor-pointer">
                                    Diplomasiyi Aç
                                  </button>
                                  <button type="button" data-testid={`parchment-incident-war-${item.nationId}`}
                                    onClick={() => { sound.playClick(); onOpenWarForIncident(item.nationId!); onClose(); }}
                                    className="min-h-9 px-2.5 py-1 rounded-md bg-rose-700/85 hover:bg-rose-600 text-white text-[11px] font-bold cursor-pointer">
                                    Savaş İlanını İncele
                                  </button>
                                  <button type="button" data-testid={`parchment-incident-dismiss-${item.nationId}`}
                                    onClick={() => { sound.playClick(); onDismissIncident(item.id.slice('incident:'.length), item.incidentTick!); }}
                                    className="min-h-9 px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#e5d8c2] text-[11px] cursor-pointer">
                                    Görmezden Gel
                                  </button>
                                </>
                              )}

                              {item.kind === 'DIPLOMATIC_OFFER' && item.offer && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`parchment-offer-accept-${item.offer.id}`}
                                    onClick={() => {
                                      sound.playClick();
                                      onRespondOffer(true, item.offer!.id);
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Kabul Et</span>
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`parchment-offer-decline-${item.offer.id}`}
                                    onClick={() => {
                                      sound.playClick();
                                      onRespondOffer(false, item.offer!.id);
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#2a1d19] hover:bg-rose-950/90 border border-rose-500/35 text-rose-200 text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Reddet
                                  </button>
                                  {item.nationId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onInspectNation(item.nationId!);
                                        onClose();
                                      }}
                                      className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#e6d8be] text-[10.5px] cursor-pointer"
                                    >
                                      Ülke
                                    </button>
                                  )}
                                </>
                              )}

                              {item.kind === 'PLAYER_WAR_JUSTIFICATION' &&
                                item.justification && (
                                  <>
                                    {item.justification.status === 'READY' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          sound.playClick();
                                          onOpenCasusBelliChoice(
                                            item.justification!.id
                                          );
                                          onClose();
                                        }}
                                        className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                      >
                                        Sebep Seç & İlan Et
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onCancelWarJustification(
                                          item.justification!.id
                                        );
                                      }}
                                      className="px-2 py-1 rounded-md bg-white/8 hover:bg-rose-950/70 text-[#cbbca3] hover:text-rose-200 text-[10.5px] cursor-pointer"
                                    >
                                      İptal
                                    </button>
                                  </>
                                )}

                              {item.kind === 'POST_PEACE_ASSIMILATION' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onBatchAssimilateNow();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                  >
                                    Toplu Asimile Et
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onOpenAssimilationScreen();
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/40 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Yönet
                                  </button>
                                </>
                              )}

                              {item.kind === 'MISSING_ADVISORS' && (
                                <button
                                  type="button"
                                  data-testid="parchment-open-advisors-btn"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenCouncilAdvisors();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                >
                                  Danışman Ata
                                </button>
                              )}

                              {item.kind === 'LEGACY_READY' && (
                                <button
                                  type="button"
                                  data-testid="parchment-open-legacy-btn"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenLegacyModal();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                >
                                  Mirasları Aç
                                </button>
                              )}

                              {item.kind === 'TECH_ADVANTAGE_READY' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenAdvantages();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#24374a] hover:bg-[#2d465e] border border-sky-400/50 text-sky-100 text-[10.5px] font-bold cursor-pointer"
                                >
                                  Avantaj Seç
                                </button>
                              )}

                              {item.kind === 'IDLE_RESEARCH' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenTechTree();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#24374a] hover:bg-[#2d465e] border border-sky-400/50 text-sky-100 text-[10.5px] font-bold cursor-pointer"
                                >
                                  Teknoloji Ağacı
                                </button>
                              )}

                              {item.kind === 'FORMABLE_READY' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenFormables();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                >
                                  Medeniyet Şekillendir
                                </button>
                              )}

                              {item.kind === 'PERMANENT_INVESTMENT' && (
                                <button
                                  type="button"
                                  data-testid="parchment-open-investments-btn"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenPlayerInvestments();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-emerald-700/85 hover:bg-emerald-600 text-white text-[10.5px] font-bold cursor-pointer"
                                >
                                  Yatırımları Aç
                                </button>
                              )}

                              {(item.kind === 'ARMY_MODERNIZATION' ||
                                item.kind === 'NAVY_MODERNIZATION') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onSetActiveTab('MILITARY');
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-emerald-700/85 hover:bg-emerald-600 text-white text-[10.5px] font-bold cursor-pointer"
                                >
                                  Ordu & Donanma
                                </button>
                              )}

                              {item.kind === 'REFORM_AVAILABLE' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onSetActiveTab('GOVERNMENT');
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-emerald-700/85 hover:bg-emerald-600 text-white text-[10.5px] font-bold cursor-pointer"
                                >
                                  Reformlara Bak
                                </button>
                              )}

                              {item.kind === 'BUILDING_COMPLETED' && item.territoryId && (
                                <>
                                  <button type="button" data-testid={`parchment-building-focus-${item.territoryId}`}
                                    onClick={() => { sound.playClick(); onFocusTerritory(item.territoryId!, item.territoryCoords); if (item.incidentTick !== undefined) onDismissIncident(item.id.slice('building:'.length), item.incidentTick); onClose(); }}
                                    className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer">
                                    Şehre Odaklan
                                  </button>
                                  <button type="button" data-testid={`parchment-building-dismiss-${item.territoryId}`}
                                    onClick={() => { sound.playClick(); if (item.incidentTick !== undefined) onDismissIncident(item.id.slice('building:'.length), item.incidentTick); }}
                                    className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#d7c8ae] text-[10.5px] font-semibold cursor-pointer">
                                    Okundu
                                  </button>
                                </>
                              )}

                              {item.kind === 'TREASURY_DEVELOPMENT' && (
                                <>
                                  <button type="button" onClick={() => { sound.playClick(); onSetActiveTab('CONSTRUCTION'); onClose(); }}
                                    className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer inline-flex items-center gap-1">
                                    <Hammer className="w-3 h-3" /><span>İnşaat</span>
                                  </button>
                                  <button type="button" onClick={() => { sound.playClick(); onOpenManpowerModal(); onClose(); }}
                                    className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer inline-flex items-center gap-1">
                                    <Users className="w-3 h-3" /><span>İnsan Gücü</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>
    </aside>
  );
};
