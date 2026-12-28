import React from 'react';
import { Expand, MapPin, RotateCcw, Sparkles, Users, X } from 'lucide-react';
import type { ActiveWar, Nation, Territory } from '../../../types/game';
import type { PeaceConferenceRequest } from '../../../engine/diplomacyAndWarActions';
import { PEACE_TERRITORY_DEMAND_MIN_SCORE } from '../../../engine/diplomacyAndWarActions';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { sound } from '../../../utils/soundEngine';
import { AoH3PeaceTreatyBoard } from './AoH3PeaceTreatyBoard';
import { ModalInlineFeedbackRibbon } from './ModalInlineFeedbackRibbon';

export interface LiveMapPeaceDockProps {
  war: ActiveWar;
  playerWars: ActiveWar[];
  playerNation: Nation;
  enemyNation: Nation;
  enemyAllies?: Nation[];
  /** Savaşta bizim cephesimizdeki müttefikler (barış dock'ında kendi müttefiklerimiz de görünsün). */
  ourAllies?: Nation[];
  territories: Record<string, Territory>;
  warBalanceScore: number;
  effectivePeaceScore: number;
  ourCasualties: number;
  enemyCasualties: number;
  callableAllies: Nation[];
  availableBudget: number;
  maxBudgetCapacity: number;
  spentPoints: number;
  canDemandTerritory: boolean;
  isOverBudget: boolean;
  selectedTerritoryIds: string[];
  provinceCostById: Record<string, number>;
  provincePointCost: number;
  projectedAE: number;
  triggersCoalition: boolean;
  remainingProvincesCount: number;
  canFullAnnexUnconditionally: boolean;
  unconditionalFullAnnexSelected: boolean;
  isPlayerWarLeader: boolean;
  hasAnyDemand: boolean;
  hasTerritoryDemand: boolean;
  demandVassal: boolean;
  demandTribute: boolean;
  demandReparations: boolean;
  demandArmyCap: boolean;
  occupiedCount: number;
  claimableCount: number;
  onSelectWar: (warId: string) => void;
  onToggleProvince: (territoryId: string) => void;
  onSuggestProvinces: () => void;
  onSelectOccupied: () => void;
  onClearProvinces: () => void;
  onToggleFullAnnex: () => void;
  onToggleVassal: () => void;
  onToggleTribute: () => void;
  onToggleReparations: () => void;
  onToggleArmyCap: () => void;
  onSubmitDemands: () => void;
  onResolvePeaceConference: (request: PeaceConferenceRequest) => void;
  onCallAllyToWar: (warId: string, allyNationId: string) => void;
  onExpandFullView: () => void;
  onClose: () => void;
  toastMessage?: string | null;
  onDismissToast?: () => void;
}

export const LiveMapPeaceDock: React.FC<LiveMapPeaceDockProps> = ({
  war,
  playerWars,
  playerNation,
  enemyNation,
  enemyAllies = [],
  ourAllies = [],
  territories,
  warBalanceScore,
  effectivePeaceScore,
  ourCasualties,
  enemyCasualties,
  callableAllies,
  availableBudget,
  maxBudgetCapacity,
  spentPoints,
  canDemandTerritory,
  isOverBudget,
  selectedTerritoryIds,
  provinceCostById,
  provincePointCost,
  projectedAE,
  triggersCoalition,
  remainingProvincesCount,
  canFullAnnexUnconditionally,
  unconditionalFullAnnexSelected,
  isPlayerWarLeader,
  hasAnyDemand,
  hasTerritoryDemand,
  demandVassal,
  demandTribute,
  demandReparations,
  demandArmyCap,
  occupiedCount,
  claimableCount,
  onSelectWar,
  onToggleProvince,
  onSuggestProvinces,
  onSelectOccupied,
  onClearProvinces,
  onToggleFullAnnex,
  onToggleVassal,
  onToggleTribute,
  onToggleReparations,
  onToggleArmyCap,
  onSubmitDemands,
  onResolvePeaceConference,
  onCallAllyToWar,
  onExpandFullView,
  onClose,
  toastMessage,
  onDismissToast,
}) => {
  const canSignDemands =
    hasAnyDemand &&
    !isOverBudget &&
    (!hasTerritoryDemand || canDemandTerritory) &&
    (effectivePeaceScore >= 25 || (hasTerritoryDemand && canDemandTerritory));

  return (
    <div
      data-testid="live-map-peace-dock"
      className="pointer-events-none fixed inset-0 z-[70] flex items-stretch justify-start p-2 sm:p-3 [@media(max-height:540px)_and_(orientation:landscape)]:p-1.5 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))]"
    >
      <aside
        role="dialog"
        aria-modal="false"
        aria-label="Barış Konferansı"
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        className="pointer-events-auto w-[min(370px,92vw)] [@media(max-height:540px)_and_(orientation:landscape)]:w-[min(330px,46vw)] max-h-full bg-[#15110d]/95 backdrop-blur-md border border-[#caa15a]/55 rounded-2xl [@media(max-height:540px)_and_(orientation:landscape)]:rounded-xl shadow-[0_14px_44px_rgba(0,0,0,0.78)] flex flex-col overflow-hidden text-[#f3ead7]"
      >
        {/* Top Dock Header */}
        <div className="px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 bg-[#1b150f] border-b border-[#caa15a]/35 flex items-center justify-between gap-1.5 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <NationFlagCanvasBadge
              nationId={playerNation.id}
              flagCode={playerNation.flagCode}
              color={playerNation.color}
              width={22}
              height={15}
            />
            <AoH3GlyphSvg name="sword" className="w-3 h-3 text-[#e0b86e] shrink-0" />
            <NationFlagCanvasBadge
              nationId={enemyNation.id}
              flagCode={enemyNation.flagCode}
              color={enemyNation.color}
              width={22}
              height={15}
            />
            <span className="font-display text-xs font-bold text-[#faf3e3] truncate">
              Barış Konferansı
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {playerWars.length > 1 && (
              <select
                value={war.id}
                onChange={(e) => {
                  sound.playClick();
                  onSelectWar(e.target.value);
                }}
                aria-label="Aktif savaş seç"
                className="max-w-[90px] px-1.5 py-0.5 rounded-md bg-[#100d09] border border-[#caa15a]/40 text-[10px] font-bold text-[#e0b86e]"
              >
                {playerWars.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              data-testid="peace-expand-full-btn"
              onClick={() => {
                sound.playClick();
                onExpandFullView();
              }}
              title="Geniş Savaş & Koalisyon Görünümü"
              className="px-1.5 py-1 rounded-lg bg-[#231b12] hover:bg-[#31261a] border border-[#caa15a]/35 text-[10px] font-bold text-[#e6c580] inline-flex items-center gap-1 cursor-pointer"
            >
              <Expand className="w-3 h-3" />
              <span className="hidden sm:inline">Detay</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Barış konferansını kapat"
              className="w-7 h-7 rounded-lg bg-[#100d09] hover:bg-[#241c13] border border-[#caa15a]/30 flex items-center justify-center text-[#d8cbb5] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <ModalInlineFeedbackRibbon compact testId="peace-live-inline-feedback" message={toastMessage} onDismiss={onDismissToast} />

        {/* Scrollable Dock Content: Tools + Casualties/Allies + Treaty Board + Selected Provinces */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch]">
          {/* Interactive Real-Map Selection Instruction + Quick Tools */}
          <div className="px-2.5 py-1.5 bg-[#12171d]/90 border-b border-[#caa15a]/25 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[10px] text-[#e8d9b8] font-semibold">
              <MapPin className="w-3.5 h-3.5 text-[#f0c97a] shrink-0" />
              <span>Haritadan düşman eyaletlerine tıklayarak seç</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="peace-live-suggest-btn"
                disabled={!canDemandTerritory}
                onClick={onSuggestProvinces}
                className="px-2 py-0.5 rounded-md bg-[#2a2114] hover:bg-[#3b2e1b] disabled:opacity-40 border border-[#caa15a]/45 text-[10px] font-bold text-[#f0cf88] inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-2.5 h-2.5" />
                <span>Öner</span>
              </button>
              <button
                type="button"
                disabled={!canDemandTerritory || occupiedCount === 0}
                onClick={onSelectOccupied}
                className="px-2 py-0.5 rounded-md bg-[#1f1a13] hover:bg-[#2c2419] disabled:opacity-40 border border-[#caa15a]/30 text-[10px] font-semibold text-[#e3d4b4] cursor-pointer"
              >
                İşgal ({occupiedCount}/{claimableCount})
              </button>
              {selectedTerritoryIds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearProvinces}
                  title="Seçili eyaletleri temizle"
                  className="p-1 rounded-md bg-[#1f1812] hover:bg-[#2e2218] border border-[#caa15a]/30 text-[#c9b799] cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          </div>

          <section
            data-testid="peace-live-war-summary"
            aria-label="Savaş kayıpları ve müttefikler"
            className="px-2.5 py-1.5 bg-[#17130f] border-b border-[#caa15a]/25 space-y-1.5"
          >
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div data-testid="peace-live-our-casualties" className="rounded-lg bg-[#211a12] border border-[#caa15a]/25 px-2 py-1 text-[#e6c580]">
                Bizim cephe kayıpları: <strong className="font-mono-num">{ourCasualties.toLocaleString('tr-TR')}</strong>
              </div>
              <div data-testid="peace-live-enemy-casualties" className="rounded-lg bg-rose-950/35 border border-rose-500/25 px-2 py-1 text-rose-200">
                Karşı cephe kayıpları: <strong className="font-mono-num">{enemyCasualties.toLocaleString('tr-TR')}</strong>
              </div>
            </div>

            <div
              data-testid="peace-live-our-allies"
              className="flex items-center gap-1.5 min-w-0"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300 shrink-0">
                <Users className="w-3 h-3" />
                <span>Bizim müttefikler{ourAllies.length > 0 ? ` (${ourAllies.length})` : ''}</span>
              </span>
              {ourAllies.length === 0 ? (
                <span className="text-[10px] text-[#9b8e78] truncate">Yalnız savaşıyoruz</span>
              ) : (
                <div className="flex items-center gap-1 overflow-x-auto min-w-0 no-scrollbar">
                  {ourAllies.map((ally) => (
                    <span
                      key={ally.id}
                      data-testid={`peace-live-our-ally-${ally.id}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-950/45 border border-emerald-500/30 text-[10px] font-semibold text-emerald-100 whitespace-nowrap shrink-0"
                    >
                      <NationFlagCanvasBadge nationId={ally.id} flagCode={ally.flagCode} color={ally.color} width={16} height={11} />
                      <span className="max-w-[88px] truncate">{ally.name.replace(/\s*\((1440|2026)\)\s*$/, '')}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div
              data-testid="peace-live-enemy-allies"
              className="flex items-center gap-1.5 min-w-0"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-300 shrink-0">
                <AoH3GlyphSvg name="sword" className="w-3 h-3" />
                <span>Düşman müttefikleri{enemyAllies.length > 0 ? ` (${enemyAllies.length})` : ''}</span>
              </span>
              {enemyAllies.length === 0 ? (
                <span className="text-[10px] text-[#9b8e78] truncate">Yalnız savaşıyor</span>
              ) : (
                <div className="flex items-center gap-1 overflow-x-auto min-w-0 no-scrollbar">
                  {enemyAllies.map((ally) => (
                    <span
                      key={ally.id}
                      data-testid={`peace-live-enemy-ally-${ally.id}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-950/45 border border-rose-500/30 text-[10px] font-semibold text-rose-100 whitespace-nowrap shrink-0"
                    >
                      <NationFlagCanvasBadge nationId={ally.id} flagCode={ally.flagCode} color={ally.color} width={16} height={11} />
                      <span className="max-w-[88px] truncate">{ally.name.replace(/\s*\((1440|2026)\)\s*$/, '')}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-200 shrink-0">
                <Users className="w-3 h-3" /> Müttefik çağır
              </span>
              {callableAllies.length === 0 ? (
                <span className="text-[10px] text-[#9b8e78] truncate">Uygun müttefik yok</span>
              ) : (
                <div className="flex items-center gap-1 overflow-x-auto min-w-0 no-scrollbar">
                  {callableAllies.map((ally) => (
                    <button
                      key={ally.id}
                      type="button"
                      data-testid={`peace-live-call-ally-${ally.id}`}
                      aria-label={`${ally.name} ülkesini savaşa çağır`}
                      onClick={() => {
                        sound.playClick();
                        onCallAllyToWar(war.id, ally.id);
                      }}
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md bg-[#121a20] hover:bg-[#192832] border border-sky-400/30 text-[10px] font-semibold text-sky-100 whitespace-nowrap cursor-pointer shrink-0"
                    >
                      <NationFlagCanvasBadge nationId={ally.id} flagCode={ally.flagCode} color={ally.color} width={16} height={11} />
                      <span className="max-w-[88px] truncate">{ally.name.replace(/\s*\((1440|2026)\)\s*$/, '')}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          <div className="p-2 space-y-2">
            <AoH3PeaceTreatyBoard
              embedded
            playerNation={playerNation}
            enemyNation={enemyNation}
            territories={territories}
            warBalanceScore={warBalanceScore}
            effectivePeaceScore={effectivePeaceScore}
            availableBudget={availableBudget}
            maxBudgetCapacity={maxBudgetCapacity}
            spentPoints={spentPoints}
            canDemandTerritory={canDemandTerritory}
            isOverBudget={isOverBudget}
            selectedProvinceCount={selectedTerritoryIds.length}
            provincePointCost={provincePointCost}
            projectedAE={projectedAE}
            triggersCoalition={triggersCoalition}
            remainingProvincesCount={remainingProvincesCount}
            canFullAnnexUnconditionally={canFullAnnexUnconditionally}
            unconditionalFullAnnexSelected={unconditionalFullAnnexSelected}
            demandVassal={demandVassal}
            demandTribute={demandTribute}
            demandReparations={demandReparations}
            demandArmyCap={demandArmyCap}
            onToggleFullAnnex={onToggleFullAnnex}
            onToggleVassal={onToggleVassal}
            onToggleTribute={onToggleTribute}
            onToggleReparations={onToggleReparations}
            onToggleArmyCap={onToggleArmyCap}
          />

          {/* Selected Provinces List */}
          <div className="rounded-xl border border-[#caa15a]/25 bg-[#120e0a] p-2">
            <div className="flex items-center justify-between text-[10px] font-bold text-[#c7b38b] mb-1.5">
              <span>Haritadan Seçilen Eyaletler ({selectedTerritoryIds.length})</span>
              <span className="font-mono-num text-[#e6c580]">{provincePointCost} Puan</span>
            </div>
            {selectedTerritoryIds.length === 0 ? (
              <p className="text-[10px] text-[#8d7f6a] leading-snug">
                {canDemandTerritory
                  ? 'Sağdaki gerçek haritada düşman şehirlerine tıklayın; seçilenler altın rengiyle işaretlenir.'
                  : `Toprak almak için savaş skoru %${PEACE_TERRITORY_DEMAND_MIN_SCORE}+ olmalıdır (Şu an %${Math.round(warBalanceScore)}).`}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto pr-0.5">
                {selectedTerritoryIds.map((id) => {
                  const t = territories[id];
                  if (!t) return null;
                  const cost = provinceCostById[id] ?? 0;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onToggleProvince(id)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#2a2013] hover:bg-rose-950/70 border border-[#e0b86e]/50 text-[10px] text-[#faf1de] cursor-pointer"
                    >
                      <span className="truncate max-w-[115px]">{t.name}</span>
                      <span className="font-mono-num text-[9px] text-[#e0b86e]">{cost}P</span>
                      <X className="w-2.5 h-2.5 text-[#c7b38b]" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Compact Action Footer */}
        <div className="p-2 bg-[#18130e] border-t border-[#caa15a]/35 space-y-1.5 shrink-0">
          <button
            type="button"
            data-testid="peace-live-sign-btn"
            aria-disabled={!canSignDemands}
            onClick={onSubmitDemands}
            className={`w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] font-extrabold text-xs shadow-md flex items-center justify-center gap-1.5 cursor-pointer ${
              !canSignDemands ? 'opacity-50 hover:brightness-95' : 'hover:from-[#d9b26b] hover:to-[#ecc77f]'
            }`}
          >
            <AoH3GlyphSvg name={canSignDemands ? 'scroll' : 'lock'} className="w-3.5 h-3.5" />
            <span className="truncate">
              {unconditionalFullAnnexSelected
                ? `Tam İlhak Et (${selectedTerritoryIds.length} Eyalet)`
                : `Barış Teklifini Gönder (${spentPoints}/${availableBudget}P)`}
            </span>
          </button>

          <div className="grid grid-cols-3 gap-1.5">
            {!isPlayerWarLeader ? (
              <button
                type="button"
                onClick={() =>
                  onResolvePeaceConference({ warId: war.id, mode: 'SEPARATE_PEACE' })
                }
                className="min-h-[30px] px-2 py-1 rounded-lg bg-[#211a12] hover:bg-[#2c2318] border border-[#caa15a]/40 text-[#f3ead7] font-bold text-[10px] cursor-pointer truncate"
              >
                Ayrı Ateşkes
              </button>
            ) : (
              <button
                type="button"
                data-testid="peace-live-white-peace-btn"
                aria-disabled={effectivePeaceScore < 25}
                onClick={() =>
                  onResolvePeaceConference({ warId: war.id, mode: 'WHITE_PEACE' })
                }
                className={`min-h-[30px] px-2 py-1 rounded-lg bg-[#211a12] hover:bg-[#2c2318] border border-[#caa15a]/35 text-[#f3ead7] font-bold text-[10px] cursor-pointer truncate ${
                  effectivePeaceScore < 25 ? 'opacity-50' : ''
                }`}
              >
                Galipsiz Barış
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onResolvePeaceConference({ warId: war.id, mode: 'SURRENDER' })
              }
              className="min-h-[30px] px-2 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 font-bold text-[10px] cursor-pointer truncate"
            >
              Teslim Ol
            </button>
            <button
              type="button"
              data-testid="peace-return-map-btn"
              onClick={onClose}
              className="min-h-[30px] px-2 py-1 rounded-lg bg-[#120e0b] hover:bg-[#1e1813] border border-[#caa15a]/35 text-[#e6d7bd] font-semibold text-[10px] cursor-pointer truncate"
            >
              Haritaya Dön
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
