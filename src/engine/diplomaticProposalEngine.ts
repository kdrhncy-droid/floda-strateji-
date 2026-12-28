import {
  ActiveWar,
  DiplomaticActionType,
  DiplomaticRelation,
  GameModeId,
  Nation,
  ReligionId,
  Territory,
} from '../types/game';
import { RELIGIONS } from '../data/religionAndCultureData';
import { computeCivilizationLegacyModifiers } from './civilizationLegacyEngine';
import { computeTechAdvantageModifiers } from './researchAndAdvantagesEngine';
import {
  ALLIANCE_DURATION_TICKS,
  BROKEN_ALLIANCE_TRUCE_TICKS,
  BROKEN_NAP_TRUCE_TICKS,
  MILITARY_ACCESS_DURATION_TICKS,
  computeDiplomaticProximity,
  computeIdeologyDiplomaticModifier,
  computeNationDiplomaticQuotas,
  countActiveDiplomaticPacts,
  formatRemainingDurationShort,
} from './diplomaticRealismEngine';
import { getOrCreateRelation, isAtWar } from './core/diplomacyHelpers';
import { DIPLOMACY_POINT_COSTS } from './actions/diplomacyActionHelpers';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from './seasonSupplyAndAiProfile';
import { cleanNationName } from '../utils/formatters';

export type DiplomaticProposalActionKind =
  | 'TRADE'
  | 'NON_AGGRESSION'
  | 'DEFENSIVE_PACT'
  | 'OFFENSIVE_PACT'
  | 'RENEW_ALLIANCE'
  | 'MILITARY_ACCESS'
  | 'OFFER_MILITARY_ACCESS'
  | 'ULTIMATUM_MILITARY_ACCESS'
  | 'ULTIMATUM_VASSAL'
  | 'ANNEX_VASSAL';

export type DiplomaticFactorCategory =
  | 'BASE'
  | 'RELATIONS'
  | 'QUOTA'
  | 'DISTANCE'
  | 'AE'
  | 'RELIGION'
  | 'IDEOLOGY'
  | 'WAR'
  | 'ALLIANCE_WEB'
  | 'ARMY'
  | 'BONUS';

export interface DiplomaticAcceptanceFactor {
  id: string;
  label: string;
  detail?: string;
  delta: number;
  category: DiplomaticFactorCategory;
}

export interface DiplomaticHardBlocker {
  id: string;
  label: string;
  detail: string;
}

export interface DiplomaticProposalEvaluation {
  action: DiplomaticProposalActionKind;
  isCancellation: boolean;
  title: string;
  subtitle: string;
  durationLabel?: string;
  dpCost: number;
  goldCost: number;
  hasEnoughDp: boolean;
  hasEnoughGold: boolean;
  /** 0..100 acceptance bar percentage. >= 50 accepts, < 50 rejects, 0 when any hard blocker exists. */
  acceptancePct: number;
  /** Margin relative to 50% threshold (netScore >= 0 <=> acceptancePct >= 50). */
  netScore: number;
  /** True when no hard blockers exist and acceptancePct >= 50. */
  willAccept: boolean;
  hardBlockers: DiplomaticHardBlocker[];
  factors: DiplomaticAcceptanceFactor[];
  benefits: string[];
  cancellationConsequences?: string[];
  summaryReason: string;
}

const PROPOSAL_ACTION_SET = new Set<string>([
  'TRADE',
  'NON_AGGRESSION',
  'DEFENSIVE_PACT',
  'OFFENSIVE_PACT',
  'RENEW_ALLIANCE',
  'MILITARY_ACCESS',
  'OFFER_MILITARY_ACCESS',
  'ULTIMATUM_MILITARY_ACCESS',
  'ULTIMATUM_VASSAL',
  'ANNEX_VASSAL',
]);

export function isDiplomaticProposalAction(
  action: DiplomaticActionType
): action is DiplomaticProposalActionKind {
  return PROPOSAL_ACTION_SET.has(action);
}

function getReligionFamily(religion: ReligionId): string {
  if (religion === 'ISLAM_SUNNI' || religion === 'ISLAM_SHIA') return 'ISLAM';
  if (religion === 'CHRISTIAN_CATHOLIC' || religion === 'CHRISTIAN_ORTHODOX') {
    return 'CHRISTIAN';
  }
  return religion;
}

export function computeReligionDiplomaticModifier(
  actor: Nation,
  peer: Nation,
  gameMode: GameModeId,
  pactKind: DiplomaticProposalActionKind
): { delta: number; label: string; detail?: string } {
  if (!actor.stateReligion || !peer.stateReligion) {
    return { delta: 0, label: '' };
  }

  const actorRelName = RELIGIONS[actor.stateReligion]?.name || actor.stateReligion;
  const peerRelName = RELIGIONS[peer.stateReligion]?.name || peer.stateReligion;
  const isHistorical =
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683' ||
    gameMode === 'SICK_MAN_1876';
  const isTradeOrLight =
    pactKind === 'TRADE' ||
    pactKind === 'NON_AGGRESSION' ||
    pactKind === 'MILITARY_ACCESS' ||
    pactKind === 'OFFER_MILITARY_ACCESS';

  if (actor.stateReligion === peer.stateReligion) {
    const delta = isHistorical
      ? isTradeOrLight
        ? 6
        : 10
      : isTradeOrLight
      ? 3
      : 6;
    return {
      delta,
      label: 'Ortak Din & İnanç',
      detail: actorRelName,
    };
  }

  if (getReligionFamily(actor.stateReligion) === getReligionFamily(peer.stateReligion)) {
    const delta = isHistorical ? (isTradeOrLight ? -1 : -3) : 0;
    return {
      delta,
      label: delta !== 0 ? 'Farklı Mezhep' : '',
      detail: `${actorRelName} / ${peerRelName}`,
    };
  }

  const delta = isHistorical
    ? isTradeOrLight
      ? -4
      : -8
    : isTradeOrLight
    ? -2
    : -5;
  return {
    delta,
    label: 'Farklı Din Dünyası',
    detail: `${actorRelName} / ${peerRelName}`,
  };
}

export function computeAggressiveExpansionModifier(
  actorAe: number,
  pactKind: DiplomaticProposalActionKind,
  sharesCommonWarEnemy: boolean
): { delta: number; label: string; detail?: string } {
  const safeAe = Math.max(0, Math.round(actorAe || 0));
  if (safeAe < 10) {
    return { delta: 0, label: '' };
  }

  let rawPenalty = 0;
  if (
    pactKind === 'DEFENSIVE_PACT' ||
    pactKind === 'OFFENSIVE_PACT' ||
    pactKind === 'RENEW_ALLIANCE'
  ) {
    rawPenalty = Math.round((safeAe - 5) * 0.45);
  } else if (
    pactKind === 'TRADE' ||
    pactKind === 'NON_AGGRESSION' ||
    pactKind === 'MILITARY_ACCESS'
  ) {
    rawPenalty = Math.round((safeAe - 10) * 0.3);
  } else if (pactKind === 'OFFER_MILITARY_ACCESS') {
    rawPenalty = Math.round((safeAe - 15) * 0.2);
  } else if (pactKind === 'ANNEX_VASSAL') {
    rawPenalty = Math.round((safeAe - 20) * 0.2);
  }

  if (sharesCommonWarEnemy && rawPenalty > 0) {
    rawPenalty = Math.round(rawPenalty * 0.5);
  }

  if (rawPenalty <= 0) {
    return { delta: 0, label: '' };
  }

  return {
    delta: -rawPenalty,
    label: `Agresif Genişleme (AE %${safeAe})`,
    detail: sharesCommonWarEnemy
      ? 'Ortak düşman tehdidi nedeniyle yarıya indirildi'
      : 'Yüksek yayılma tehdidi güveni azaltıyor',
  };
}

function doNationsShareWarEnemy(
  actorId: string,
  peerId: string,
  wars: ActiveWar[]
): boolean {
  const actorEnemies = new Set<string>();
  const peerEnemies = new Set<string>();
  for (const w of wars) {
    if (w.attackers.includes(actorId)) {
      w.defenders.forEach((id) => actorEnemies.add(id));
    } else if (w.defenders.includes(actorId)) {
      w.attackers.forEach((id) => actorEnemies.add(id));
    }
    if (w.attackers.includes(peerId)) {
      w.defenders.forEach((id) => peerEnemies.add(id));
    } else if (w.defenders.includes(peerId)) {
      w.attackers.forEach((id) => peerEnemies.add(id));
    }
  }
  for (const eId of actorEnemies) {
    if (peerEnemies.has(eId)) return true;
  }
  return false;
}

function isNationInAnyWar(nationId: string, wars: ActiveWar[]): boolean {
  return wars.some(
    (w) =>
      w.attackerId === nationId ||
      w.defenderId === nationId ||
      w.attackers.includes(nationId) ||
      w.defenders.includes(nationId)
  );
}

function getActiveAllyNames(
  nationId: string,
  nations: Record<string, Nation>,
  relations: Record<string, DiplomaticRelation>
): string[] {
  const names: string[] = [];
  for (const other of Object.values(nations)) {
    if (!other || other.id === nationId || other.isEliminated) continue;
    if (
      other.vassalOf === nationId ||
      nations[nationId]?.vassalOf === other.id
    ) {
      continue;
    }
    const rel = getOrCreateRelation(relations, nationId, other.id);
    if (rel.isAllied || Boolean(rel.allianceType)) {
      names.push(cleanNationName(other.name));
    }
  }
  return names;
}

function computeArmyTotals(
  actorId: string,
  peerId: string,
  territories: Record<string, Territory>,
  totalActorArmyOverride = 0
): { actorArmy: number; peerArmy: number; hasMapData: boolean } {
  let actorArmy = 0;
  let peerArmy = 0;
  let actorProvs = 0;
  let peerProvs = 0;
  for (const t of Object.values(territories)) {
    if (!t) continue;
    if (t.ownerId === actorId) {
      actorProvs += 1;
      actorArmy += t.garrison || 0;
    } else if (t.ownerId === peerId) {
      peerProvs += 1;
      peerArmy += t.garrison || 0;
    }
    if (t.stationedArmies && t.stationedArmies.length > 0) {
      for (const st of t.stationedArmies) {
        if (st?.ownerId === actorId) actorArmy += st.troops || 0;
        else if (st?.ownerId === peerId) peerArmy += st.troops || 0;
      }
    }
  }
  return {
    actorArmy: Math.max(actorArmy, totalActorArmyOverride),
    peerArmy,
    hasMapData: actorProvs > 0 && peerProvs > 0,
  };
}

function computeAllianceNetworkPenalty(params: {
  actorId: string;
  peerId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): {
  alliedWithActiveEnemyName: string | null;
  hostileOverlapPenalty: number;
  hostileOverlapNames: string[];
} {
  const { actorId, peerId, nations, relations, wars } = params;
  let alliedWithActiveEnemyName: string | null = null;
  const hostileOverlapNames: string[] = [];

  for (const other of Object.values(nations)) {
    if (
      !other ||
      other.isEliminated ||
      other.id === actorId ||
      other.id === peerId
    ) {
      continue;
    }
    const relPeerOther = getOrCreateRelation(relations, peerId, other.id);
    const relActorOther = getOrCreateRelation(relations, actorId, other.id);
    const peerAlliedWithOther = Boolean(
      relPeerOther.isAllied || relPeerOther.allianceType
    );
    const actorAlliedWithOther = Boolean(
      relActorOther.isAllied || relActorOther.allianceType
    );

    if (peerAlliedWithOther) {
      if (isAtWar(wars, actorId, other.id)) {
        alliedWithActiveEnemyName = cleanNationName(other.name);
      } else if (relActorOther.score <= -40) {
        hostileOverlapNames.push(cleanNationName(other.name));
      }
    } else if (actorAlliedWithOther && relPeerOther.score <= -40) {
      hostileOverlapNames.push(cleanNationName(other.name));
    }
  }

  return {
    alliedWithActiveEnemyName,
    hostileOverlapPenalty: Math.min(24, hostileOverlapNames.length * 12),
    hostileOverlapNames,
  };
}

function calculateLocalMilitaryAccessOfferCost(
  targetNationId: string,
  territories: Record<string, Territory>,
  relationScore: number
): number {
  const provCount = Object.values(territories).filter(
    (t) => t && t.ownerId === targetNationId
  ).length;
  const baseGold = 110 + Math.min(8, Math.max(1, provCount)) * 22;
  const relMult =
    relationScore < -15 ? 1.35 : relationScore < 0 ? 1.15 : 1.0;
  const rounded = Math.round((baseGold * relMult) / 10) * 10;
  return Math.max(120, Math.min(380, rounded));
}

function calculateLocalVassalAnnexCost(
  vassalNationId: string,
  territories: Record<string, Territory>
): number {
  const provCount = Object.values(territories).filter(
    (t) => t && t.ownerId === vassalNationId
  ).length;
  return Math.min(1200, 350 + Math.max(1, provCount) * 150);
}

function mapNetScoreToPct(
  netScore: number,
  hardBlockers: DiplomaticHardBlocker[]
): number {
  if (hardBlockers.length > 0) return 0;
  return Math.max(0, Math.min(100, Math.round(50 + netScore)));
}

/**
 * Single source of truth for diplomatic proposal acceptance probability (0-100%, >= 50% accepts),
 * hard blockers (0% bar), and transparent itemized factor breakdown.
 * Consumed by BOTH the Diplomatic Proposal HUD modal and `executeDiplomaticActionDomain`.
 */
export function evaluateDiplomaticProposal(params: {
  action: DiplomaticProposalActionKind;
  actor: Nation;
  peer: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  totalActorArmyOverride?: number;
}): DiplomaticProposalEvaluation {
  const {
    action,
    actor,
    peer,
    nations,
    territories,
    relations,
    wars,
    gameMode,
    totalActorArmyOverride = 0,
  } = params;

  const rel = getOrCreateRelation(relations, actor.id, peer.id);
  const cleanPeer = cleanNationName(peer.name);
  const actorDp = actor.diplomacyPoints ?? 100;
  const actorTreasury = actor.treasury ?? 0;

  // Detect active pact cancellation modes (cancelling an existing pact always executes with consequences)
  const isCancellation =
    (action === 'TRADE' && rel.hasTradeAgreement) ||
    (action === 'NON_AGGRESSION' && rel.hasNonAggression) ||
    (action === 'MILITARY_ACCESS' && rel.hasMilitaryAccess) ||
    (action === 'DEFENSIVE_PACT' && rel.allianceType === 'DEFENSIVE') ||
    (action === 'OFFENSIVE_PACT' && rel.allianceType === 'OFFENSIVE');

  if (isCancellation) {
    const cancelMeta: Record<
      string,
      { title: string; subtitle: string; consequences: string[] }
    > = {
      TRADE: {
        title: 'Ticaret Anlaşmasını Feshet',
        subtitle: `${cleanPeer} ile mevcut serbest ticaret anlaşması sona erdirilir.`,
        consequences: [
          '-5 İlişki puanı düşüşü',
          'Karşılıklı ticaret geliri bonusu sona erer',
          'Diplomasi Puanı maliyeti: 0 DP',
        ],
      },
      NON_AGGRESSION: {
        title: 'Saldırmazlık Paktını İptal Et',
        subtitle: `${cleanPeer} ile karşılıklı saldırmazlık taahhüdü sonlandırılır.`,
        consequences: [
          '-8 İlişki puanı düşüşü',
          `${BROKEN_NAP_TRUCE_TICKS} gün zorunlu ateşkes uygulanır`,
          'Diplomasi Puanı maliyeti: 0 DP',
        ],
      },
      MILITARY_ACCESS: {
        title: 'Kara Geçiş İznini İptal Et',
        subtitle: `${cleanPeer} topraklarındaki kara geçiş hakkı sonlandırılır.`,
        consequences: [
          'Karşı topraklarda konuşlu ordular en yakın kendi eyaletine çekilir',
          'Diplomasi Puanı maliyeti: 0 DP',
        ],
      },
      DEFENSIVE_PACT: {
        title: 'Savunma Paktını Feshet',
        subtitle: `${cleanPeer} ile karşılıklı savunma ittifakı sonlandırılır.`,
        consequences: [
          '-12 İlişki puanı düşüşü',
          `${BROKEN_ALLIANCE_TRUCE_TICKS} gün zorunlu ateşkes uygulanır`,
          'İttifak kontenjanından 1 yuva boşalır',
          'Karşı topraklardaki konuşlu ordular geri çekilir',
        ],
      },
      OFFENSIVE_PACT: {
        title: 'Tam İttifakı Feshet',
        subtitle: `${cleanPeer} ile saldırı ve tam askerî ittifak sonlandırılır.`,
        consequences: [
          '-15 İlişki puanı düşüşü',
          `${BROKEN_ALLIANCE_TRUCE_TICKS} gün zorunlu ateşkes uygulanır`,
          'İttifak kontenjanından 1 yuva boşalır',
          'Karşı topraklardaki konuşlu ordular geri çekilir',
        ],
      },
    };
    const meta = cancelMeta[action];
    return {
      action,
      isCancellation: true,
      title: meta.title,
      subtitle: meta.subtitle,
      dpCost: 0,
      goldCost: 0,
      hasEnoughDp: true,
      hasEnoughGold: true,
      acceptancePct: 100,
      netScore: 50,
      willAccept: true,
      hardBlockers: [],
      factors: [],
      benefits: [],
      cancellationConsequences: meta.consequences,
      summaryReason: meta.subtitle,
    };
  }

  const dpCost =
    action === 'ULTIMATUM_VASSAL'
      ? 20
      : action === 'ANNEX_VASSAL'
      ? 0
      : DIPLOMACY_POINT_COSTS[action] || 0;
  const goldCost =
    action === 'OFFER_MILITARY_ACCESS'
      ? calculateLocalMilitaryAccessOfferCost(peer.id, territories, rel.score)
      : action === 'ANNEX_VASSAL'
      ? calculateLocalVassalAnnexCost(peer.id, territories)
      : 0;

  const hasEnoughDp = actorDp >= dpCost;
  const hasEnoughGold = actorTreasury >= goldCost;

  const actorQuotas = computeNationDiplomaticQuotas(actor, territories);
  const peerQuotas = computeNationDiplomaticQuotas(peer, territories);
  const actorCounts = countActiveDiplomaticPacts(actor.id, nations, relations);
  const peerCounts = countActiveDiplomaticPacts(peer.id, nations, relations);
  const proximity = computeDiplomaticProximity(actor.id, peer.id, territories);
  const ideology = computeIdeologyDiplomaticModifier(actor, peer, gameMode);
  const religionMod = computeReligionDiplomaticModifier(
    actor,
    peer,
    gameMode,
    action
  );
  const sharesCommonWarEnemy = doNationsShareWarEnemy(actor.id, peer.id, wars);
  const aeMod = computeAggressiveExpansionModifier(
    actor.aggressiveExpansion || 0,
    action,
    sharesCommonWarEnemy
  );
  const actorAdvMods = computeTechAdvantageModifiers(actor);
  const actorLegMods = computeCivilizationLegacyModifiers(actor);
  const alreadyAlliedTogether = Boolean(rel.isAllied || rel.allianceType);
  const atWarWithPeer = Boolean(isAtWar(wars, actor.id, peer.id));
  const armyTotals = computeArmyTotals(
    actor.id,
    peer.id,
    territories,
    totalActorArmyOverride
  );

  const hardBlockers: DiplomaticHardBlocker[] = [];
  const factors: DiplomaticAcceptanceFactor[] = [];

  // Shared active-war blocker for all peaceful/ultimatum proposals
  if (atWarWithPeer) {
    hardBlockers.push({
      id: 'active_war',
      label: 'Aktif Savaş Halindesiniz',
      detail: `${cleanPeer} ile savaş sürerken bu diplomatik teklif kabul edilmez.`,
    });
  }

  // Metadata per proposal action
  const actionMeta: Record<
    DiplomaticProposalActionKind,
    { title: string; subtitle: string; durationLabel?: string; benefits: string[] }
  > = {
    TRADE: {
      title: 'Ticaret Anlaşması Teklifi',
      subtitle: `${cleanPeer} ile karşılıklı serbest ticaret hattı kurun.`,
      durationLabel: 'Süresiz',
      benefits: [
        'İki devlet için günlük ticaret geliri artışı',
        '+10 İlişki puanı',
        'Varsa ticaret ambargosu kaldırılır',
      ],
    },
    NON_AGGRESSION: {
      title: 'Saldırmazlık Paktı Teklifi',
      subtitle: `${cleanPeer} ile karşılıklı savaş açmama güvencesi imzalayın.`,
      durationLabel: 'Süresiz (Fesih: 90g Ateşkes)',
      benefits: [
        'Karşılıklı savaş ilanı engellenir',
        '+10 İlişki puanı',
        'Sınır güvenliği ve diplomatik istikrar',
      ],
    },
    DEFENSIVE_PACT: {
      title: 'Savunma Paktı Teklifi',
      subtitle: `${cleanPeer} ile saldırıya uğranıldığında ortak savunma sözleşmesi.`,
      durationLabel: `5 Yıl (${formatRemainingDurationShort(ALLIANCE_DURATION_TICKS)})`,
      benefits: [
        'Saldırıya uğradığınızda müttefik savaşa katılır',
        'Karşılıklı Kara Geçiş İzni otomatik açılır',
        '+15 İlişki puanı',
      ],
    },
    OFFENSIVE_PACT: {
      title: 'Tam İttifak (Saldırı Paktı) Teklifi',
      subtitle: `${cleanPeer} ile hem savunma hem taarruzda tam askerî ittifak.`,
      durationLabel: `5 Yıl (${formatRemainingDurationShort(ALLIANCE_DURATION_TICKS)})`,
      benefits: [
        'Hem savunma hem saldırı savaşlarına çağrılabilir',
        'Karşılıklı Kara Geçiş İzni otomatik açılır',
        '+25 İlişki puanı',
      ],
    },
    RENEW_ALLIANCE: {
      title: 'İttifakı 5 Yıl Uzat',
      subtitle: `${cleanPeer} ile mevcut ittifak süresini yenileyin.`,
      durationLabel: `+5 Yıl (${formatRemainingDurationShort(ALLIANCE_DURATION_TICKS)})`,
      benefits: [
        'İttifak süresi 5 yıl daha uzar',
        '+8 İlişki puanı',
      ],
    },
    MILITARY_ACCESS: {
      title: 'Kara Geçiş İzni Talebi',
      subtitle: `${cleanPeer} topraklarından ordularınızın karadan barışçıl geçiş izni.`,
      durationLabel: `2 Yıl (${formatRemainingDurationShort(MILITARY_ACCESS_DURATION_TICKS)})`,
      benefits: [
        'Ordularınız bu devletin kara eyaletlerinden geçebilir',
        '+8 İlişki puanı',
        'Aktif savaş süresince otomatik uzar',
      ],
    },
    OFFER_MILITARY_ACCESS: {
      title: 'Altın Karşılığı Kara Geçişi Teklifi',
      subtitle: `${cleanPeer} hazinesine ${goldCost} Altın ödeyerek geçici kara geçiş koridoru açın.`,
      durationLabel: `2 Yıl (${formatRemainingDurationShort(MILITARY_ACCESS_DURATION_TICKS)})`,
      benefits: [
        `Soğuk ilişkilerde bile ${goldCost} Altın karşılığında kara geçişi açılır`,
        '+10 İlişki puanı',
      ],
    },
    ULTIMATUM_MILITARY_ACCESS: {
      title: 'Kara Geçişi Ültimatomu',
      subtitle: `${cleanPeer} devletini ordu üstünlüğünüzle kara geçişi vermeye zorlayın.`,
      durationLabel: `2 Yıl (${formatRemainingDurationShort(MILITARY_ACCESS_DURATION_TICKS)})`,
      benefits: [
        'Kabul ederse geçiş açılır ve +2 Prestij kazanırsınız (-20 İlişki)',
        'Reddederse -25 İlişki düşer',
      ],
    },
    ULTIMATUM_VASSAL: {
      title: 'Vasallık Ültimatomu',
      subtitle: `${cleanPeer} devletini egemenliğiniz altına girmeye zorlayın.`,
      durationLabel: 'Kalıcı Vasallık',
      benefits: [
        'Kabul ederse haraç ödeyen ve savaşlarınıza katılan vasalınız olur (+5 AE)',
        'Reddederse -25 İlişki düşer',
      ],
    },
    ANNEX_VASSAL: {
      title: 'Vasal Devlet İlhakı',
      subtitle: `${cleanPeer} vasalını barışçıl biçimde devletinize katın.`,
      durationLabel: 'Kalıcı Entegrasyon',
      benefits: [
        'Tüm vasal eyaletleri tam çekirdek (%100 asimilasyon) olarak katılır',
        `Maliyet: ${goldCost} Altın`,
      ],
    },
  };

  // --- SPECIAL CASE 1: ULTIMATUM_MILITARY_ACCESS ---
  if (action === 'ULTIMATUM_MILITARY_ACCESS') {
    if (rel.hasMilitaryAccess) {
      hardBlockers.push({
        id: 'already_access',
        label: 'Geçiş İzni Zaten Aktif',
        detail: `${cleanPeer} topraklarından zaten askerî geçiş izniniz bulunuyor.`,
      });
    }
    if (rel.isAllied || Boolean(rel.allianceType) || rel.hasNonAggression) {
      hardBlockers.push({
        id: 'active_pact_ultimatum',
        label: 'Aktif Pakt / İttifak Engeli',
        detail: `Müttefik veya saldırmazlık paktınız olan devlete ültimatom gönderilemez.`,
      });
    }

    let allyArmy = 0;
    for (const other of Object.values(nations)) {
      if (
        !other ||
        other.isEliminated ||
        other.id === actor.id ||
        other.id === peer.id
      ) {
        continue;
      }
      const r = getOrCreateRelation(relations, peer.id, other.id);
      if (r.isAllied || Boolean(r.allianceType)) {
        allyArmy += Object.values(territories)
          .filter((t) => t && t.ownerId === other.id)
          .reduce((s, t) => s + (t.garrison || 0), 0);
      }
    }
    const effectiveTargetStrength = Math.max(
      2500,
      armyTotals.peerArmy + Math.round(allyArmy * 0.3)
    );
    const targetPersonality = resolveNationAiPersonality(peer, territories);
    const pMeta = AI_PERSONALITY_META[targetPersonality];
    const requiredRatio = Number((1.35 * pMeta.ultimatumResistance).toFixed(2));
    const actualRatio = Number(
      (armyTotals.actorArmy / Math.max(1, effectiveTargetStrength)).toFixed(2)
    );
    const ratioDiff = actualRatio - requiredRatio;
    const netScore = Math.round(ratioDiff * 35);

    factors.push({
      id: 'base_ultimatum',
      label: `Gerekli Askerî Üstünlük (${requiredRatio}x · ${pMeta.shortLabel})`,
      detail: `Hedef + müttefik caydırıcılığı: ${effectiveTargetStrength.toLocaleString('tr-TR')} asker`,
      delta: -Math.round(requiredRatio * 35),
      category: 'BASE',
    });
    factors.push({
      id: 'actor_army_ratio',
      label: `Mevcut Ordu Oranınız (${actualRatio}x)`,
      detail: `Toplam ordunuz: ${armyTotals.actorArmy.toLocaleString('tr-TR')} asker`,
      delta: Math.round(actualRatio * 35),
      category: 'ARMY',
    });

    const willAccept =
      hardBlockers.length === 0 &&
      armyTotals.actorArmy >= effectiveTargetStrength * requiredRatio;
    const acceptancePct =
      hardBlockers.length > 0
        ? 0
        : willAccept
        ? Math.max(50, Math.min(100, Math.round(50 + netScore)))
        : Math.max(0, Math.min(49, Math.round(50 + netScore)));

    return {
      action,
      isCancellation: false,
      ...actionMeta[action],
      dpCost,
      goldCost,
      hasEnoughDp,
      hasEnoughGold,
      acceptancePct,
      netScore,
      willAccept,
      hardBlockers,
      factors,
      summaryReason:
        hardBlockers[0]?.detail ||
        (willAccept
          ? `${cleanPeer} askerî üstünlüğünüz (${actualRatio}x / gereken ${requiredRatio}x) karşısında ültimatomu kabul edecek.`
          : `${cleanPeer} (${pMeta.shortLabel}) geçiş ültimatomunu reddedecek (en az ${requiredRatio}x askerî güç gerekir, mevcut ${actualRatio}x).`),
    };
  }

  // --- SPECIAL CASE 2: ULTIMATUM_VASSAL ---
  if (action === 'ULTIMATUM_VASSAL') {
    if (peer.vassalOf === actor.id) {
      hardBlockers.push({
        id: 'already_vassal',
        label: 'Zaten Vasalınız',
        detail: `${cleanPeer} zaten egemenliğiniz altında bir vasal devlet.`,
      });
    }
    const targetPersonality = resolveNationAiPersonality(peer, territories);
    const pMeta = AI_PERSONALITY_META[targetPersonality];
    const requiredRatio = Number((1.85 * pMeta.ultimatumResistance).toFixed(2));
    const effectiveTargetArmy = Math.max(4000, armyTotals.peerArmy);
    const actualRatio = Number(
      (armyTotals.actorArmy / effectiveTargetArmy).toFixed(2)
    );
    const netScore = Math.round((actualRatio - requiredRatio) * 30);

    factors.push({
      id: 'base_vassal',
      label: `Bağımsızlık Direnci (${requiredRatio}x · ${pMeta.shortLabel})`,
      detail: `Hedef ordu gücü: ${effectiveTargetArmy.toLocaleString('tr-TR')} asker`,
      delta: -Math.round(requiredRatio * 30),
      category: 'BASE',
    });
    factors.push({
      id: 'actor_vassal_army',
      label: `Askerî Üstünlüğünüz (${actualRatio}x)`,
      detail: `Toplam ordunuz: ${armyTotals.actorArmy.toLocaleString('tr-TR')} asker`,
      delta: Math.round(actualRatio * 30),
      category: 'ARMY',
    });

    const willAccept =
      hardBlockers.length === 0 &&
      armyTotals.actorArmy >= effectiveTargetArmy * requiredRatio;
    const acceptancePct =
      hardBlockers.length > 0
        ? 0
        : willAccept
        ? Math.max(50, Math.min(100, Math.round(50 + netScore)))
        : Math.max(0, Math.min(49, Math.round(50 + netScore)));

    return {
      action,
      isCancellation: false,
      ...actionMeta[action],
      dpCost,
      goldCost,
      hasEnoughDp,
      hasEnoughGold,
      acceptancePct,
      netScore,
      willAccept,
      hardBlockers,
      factors,
      summaryReason:
        hardBlockers[0]?.detail ||
        (willAccept
          ? `${cleanPeer} ezici askerî üstünlüğünüz (${actualRatio}x / gereken ${requiredRatio}x) karşısında vasal olmayı kabul edecek.`
          : `${cleanPeer} (${pMeta.shortLabel}) vasallık ültimatomunu reddedecek (en az ${requiredRatio}x ordu üstünlüğü gerekir, mevcut ${actualRatio}x).`),
    };
  }

  // --- SPECIAL CASE 3: ANNEX_VASSAL ---
  if (action === 'ANNEX_VASSAL') {
    if (peer.vassalOf !== actor.id) {
      hardBlockers.push({
        id: 'not_vassal',
        label: 'Vasalınız Değil',
        detail: `${cleanPeer} sizin vasalınız olmadığı için barışçıl ilhak edilemez.`,
      });
    }
    const baseDifficulty = -20;
    factors.push({
      id: 'base',
      label: 'Taban Zorluk (İlhak)',
      delta: baseDifficulty,
      category: 'BASE',
    });
    factors.push({
      id: 'relations',
      label: 'Vasal İlişki Puanı',
      detail: `Mevcut: ${rel.score >= 0 ? `+${rel.score}` : rel.score}`,
      delta: rel.score,
      category: 'RELATIONS',
    });
    if (aeMod.delta !== 0) {
      factors.push({
        id: 'ae',
        label: aeMod.label,
        detail: aeMod.detail,
        delta: aeMod.delta,
        category: 'AE',
      });
    }
    const netScore = factors.reduce((sum, f) => sum + f.delta, 0);
    const acceptancePct = mapNetScoreToPct(netScore, hardBlockers);
    const willAccept = hardBlockers.length === 0 && acceptancePct >= 50;

    return {
      action,
      isCancellation: false,
      ...actionMeta[action],
      dpCost,
      goldCost,
      hasEnoughDp,
      hasEnoughGold,
      acceptancePct,
      netScore,
      willAccept,
      hardBlockers,
      factors,
      summaryReason:
        hardBlockers[0]?.detail ||
        (willAccept
          ? `${cleanPeer} vasalı barışçıl ilhakı kabul edecek (${goldCost} Altın).`
          : `${cleanPeer} vasalını barışçıl ilhak etmek için ilişkiyi yükseltmelisiniz (Kabul: %${acceptancePct} / Gereken: %50).`),
    };
  }

  // --- STANDARD DIPLOMATIC PACTS (TRADE, NON_AGGRESSION, DEFENSIVE_PACT, OFFENSIVE_PACT, RENEW_ALLIANCE, MILITARY_ACCESS, OFFER_MILITARY_ACCESS) ---

  // 1. Hard Blockers (Quota, Intercontinental Reach, Embargo, Already Active)
  if (action === 'TRADE') {
    if (actorCounts.activeTradePacts >= actorQuotas.maxTradePacts) {
      hardBlockers.push({
        id: 'actor_trade_quota',
        label: `Ticaret Kontenjanınız Dolu (${actorCounts.activeTradePacts}/${actorQuotas.maxTradePacts})`,
        detail:
          'Kapasiteyi artırmak için mevcut bir ticareti sonlandırın veya Tüccar Meclisi mirasını açın.',
      });
    }
    if (peerCounts.activeTradePacts >= peerQuotas.maxTradePacts) {
      hardBlockers.push({
        id: 'peer_trade_quota',
        label: `${cleanPeer} Ticaret Kontenjanı Dolu (${peerCounts.activeTradePacts}/${peerQuotas.maxTradePacts})`,
        detail: `${cleanPeer} devletinin aktif ticaret anlaşması kapasitesi dolu.`,
      });
    }
    if (
      proximity.tier === 'INTERCONTINENTAL' &&
      !sharesCommonWarEnemy &&
      !proximity.hasMaritimeLink
    ) {
      hardBlockers.push({
        id: 'intercontinental_no_port',
        label: 'Kıta Aşırı Mesafe & Limansız',
        detail: `${cleanPeer} çok uzakta (${proximity.minDistanceDeg}°) ve iki ülke arasında açık deniz limanı bağlantısı yok.`,
      });
    }
  }

  if (action === 'DEFENSIVE_PACT' || action === 'OFFENSIVE_PACT') {
    if (!alreadyAlliedTogether) {
      if (actorCounts.activeAlliances >= actorQuotas.maxAlliances) {
        const myAllies = getActiveAllyNames(actor.id, nations, relations);
        hardBlockers.push({
          id: 'actor_alliance_quota',
          label: `İttifak Kontenjanınız Dolu (${actorCounts.activeAlliances}/${actorQuotas.maxAlliances})`,
          detail:
            myAllies.length > 0
              ? `İttifak kontenjanınız dolu (${actorCounts.activeAlliances}/${actorQuotas.maxAlliances} · Mevcut: ${myAllies.join(', ')}). Yeni ittifak için mevcut paktı feshedin veya Diplomasi Teşkilatı mirasını açın.`
              : `İttifak kontenjanınız dolu (${actorCounts.activeAlliances}/${actorQuotas.maxAlliances} · ${actorQuotas.tierLabel}). Diplomasi Teşkilatı mirası veya İdari Teknoloji ile artırabilirsiniz.`,
        });
      }
      if (peerCounts.activeAlliances >= peerQuotas.maxAlliances) {
        const peerAllies = getActiveAllyNames(peer.id, nations, relations);
        hardBlockers.push({
          id: 'peer_alliance_quota',
          label: `${cleanPeer} İttifak Kontenjanı Dolu (${peerCounts.activeAlliances}/${peerQuotas.maxAlliances})`,
          detail:
            peerAllies.length > 0
              ? `${cleanPeer} zaten ${peerAllies.join(', ')} ile müttefik olduğu için yeni ittifak kuramaz.`
              : `${cleanPeer} devletinin ittifak kontenjanı dolu (${peerQuotas.tierLabel}).`,
        });
      }
    }

    if (
      proximity.tier === 'INTERCONTINENTAL' &&
      !sharesCommonWarEnemy &&
      (!proximity.hasMaritimeLink ||
        actorQuotas.provinceCount < 20 ||
        peerQuotas.provinceCount < 15)
    ) {
      hardBlockers.push({
        id: 'intercontinental_alliance',
        label: `Kıta Aşırı Mesafe (${proximity.minDistanceDeg}°)`,
        detail: `${cleanPeer} kıta aşırı mesafede olduğundan ortak savaş düşmanı olmadan askerî ittifak kabul edilmez.`,
      });
    }

    const netWeb = computeAllianceNetworkPenalty({
      actorId: actor.id,
      peerId: peer.id,
      nations,
      relations,
      wars,
    });
    if (netWeb.alliedWithActiveEnemyName) {
      hardBlockers.push({
        id: 'allied_with_war_enemy',
        label: `Düşmanınızla Müttefik (${netWeb.alliedWithActiveEnemyName})`,
        detail: `${cleanPeer} şu an savaştığınız ${netWeb.alliedWithActiveEnemyName} ile müttefik olduğu için ittifak kuramaz.`,
      });
    }
  }

  if (action === 'RENEW_ALLIANCE' && !alreadyAlliedTogether) {
    hardBlockers.push({
      id: 'no_active_alliance',
      label: 'Aktif İttifak Bulunmuyor',
      detail: `${cleanPeer} ile yenilenecek aktif bir ittifakınız yok.`,
    });
  }

  if (action === 'OFFER_MILITARY_ACCESS') {
    if (rel.hasMilitaryAccess) {
      hardBlockers.push({
        id: 'already_access',
        label: 'Kara Geçiş İzni Zaten Aktif',
        detail: `${cleanPeer} ile zaten aktif Kara Geçiş İzniniz bulunuyor.`,
      });
    }
    if (rel.hasEmbargo) {
      hardBlockers.push({
        id: 'embargo_access',
        label: 'Aktif Ticaret Ambargosu',
        detail: `${cleanPeer} ile aranızda ambargo varken altın karşılığı geçiş teklifi reddedilir.`,
      });
    }
  }

  // 2. Base Difficulty (aligned so netScore >= 0 <=> acceptancePct >= 50%)
  const baseValueByAction: Record<
    Exclude<
      DiplomaticProposalActionKind,
      'ULTIMATUM_MILITARY_ACCESS' | 'ULTIMATUM_VASSAL' | 'ANNEX_VASSAL'
    >,
    number
  > = {
    NON_AGGRESSION: 10,
    TRADE: -5,
    MILITARY_ACCESS: -12,
    OFFER_MILITARY_ACCESS: 35,
    DEFENSIVE_PACT: -25,
    OFFENSIVE_PACT: -45,
    RENEW_ALLIANCE: -30,
  };

  const baseDelta = baseValueByAction[action];
  factors.push({
    id: 'base',
    label: 'Taban Zorluk',
    delta: baseDelta,
    category: 'BASE',
  });

  // 3. Bilateral Relation Opinion
  factors.push({
    id: 'relations',
    label: 'İkili İlişki',
    detail: `Mevcut: ${rel.score >= 0 ? `+${rel.score}` : rel.score}`,
    delta: rel.score,
    category: 'RELATIONS',
  });

  // 4. Geographic Distance & Maritime Reach
  if (action !== 'RENEW_ALLIANCE' && action !== 'OFFER_MILITARY_ACCESS') {
    const proxDelta =
      action === 'NON_AGGRESSION'
        ? Math.round(proximity.acceptanceModifier * 0.5)
        : proximity.acceptanceModifier;
    if (proxDelta !== 0) {
      factors.push({
        id: 'distance',
        label: `Mesafe · ${proximity.label}`,
        detail:
          proximity.minDistanceDeg > 0
            ? `${proximity.minDistanceDeg}° uzaklık${
                proximity.hasMaritimeLink ? ' (Deniz bağlantılı)' : ' (Kara içi)'
              }`
            : 'Doğrudan kara sınırı',
        delta: proxDelta,
        category: 'DISTANCE',
      });
    }
  }

  // 5. Aggressive Expansion (AE)
  if (aeMod.delta !== 0) {
    factors.push({
      id: 'ae',
      label: aeMod.label,
      detail: aeMod.detail,
      delta: aeMod.delta,
      category: 'AE',
    });
  }

  // 6. Religion / Faith Alignment (all eras!)
  if (religionMod.delta !== 0) {
    factors.push({
      id: 'religion',
      label: religionMod.label,
      detail: religionMod.detail,
      delta: religionMod.delta,
      category: 'RELIGION',
    });
  }

  // 7. Ideology / Government Alignment (in 1876 / 1934 / 2026; in 1440/1512 religion already carries confessional alignment)
  if (
    gameMode !== 'EMPIRES_1440' &&
    gameMode !== 'EMPIRES_1512' &&
    gameMode !== 'EMPIRES_1683' &&
    ideology.delta !== 0
  ) {
    const ideoDelta =
      action === 'TRADE' ||
      action === 'NON_AGGRESSION' ||
      action === 'MILITARY_ACCESS' ||
      action === 'OFFER_MILITARY_ACCESS'
        ? Math.round(ideology.delta * 0.35)
        : ideology.delta;
    if (ideoDelta !== 0) {
      factors.push({
        id: 'ideology',
        label: ideology.label.replace(/\s*\([+-]?\d+\)\s*$/, ''),
        delta: ideoDelta,
        category: 'IDEOLOGY',
      });
    }
  }

  // 8. Embargo Penalty on Trade / Alliances
  if (
    rel.hasEmbargo &&
    (action === 'TRADE' ||
      action === 'DEFENSIVE_PACT' ||
      action === 'OFFENSIVE_PACT')
  ) {
    factors.push({
      id: 'embargo_penalty',
      label: 'Aktif Ticaret Ambargosu',
      detail: 'Ambargo ikili güveni zedeler',
      delta: -15,
      category: 'ALLIANCE_WEB',
    });
  }

  // 9. Common War Enemy Bonus
  if (sharesCommonWarEnemy) {
    factors.push({
      id: 'common_war',
      label: 'Ortak Savaş Düşmanı',
      detail: 'Aynı düşmana karşı omuz omuza savaşılıyor',
      delta: 30,
      category: 'WAR',
    });
  }

  if (!atWarWithPeer && !sharesCommonWarEnemy && isNationInAnyWar(actor.id, wars)) {
    const isAllianceOffer = action === 'DEFENSIVE_PACT' || action === 'OFFENSIVE_PACT' || action === 'RENEW_ALLIANCE';
    const isPactOffer = action === 'TRADE' || action === 'NON_AGGRESSION' || action === 'MILITARY_ACCESS' || action === 'OFFER_MILITARY_ACCESS';
    if (isAllianceOffer || isPactOffer) {
      factors.push({
        id: 'actor_at_war',
        label: isAllianceOffer ? 'Başka Bir Savaşın İçindesiniz' : 'Şu Anda Savaştasınız',
        detail: isAllianceOffer ? `${cleanPeer} mevcut savaşınıza çekilmekten çekiniyor` : `${cleanPeer} aktif savaşınız nedeniyle pakt imzalamaya temkinli yaklaşıyor`,
        delta: isAllianceOffer ? -10 : -6,
        category: 'WAR',
      });
    }
  }

  if (action === 'DEFENSIVE_PACT' || action === 'OFFENSIVE_PACT') {

    const netWeb = computeAllianceNetworkPenalty({
      actorId: actor.id,
      peerId: peer.id,
      nations,
      relations,
      wars,
    });
    if (netWeb.hostileOverlapPenalty > 0) {
      factors.push({
        id: 'hostile_ally_web',
        label: 'Rakip / Düşman Müttefik Ağı',
        detail: netWeb.hostileOverlapNames.slice(0, 3).join(', '),
        delta: -netWeb.hostileOverlapPenalty,
        category: 'ALLIANCE_WEB',
      });
    }

    if (armyTotals.hasMapData) {
      const ratio =
        armyTotals.actorArmy / Math.max(1000, armyTotals.peerArmy);
      if (ratio >= 1.4) {
        factors.push({
          id: 'army_strength',
          label: 'Güçlü Ordu Caydırıcılığı',
          detail: `Ordu gücünüz ${ratio.toFixed(1)}x daha yüksek`,
          delta: 6,
          category: 'ARMY',
        });
      } else if (ratio <= 0.35) {
        factors.push({
          id: 'army_weakness',
          label: 'Zayıf Askerî Güç',
          detail: `${cleanPeer} ordunuzu yetersiz görüyor`,
          delta: -8,
          category: 'ARMY',
        });
      }
    }
  }

  // 11. Civilization Legacy & Tech Advantage Diplomatic Acceptance Bonuses
  const techBonus = Math.round(
    actorAdvMods.diplomaticRelationAcceptanceBonus || 0
  );
  const legacyBonus = Math.round(actorLegMods.diplomaticAcceptanceBonus || 0);
  if (techBonus > 0) {
    factors.push({
      id: 'tech_bonus',
      label: 'Teknoloji & Avantaj Bonusu',
      delta: techBonus,
      category: 'BONUS',
    });
  }
  if (legacyBonus > 0) {
    factors.push({
      id: 'legacy_bonus',
      label: 'Medeniyet Mirası Bonusu',
      delta: legacyBonus,
      category: 'BONUS',
    });
  }

  const netScore = factors.reduce((sum, f) => sum + f.delta, 0);
  const acceptancePct = mapNetScoreToPct(netScore, hardBlockers);
  const willAccept = hardBlockers.length === 0 && acceptancePct >= 50;

  let summaryReason: string;
  if (hardBlockers.length > 0) {
    summaryReason = hardBlockers[0].detail;
  } else if (willAccept) {
    summaryReason = `${cleanPeer} bu teklifi kabul edecek (Kabul Olasılığı: %${acceptancePct}).`;
  } else {
    const topNegatives = factors
      .filter((f) => f.delta < 0 && f.category !== 'BASE')
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 3)
      .map((f) => `${f.label} (${f.delta})`);
    const detailPart =
      topNegatives.length > 0 ? ` · Başlıca engeller: ${topNegatives.join(', ')}` : '';
    summaryReason = `${cleanPeer} teklifi reddetti (Kabul: %${acceptancePct} / Gereken: %50${detailPart}).`;
  }

  return {
    action,
    isCancellation: false,
    ...actionMeta[action],
    dpCost,
    goldCost,
    hasEnoughDp,
    hasEnoughGold,
    acceptancePct,
    netScore,
    willAccept,
    hardBlockers,
    factors,
    summaryReason,
  };
}
