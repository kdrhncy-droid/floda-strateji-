import {
  isWorldNewsToastRelevant,
  type NotificationRelevanceContext,
} from '../../utils/notificationFilter';
import {
  ActiveWar,
  BuildingType,
  DiplomaticRelation,
  EnemyWarJustificationAlert,
  GameModeId,
  IncomingDiplomaticOffer,
  Nation,
  NavalBlockadeDisasterAlert,
  NavalFleet,
  PostPeaceAssimilationPrompt,
  SupplyOverflowAlert,
  Territory,
  WarJustification,
  WorldNewsEvent,
} from '../../types/game';
import {
  CIVILIZATION_LEGACY_MAX_TIER,
  computeCapitalInvestmentCost,
  computeConstructionOfficeInvestmentCost,
  computeJusticePalaceInvestmentCost,
  computeLogisticsInvestmentCost,
  computeMilitaryAcademyInvestmentCost,
  computeNationalTaxInfrastructureCost,
  computeResearchAcademyInvestmentCost,
  getAffordableCivilizationLegacies,
  getNationLegacyPoints,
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
  calculateArmyModernizationCost,
  getNationModernizedTier,
  getNationUnlockedMilTier,
  getReformsForMode,
} from '../../data/tech/armyTiersAndReforms';
import { cleanNationName } from '../../utils/formatters';
import {
  isDiplomaticIncidentStillActive,
  isEnemyWarJustificationStillActive,
  isNavalBlockadeAlertStillActive,
  isSupplyOverflowAlertStillActive,
  lookupPairRelation,
} from './parchmentAlertResolution';

type SupplyLineThreat = NonNullable<
  ReturnType<typeof detectThreatenedPlayerSupplyChokepoint>
>;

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
  | 'BUILDING_COMPLETED'
  | 'WORLD_NEWS';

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
  lastSeenNewsId?: string | null;
  notificationContext?: NotificationRelevanceContext;
  dismissedIncidents?: Record<string, number>;
}

export interface ParchmentAlertSummary {
  items: ParchmentAlertItem[];
  incidentAlerts?: ParchmentAlertItem[];
  totalCount: number;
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
    lastSeenNewsId,
    notificationContext,
    dismissedIncidents = {},
    relations,
  } = input;

  if (!playerNation) {
    return { items: [], incidentAlerts: [], totalCount: 0, notificationCount: 0, urgentCount: 0, hasUrgent: false };
  }

  const items: ParchmentAlertItem[] = [];
  const incidentAlerts: ParchmentAlertItem[] = [];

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
    const remainingDays = Math.max(1, activeEnemyWarJustificationAlert.readyTick - tick);
    items.push({
      id: `enemy-just-alert:${activeEnemyWarJustificationAlert.attackerNationId}`,
      category: 'URGENT', kind: 'ENEMY_WAR_JUSTIFICATION', urgent: true,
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
      id: `enemy-just:${just.id}`, category: 'URGENT', kind: 'ENEMY_WAR_JUSTIFICATION', urgent: true,
      title: `${cleanNationName(attacker.name)} Savaş Hazırlığında`,
      subtitle: 'Devletimize karşı savaş sebebi araştırması sürüyor.',
      meta: `~${remainingDays} gün`, flagNationId: attacker.id, nationId: attacker.id, incidentTick: just.startedTick,
    });
  }

  const validOffers = incomingOffers.filter(
    (o) => Boolean(nations[o.fromNationId]) && !nations[o.fromNationId].isEliminated && o.expiresTick > tick && (o.createdTick === undefined || tick - o.createdTick <= 23)
  );
  for (const offer of validOffers) {
    const sender = nations[offer.fromNationId];
    if (!sender) continue;
    const remainingDays = Math.max(1, offer.expiresTick - tick);
    const isCallToArms = offer.kind === 'CALL_TO_ARMS_DEFENSIVE' || offer.kind === 'CALL_TO_ARMS_OFFENSIVE';
    const goldSuffix = (offer.kind === 'TRIBUTE_GIFT' || offer.kind === 'MILITARY_ACCESS') && offer.goldGift
      ? ` (+${offer.goldGift.toLocaleString('tr-TR')} Altın)` : '';
    items.push({
      id: `offer:${offer.id}`, category: 'DIPLOMACY', kind: 'DIPLOMATIC_OFFER', urgent: isCallToArms,
      title: `${cleanNationName(sender.name)} · ${OFFER_KIND_LABEL[offer.kind]}`,
      subtitle: `${offer.message}${goldSuffix}`, meta: `${remainingDays} gün`,
      flagNationId: sender.id, nationId: sender.id, offer,
    });
  }

  const seenIncidentActors = new Set<string>();
  for (const event of newsEvents) {
    const incident = event.diplomaticIncident;
    if (!incident || incident.targetId !== playerNationId || incident.actorId === playerNationId) continue;
    const actor = nations[incident.actorId];
    if (!actor || actor.isEliminated || event.tick > tick || tick - event.tick > 18) continue;
    // Max 1 active country flag notification per actor nation (keeping newest event)
    if (seenIncidentActors.has(actor.id)) continue;
    seenIncidentActors.add(actor.id);
    const key = `${incident.kind}:${actor.id}`;
    const dismissedAt = dismissedIncidents[key] ?? dismissedIncidents[`actor:${actor.id}`];
    if (dismissedAt !== undefined && event.tick <= dismissedAt + 60) continue;
    if (!isDiplomaticIncidentStillActive(actor.id, playerNationId, relations, wars)) continue;
    const rel = lookupPairRelation(relations, playerNationId, actor.id);
    const lockUntil = rel?.improveLockedUntilTick ?? 0;
    const lockedByActor = !rel?.improveLockedByNationId || rel.improveLockedByNationId === actor.id;
    const lockRemDays = lockedByActor && lockUntil > tick ? Math.max(1, lockUntil - tick) : 0;
    const dmgRemDays = rel?.aiDamageRelationsUntilTick && rel.aiDamageRelationsUntilTick > tick
      ? Math.max(1, rel.aiDamageRelationsUntilTick - tick) : 0;
    const deltaText = typeof incident.relationDelta === 'number'
      ? `Son olay: ${incident.relationDelta > 0 ? '+' : ''}${incident.relationDelta} ilişki. ` : '';
    const detailText = incident.kind === 'INSULT'
      ? (lockRemDays > 0
        ? `Bu devlet diplomatik bir hakaret notası gönderdi. Normal elçi ${lockRemDays} gün kapalı; diplomasi ekranından hediye gönderebilir veya karşılık verebilirsiniz.`
        : 'Bu devlet diplomatik bir hakaret notası gönderdi. İlişkileri onarmak veya karşılık vermek için diplomasi ekranını açabilirsiniz.')
      : (dmgRemDays > 0
        ? `Bu devlet ${dmgRemDays} gün boyunca ilişkileri düşürmeye devam edecek. Karşı elçi göndererek (+İlişki) dengeleyebilir veya görmezden gelebilirsiniz.`
        : 'Devletimizle diplomatik ilişkilerini düşürmeye başladı. İlişkileri geliştirmek için diplomasi ekranını açabilir veya görmezden gelebilirsiniz.');
    incidentAlerts.push({
      id: `incident:${key}`, category: 'DIPLOMACY', kind: 'DIPLOMATIC_INCIDENT',
      title: incident.kind === 'INSULT' ? `${cleanNationName(actor.name)} Hakaret Etti` : `${cleanNationName(actor.name)} sizinle ilişkilerini düşürmeye başladı`,
      subtitle: deltaText + detailText,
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
      title: 'Mevcut Medeniyet Mirası',
      subtitle: `${topLegacy.name} (Kademe ${topLegacy.nextTier}/${CIVILIZATION_LEGACY_MAX_TIER})${affordableLegacies.length > 1 ? ` · +${affordableLegacies.length - 1} hazır miras` : ''}`,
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

  if (lastSeenNewsId !== undefined) {
    const seenIdx = lastSeenNewsId
      ? newsEvents.findIndex((ev) => ev.id === lastSeenNewsId)
      : -1;
    const unreadSlice = seenIdx === -1 ? newsEvents : newsEvents.slice(0, seenIdx);
    for (const event of unreadSlice) {
      if (event.buildingCompletion || event.diplomaticIncident) continue;
      if (event.id.startsWith('tech-adv-')) continue;
      const relevant =
        event.tick === 0 ||
        event.id.startsWith('init_') ||
        !notificationContext ||
        isWorldNewsToastRelevant(event, notificationContext);
      if (!relevant) continue;
      const isDiplomaticType =
        event.type === 'WAR' || event.type === 'PEACE' || event.type === 'COALITION';
      items.push({
        id: `world-news:${event.id}`,
        category: isDiplomaticType ? 'DIPLOMACY' : 'STATE',
        kind: 'WORLD_NEWS',
        title: event.title,
        subtitle: event.description,
        meta: event.dateStr || undefined,
        incidentTick: event.tick,
      });
    }
  }

  const urgentCount = items.filter((i) => i.urgent).length;
  const notificationCount = items.filter((i) => i.category !== 'OPPORTUNITIES').length;
  return {
    items,
    incidentAlerts,
    totalCount: items.length,
    notificationCount,
    urgentCount,
    hasUrgent: urgentCount > 0,
  };
}
