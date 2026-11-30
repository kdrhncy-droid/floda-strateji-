import React from 'react';
import {
  Ban,
  Coins,
  Compass,
  Crown,
  Flag,
  Handshake,
  Shield,
  Swords,
  Timer,
} from 'lucide-react';
import {
  DiplomacyPeerEntry,
  NationDiplomacySummary,
} from '../../../engine/nationDiplomacySummary';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { sound } from '../../../utils/soundEngine';
import { cleanNationName } from '../../../utils/formatters';
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from '../../common/AoH3PaintedEmblem';

interface SectionProps {
  sectionKey: string;
  title: string;
  emblemId: AoH3PaintedEmblemId;
  fallbackIcon: React.ReactNode;
  entries: DiplomacyPeerEntry[];
  accentClass: string;
  emptyText: string;
  onSelectNation: (nationId: string) => void;
  formatTooltipDetail?: (entry: DiplomacyPeerEntry) => string;
}

const DiplomacySectionCard: React.FC<SectionProps> = ({
  sectionKey,
  title,
  emblemId,
  fallbackIcon,
  entries,
  accentClass,
  emptyText,
  onSelectNation,
  formatTooltipDetail,
}) => {
  return (
    <section
      data-testid={`relations-section-${sectionKey}`}
      className="rounded-xl bg-[#13110e] border border-[#342d24] p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className={`flex items-center gap-2 text-xs font-bold ${accentClass}`}>
          <AoH3PaintedEmblem id={emblemId} size="sm" fallback={fallbackIcon} />
          <span>{title}</span>
        </div>
        <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#b2a58f]">
          {entries.length}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="text-[11px] text-[#8e806a] italic">{emptyText}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {entries.map((entry) => {
            const name = cleanNationName(entry.nation.name);
            const detail = formatTooltipDetail
              ? formatTooltipDetail(entry)
              : `İlişki ${
                  entry.relationScore > 0
                    ? `+${entry.relationScore}`
                    : entry.relationScore
                }`;
            const tooltip = `${name} · ${detail}`;
            return (
              <button
                key={entry.nation.id}
                type="button"
                data-testid={`relation-flag-${sectionKey}-${entry.nation.id}`}
                onClick={() => {
                  sound.playClick();
                  onSelectNation(entry.nation.id);
                }}
                aria-label={tooltip}
                title={tooltip}
                className="group p-1 rounded-lg bg-[#1d1812] hover:bg-[#2a2219] border border-[#45392a] hover:border-[#e0b86e]/80 transition-all hover:scale-105 cursor-pointer"
              >
                <NationFlagCanvasBadge
                  nationId={entry.nation.id}
                  flagCode={entry.nation.flagCode}
                  color={entry.nation.color}
                  width={36}
                  height={24}
                />
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};

export interface NationRelationsWebTabProps {
  summary: NationDiplomacySummary;
  onSelectInspectedNation: (nationId: string) => void;
}

export const NationRelationsWebTab: React.FC<NationRelationsWebTabProps> = ({
  summary,
  onSelectInspectedNation,
}) => {
  const diplomacyCards: Array<{
    key: string;
    title: string;
    emblemId: AoH3PaintedEmblemId;
    fallbackIcon: React.ReactNode;
    entries: DiplomacyPeerEntry[];
    accentClass: string;
    emptyText: string;
    formatTooltipDetail?: (entry: DiplomacyPeerEntry) => string;
  }> = [
    {
      key: 'wars',
      title: 'Aktif Savaşlar',
      emblemId: 'war',
      fallbackIcon: <Swords className="w-3.5 h-3.5 text-rose-400" />,
      entries: summary.activeWars,
      accentClass: 'text-rose-300',
      emptyText: 'Aktif savaş yok.',
      formatTooltipDetail: (entry) =>
        `Savaş Skoru ${
          (entry.warScore || 0) > 0 ? `+${entry.warScore}` : entry.warScore
        }%`,
    },
    {
      key: 'offensive',
      title: 'Saldırı Paktı & Tam İttifak',
      emblemId: 'offensive_pact',
      fallbackIcon: <Swords className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.offensiveAllies,
      accentClass: 'text-[#e0b86e]',
      emptyText: 'Tam ittifak yok.',
    },
    {
      key: 'defensive',
      title: 'Savunma Paktları',
      emblemId: 'defensive_pact',
      fallbackIcon: <Shield className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.defensivePacts,
      accentClass: 'text-[#e0b86e]',
      emptyText: 'Savunma paktı yok.',
    },
    {
      key: 'trade',
      title: 'Ticaret Anlaşmaları',
      emblemId: 'trade',
      fallbackIcon: <Coins className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.tradePartners,
      accentClass: 'text-[#e0b86e]',
      emptyText: 'Ticaret anlaşması yok.',
    },
    {
      key: 'truce',
      title: 'Aktif Barış & Ateşkesler',
      emblemId: 'non_aggression',
      fallbackIcon: <Timer className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.activeTruces,
      accentClass: 'text-[#d8cbb5]',
      emptyText: 'Aktif ateşkes yok.',
      formatTooltipDetail: (entry) => `Ateşkes ${entry.truceDaysRemaining} gün`,
    },
    {
      key: 'nap',
      title: 'Saldırmazlık Paktları',
      emblemId: 'non_aggression',
      fallbackIcon: <Handshake className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.nonAggressionPacts,
      accentClass: 'text-[#d8cbb5]',
      emptyText: 'Saldırmazlık paktı yok.',
    },
    {
      key: 'access',
      title: 'Askerî Geçiş İzinleri',
      emblemId: 'army',
      fallbackIcon: <Compass className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.militaryAccess,
      accentClass: 'text-[#d8cbb5]',
      emptyText: 'Askerî geçiş izni yok.',
    },
    {
      key: 'vassals',
      title: 'Vasal Devletler',
      emblemId: 'vassal',
      fallbackIcon: <Crown className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.vassals,
      accentClass: 'text-[#e0b86e]',
      emptyText: 'Bağlı vasal yok.',
    },
    {
      key: 'friendly',
      title: 'Dost Ülkeler (≥ +25)',
      emblemId: 'non_aggression',
      fallbackIcon: <Handshake className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.friendlyNations,
      accentClass: 'text-[#f3ead7]',
      emptyText: 'Dost ülke yok.',
    },
    {
      key: 'hostile',
      title: 'Hasım Ülkeler (≤ -25)',
      emblemId: 'war',
      fallbackIcon: <Ban className="w-3.5 h-3.5 text-rose-400" />,
      entries: summary.hostileNations,
      accentClass: 'text-rose-300',
      emptyText: 'Hasım ülke yok.',
    },
  ];

  const nonEmptyCards = diplomacyCards.filter((c) => c.entries.length > 0);
  const emptyCards = diplomacyCards.filter((c) => c.entries.length === 0);

  return (
    <div data-testid="nation-relations-web-tab" className="space-y-3">
      {/* Conquered & Annexed Nations Ledger */}
      <section className="rounded-xl bg-[#16110c] border border-[#c89d54]/30 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#e0b86e]">
            <AoH3PaintedEmblem
              id="vassal"
              size="sm"
              fallback={<Flag className="w-3.5 h-3.5 text-amber-400" />}
            />
            <span>Fethedilen &amp; İlhak Edilen Ülkeler</span>
          </div>
          <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#b2a58f]">
            {summary.conqueredNations.length}
          </span>
        </div>
        {summary.conqueredNations.length === 0 ? (
          <p className="text-[11px] text-[#9b8e78] italic">
            Henüz başka bir devletten fethedilen toprak yok.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {summary.conqueredNations.map((item) => {
              const name = cleanNationName(item.nation.name);
              const detail = item.isEliminated
                ? `İlhak (${item.capturedProvinceCount} eyalet)`
                : `+${item.capturedProvinceCount} eyalet fethedildi`;
              return (
                <div
                  key={item.nation.id}
                  title={`${name} · ${detail}`}
                  aria-label={`${name} · ${detail}`}
                  className="p-1 rounded-lg bg-[#1d1812] border border-[#c89d54]/35"
                >
                  <NationFlagCanvasBadge
                    nationId={item.nation.id}
                    flagCode={item.nation.flagCode}
                    color={item.nation.color}
                    width={36}
                    height={24}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Non-empty diplomatic relations first */}
      {nonEmptyCards.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {nonEmptyCards.map((card) => (
            <DiplomacySectionCard
              key={card.key}
              sectionKey={card.key}
              title={card.title}
              emblemId={card.emblemId}
              fallbackIcon={card.fallbackIcon}
              entries={card.entries}
              accentClass={card.accentClass}
              emptyText={card.emptyText}
              onSelectNation={onSelectInspectedNation}
              formatTooltipDetail={card.formatTooltipDetail}
            />
          ))}
        </div>
      )}

      {summary.embargoes.length > 0 && (
        <DiplomacySectionCard
          sectionKey="embargoes"
          title="Ticaret Ambargoları"
          emblemId="trade"
          fallbackIcon={<Ban className="w-3.5 h-3.5 text-rose-400" />}
          entries={summary.embargoes}
          accentClass="text-rose-300"
          emptyText="Aktif ambargo yok."
          onSelectNation={onSelectInspectedNation}
          formatTooltipDetail={(entry) =>
            entry.embargoDirection === 'MUTUAL'
              ? 'Karşılıklı Ambargo'
              : entry.embargoDirection === 'OUTGOING'
              ? 'Ambargo Uyguluyor'
              : 'Ambargoya Maruz'
          }
        />
      )}

      {/* Empty Categories Collapsible Summary */}
      {emptyCards.length > 0 && (
        <details className="rounded-xl bg-[#13110e] border border-[#2d261e] p-2.5 text-xs">
          <summary className="cursor-pointer font-semibold text-[#9b8e78] hover:text-[#cfc3ae] select-none flex items-center justify-between">
            <span>Diğer Kategoriler ({emptyCards.length} boş)</span>
            <span className="text-[10px] opacity-75">Göster / Gizle</span>
          </summary>
          <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-2">
            {emptyCards.map((card) => (
              <DiplomacySectionCard
                key={card.key}
                sectionKey={card.key}
                title={card.title}
                emblemId={card.emblemId}
                fallbackIcon={card.fallbackIcon}
                entries={card.entries}
                accentClass={card.accentClass}
                emptyText={card.emptyText}
                onSelectNation={onSelectInspectedNation}
                formatTooltipDetail={card.formatTooltipDetail}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  );
};
