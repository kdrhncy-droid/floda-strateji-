import React from 'react';
import { X } from 'lucide-react';
import {
  ActiveBattle,
  ActiveSiege,
  GameModeId,
  Nation,
  Territory,
} from '../../../types/game';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { TERRAIN_INFO } from '../../../engine/core/terrainAndRulerHelpers';
import { computeArmyCombatQualityProfile } from '../../../engine/core/combatAndNavalCalc';
import { getProvinceWeather } from '../../../engine/seasonalWeatherEngine';
import { REBEL_DEFENDER_ID, REBEL_UI_NATION } from '../../../engine/core/rebelHelpers';
import { cleanNationName, cleanProvinceName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { computeHoi4BattleOddsPercent } from '../../../map/hoi4BattleDrawingsRenderer';
import {
  ArmorUnitBadgeSvg,
  ArtilleryUnitBadgeSvg,
  AttackSwordEmblem,
  InfantryUnitBadgeSvg,
  WarCrosshairsEmblem,
} from '../../hud/hoi4/Hoi4TacticalIcons';

export interface Hoi4BattleOverviewViewProps {
  dialogRef: React.RefObject<HTMLDivElement | null>;
  battle?: ActiveBattle | null;
  siege?: ActiveSiege | null;
  territory: Territory;
  playerNationId: string;
  nations: Record<string, Nation>;
  tick?: number;
  gameMode?: GameModeId;
  onClose: () => void;
  onApplyTacticalOrder?: (tactic: 'TURAN' | 'BOMBARD' | 'RETREAT') => void;
}

export const Hoi4BattleOverviewView: React.FC<Hoi4BattleOverviewViewProps> = ({
  dialogRef,
  battle,
  siege,
  territory,
  playerNationId,
  nations,
  tick = 0,
  gameMode,
  onClose,
  onApplyTacticalOrder,
}) => {
  if (!battle && !siege) return null;

  const attackerId = battle ? battle.attackerId : siege!.attackerId;
  const defenderId = battle ? battle.defenderId : siege!.defenderId;
  const attackerNation = nations[attackerId];
  const isRebelSuppression = defenderId === REBEL_DEFENDER_ID;
  const defenderNation =
    nations[defenderId] ?? (isRebelSuppression ? REBEL_UI_NATION : undefined);
  if (!attackerNation || !defenderNation) return null;

  const isPlayerAttacker = attackerId === playerNationId;
  const isPlayerDefender = defenderId === playerNationId;
  const isPlayerInvolved = isPlayerAttacker || isPlayerDefender;
  const canBombardSiegeWalls = !battle && Boolean(siege && siege.attackerId === playerNationId);
  const hasTacticalOrders =
    !isRebelSuppression && Boolean((battle && isPlayerInvolved) || canBombardSiegeWalls);

  const turanUsed = Boolean(
    battle && (isPlayerAttacker ? battle.attackerTuranUsed : battle.defenderTuranUsed)
  );
  const bombardUsed = Boolean(
    battle && (isPlayerAttacker ? battle.attackerBombardUsed : battle.defenderBombardUsed)
  );
  const siegeBombardCooldown =
    !battle && siege && siege.lastBombardTick !== undefined
      ? Math.max(0, 10 - (tick - siege.lastBombardTick))
      : 0;
  const playerTreasury = nations[playerNationId]?.treasury ?? 0;
  const bombardCost = battle ? 120 : 100;
  const cannotAffordBombard = playerTreasury < bombardCost;
  const enemyTroops = battle
    ? isPlayerAttacker
      ? battle.defenderTroops
      : battle.attackerTroops
    : 0;
  const belowFloor = Boolean(battle && enemyTroops <= 200);

  const terrainMeta = TERRAIN_INFO[territory.terrain || 'OVA'] || TERRAIN_INFO.OVA;
  const weather = getProvinceWeather(territory, tick, gameMode);
  const combatWidth = battle?.combatWidth || 25000;
  const attTroops = battle ? battle.attackerTroops : siege!.attackerTroops;
  const defTroops = battle ? battle.defenderTroops : territory.garrison;
  const attMorale = battle ? battle.attackerMorale ?? 100 : 100;
  const defMorale = battle ? battle.defenderMorale ?? 100 : 100;

  const attQ = computeArmyCombatQualityProfile({
    nation: attackerNation,
    units: battle?.attackerUnits,
    territory,
    isDefender: false,
    morale: attMorale,
  });
  const defQ = computeArmyCombatQualityProfile({
    nation: defenderNation,
    units: territory.units,
    territory,
    isDefender: true,
    morale: defMorale,
  });

  const attLosses = battle
    ? Math.max(0, (battle.attackerInitialTroops || attTroops) - attTroops)
    : 0;
  const defLosses = battle
    ? Math.max(0, (battle.defenderInitialTroops || defTroops) - defTroops)
    : 0;
  const attUnitsTotal = Math.max(
    1,
    (battle?.attackerUnits?.infantry || 0) +
      (battle?.attackerUnits?.armor || 0) +
      (battle?.attackerUnits?.airDrone || 0)
  );
  const attArmorPct = battle?.attackerUnits
    ? Math.round(((battle.attackerUnits.armor || 0) / attUnitsTotal) * 100)
    : 16;
  const attArtilleryPct = battle?.attackerUnits
    ? Math.round(((battle.attackerUnits.airDrone || 0) / attUnitsTotal) * 100)
    : 12;
  const odds = computeHoi4BattleOddsPercent(
    attTroops,
    defTroops,
    isPlayerAttacker,
    isPlayerDefender
  );
  const activeFrontTroops = Math.min(
    combatWidth,
    (battle?.attackerFrontline ?? Math.round(attTroops * 0.8)) +
      (battle?.defenderFrontline ?? Math.round(defTroops * 0.85))
  );
  const widthPct = Math.max(8, Math.min(100, Math.round((activeFrontTroops / Math.max(1, combatWidth)) * 100)));
  const wallHp = territory.castleWallHp ?? 100;
  const siegePct = siege ? Math.max(0, Math.min(100, Math.round(siege.progress))) : 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-black/82"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="battle-overview-title"
        data-testid="hoi4-battle-overview-modal"
        tabIndex={-1}
        className="w-full max-w-4xl bg-[#12171f] border border-slate-600/80 rounded-lg shadow-[0_24px_60px_rgba(0,0,0,0.92)] overflow-hidden flex flex-col max-h-[92dvh] text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Battle Title Bar */}
        <div className="px-4 py-2.5 bg-[#0e131a] border-b border-slate-700/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AttackSwordEmblem className="w-5 h-5 shrink-0" />
            <h2 id="battle-overview-title" className="text-xs sm:text-sm font-extrabold tracking-wider uppercase text-slate-100 truncate">
              {cleanProvinceName(territory.name).toUpperCase()} {battle ? 'MUHAREBESİ' : 'KUŞATMASI'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-7 h-7 rounded bg-[#1b222e] hover:bg-slate-700 border border-slate-600 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4 overflow-y-auto space-y-3">
          {/* Advantage Bar + Commanders */}
          <div className="rounded-md bg-[#171d27] border border-slate-700/80 p-2.5 space-y-2.5">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <NationFlagCanvasBadge
                  nationId={attackerNation.id}
                  flagCode={attackerNation.flagCode}
                  color={attackerNation.color}
                  className="w-10 h-6 rounded border border-slate-500 shrink-0 block"
                />
                <div className="min-w-0">
                  <div className="text-[9.5px] uppercase text-sky-300 font-bold">Taarruz</div>
                  <div className="text-xs font-extrabold truncate">{cleanNationName(attackerNation.name)}</div>
                </div>
              </div>

              <div className="text-center px-2">
                <div className={`text-xs font-extrabold font-mono-num ${odds.isWinning ? 'text-emerald-300' : 'text-rose-300'}`}>
                  %{odds.pct} {isPlayerDefender && !isPlayerAttacker ? 'SAVUNMA' : 'TAARRUZ'} ÜSTÜNLÜĞÜ
                </div>
                <div className="w-40 sm:w-56 h-2.5 rounded-full bg-rose-950 border border-slate-600 overflow-hidden mt-1 mx-auto">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all"
                    style={{ width: `${Math.round((attTroops / Math.max(1, attTroops + defTroops)) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                <div className="min-w-0">
                  <div className="text-[9.5px] uppercase text-rose-300 font-bold">Savunma</div>
                  <div className="text-xs font-extrabold truncate">{cleanNationName(defenderNation.name)}</div>
                </div>
                <NationFlagCanvasBadge
                  nationId={defenderNation.id}
                  flagCode={defenderNation.flagCode}
                  color={defenderNation.color}
                  className="w-10 h-6 rounded border border-slate-500 shrink-0 block"
                />
              </div>
            </div>

            {/* Terrain + Weather + Combat Width Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-700/60 text-[10.5px]">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#0f141c] border border-slate-600 text-amber-200 font-bold">
                  {terrainMeta.name} ({terrainMeta.defenseBonusPct > 0 ? `+${terrainMeta.defenseBonusPct}% Savunma` : 'Açık'})
                </span>
                <span className="px-2 py-0.5 rounded bg-[#0f141c] border border-slate-600 text-sky-200 font-bold">
                  {weather.label}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono-num">
                <span className="text-slate-400">Cephe Genişliği:</span>
                <span className="font-bold text-amber-300">{formatTroopsShort(activeFrontTroops)} / {formatTroopsShort(combatWidth)}</span>
                <div className="w-20 h-2 rounded bg-slate-900 border border-slate-700 overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${widthPct}%` }} />
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column Tactical Battlefield Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            {/* Left: Attacker Stats & Frontline */}
            <div className="md:col-span-4 rounded-md bg-[#161c26] border border-slate-700/80 p-2.5 space-y-2">
              <div className="text-[10.5px] font-bold uppercase text-sky-300 flex items-center justify-between">
                <span>Taarruz Gücü</span>
                <span className="font-mono-num text-white">{formatTroopsShort(attTroops)}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10.5px] font-mono-num">
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="text-[9px] text-slate-400">Saldırı Çarpanı</div>
                  <div className="font-bold text-emerald-300">×{attQ.totalQualityMultiplier.toFixed(2)}</div>
                </div>
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="text-[9px] text-slate-400">Zırh / Ateş</div>
                  <div className="font-bold text-amber-300">{attArmorPct}% / {attArtilleryPct}%</div>
                </div>
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="text-[9px] text-slate-400">Moral</div>
                  <div className="font-bold text-sky-300">%{Math.round(attMorale)}</div>
                </div>
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="text-[9px] text-slate-400">Kayıp</div>
                  <div className="font-bold text-rose-400">{formatTroopsShort(attLosses)}</div>
                </div>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] font-bold uppercase text-sky-300 flex justify-between">
                  <span>1. Ön Hat (First Line)</span>
                  <span className="font-mono-num text-slate-400">Ana Hücum</span>
                </div>
                <div className="flex items-center justify-between p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="flex items-center gap-1.5"><InfantryUnitBadgeSvg className="w-6 h-4" /><span>Piyade Alayları</span></div>
                  <span className="font-mono-num font-bold">{formatTroopsShort(battle?.attackerUnits?.infantry ?? Math.round(attTroops * 0.72))}</span>
                </div>
                <div className="flex items-center justify-between p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="flex items-center gap-1.5"><ArmorUnitBadgeSvg className="w-6 h-4" /><span>Zırhlı / Süvari</span></div>
                  <span className="font-mono-num font-bold text-amber-300">{formatTroopsShort(battle?.attackerUnits?.armor ?? Math.round(attTroops * 0.16))}</span>
                </div>
                <div className="text-[10px] font-bold uppercase text-slate-400 pt-0.5">2. Destek &amp; Yedek Hattı</div>
                <div className="flex items-center justify-between p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="flex items-center gap-1.5"><ArtilleryUnitBadgeSvg className="w-6 h-4" /><span>Topçu &amp; Destek</span></div>
                  <span className="font-mono-num font-bold text-rose-300">{formatTroopsShort(battle?.attackerUnits?.airDrone ?? Math.round(attTroops * 0.12))}</span>
                </div>
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60 space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-300">Yedek / Örgütlenme</span>
                    <span className="font-mono-num text-sky-300 font-bold">%{Math.round(attMorale)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                    <div className="h-full bg-sky-400" style={{ width: `${Math.max(4, Math.min(100, Math.round(attMorale)))}%` }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Center: HOI4 Tactical Battlefield Sketch SVG */}
            <div className="md:col-span-4 rounded-md bg-[#0d1219] border border-slate-700/80 p-2.5 flex flex-col justify-between gap-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-center text-slate-300">
                TAKTİK CEPHE ŞEMASI
              </div>
              <svg viewBox="0 0 280 160" className="w-full h-36 rounded border border-slate-700/70 bg-[#1a2820]" aria-hidden="true">
                {/* Terrain contours & river */}
                <path d="M0 110 Q70 95 140 120 T280 100 L280 160 L0 160 Z" fill="#233728" />
                <path d="M128 0 Q148 52 135 95 T152 160" fill="none" stroke="#1e40af" strokeWidth="10" strokeOpacity="0.65" />
                <path d="M128 0 Q148 52 135 95 T152 160" fill="none" stroke="#60a5fa" strokeWidth="3" strokeOpacity="0.55" />
                {/* Offensive curved vector arrows */}
                <path d="M55 46 Q95 36 130 56" fill="none" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
                <path d="M55 46 Q95 36 130 56" fill="none" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" />
                <polygon points="136,59 124,49 126,62" fill="#f87171" />
                <path d="M55 112 Q95 102 128 114" fill="none" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
                <path d="M55 112 Q95 102 128 114" fill="none" stroke="#22c55e" strokeWidth="3.5" strokeLinecap="round" />
                <polygon points="135,116 123,108 124,120" fill="#4ade80" />
                {/* Attacker badges */}
                <rect x="20" y="34" width="34" height="22" rx="3" fill="#1e3a5f" stroke="#93c5fd" strokeWidth="1.4" />
                <path d="M23 37 L51 53 M51 37 L23 53" stroke="#e0f2fe" strokeWidth="1.6" />
                <rect x="20" y="98" width="34" height="22" rx="3" fill="#3b2f18" stroke="#fbbf24" strokeWidth="1.4" />
                <rect x="27" y="104" width="20" height="10" rx="5" fill="none" stroke="#fde68a" strokeWidth="1.5" />
                {/* Defender badges */}
                <rect x="214" y="40" width="34" height="22" rx="3" fill="#7f1d1d" stroke="#fca5a5" strokeWidth="1.4" />
                <path d="M217 43 L245 59 M245 43 L217 59" stroke="#fee2e2" strokeWidth="1.6" />
                <rect x="214" y="100" width="34" height="22" rx="3" fill="#581c1c" stroke="#f87171" strokeWidth="1.4" />
                <circle cx="231" cy="111" r="4" fill="#fca5a5" />
              </svg>

              {siege ? (
                <div className="p-2 rounded bg-[#141a24] border border-amber-500/45 space-y-1">
                  <div className="flex justify-between text-[10.5px] font-bold">
                    <span className="text-amber-300">Kuşatma: %{siegePct}</span>
                    <span className="text-slate-300">Sur: %{wallHp}</span>
                  </div>
                  <div className="h-2 rounded bg-slate-900 overflow-hidden">
                    <div className="h-full bg-amber-400" style={{ width: `${siegePct}%` }} />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 text-center text-[10.5px] font-mono-num">
                  <div className="p-1.5 rounded bg-[#141a24] border border-slate-700/60">
                    <div className="text-[9px] text-slate-400">Taarruz Ateşi</div>
                    <div className="font-bold text-sky-300">{Math.round(attQ.totalQualityMultiplier * 100)}</div>
                  </div>
                  <div className="p-1.5 rounded bg-[#141a24] border border-slate-700/60">
                    <div className="text-[9px] text-slate-400">Savunma Direnci</div>
                    <div className="font-bold text-rose-300">{Math.round(defQ.totalQualityMultiplier * 100)}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Defender Stats & Frontline */}
            <div className="md:col-span-4 rounded-md bg-[#161c26] border border-slate-700/80 p-2.5 space-y-2">
              <div className="text-[10.5px] font-bold uppercase text-rose-300 flex items-center justify-between">
                <span>Savunma Gücü</span>
                <span className="font-mono-num text-white">{formatTroopsShort(defTroops)}</span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10.5px] font-mono-num">
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="text-[9px] text-slate-400">Savunma Çarpanı</div>
                  <div className="font-bold text-emerald-300">×{defQ.totalQualityMultiplier.toFixed(2)}</div>
                </div>
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="text-[9px] text-slate-400">Tahkimat / Sur</div>
                  <div className="font-bold text-amber-300">%{wallHp}</div>
                </div>
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="text-[9px] text-slate-400">Moral</div>
                  <div className="font-bold text-sky-300">%{Math.round(defMorale)}</div>
                </div>
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="text-[9px] text-slate-400">Kayıp</div>
                  <div className="font-bold text-rose-400">{formatTroopsShort(defLosses)}</div>
                </div>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="text-[10px] font-bold uppercase text-rose-300 flex justify-between">
                  <span>1. Ön Hat (First Line)</span>
                  <span className="font-mono-num text-slate-400">Siper Savunması</span>
                </div>
                <div className="flex items-center justify-between p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="flex items-center gap-1.5"><InfantryUnitBadgeSvg className="w-6 h-4" /><span>Piyade Alayları</span></div>
                  <span className="font-mono-num font-bold">{formatTroopsShort(territory.units?.infantry ?? Math.round(defTroops * 0.72))}</span>
                </div>
                <div className="flex items-center justify-between p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="flex items-center gap-1.5"><ArmorUnitBadgeSvg className="w-6 h-4" /><span>Zırhlı / Süvari</span></div>
                  <span className="font-mono-num font-bold text-amber-300">{formatTroopsShort(territory.units?.armor ?? Math.round(defTroops * 0.16))}</span>
                </div>
                <div className="text-[10px] font-bold uppercase text-slate-400 pt-0.5">2. Destek &amp; Garnizon Moral</div>
                <div className="flex items-center justify-between p-1.5 rounded bg-[#0e131a] border border-slate-700/60">
                  <div className="flex items-center gap-1.5"><ArtilleryUnitBadgeSvg className="w-6 h-4" /><span>Topçu &amp; Destek</span></div>
                  <span className="font-mono-num font-bold text-rose-300">{formatTroopsShort(territory.units?.airDrone ?? Math.round(defTroops * 0.12))}</span>
                </div>
                <div className="p-1.5 rounded bg-[#0e131a] border border-slate-700/60 space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-300">Yedek / Moral</span>
                    <span className="font-mono-num text-rose-300 font-bold">%{Math.round(defMorale)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                    <div className="h-full bg-rose-400" style={{ width: `${Math.max(4, Math.min(100, Math.round(defMorale)))}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom 4 Tactical Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            {hasTacticalOrders && onApplyTacticalOrder && battle && (
              <button
                type="button"
                disabled={turanUsed}
                onClick={() => {
                  sound.playWarHorn();
                  onApplyTacticalOrder('TURAN');
                }}
                className="min-h-[40px] px-3 rounded bg-emerald-900/80 hover:bg-emerald-800 disabled:opacity-45 border border-emerald-400/60 text-emerald-50 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <WarCrosshairsEmblem className="w-4 h-4" />
                <span>{turanUsed ? 'Turan (Kullanıldı)' : 'Hilal & Turan (+%18)'}</span>
              </button>
            )}
            {hasTacticalOrders && onApplyTacticalOrder && (battle || canBombardSiegeWalls) && (
              <button
                type="button"
                disabled={
                  bombardUsed ||
                  belowFloor ||
                  cannotAffordBombard ||
                  siegeBombardCooldown > 0 ||
                  (!battle && (territory.castleWallHp ?? siege?.wallIntegrity ?? 100) <= 0)
                }
                onClick={() => {
                  sound.playArtillery();
                  onApplyTacticalOrder('BOMBARD');
                }}
                className="min-h-[40px] px-3 rounded bg-sky-900/80 hover:bg-sky-800 disabled:opacity-45 border border-sky-400/60 text-sky-50 text-xs font-extrabold cursor-pointer"
              >
                {battle
                  ? bombardUsed
                    ? 'Topçu (Kullanıldı)'
                    : belowFloor
                    ? 'Eşik (200)'
                    : `Topçu Ateşi (${bombardCost}A)`
                  : siegeBombardCooldown > 0
                  ? `Hazırlık (${siegeBombardCooldown}g)`
                  : `Surları Bombala (${bombardCost}A)`}
              </button>
            )}
            {hasTacticalOrders && onApplyTacticalOrder && battle && (
              <button
                type="button"
                onClick={() => {
                  sound.playMarch();
                  onApplyTacticalOrder('RETREAT');
                }}
                className="min-h-[40px] px-3 rounded bg-rose-950/90 hover:bg-rose-900 border border-rose-500/60 text-rose-100 text-xs font-extrabold cursor-pointer"
              >
                Geri Çekil
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-3 rounded bg-[#1d2531] hover:bg-slate-700 border border-slate-500 text-slate-100 text-xs font-extrabold cursor-pointer sm:col-start-4"
            >
              Haritaya Dön
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
