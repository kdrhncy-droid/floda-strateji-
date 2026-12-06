import React, { useState } from 'react';
import { computeNationTechMetrics } from '../../../data/world2026Data';
import {
  calculateProvincePurchasePrice,
  calculateWarPeaceBudget,
  canAcceptLandPurchase,
} from '../../../engine/diplomacyAndWarActions';
import {
  AI_PERSONALITY_META,
  resolveNationAiPersonality,
} from '../../../engine/seasonSupplyAndAiProfile';
import {
  computeNationEconomySummary,
  getOrCreateRelation,
} from '../../../engine/simulationEngine';
import {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../../../types/game';
import { cleanNationName, cleanProvinceName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import { EconomySourcesPopover, useLongPress } from '../../common/EconomySourcesPopover';
import { AoH3GlyphSvg, AoH3MenuBanner } from '../../illustrations/AoH3Illustrations';

interface ProvinceForeignSectionProps {
  selectedTerritory: Territory;
  selectedOwner: Nation;
  playerNation: Nation;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  activeWar: ActiveWar | undefined;
  hasSelectedIntel: boolean;
  wallHp: number;
  gameMode: GameModeId;
  onInspectNation?: (nationId: string) => void;
  onOpenWarModal?: (warId: string) => void;
  onSiegeBombardment: (territoryId: string, kind: 'ARTILLERY' | 'DRONE_RAID') => void;
  onOfferLandPurchase?: (territoryId: string) => void;
  onIssueProvinceUltimatum?: (territoryId: string) => void;
}

export const ProvinceForeignSection: React.FC<ProvinceForeignSectionProps> = ({
  selectedTerritory,
  selectedOwner,
  playerNation,
  territories,
  relations,
  activeWar,
  hasSelectedIntel,
  wallHp,
  gameMode,
  onInspectNation,
  onOpenWarModal,
  onSiegeBombardment,
  onOfferLandPurchase,
  onIssueProvinceUltimatum,
}) => {
  const [showForeignEconPopover, setShowForeignEconPopover] = useState(false);
  const foreignEconomyLongPress = useLongPress(() => {
    sound.playClick();
    setShowForeignEconPopover(true);
  });

  const rel = getOrCreateRelation(relations, playerNation.id, selectedOwner.id);
  const playerWarScore = activeWar
    ? calculateWarPeaceBudget(activeWar, playerNation.id, territories).warBalanceScore
    : null;
  const ownerPersonality = resolveNationAiPersonality(selectedOwner, territories);
  const personalityMeta = AI_PERSONALITY_META[ownerPersonality];
  const ownerProvs = Object.values(territories).filter(
    (t) => t && t.ownerId === selectedOwner.id
  );
  const ownerTotalArmy = ownerProvs.reduce((sum, t) => sum + (t.garrison || 0), 0);
  const ownerTech = computeNationTechMetrics(selectedOwner, territories, gameMode);
  const ownerEconomySummary = computeNationEconomySummary(selectedOwner, territories);
  const bordersPlayer = selectedTerritory.neighbors.some(
    (nId) => territories[nId]?.ownerId === playerNation.id
  );
  const purchasePrice = calculateProvincePurchasePrice(
    selectedTerritory,
    selectedOwner,
    rel.score
  );
  const purchaseCheck = canAcceptLandPurchase({
    territory: selectedTerritory,
    sellerNation: selectedOwner,
    sellerPersonality: ownerPersonality,
    relationScore: rel.score,
    sellerProvCount: ownerProvs.length,
  });

  return (
    <>
      <div className="bg-[#14100c] border border-[#caa15a]/40 rounded-2xl p-4 space-y-3.5">
        <AoH3MenuBanner
          artKey={activeWar ? 'FORTRESS' : 'COURT'}
          branch={activeWar ? 'MILITARY' : 'ADMINISTRATION'}
          icon={activeWar ? 'sword' : 'crown'}
          title={cleanNationName(selectedOwner.name)}
          subtitle={
            activeWar
              ? `Savaşta · Savaş Skoru ${
                  playerWarScore !== null && playerWarScore > 0
                    ? `+${playerWarScore}`
                    : playerWarScore ?? activeWar.attackerWarScore
                }%`
              : `${personalityMeta.name} · İlişki ${
                  rel.score > 0 ? `+${rel.score}` : rel.score
                }`
          }
        />

        <div
          data-testid="foreign-nation-intel-strip"
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center"
        >
          <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/25 p-2">
            <div className="text-[10px] text-[#b8a990] flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="gold" className="w-3 h-3 text-[#e0b86e]" />
              <span>Hazine</span>
            </div>
            <div className="font-mono-num text-xs font-bold text-[#e0b86e] mt-0.5">
              {Math.floor(selectedOwner.treasury).toLocaleString('tr-TR')} A
            </div>
          </div>

          <button
            type="button"
            data-testid="foreign-economy-hold-btn"
            onPointerDown={foreignEconomyLongPress.onPointerDown}
            onPointerUp={foreignEconomyLongPress.onPointerUp}
            onPointerLeave={foreignEconomyLongPress.onPointerLeave}
            onPointerCancel={foreignEconomyLongPress.onPointerCancel}
            onClick={() => {
              if (foreignEconomyLongPress.consumeLongPressFlag()) return;
              if (onInspectNation) {
                sound.playClick();
                onInspectNation(selectedOwner.id);
              }
            }}
            className="rounded-xl bg-[#1b1510] hover:bg-[#241c13] border border-[#caa15a]/35 p-2 text-center transition-colors cursor-pointer select-none"
          >
            <div className="text-[10px] text-[#b8a990] flex items-center justify-center gap-1">
              <AoH3PaintedEmblem
                id="nav_economy"
                size="2xs"
                fallback={<AoH3GlyphSvg name="caravan" className="w-3 h-3 text-[#e0b86e]" />}
              />
              <span>Ekonomi</span>
            </div>
            <div className="font-mono-num text-xs font-bold text-[#e0b86e] mt-0.5">
              {ownerEconomySummary.totalEconomy.toLocaleString('tr-TR')}
            </div>
          </button>

          <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/25 p-2">
            <div className="text-[10px] text-[#b8a990] flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="sword" className="w-3 h-3 text-[#e0b86e]" />
              <span>Ordu</span>
            </div>
            <div className="font-mono-num text-xs font-bold text-[#f3ead7] mt-0.5">
              {hasSelectedIntel ? formatTroopsShort(ownerTotalArmy) : '??? (Sis)'}
            </div>
          </div>

          <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/25 p-2">
            <div className="text-[10px] text-[#b8a990] flex items-center justify-center gap-1">
              <AoH3GlyphSvg name="science" className="w-3 h-3 text-[#e0b86e]" />
              <span>Tekno &amp; İl</span>
            </div>
            <div className="font-mono-num text-xs font-bold text-[#f3ead7] mt-0.5">
              Sv.{ownerTech.techLevel.toFixed(1)} · {ownerProvs.length}Ş
            </div>
          </div>
        </div>

        {onInspectNation && (
          <button
            type="button"
            data-testid="province-open-nation-diplomacy-btn"
            onClick={() => {
              sound.playClick();
              onInspectNation(selectedOwner.id);
            }}
            className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-xs sm:text-sm font-extrabold flex items-center justify-between shadow cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <AoH3PaintedEmblem
                id="nav_diplomacy"
                size="xs"
                fallback={<AoH3GlyphSvg name="globe" className="w-4 h-4 shrink-0" />}
              />
              <span className="truncate">
                {cleanNationName(selectedOwner.name)} Diplomasi Penceresi
              </span>
            </span>
            <AoH3GlyphSvg name="speed" className="w-4 h-4 shrink-0" />
          </button>
        )}

        {activeWar && (
          <div className="bg-rose-950/40 border border-rose-500/40 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-rose-200 inline-flex items-center gap-1.5">
                <AoH3PaintedEmblem
                  id="war"
                  size="2xs"
                  fallback={<AoH3GlyphSvg name="fortress" className="w-3.5 h-3.5 text-rose-300 shrink-0" />}
                />
                <span>{cleanProvinceName(selectedTerritory.name)} Kuşatma Harekatı</span>
              </span>
              <span className="font-mono-num text-xs font-bold text-[#e0b86e] inline-flex items-center gap-1">
                <AoH3GlyphSvg name="fortress" className="w-3 h-3" />
                <span>%{wallHp}</span>
              </span>
            </div>

            {selectedTerritory.siege && (() => {
              const siegePct = Math.max(0, Math.min(100, Math.round(selectedTerritory.siege.progress)));
              return (
                <div className="p-2 rounded-lg bg-[#14100c]/90 border border-[#caa15a]/40 space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-[#f3ead7] inline-flex items-center gap-1">
                      <AoH3GlyphSvg name="sword" className="w-3 h-3 text-[#e0b86e]" />
                      <span>
                        Kuşatma ({selectedTerritory.siege.attackerTroops.toLocaleString('tr-TR')})
                      </span>
                    </span>
                    <span className="font-mono-num text-[#e0b86e]">{siegePct}/100</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#b8862d] to-[#facc15]"
                      style={{ width: `${Math.max(siegePct > 0 ? 3 : 0, siegePct)}%` }}
                    />
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSiegeBombardment(selectedTerritory.id, 'ARTILLERY')}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#221a12] hover:bg-[#2c2217] border border-[#caa15a]/45 text-left transition-colors cursor-pointer flex items-center gap-2"
              >
                <AoH3GlyphSvg name="artillery" className="w-4 h-4 text-[#e0b86e] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f3ead7] truncate">
                    {gameMode === 'EMPIRES_1440' ||
                    gameMode === 'EMPIRES_1512' ||
                    gameMode === 'EMPIRES_1683'
                      ? 'Darbzen Topçu Ateşi'
                      : 'Topçu Bombardımanı'}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#e0b86e]">
                    180A · Sur -%35 &amp; Garnizon -%10
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSiegeBombardment(selectedTerritory.id, 'DRONE_RAID')}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#221a12] hover:bg-[#2c2217] border border-[#caa15a]/45 text-left transition-colors cursor-pointer flex items-center gap-2"
              >
                <AoH3GlyphSvg name="bolt" className="w-4 h-4 text-[#e0b86e] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f3ead7] truncate">
                    {gameMode === 'EMPIRES_1440' ||
                    gameMode === 'EMPIRES_1512' ||
                    gameMode === 'EMPIRES_1683'
                      ? 'Şahi Topu & Lağımcı'
                      : gameMode === 'WW2_1934'
                      ? 'Ağır Obüs & Hava Akını'
                      : 'SİHA & Nokta Baskını'}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#e0b86e]">
                    220A · 20 Nüfuz · Sur -%45
                  </div>
                </div>
              </button>
            </div>

            {onOpenWarModal && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onOpenWarModal(activeWar.id);
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-rose-900/60 hover:bg-rose-800/70 border border-rose-400/50 text-rose-100 text-xs font-bold flex items-center justify-between cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <AoH3GlyphSvg name="dove" className="w-3.5 h-3.5 text-rose-200" />
                  <span>Savaş &amp; Barış Konferansı Masası</span>
                </span>
                <AoH3GlyphSvg name="speed" className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>
        )}

        {!activeWar &&
          bordersPlayer &&
          (onOfferLandPurchase || onIssueProvinceUltimatum) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {onOfferLandPurchase && (
                <button
                  type="button"
                  data-testid="btn-land-purchase"
                  onClick={() => onOfferLandPurchase(selectedTerritory.id)}
                  title={purchaseCheck.reason}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1b1510] hover:bg-[#251d15] border border-[#caa15a]/35 text-left flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-bold text-[#f3ead7] truncate">
                      Eyaleti Satın Al
                    </div>
                    <div className="text-[10.5px] font-mono-num flex items-center gap-1 flex-wrap">
                      <span className="text-amber-300">
                        {purchasePrice.toLocaleString('tr-TR')}A
                      </span>
                      <span className="text-[#8e806a]">·</span>
                      <span
                        className={
                          purchaseCheck.willAccept
                            ? 'text-emerald-300 font-semibold'
                            : 'text-rose-300 font-semibold'
                        }
                      >
                        {purchaseCheck.willAccept ? 'Kabul' : 'Red'}
                      </span>
                    </div>
                  </div>
                  <AoH3GlyphSvg name="gold" className="w-4 h-4 text-[#e0b86e] shrink-0" />
                </button>
              )}

              {onIssueProvinceUltimatum && (
                <button
                  type="button"
                  data-testid="btn-province-ultimatum"
                  onClick={() => onIssueProvinceUltimatum(selectedTerritory.id)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-950/55 hover:bg-rose-900/65 border border-rose-500/45 text-left flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-bold text-rose-100 truncate">
                      Eyalet Ültimatomu
                    </div>
                    <div className="text-[10.5px] text-rose-300">
                      25 DP · Savaşsız İlhak
                    </div>
                  </div>
                  <AoH3GlyphSvg name="scroll" className="w-4 h-4 text-rose-300 shrink-0" />
                </button>
              )}
            </div>
          )}
      </div>

      <EconomySourcesPopover
        nation={showForeignEconPopover ? selectedOwner : null}
        territories={territories}
        onClose={() => setShowForeignEconPopover(false)}
      />
    </>
  );
};
