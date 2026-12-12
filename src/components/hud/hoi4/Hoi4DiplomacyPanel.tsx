import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { CommandDrawersProps } from '../../drawers/drawerTypes';
import { DiplomaticCapacityStrip } from '../../drawers/diplomacy/DiplomaticCapacityStrip';
import { VassalManagementSection } from '../../drawers/diplomacy/VassalManagementSection';
import { describePactCapacity } from '../../../engine/actions/diplomacy/pactCapacityRules';
import { getOrCreateRelation, isAtWar } from '../../../engine/simulationEngine';
import { calculateWarPeaceBudget } from '../../../engine/diplomacyAndWarActions';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { cleanNationName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { DiplomaticActionType } from '../../../types/game';
import {
  AttackSwordEmblem,
  DefenseShieldEmblem,
  DiplomacyHandshakeEmblem,
  TradeScaleEmblem,
} from './Hoi4TacticalIcons';

export const Hoi4DiplomacyPanel: React.FC<CommandDrawersProps> = ({
  onClose,
  playerNation,
  territories,
  nations,
  relations,
  wars,
  movements,
  onPeaceDeal,
  onSelectTerritory,
  onInspectNation,
  onOpenWarModal,
  onDiplomaticAction,
  onSetVassalPolicy,
  onPacifyVassal,
  onReleaseVassal,
  tick = 0,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'ALLIES' | 'NEIGHBORS' | 'WARS'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNationId, setSelectedNationId] = useState<string | null>(null);

  const { provsByNation, troopByNation, neighborIds } = useMemo(() => {
    const provs = new Map<string, number>();
    const troops = new Map<string, number>();
    const neighbors = new Set<string>();
    for (const t of Object.values(territories)) {
      if (!t) continue;
      provs.set(t.ownerId, (provs.get(t.ownerId) || 0) + 1);
      troops.set(t.ownerId, (troops.get(t.ownerId) || 0) + (t.garrison || 0));
      if (t.ownerId === playerNation.id) {
        for (const nbId of t.neighbors) {
          const nbOwner = territories[nbId]?.ownerId;
          if (nbOwner && nbOwner !== playerNation.id) neighbors.add(nbOwner);
        }
      }
    }
    for (const mv of movements) {
      troops.set(mv.ownerId, (troops.get(mv.ownerId) || 0) + mv.troops);
    }
    return { provsByNation: provs, troopByNation: troops, neighborIds: neighbors };
  }, [territories, movements, playerNation.id]);

  const playerCapacity = useMemo(
    () => describePactCapacity({ nation: playerNation, territories, relations, nations }),
    [playerNation, territories, relations, nations]
  );

  const orderedNations = useMemo(() => {
    const list = Object.values(nations)
      .filter((n) => n && n.id !== playerNation.id && !n.isEliminated)
      .filter((n) => {
        const rel = getOrCreateRelation(relations, playerNation.id, n.id);
        if (filter === 'ALLIES') return Boolean(rel.isAllied || rel.allianceType || n.vassalOf === playerNation.id);
        if (filter === 'NEIGHBORS') return neighborIds.has(n.id);
        if (filter === 'WARS') return Boolean(isAtWar(wars, playerNation.id, n.id) || rel.score < -15);
        return true;
      })
      .sort((a, b) => {
        const aw = isAtWar(wars, playerNation.id, a.id) ? 1 : 0;
        const bw = isAtWar(wars, playerNation.id, b.id) ? 1 : 0;
        if (aw !== bw) return bw - aw;
        return (provsByNation.get(b.id) || 0) - (provsByNation.get(a.id) || 0);
      });

    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    if (!q) return list;
    return list.filter((n) => cleanNationName(n.name).toLocaleLowerCase('tr-TR').includes(q));
  }, [nations, playerNation.id, relations, filter, neighborIds, wars, provsByNation, searchQuery]);

  const activeTarget =
    (selectedNationId && nations[selectedNationId] && !nations[selectedNationId].isEliminated
      ? nations[selectedNationId]
      : orderedNations[0]) || null;

  const targetRel = activeTarget
    ? getOrCreateRelation(relations, playerNation.id, activeTarget.id)
    : null;
  const activeWar = activeTarget ? isAtWar(wars, playerNation.id, activeTarget.id) : undefined;
  const warScore = activeWar
    ? calculateWarPeaceBudget(activeWar, playerNation.id, territories).warBalanceScore
    : 0;

  const playerTroops = troopByNation.get(playerNation.id) || 0;
  const targetTroops = activeTarget ? troopByNation.get(activeTarget.id) || 0 : 0;
  const playerProvs = provsByNation.get(playerNation.id) || 0;
  const targetProvs = activeTarget ? provsByNation.get(activeTarget.id) || 0 : 0;

  const relScore = targetRel?.score ?? 0;
  const relFillPct = Math.max(4, Math.min(100, Math.round(((relScore + 100) / 200) * 100)));

  const triggerAction = (action: DiplomaticActionType) => {
    if (!activeTarget) return;
    if (action === 'DECLARE_WAR') {
      sound.playWarHorn();
    } else if (
      action === 'DEFENSIVE_PACT' ||
      action === 'OFFENSIVE_PACT' ||
      action === 'TRADE' ||
      action === 'NON_AGGRESSION' ||
      action === 'MILITARY_ACCESS'
    ) {
      sound.playTreaty();
    } else {
      sound.playDiplomaticAlert();
    }
    onDiplomaticAction(activeTarget.id, action);
  };

  return (
    <div
      data-testid="hoi4-diplomacy-panel"
      className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs text-slate-100"
    >
      {/* Column 1: Search, Filters & Compact Country List */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-2.5 space-y-2 flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-1.5">
          <span className="font-extrabold uppercase tracking-wide text-sky-200 flex items-center gap-1.5">
            <DiplomacyHandshakeEmblem className="w-4 h-4" />
            <span>Ülkeler ({orderedNations.length})</span>
          </span>
          <span className="font-mono-num text-[10.5px] text-amber-300 font-bold">
            {(playerNation.diplomacyPoints ?? 100).toFixed(0)} DP · AE {Math.round(playerNation.aggressiveExpansion)}
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ülke ara..."
            data-testid="diplo-search-input"
            className="w-full pl-8 pr-7 py-1.5 rounded bg-[#0c1017] border border-slate-700 focus:border-sky-400 focus:outline-none text-xs text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Aramayı temizle"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'ALL' as const, label: 'Tümü' },
              { id: 'ALLIES' as const, label: 'İttifak' },
              { id: 'NEIGHBORS' as const, label: 'Komşu' },
              { id: 'WARS' as const, label: 'Savaş' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`diplo-filter-${f.id}`}
              onClick={() => setFilter(f.id)}
              className={`py-1 rounded text-[10.5px] font-bold border cursor-pointer ${
                filter === f.id
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'bg-[#0e131b] border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="space-y-1 max-h-[340px] overflow-y-auto pr-0.5">
          {orderedNations.map((n) => {
            const rel = getOrCreateRelation(relations, playerNation.id, n.id);
            const war = isAtWar(wars, playerNation.id, n.id);
            const isSel = activeTarget?.id === n.id;
            return (
              <button
                key={n.id}
                type="button"
                data-testid={`diplo-inspect-${n.id}`}
                onClick={() => {
                  sound.playClick();
                  setSelectedNationId(n.id);
                }}
                className={`w-full px-2 py-1.5 rounded border flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-sky-950/70 border-sky-400'
                    : war
                    ? 'bg-rose-950/35 border-rose-500/50'
                    : 'bg-[#0e131b] border-slate-700/65 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <NationFlagCanvasBadge
                    nationId={n.id}
                    flagCode={n.flagCode}
                    color={n.color}
                    width={28}
                    height={18}
                  />
                  <span className="font-bold truncate">{cleanNationName(n.name)}</span>
                </div>
                <span
                  className={`font-mono-num text-[10.5px] font-extrabold shrink-0 ${
                    war
                      ? 'text-rose-400'
                      : rel.isAllied || rel.allianceType
                      ? 'text-emerald-400'
                      : rel.score >= 20
                      ? 'text-emerald-300'
                      : rel.score <= -20
                      ? 'text-rose-300'
                      : 'text-slate-300'
                  }`}
                >
                  {war ? 'SAVAŞ' : rel.isAllied || rel.allianceType ? 'İTTİFAK' : rel.score > 0 ? `+${rel.score}` : rel.score}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Column 2: Selected Nation Dossier & Comparative Bars */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2.5 flex flex-col">
        {activeTarget ? (
          <>
            <div className="flex items-center gap-2.5 border-b border-slate-700/70 pb-2">
              <NationFlagCanvasBadge
                nationId={activeTarget.id}
                flagCode={activeTarget.flagCode}
                color={activeTarget.color}
                className="w-14 h-9 rounded border border-slate-500 shrink-0 block"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold text-white truncate">
                  {cleanNationName(activeTarget.name)}
                </div>
                <div className="text-[10.5px] text-slate-300 truncate">
                  {activeTarget.ruler?.name || 'Devlet Konseyi'} · {activeTarget.ideology}
                </div>
              </div>
            </div>

            {/* Relation Score Meter */}
            <div className="p-2.5 rounded bg-[#0d1219] border border-slate-700/70 space-y-1.5">
              <div className="flex justify-between text-[11px] font-bold">
                <span className="text-slate-300">Diplomatik İlişkiler</span>
                <span
                  className={`font-mono-num ${
                    relScore >= 20 ? 'text-emerald-400' : relScore <= -20 ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {relScore > 0 ? `+${relScore}` : relScore} / 100
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-900 border border-slate-700 overflow-hidden">
                <div
                  className={`h-full ${
                    relScore >= 0 ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${relFillPct}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5 text-[10px]">
                {activeWar && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-950 border border-rose-500 text-rose-200 font-bold">
                    Aktif Savaş ({warScore > 0 ? `+${warScore}` : warScore}%)
                  </span>
                )}
                {targetRel?.hasNonAggression && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-950 border border-sky-500 text-sky-200 font-bold">
                    Saldırmazlık
                  </span>
                )}
                {targetRel?.hasTradeAgreement && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500 text-emerald-200 font-bold">
                    Ticaret Antlaşması
                  </span>
                )}
                {targetRel?.hasMilitaryAccess && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500 text-amber-200 font-bold">
                    Askerî Geçiş
                  </span>
                )}
              </div>
            </div>

            {/* Comparative Strength Bars */}
            <div className="p-2.5 rounded bg-[#0d1219] border border-slate-700/70 space-y-2 text-[10.5px]">
              <div className="font-bold uppercase text-slate-400">Güç Karşılaştırması</div>
              <div className="space-y-1">
                <div className="flex justify-between font-mono-num">
                  <span>Askerî Güç</span>
                  <span className="text-sky-300">
                    Siz {formatTroopsShort(playerTroops)} vs {formatTroopsShort(targetTroops)}
                  </span>
                </div>
                <div className="h-2 rounded bg-slate-900 overflow-hidden flex">
                  <div
                    className="bg-sky-500 h-full"
                    style={{
                      width: `${Math.max(10, Math.min(90, Math.round((playerTroops / Math.max(1, playerTroops + targetTroops)) * 100)))}%`,
                    }}
                  />
                  <div className="bg-rose-500 flex-1 h-full" />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-mono-num">
                  <span>Eyalet Sayısı</span>
                  <span className="text-amber-300">
                    Siz {playerProvs} vs {targetProvs}
                  </span>
                </div>
                <div className="h-2 rounded bg-slate-900 overflow-hidden flex">
                  <div
                    className="bg-amber-400 h-full"
                    style={{
                      width: `${Math.max(10, Math.min(90, Math.round((playerProvs / Math.max(1, playerProvs + targetProvs)) * 100)))}%`,
                    }}
                  />
                  <div className="bg-slate-600 flex-1 h-full" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1 mt-auto">
              <button
                type="button"
                onClick={() => onInspectNation?.(activeTarget.id)}
                className="min-h-[36px] px-2 rounded bg-[#1d2531] hover:bg-slate-700 border border-slate-500 text-slate-100 font-bold cursor-pointer"
              >
                Detaylı Dosya
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeTarget.capitalTerritoryId) {
                    onSelectTerritory(activeTarget.capitalTerritoryId);
                    onClose();
                  }
                }}
                className="min-h-[36px] px-2 rounded bg-[#1d2531] hover:bg-slate-700 border border-slate-500 text-sky-200 font-bold cursor-pointer"
              >
                Başkente Git
              </button>
            </div>
          </>
        ) : (
          <div className="p-6 text-center text-slate-400">Devlet seçin.</div>
        )}
      </section>

      {/* Column 3: 2-Column HOI4 Action Grid + Capacity */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2.5 flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-1.5">
          <span className="font-extrabold uppercase tracking-wide text-amber-200">
            Diplomatik İşlemler
          </span>
          <DiplomaticCapacityStrip capacity={playerCapacity} />
        </div>

        {activeTarget && (
          <div className="grid grid-cols-2 gap-1.5">
            {activeWar ? (
              <button
                type="button"
                onClick={() => {
                  if (onOpenWarModal) onOpenWarModal(activeWar.id);
                  else onPeaceDeal(activeWar.id, 'WHITE_PEACE');
                }}
                className="col-span-2 min-h-[38px] px-3 rounded bg-amber-600/90 hover:bg-amber-500 border border-amber-300 text-slate-950 font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Barış Konferansı &amp; Savaş Özeti</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => triggerAction('DECLARE_WAR')}
                className="col-span-2 min-h-[38px] px-3 rounded bg-rose-900/90 hover:bg-rose-800 border border-rose-400/70 text-rose-50 font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <AttackSwordEmblem className="w-4 h-4" />
                <span>Savaş İlan Et</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => triggerAction('IMPROVE')}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-slate-600 text-emerald-200 font-bold cursor-pointer"
            >
              İlişki Geliştir
            </button>
            <button
              type="button"
              onClick={() => triggerAction('INSULT')}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-slate-600 text-rose-200 font-bold cursor-pointer"
            >
              Nota / Hakaret
            </button>
            <button
              type="button"
              onClick={() => triggerAction('DEFENSIVE_PACT')}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-slate-600 text-sky-200 font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <DefenseShieldEmblem className="w-3.5 h-3.5" />
              <span>Savunma Paktı</span>
            </button>
            <button
              type="button"
              onClick={() => triggerAction('OFFENSIVE_PACT')}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-slate-600 text-amber-200 font-bold cursor-pointer"
            >
              Tam İttifak
            </button>
            <button
              type="button"
              onClick={() => triggerAction('TRADE')}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-slate-600 text-emerald-200 font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <TradeScaleEmblem className="w-3.5 h-3.5" />
              <span>Ticaret Antlaşması</span>
            </button>
            <button
              type="button"
              onClick={() => triggerAction('NON_AGGRESSION')}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold cursor-pointer"
            >
              Saldırmazlık
            </button>
            <button
              type="button"
              onClick={() => triggerAction('MILITARY_ACCESS')}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold cursor-pointer"
            >
              Askerî Geçiş
            </button>
            <button
              type="button"
              onClick={() => triggerAction('EMBARGO')}
              className="min-h-[36px] px-2 rounded bg-[#18202c] hover:bg-slate-700 border border-slate-600 text-rose-300 font-bold cursor-pointer"
            >
              {targetRel?.hasEmbargo ? 'Ambargo Kaldır' : 'Ambargo Uygula'}
            </button>
          </div>
        )}

        <VassalManagementSection
          playerNation={playerNation}
          nations={nations}
          territories={territories}
          relations={relations}
          wars={wars}
          currentTick={tick}
          onSetVassalPolicy={onSetVassalPolicy}
          onPacifyVassal={onPacifyVassal}
          onReleaseVassal={onReleaseVassal}
          onDiplomaticAction={onDiplomaticAction}
        />
      </section>
    </div>
  );
};
