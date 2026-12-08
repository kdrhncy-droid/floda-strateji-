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
import { ActiveWar, DiplomaticRelation } from '../../../types/game';
import {
  DiplomacyPeerEntry,
  NationDiplomacySummary,
} from '../../../engine/nationDiplomacySummary';
import { formatRemainingDurationShort } from '../../../engine/diplomaticRealismEngine';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { sound } from '../../../utils/soundEngine';
import { cleanNationName } from '../../../utils/formatters';
import {
  AoH3PaintedEmblem,
  AoH3PaintedEmblemId,
} from '../../common/AoH3PaintedEmblem';
import { AiLeaderNegotiationPanel } from './AiLeaderNegotiationPanel';

interface SectionProps {
  sectionKey: string;
  title: string;
  emblemId: AoH3PaintedEmblemId;
  fallbackIcon: React.ReactNode;
  entries: DiplomacyPeerEntry[];
  accentClass: string;
  onSelectNation: (nationId: string) => void;
  formatBadgeStat?: (entry: DiplomacyPeerEntry) => string;
}

const DiplomacySectionCard: React.FC<SectionProps> = ({
  sectionKey,
  title,
  emblemId,
  fallbackIcon,
  entries,
  accentClass,
  onSelectNation,
  formatBadgeStat,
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

      <div className="flex flex-wrap gap-1.5">
        {entries.map((entry) => {
          const name = cleanNationName(entry.nation.name);
          const statText = formatBadgeStat
            ? formatBadgeStat(entry)
            : `${entry.relationScore > 0 ? `+${entry.relationScore}` : entry.relationScore}`;
          const tooltip = `${name} · ${statText}`;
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
              className="group px-2 py-1 rounded-lg bg-[#1d1812] hover:bg-[#2a2219] border border-[#45392a] hover:border-[#e0b86e]/80 transition-colors cursor-pointer inline-flex items-center gap-1.5 text-[11px]"
            >
              <NationFlagCanvasBadge
                nationId={entry.nation.id}
                flagCode={entry.nation.flagCode}
                color={entry.nation.color}
                width={26}
                height={17}
              />
              <span className="font-semibold text-[#f3ead7] truncate max-w-[115px]">
                {name}
              </span>
              <span
                className={`font-mono-num text-[10px] font-bold ${
                  sectionKey === 'wars' || sectionKey === 'hostile' || sectionKey === 'embargoes'
                    ? 'text-rose-300'
                    : 'text-[#e0b86e]'
                }`}
              >
                {statText}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

export interface NationRelationsWebTabProps {
  summary: NationDiplomacySummary;
  isPlayerNation?: boolean;
  playerRel?: DiplomaticRelation | null;
  activePlayerWar?: ActiveWar;
  tick?: number;
  personalityName?: string | null;
  personalityDesc?: string | null;
  onSelectInspectedNation: (nationId: string) => void;
  onOpenActionsTab?: () => void;
}

export const NationRelationsWebTab: React.FC<NationRelationsWebTabProps> = ({
  summary,
  isPlayerNation = false,
  playerRel = null,
  activePlayerWar,
  tick = 0,
  personalityName = null,
  personalityDesc = null,
  onSelectInspectedNation,
  onOpenActionsTab,
}) => {
  const diplomacyCards: Array<{
    key: string;
    title: string;
    emblemId: AoH3PaintedEmblemId;
    fallbackIcon: React.ReactNode;
    entries: DiplomacyPeerEntry[];
    accentClass: string;
    formatBadgeStat?: (entry: DiplomacyPeerEntry) => string;
  }> = [
    {
      key: 'wars',
      title: 'Aktif Savaşlar',
      emblemId: 'war',
      fallbackIcon: <Swords className="w-3.5 h-3.5 text-rose-400" />,
      entries: summary.activeWars,
      accentClass: 'text-rose-300',
      formatBadgeStat: (entry) =>
        `${(entry.warScore || 0) > 0 ? '+' : ''}${entry.warScore || 0}%`,
    },
    {
      key: 'offensive',
      title: 'Saldırı Paktı & Tam İttifak',
      emblemId: 'offensive_pact',
      fallbackIcon: <Swords className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.offensiveAllies,
      accentClass: 'text-[#e0b86e]',
    },
    {
      key: 'defensive',
      title: 'Savunma Paktları',
      emblemId: 'defensive_pact',
      fallbackIcon: <Shield className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.defensivePacts,
      accentClass: 'text-[#e0b86e]',
    },
    {
      key: 'trade',
      title: 'Ticaret Anlaşmaları',
      emblemId: 'trade',
      fallbackIcon: <Coins className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.tradePartners,
      accentClass: 'text-[#e0b86e]',
    },
    {
      key: 'truce',
      title: 'Aktif Barış & Ateşkesler',
      emblemId: 'non_aggression',
      fallbackIcon: <Timer className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.activeTruces,
      accentClass: 'text-[#d8cbb5]',
      formatBadgeStat: (entry) => `${entry.truceDaysRemaining}g`,
    },
    {
      key: 'nap',
      title: 'Saldırmazlık Paktları',
      emblemId: 'non_aggression',
      fallbackIcon: <Handshake className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.nonAggressionPacts,
      accentClass: 'text-[#d8cbb5]',
    },
    {
      key: 'access',
      title: 'Askerî Geçiş İzinleri',
      emblemId: 'army',
      fallbackIcon: <Compass className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.militaryAccess,
      accentClass: 'text-[#d8cbb5]',
    },
    {
      key: 'vassals',
      title: 'Vasal Devletler',
      emblemId: 'vassal',
      fallbackIcon: <Crown className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.vassals,
      accentClass: 'text-[#e0b86e]',
    },
    {
      key: 'friendly',
      title: 'Dost Ülkeler (≥ +25)',
      emblemId: 'non_aggression',
      fallbackIcon: <Handshake className="w-3.5 h-3.5 text-[#e0b86e]" />,
      entries: summary.friendlyNations,
      accentClass: 'text-[#f3ead7]',
    },
    {
      key: 'hostile',
      title: 'Hasım Ülkeler (≤ -25)',
      emblemId: 'war',
      fallbackIcon: <Ban className="w-3.5 h-3.5 text-rose-400" />,
      entries: summary.hostileNations,
      accentClass: 'text-rose-300',
    },
    {
      key: 'embargoes',
      title: 'Ticaret Ambargoları',
      emblemId: 'embargo',
      fallbackIcon: <Ban className="w-3.5 h-3.5 text-rose-400" />,
      entries: summary.embargoes,
      accentClass: 'text-rose-300',
      formatBadgeStat: (entry) =>
        entry.embargoDirection === 'MUTUAL'
          ? 'Karşılıklı'
          : entry.embargoDirection === 'OUTGOING'
          ? 'Uyguluyor'
          : 'Maruz',
    },
  ];

  const activeCards = diplomacyCards.filter((c) => c.entries.length > 0);
  const emptyCards = diplomacyCards.filter((c) => c.entries.length === 0);

  const bilateralScore = playerRel?.score ?? 0;
  const bilateralMeterPct = Math.max(
    4,
    Math.min(100, Math.round(((bilateralScore + 200) / 400) * 100))
  );
  const bilateralTreaties: string[] = [];
  if (activePlayerWar) bilateralTreaties.push('Aktif Savaş');
  if (playerRel?.allianceType === 'OFFENSIVE') {
    const rem =
      typeof playerRel.allianceExpiresAtTick === 'number' &&
      playerRel.allianceExpiresAtTick > tick
        ? ` (${formatRemainingDurationShort(playerRel.allianceExpiresAtTick - tick)})`
        : '';
    bilateralTreaties.push(`Tam İttifak${rem}`);
  } else if (playerRel?.allianceType === 'DEFENSIVE') {
    const rem =
      typeof playerRel.allianceExpiresAtTick === 'number' &&
      playerRel.allianceExpiresAtTick > tick
        ? ` (${formatRemainingDurationShort(playerRel.allianceExpiresAtTick - tick)})`
        : '';
    bilateralTreaties.push(`Savunma Paktı${rem}`);
  }
  if (playerRel?.hasTradeAgreement) bilateralTreaties.push('Ticaret Antlaşması');
  if (playerRel?.hasNonAggression) bilateralTreaties.push('Saldırmazlık Paktı');
  if (playerRel?.hasMilitaryAccess) {
    const rem =
      typeof playerRel.militaryAccessExpiresAtTick === 'number' &&
      playerRel.militaryAccessExpiresAtTick > tick
        ? ` (${formatRemainingDurationShort(playerRel.militaryAccessExpiresAtTick - tick)})`
        : '';
    bilateralTreaties.push(`Askerî Geçiş${rem}`);
  }
  if (playerRel?.truceUntilTick && playerRel.truceUntilTick > tick) {
    bilateralTreaties.push(`Ateşkes (${playerRel.truceUntilTick - tick} gün)`);
  }

  return (
    <div data-testid="nation-relations-web-tab" className="space-y-3">
      {!isPlayerNation && (
        <AiLeaderNegotiationPanel speakerNationId={summary.nation.id} />
      )}
      {!isPlayerNation && playerRel && (
        <section
          data-testid="relations-bilateral-card"
          className="rounded-xl bg-[#16110c] border border-[#caa15a]/45 p-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#e0b86e]">
              <AoH3PaintedEmblem
                id="nav_diplomacy"
                size="sm"
                fallback={<Handshake className="w-3.5 h-3.5 text-[#e0b86e]" />}
              />
              <span>Devletimiz ile İkili İlişkiler</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-md border ${
                  activePlayerWar
                    ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
                    : bilateralScore >= 25
                    ? 'bg-emerald-950/50 border-emerald-500/45 text-emerald-300'
                    : bilateralScore <= -25
                    ? 'bg-rose-950/50 border-rose-500/45 text-rose-300'
                    : 'bg-[#211a12] border-[#45392a] text-[#f3ead7]'
                }`}
              >
                {bilateralScore > 0 ? `+${bilateralScore}` : bilateralScore} / 200
              </span>
              {onOpenActionsTab && (
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onOpenActionsTab();
                  }}
                  className="px-2 py-1 rounded-lg bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/45 text-[10.5px] font-bold text-[#e0b86e] cursor-pointer"
                >
                  Elçi &amp; Eylemler →
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[#0a0806] border border-[#3a3126] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                activePlayerWar || bilateralScore <= -25
                  ? 'bg-rose-500'
                  : bilateralScore >= 25
                  ? 'bg-emerald-500'
                  : 'bg-[#caa15a]'
              }`}
              style={{ width: `${bilateralMeterPct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {bilateralTreaties.length === 0 ? (
                <span className="text-[#9b8e78] italic">
                  Aranızda aktif antlaşma bulunmuyor (Tarafsız).
                </span>
              ) : (
                bilateralTreaties.map((tLabel) => (
                  <span
                    key={tLabel}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                      tLabel === 'Aktif Savaş'
                        ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                        : 'bg-[#211910] border-[#caa15a]/45 text-[#f3ead7]'
                    }`}
                  >
                    {tLabel}
                  </span>
                ))
              )}
            </div>
            {personalityName && (
              <span
                title={personalityDesc || undefined}
                className="text-[10.5px] text-[#b2a58f]"
              >
                Tutum: <strong className="text-[#e0bc78]">{personalityName}</strong>
              </span>
            )}
          </div>
        </section>
      )}

      {summary.overlord && (
        <section className="rounded-xl bg-[#16110c] border border-[#c89d54]/45 p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#e0b86e]">
            <AoH3PaintedEmblem
              id="vassal"
              size="sm"
              fallback={<Crown className="w-3.5 h-3.5 text-amber-400" />}
            />
            <span>Bağlı Olduğu Üst Devlet (Metbu)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onSelectInspectedNation(summary.overlord!.id);
            }}
            className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#1d1812] hover:bg-[#2a2219] border border-[#45392a] text-xs font-bold text-[#fbf4e4] cursor-pointer"
          >
            <NationFlagCanvasBadge
              nationId={summary.overlord.id}
              flagCode={summary.overlord.flagCode}
              color={summary.overlord.color}
              width={26}
              height={17}
            />
            <span>{cleanNationName(summary.overlord.name)}</span>
          </button>
        </section>
      )}

      {/* Active diplomatic status categories (non-empty only so the board stays readable) */}
      {activeCards.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {activeCards.map((card) => (
            <DiplomacySectionCard
              key={card.key}
              sectionKey={card.key}
              title={card.title}
              emblemId={card.emblemId}
              fallbackIcon={card.fallbackIcon}
              entries={card.entries}
              accentClass={card.accentClass}
              onSelectNation={onSelectInspectedNation}
              formatBadgeStat={card.formatBadgeStat}
            />
          ))}
        </div>
      ) : (
        <section className="rounded-xl bg-[#13110e] border border-[#342d24] p-3 text-xs text-[#9b8e78] italic">
          Bu devletin şu anda aktif savaşı, ittifakı veya belirgin diplomatik kutuplaşması yok.
        </section>
      )}

      {/* Conquered & Annexed Nations Ledger */}
      {summary.conqueredNations.length > 0 && (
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
          <div className="flex flex-wrap gap-1.5">
            {summary.conqueredNations.map((item) => {
              const name = cleanNationName(item.nation.name);
              const detail = item.isEliminated
                ? `İlhak (${item.capturedProvinceCount})`
                : `+${item.capturedProvinceCount} eyalet`;
              return (
                <div
                  key={item.nation.id}
                  title={`${name} · ${detail}`}
                  aria-label={`${name} · ${detail}`}
                  className="px-2 py-1 rounded-lg bg-[#1d1812] border border-[#c89d54]/35 inline-flex items-center gap-1.5 text-[11px]"
                >
                  <NationFlagCanvasBadge
                    nationId={item.nation.id}
                    flagCode={item.nation.flagCode}
                    color={item.nation.color}
                    width={24}
                    height={16}
                  />
                  <span className="font-semibold text-[#f3ead7] truncate max-w-[110px]">
                    {name}
                  </span>
                  <span className="font-mono-num text-[10px] text-[#e0b86e]">
                    {detail}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {emptyCards.length > 0 && (
        <div className="rounded-xl bg-[#120f0c] border border-[#2a241c] px-3 py-2 text-[10.5px] text-[#8e806a]">
          <span className="font-bold text-[#a99a82]">Boş Kategoriler (0): </span>
          {emptyCards.map((c) => c.title).join(' · ')}
        </div>
      )}
    </div>
  );
};

