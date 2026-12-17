import {
  ActiveWar,
  DiplomaticRelation,
  IncomingDiplomaticOffer,
  Nation,
  Territory,
} from '../types/game';
import {
  computeNationDiplomaticQuotas,
  countActiveDiplomaticPacts,
  getOrCreateRelation,
} from './diplomaticRealismEngine';
import { cleanNationName } from '../utils/formatters';

export interface DiplomaticOfferPreviewEffect {
  label: string;
  tone: 'positive' | 'warning' | 'neutral';
}

export interface DiplomaticOfferAcceptPreview {
  title: string;
  headline: string;
  effects: DiplomaticOfferPreviewEffect[];
  quotaBlockedReason?: string;
}

export const OFFER_KIND_LABEL: Record<IncomingDiplomaticOffer['kind'], string> = {
  TRADE: 'Ticaret Anlaşması Teklifi',
  NON_AGGRESSION: 'Saldırmazlık Paktı Teklifi',
  DEFENSIVE_PACT: 'Savunma Paktı Teklifi',
  OFFENSIVE_PACT: 'Tam İttifak Teklifi',
  MILITARY_ACCESS: 'Kara Geçiş İzni Talebi',
  TRIBUTE_GIFT: 'Diplomatik İyi Niyet Hediyesi',
  CALL_TO_ARMS_DEFENSIVE: 'Müttefik Savunma Savaşı Çağrısı',
  CALL_TO_ARMS_OFFENSIVE: 'Müttefik Taarruz Savaşı Daveti',
  TERRITORIAL_DEMAND: 'Toprak Devri Ültimatomu',
};

export const OFFER_KIND_SHORT_TAG: Record<IncomingDiplomaticOffer['kind'], string> = {
  TRADE: 'Ticaret',
  NON_AGGRESSION: 'Saldırmazlık',
  DEFENSIVE_PACT: 'Savunma Paktı',
  OFFENSIVE_PACT: 'Tam İttifak',
  MILITARY_ACCESS: 'Kara Geçişi',
  TRIBUTE_GIFT: 'Hediye Altın',
  CALL_TO_ARMS_DEFENSIVE: 'Savaş Çağrısı',
  CALL_TO_ARMS_OFFENSIVE: 'Taarruz Daveti',
  TERRITORIAL_DEMAND: 'Toprak Talebi',
};

export function getWarThreatHoldTooltip(): string {
  return 'Savaşa Hazırlan';
}

export function getWarThreatHudBriefing(attackerName: string): string {
  const cleanName = cleanNationName(attackerName);
  return `${cleanName} size karşı savaş sebebi aramaya başladı! Komutanım hazırlanmalıyız!`;
}

/**
 * Pure domain helper computing exact gameplay outcomes & gains obtained when
 * the player accepts an incoming diplomatic offer (used by the press-and-hold /
 * hover preview on "Kabul Et").
 */
export function getDiplomaticOfferAcceptPreview(params: {
  offer: IncomingDiplomaticOffer;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): DiplomaticOfferAcceptPreview {
  const { offer, playerNationId, nations, territories, relations, wars } = params;
  const sender = nations[offer.fromNationId];
  const player = nations[playerNationId];
  const senderName = cleanNationName(sender?.name || offer.fromNationId);

  if (!sender || !player || sender.isEliminated) {
    return {
      title: 'Kabul Et Kazançları',
      headline: 'Teklif gönderen devlet artık mevcut değil.',
      effects: [],
    };
  }

  const rel = getOrCreateRelation(relations, playerNationId, offer.fromNationId);
  const playerQuotas = computeNationDiplomaticQuotas(player, territories);
  const playerCounts = countActiveDiplomaticPacts(
    playerNationId,
    nations,
    relations
  );

  switch (offer.kind) {
    case 'TRADE': {
      const quotaBlockedReason =
        !rel.hasTradeAgreement &&
        playerCounts.activeTradePacts >= playerQuotas.maxTradePacts
          ? `Ticaret anlaşması kontenjanınız dolu (${playerCounts.activeTradePacts}/${playerQuotas.maxTradePacts}).`
          : undefined;
      return {
        title: 'Kabul Ederseniz Elde Edecekleriniz',
        headline: `${senderName} ile Serbest Ticaret Anlaşması yürürlüğe girer`,
        quotaBlockedReason,
        effects: [
          { label: '+10 İlişki puanı', tone: 'positive' },
          {
            label: 'Karşılıklı gümrük & ticaret geliri artışı',
            tone: 'positive',
          },
          ...(rel.hasEmbargo
            ? [{ label: 'Mevcut ticaret ambargosu kalkar', tone: 'neutral' as const }]
            : []),
        ],
      };
    }

    case 'NON_AGGRESSION':
      return {
        title: 'Kabul Ederseniz Elde Edecekleriniz',
        headline: `${senderName} ile Saldırmazlık Paktı imzalanır`,
        effects: [
          { label: '+10 İlişki puanı', tone: 'positive' },
          {
            label: 'Ortak sınır güvenliği · Taraflar ani savaş açamaz',
            tone: 'positive',
          },
        ],
      };

    case 'DEFENSIVE_PACT': {
      const quotaBlockedReason =
        !rel.isAllied &&
        !rel.allianceType &&
        playerCounts.activeAlliances >= playerQuotas.maxAlliances
          ? `İttifak kontenjanınız dolu (${playerCounts.activeAlliances}/${playerQuotas.maxAlliances}).`
          : undefined;
      return {
        title: 'Kabul Ederseniz Elde Edecekleriniz',
        headline: `${senderName} ile 5 Yıllık Savunma İttifakı kurulur`,
        quotaBlockedReason,
        effects: [
          { label: '+15 İlişki puanı', tone: 'positive' },
          { label: '5 Yıl (1.825 gün) Karşılıklı Savunma Paktı', tone: 'positive' },
          { label: 'Karşılıklı Kara Geçiş İzni açılır', tone: 'positive' },
        ],
      };
    }

    case 'OFFENSIVE_PACT': {
      let quotaBlockedReason: string | undefined;
      if (!rel.isAllied && !rel.allianceType) {
        const quotas = computeNationDiplomaticQuotas(player, territories);
        const counts = countActiveDiplomaticPacts(
          playerNationId,
          nations,
          relations
        );
        if (counts.activeAlliances >= quotas.maxAlliances) {
          quotaBlockedReason = `İttifak kontenjanınız dolu (${counts.activeAlliances}/${quotas.maxAlliances})`;
        }
      }
      return {
        title: 'Kabul Ederseniz Elde Edecekleriniz',
        headline: `${senderName} ile 5 Yıllık Tam Askerî İttifak kurulur`,
        quotaBlockedReason,
        effects: [
          { label: '+20 İlişki puanı', tone: 'positive' },
          { label: '5 Yıl (1.825 gün) Savunma ve Taarruz İttifakı', tone: 'positive' },
          { label: 'Karşılıklı Kara Geçişi ve Ortak Sefer Desteği', tone: 'positive' },
        ],
      };
    }

    case 'MILITARY_ACCESS': {
      const accessGold =
        offer.goldGift && offer.goldGift > 0
          ? Math.min(sender.treasury, offer.goldGift)
          : 0;
      return {
        title: 'Kabul Ederseniz Elde Edecekleriniz',
        headline: `${senderName} ordularına 180 gün geçici kara geçiş izni verilir`,
        effects: [
          ...(accessGold > 0
            ? [
                {
                  label: `+${accessGold.toLocaleString('tr-TR')} Altın doğrudan hazineye`,
                  tone: 'positive' as const,
                },
              ]
            : []),
          { label: '+8 İlişki puanı', tone: 'positive' },
          { label: '180 Gün Geçici Kara Geçiş Antlaşması', tone: 'neutral' },
        ],
      };
    }

    case 'TRIBUTE_GIFT': {
      const gift = Math.max(
        120,
        Math.min(sender.treasury, offer.goldGift || 250)
      );
      return {
        title: 'Kabul Ederseniz Elde Edecekleriniz',
        headline: `${senderName} devletinden diplomatik hediye kabul edilir`,
        effects: [
          {
            label: `+${gift.toLocaleString('tr-TR')} Altın doğrudan hazineye`,
            tone: 'positive',
          },
          { label: '+12 İlişki puanı', tone: 'positive' },
        ],
      };
    }

    case 'CALL_TO_ARMS_DEFENSIVE': {
      const targetWar =
        (offer.warId ? wars.find((w) => w.id === offer.warId) : undefined) ||
        wars.find(
          (w) =>
            w.attackers.includes(offer.fromNationId) ||
            w.defenders.includes(offer.fromNationId)
        );
      const enemyName =
        (offer.targetNationId &&
          cleanNationName(nations[offer.targetNationId]?.name || '')) ||
        (targetWar
          ? cleanNationName(
              nations[
                targetWar.attackers.includes(offer.fromNationId)
                  ? targetWar.defenderId
                  : targetWar.attackerId
              ]?.name || 'Düşman'
            )
          : 'Düşman');
      return {
        title: 'Kabul Ederseniz Elde Edecekleriniz',
        headline: `Müttefik ${senderName} yanında ${enemyName} karşısında savunmaya katılırsınız`,
        effects: [
          { label: `+15 İlişki puanı (${senderName})`, tone: 'positive' },
          { label: '+10 Prestij puanı & İttifak sadakati korunur', tone: 'positive' },
          { label: 'Müttefik topraklarında Kara Geçişi açılır', tone: 'neutral' },
          {
            label: `${enemyName} cephesiyle savaşa girilir (ateşkes/ticaret biter)`,
            tone: 'warning',
          },
        ],
      };
    }

    case 'CALL_TO_ARMS_OFFENSIVE': {
      const enemyName =
        (offer.targetNationId &&
          cleanNationName(nations[offer.targetNationId]?.name || '')) ||
        'Hedef Devlet';
      return {
        title: 'Kabul Ederseniz Elde Edecekleriniz',
        headline: `Müttefik ${senderName} ile ${enemyName} üzerine taarruz savaşına katılırsınız`,
        effects: [
          { label: `+15 İlişki puanı (${senderName})`, tone: 'positive' },
          { label: 'Müttefik topraklarında Kara Geçişi açılır', tone: 'neutral' },
          {
            label: `${enemyName} karşısında savaşa katılınır (barış masasında pay şansı)`,
            tone: 'warning',
          },
        ],
      };
    }

    case 'TERRITORIAL_DEMAND': {
      const regionName = offer.regionLabel || 'Talep Edilen Bölge';
      return {
        title: 'Kabul Ederseniz Ne Olur?',
        headline: `${regionName} barışçıl olarak ${senderName} yönetimine devredilir`,
        effects: [
          {
            label: `${regionName} üzerindeki egemenlik ${senderName} devletine geçer`,
            tone: 'warning',
          },
          { label: '+10 İlişki ve 60 günlük ateşkes sağlanır', tone: 'positive' },
          ...(offer.warOnRefusal
            ? [
                {
                  label: `Reddetmek ${senderName} ile savaşı tetikleyebilir`,
                  tone: 'warning' as const,
                },
              ]
            : []),
        ],
      };
    }
  }
}
