import React from 'react';
import { X } from 'lucide-react';
import {
  ActiveBattle,
  ActiveSiege,
  GameModeId,
  Nation,
  Territory,
} from '../types/game';
import { NationFlagCanvasBadge } from '../map/nationFlagRenderer';
import { TERRAIN_INFO } from '../engine/core/terrainAndRulerHelpers';
import { computeArmyCombatQualityProfile } from '../engine/core/combatAndNavalCalc';
import { sound } from '../utils/soundEngine';
import { formatTroopsShort } from '../utils/formatters';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { getProvinceWeather } from '../engine/seasonalWeatherEngine';
import { REBEL_DEFENDER_ID, REBEL_UI_NATION } from '../engine/core/rebelHelpers';
import { getTechArtwork } from './drawers/techArtwork';
import { AoH3GlyphSvg } from './illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from './common/AoH3PaintedEmblem';
import { HOI4_HYBRID_PROFILE_ID } from '../data/modProfiles';
import { useModProfiles } from '../hooks/useModProfiles';
import { Hoi4BattleOverviewView } from './modals/hoi4/Hoi4BattleOverviewView';
import { TacticalMatchupBreakdownCard } from './modals/TacticalMatchupBreakdownCard';
import { CustomUnitShowcaseStrip } from './modals/CustomUnitShowcaseStrip';

interface AoH3BattleOverviewModalProps {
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

export const AoH3BattleOverviewModal: React.FC<AoH3BattleOverviewModalProps> = (props) => {
  const { battle, siege, territory, playerNationId, nations, tick = 0, gameMode, onClose, onApplyTacticalOrder } = props;
  const dialogRef = useAccessibleDialog(Boolean(battle || siege), onClose);
  const { activeProfile } = useModProfiles();
  if (!battle && !siege) return null;
  if (activeProfile.id === HOI4_HYBRID_PROFILE_ID) {
    return <Hoi4BattleOverviewView {...props} dialogRef={dialogRef} />;
  }

  const attackerId = battle ? battle.attackerId : siege!.attackerId;
  const defenderId = battle ? battle.defenderId : siege!.defenderId;
  const attackerNation = nations[attackerId];
  // v1.7.0 Ülkesiz isyan: insurgent militia has no state — render the rebel stand-in card
  const isRebelSuppression = defenderId === REBEL_DEFENDER_ID;
  const defenderNation =
    nations[defenderId] ?? (isRebelSuppression ? REBEL_UI_NATION : undefined);
  if (!attackerNation || !defenderNation) return null;

  const isPlayerAttacker = attackerId === playerNationId;
  const isPlayerDefender = defenderId === playerNationId;
  const isPlayerInvolved = isPlayerAttacker || isPlayerDefender;
  const canBombardSiegeWalls =
    !battle && Boolean(siege && siege.attackerId === playerNationId);
  // Suppression sieges / battles auto-resolve (irregulars have no tactical doctrine to counter)
  const hasTacticalOrders =
    !isRebelSuppression &&
    Boolean((battle && isPlayerInvolved) || canBombardSiegeWalls);
  const turanAlreadyUsed = Boolean(
    battle && (isPlayerAttacker ? battle.attackerTuranUsed : battle.defenderTuranUsed)
  );
  const bombardAlreadyUsed = Boolean(
    battle &&
      (isPlayerAttacker ? battle.attackerBombardUsed : battle.defenderBombardUsed)
  );
  const siegeBombardCooldownRemaining =
    !battle && siege && siege.lastBombardTick !== undefined
      ? Math.max(0, 10 - (tick - siege.lastBombardTick))
      : 0;
  const playerTreasury = nations[playerNationId]?.treasury ?? 0;
  const bombardCost = battle ? 120 : 100;
  const cannotAffordBombard = playerTreasury < bombardCost;
  const enemyTroopsForPlayer = battle
    ? isPlayerAttacker
      ? battle.defenderTroops
      : battle.attackerTroops
    : 0;
  const bombardmentBelowFloor = Boolean(battle && enemyTroopsForPlayer <= 200);

  const terrainMeta = TERRAIN_INFO[territory.terrain || 'OVA'] || TERRAIN_INFO.OVA;
  const battleWeather = getProvinceWeather(territory, tick, gameMode);
  const combatWidth = battle?.combatWidth || 25000;

  const attTroops = battle ? battle.attackerTroops : siege!.attackerTroops;
  const defTroops = battle ? battle.defenderTroops : territory.garrison;
  const totalTroops = Math.max(1, attTroops + defTroops);
  const attRatio = Math.max(0.08, Math.min(0.92, attTroops / totalTroops));

  const attMorale = battle ? (battle.attackerMorale ?? 100) : 100;
  const defMorale = battle ? (battle.defenderMorale ?? 100) : 100;

  const attQuality = computeArmyCombatQualityProfile({
    nation: attackerNation,
    units: battle?.attackerUnits,
    territory,
    isDefender: false,
    morale: attMorale,
  });
  const defQuality = computeArmyCombatQualityProfile({
    nation: defenderNation,
    units: territory.units,
    territory,
    isDefender: true,
    morale: defMorale,
  });

  const attFrontTotal = battle
    ? (battle.attackerFrontline ?? Math.round(attTroops * 0.8))
    : Math.round(attTroops * 0.75);
  const attBack = battle
    ? (battle.attackerBackline ?? Math.round(attTroops * 0.2))
    : Math.round(attTroops * 0.25);

  const defFrontTotal = battle
    ? (battle.defenderFrontline ?? Math.round(defTroops * 0.85))
    : Math.round(defTroops * 0.85);
  const defBack = battle
    ? (battle.defenderBackline ?? Math.round(defTroops * 0.15))
    : Math.round(defTroops * 0.15);

  // Split frontline into Ön Hat (Infantry) & Kanat (Cavalry/Armor) for AoH3 visual grid
  const attFrontCenter = Math.round(attFrontTotal * 0.72);
  const attFlank = Math.max(0, attFrontTotal - attFrontCenter);
  const defInfRatio = territory.garrison > 0
    ? Math.max(0.55, Math.min(0.85, (territory.units?.infantry ?? territory.garrison * 0.7) / Math.max(1, territory.garrison)))
    : 0.72;
  const defFrontCenter = Math.round(defFrontTotal * defInfRatio);
  const defFlank = Math.max(0, defFrontTotal - defFrontCenter);

  const REGIMENT_SLOTS = 10;
  const slotCapacity = Math.max(1000, Math.round(combatWidth / 1.8));
  const computeFilledCells = (count: number, cap: number) =>
    count <= 0 ? 0 : Math.max(1, Math.min(REGIMENT_SLOTS, Math.round((count / Math.max(1, cap)) * REGIMENT_SLOTS)));

  const attBackCells = computeFilledCells(attBack, slotCapacity * 0.45);
  const attFrontCells = computeFilledCells(attFrontCenter, slotCapacity * 0.75);
  const attFlankCells = computeFilledCells(attFlank, slotCapacity * 0.35);

  const defFrontCells = computeFilledCells(defFrontCenter, slotCapacity * 0.75);
  const defFlankCells = computeFilledCells(defFlank, slotCapacity * 0.35);
  const defBackCells = battle
    ? computeFilledCells(defBack, slotCapacity * 0.45)
    : computeFilledCells(((territory.castleWallHp ?? 100) / 100) * slotCapacity * 0.45, slotCapacity * 0.45);

  const wallHp = territory.castleWallHp ?? 100;

  const headerArt = getTechArtwork(battle ? 'INFANTRY' : 'FORTRESS', 'MILITARY');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.625rem,env(safe-area-inset-left,0px))] pr-[max(0.625rem,env(safe-area-inset-right,0px))] bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="battle-overview-title"
        tabIndex={-1}
        className="relative w-full max-w-3xl bg-[#14100c] border border-[#caa15a]/50 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col max-h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Illustrated Oil-Painting Header Banner */}
        <div
          className="relative px-4 sm:px-5 py-3.5 border-b border-[#caa15a]/35 flex items-center justify-between gap-3 overflow-hidden"
          style={{ background: headerArt.fallbackGradient }}
        >
          <img
            src={headerArt.src}
            alt={territory.name}
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
            style={{ objectPosition: headerArt.objectPosition }}
            className="absolute inset-0 w-full h-full object-cover brightness-75"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0e0b08]/95 via-[#14100c]/80 to-[#0e0b08]/92" />

          <div className="relative flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#14100c]/85 border border-[#caa15a]/50 flex items-center justify-center text-[#e0b86e] shrink-0 shadow overflow-hidden">
              <AoH3PaintedEmblem
                id={battle ? 'war' : 'nav_construction'}
                size="lg"
                className="w-full h-full rounded-[10px] border-0"
                fallback={
                  <AoH3GlyphSvg
                    name={battle ? 'sword' : 'fortress'}
                    className="w-5 h-5"
                  />
                }
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="battle-overview-title"
                  className="text-sm sm:text-base font-display font-bold text-[#faf3e3] uppercase tracking-wide truncate drop-shadow"
                >
                  {battle
                    ? `${territory.name} Muharebesi`
                    : `${territory.name} Kuşatması`}
                </h2>
                <span className="font-mono-num text-[11px] font-bold text-[#e0b86e] shrink-0">
                  {battle
                    ? `Tur ${battle.round || 1}`
                    : `${Math.round(siege?.progress || 0)}/100`}
                </span>
              </div>
              <div className="text-[11px] font-mono-num text-[#c5b79e] flex items-center gap-2 truncate">
                <span>{terrainMeta.name}</span>
                <span>·</span>
                <span>Genişlik {formatTroopsShort(combatWidth, 0)}</span>
                <span>·</span>
                <span>Sur %{wallHp}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Muharebe veya kuşatma özetini kapat"
            className="relative min-w-[44px] min-h-[44px] rounded-xl bg-[#14100c]/75 border border-[#caa15a]/35 text-[#d8cbb5] hover:text-white hover:bg-[#241c13] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Faction Tug of War Balance Bar (Antique Gold vs Crimson) */}
        <div className="w-full bg-[#0d0a07] h-2.5 relative flex overflow-hidden border-b border-[#caa15a]/20">
          <div
            className={`h-full transition-all duration-300 ${
              isPlayerAttacker
                ? 'bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]'
                : 'bg-gradient-to-r from-rose-800 to-rose-500'
            }`}
            style={{ width: `${attRatio * 100}%` }}
          />
          <div
            className={`h-full transition-all duration-300 ${
              isPlayerAttacker
                ? 'bg-gradient-to-r from-rose-700 to-rose-500'
                : 'bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]'
            }`}
            style={{ width: `${(1 - attRatio) * 100}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-1 bg-[#f3ead7] shadow-[0_0_8px_#e0b86e]"
            style={{ left: `${attRatio * 100}%` }}
          />
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Two Armies Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Attacker Card */}
            <div
              className={`p-3 rounded-xl border ${
                isPlayerAttacker
                  ? 'bg-[#1d1710] border-[#e0b86e]/60'
                  : 'bg-[#1b1510] border-rose-500/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <NationFlagCanvasBadge
                    nationId={attackerId}
                    flagCode={attackerNation.flagCode}
                    color={attackerNation.color}
                    width={30}
                    height={20}
                  />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-[#f3ead7] truncate">
                      {attackerNation.name}
                    </div>
                    <div className="text-[10.5px] text-[#b8a990] truncate">
                      Saldıran · {battle?.attackerCommanderName || 'Hükümdar'}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono-num shrink-0">
                  <div
                    className={`text-base font-extrabold ${
                      isPlayerAttacker ? 'text-[#e0b86e]' : 'text-rose-300'
                    }`}
                  >
                    {formatTroopsShort(attTroops)}
                  </div>
                  <div className="text-[10px] text-[#b8a990]">
                    Moral %{attMorale}
                  </div>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#0d0a07] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isPlayerAttacker
                      ? 'bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]'
                      : 'bg-gradient-to-r from-rose-700 to-rose-400'
                  }`}
                  style={{ width: `${Math.max(5, attMorale)}%` }}
                />
              </div>

              <div className="mt-2 pt-2 border-t border-white/10 grid grid-cols-3 gap-1.5 text-[10px] font-mono-num">
                <div className="rounded bg-black/35 px-1.5 py-1 border border-white/5">
                  <div className="text-[#9e8f77] text-[9px] uppercase">Disiplin</div>
                  <div className="font-bold text-[#f3ead7]">%{attQuality.disciplinePct}</div>
                </div>
                <div className="rounded bg-black/35 px-1.5 py-1 border border-white/5">
                  <div className="text-[#9e8f77] text-[9px] uppercase">Teknoloji</div>
                  <div className="font-bold text-amber-300">
                    K{attQuality.modernizedTier} · +%{Math.round((attQuality.techMultiplier - 1) * 100)}
                  </div>
                </div>
                <div className="rounded bg-black/35 px-1.5 py-1 border border-white/5">
                  <div className="text-[#9e8f77] text-[9px] uppercase">Savaş Gücü</div>
                  <div className="font-bold text-emerald-300">
                    x{attQuality.totalQualityMultiplier.toFixed(2)}
                  </div>
                </div>
              </div>

              <CustomUnitShowcaseStrip nation={attackerNation} units={battle?.attackerUnits} totalTroops={attTroops} gameMode={gameMode} testId="battle-attacker-custom-units" />
            </div>

            {/* Defender Card */}
            <div
              className={`p-3 rounded-xl border ${
                !isPlayerAttacker
                  ? 'bg-[#1d1710] border-[#e0b86e]/60'
                  : 'bg-[#1b1510] border-rose-500/45'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <NationFlagCanvasBadge
                    nationId={defenderId}
                    flagCode={defenderNation.flagCode}
                    color={defenderNation.color}
                    width={30}
                    height={20}
                  />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-[#f3ead7] truncate">
                      {defenderNation.name}
                    </div>
                    <div className="text-[10.5px] text-[#b8a990] truncate">
                      Savunan · {battle?.defenderCommanderName || 'Garnizon'}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono-num shrink-0">
                  <div
                    className={`text-base font-extrabold ${
                      !isPlayerAttacker ? 'text-[#e0b86e]' : 'text-rose-300'
                    }`}
                  >
                    {formatTroopsShort(defTroops)}
                  </div>
                  <div className="text-[10px] text-[#b8a990]">
                    Moral %{defMorale}
                  </div>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#0d0a07] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    !isPlayerAttacker
                      ? 'bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]'
                      : 'bg-gradient-to-r from-rose-700 to-rose-400'
                  }`}
                  style={{ width: `${Math.max(5, defMorale)}%` }}
                />
              </div>

              <div className="mt-2 pt-2 border-t border-white/10 grid grid-cols-3 gap-1.5 text-[10px] font-mono-num">
                <div className="rounded bg-black/35 px-1.5 py-1 border border-white/5">
                  <div className="text-[#9e8f77] text-[9px] uppercase">Disiplin</div>
                  <div className="font-bold text-[#f3ead7]">%{defQuality.disciplinePct}</div>
                </div>
                <div className="rounded bg-black/35 px-1.5 py-1 border border-white/5">
                  <div className="text-[#9e8f77] text-[9px] uppercase">Teknoloji</div>
                  <div className="font-bold text-amber-300">
                    K{defQuality.modernizedTier} · +%{Math.round((defQuality.techMultiplier - 1) * 100)}
                  </div>
                </div>
                <div className="rounded bg-black/35 px-1.5 py-1 border border-white/5">
                  <div className="text-[#9e8f77] text-[9px] uppercase">Savaş Gücü</div>
                  <div className="font-bold text-emerald-300">
                    x{defQuality.totalQualityMultiplier.toFixed(2)}
                  </div>
                </div>
              </div>

              <CustomUnitShowcaseStrip nation={defenderNation} units={battle?.defenderUnits ?? territory.units} totalTroops={defTroops} gameMode={gameMode} testId="battle-defender-custom-units" />
            </div>
          </div>

          {battle && (
            <TacticalMatchupBreakdownCard
              attackerNation={attackerNation} defenderNation={defenderNation}
              attackerUnits={battle.attackerUnits} defenderUnits={battle.defenderUnits ?? territory.units}
              attackerTroops={attTroops} defenderTroops={defTroops}
              territory={territory} combatWidth={combatWidth}
              isRebelBattle={isRebelSuppression} gameMode={gameMode}
            />
          )}

          {/* AoH3 Visual Checkered Battlefield Grid (Ön Hat / Kanat / Arka Hat) */}
          <div
            data-testid="aoh3-battle-formation-grid"
            className="rounded-xl bg-[#0e0b08] border border-[#caa15a]/35 p-3 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-display font-bold text-[#e0b86e] border-b border-[#caa15a]/20 pb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 shrink-0" />
                <span>Savaş Meydanı Dizilimi</span>
              </span>
              <span
                data-testid="battle-weather-badge"
                className="font-mono-num text-[10px] font-semibold"
                style={{ color: battleWeather.accentHex }}
                title={battleWeather.summary}
              >
                {battleWeather.label} · Saldırı %{Math.round(battleWeather.attackerEfficiencyMultiplier * 100)} · Savunma %{Math.round(battleWeather.defenderEfficiencyMultiplier * 100)}
              </span>
            </div>

            {/* Attacker Lines */}
            <div className="space-y-1.5">
              {[
                {
                  label: 'Arka Hat',
                  sub: 'Topçu',
                  count: attBack,
                  filled: attBackCells,
                  fillClass: isPlayerAttacker
                    ? 'bg-[#b38945]/85 border-[#e0b86e]/85'
                    : 'bg-rose-800/85 border-rose-500/80',
                },
                {
                  label: 'Kanat',
                  sub: 'Süvari',
                  count: attFlank,
                  filled: attFlankCells,
                  fillClass: isPlayerAttacker
                    ? 'bg-[#caa15a]/85 border-[#f0cf8e]/85'
                    : 'bg-rose-700/85 border-rose-400/80',
                },
                {
                  label: 'Ön Hat',
                  sub: 'Piyade',
                  count: attFrontCenter,
                  filled: attFrontCells,
                  fillClass: isPlayerAttacker
                    ? 'bg-[#e0b86e]/90 border-[#f7e1b2]/90'
                    : 'bg-rose-500/85 border-rose-300/85',
                },
              ].map((line) => (
                <div
                  key={`att-${line.label}`}
                  className="grid grid-cols-[76px_minmax(0,1fr)_52px] items-center gap-2 text-[10.5px]"
                >
                  <div
                    className={`truncate font-semibold ${
                      isPlayerAttacker ? 'text-[#f3ead7]' : 'text-rose-200'
                    }`}
                  >
                    {line.label}{' '}
                    <span className="text-[9px] text-[#a79880]">({line.sub})</span>
                  </div>
                  <div className="grid grid-cols-10 gap-1">
                    {Array.from({ length: REGIMENT_SLOTS }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-4 rounded-[3px] border transition-colors ${
                          i < line.filled
                            ? line.fillClass
                            : 'bg-[#19140f] border-[#caa15a]/15'
                        }`}
                      />
                    ))}
                  </div>
                  <div
                    className={`text-right font-mono-num font-bold ${
                      isPlayerAttacker ? 'text-[#e0b86e]' : 'text-rose-300'
                    }`}
                  >
                    {formatTroopsShort(line.count)}
                  </div>
                </div>
              ))}
            </div>

            {/* Clash Divider */}
            <div className="flex items-center gap-2 py-0.5">
              <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent via-[#caa15a]/60 to-transparent" />
              <span className="text-[10px] font-display font-extrabold tracking-widest text-[#e0b86e] uppercase">
                CEPHEDE TEMAS
              </span>
              <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent via-[#caa15a]/60 to-transparent" />
            </div>

            {/* Defender Lines */}
            <div className="space-y-1.5">
              {[
                {
                  label: 'Ön Hat',
                  sub: 'Piyade',
                  countLabel: formatTroopsShort(defFrontCenter),
                  filled: defFrontCells,
                  fillClass: !isPlayerAttacker
                    ? 'bg-[#e0b86e]/90 border-[#f7e1b2]/90'
                    : 'bg-rose-500/85 border-rose-300/85',
                },
                {
                  label: 'Kanat',
                  sub: 'Süvari',
                  countLabel: formatTroopsShort(defFlank),
                  filled: defFlankCells,
                  fillClass: !isPlayerAttacker
                    ? 'bg-[#caa15a]/85 border-[#f0cf8e]/85'
                    : 'bg-rose-700/85 border-rose-400/80',
                },
                {
                  label: battle ? 'Arka Hat' : 'Surlar',
                  sub: battle ? 'Destek' : 'Kale',
                  countLabel: battle ? formatTroopsShort(defBack) : `%${wallHp}`,
                  filled: defBackCells,
                  fillClass: !isPlayerAttacker
                    ? 'bg-[#b38945]/85 border-[#e0b86e]/85'
                    : 'bg-rose-800/85 border-rose-500/80',
                },
              ].map((line) => (
                <div
                  key={`def-${line.label}`}
                  className="grid grid-cols-[76px_minmax(0,1fr)_52px] items-center gap-2 text-[10.5px]"
                >
                  <div
                    className={`truncate font-semibold ${
                      !isPlayerAttacker ? 'text-[#f3ead7]' : 'text-rose-200'
                    }`}
                  >
                    {line.label}{' '}
                    <span className="text-[9px] text-[#a79880]">({line.sub})</span>
                  </div>
                  <div className="grid grid-cols-10 gap-1">
                    {Array.from({ length: REGIMENT_SLOTS }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-4 rounded-[3px] border transition-colors ${
                          i < line.filled
                            ? line.fillClass
                            : 'bg-[#19140f] border-[#caa15a]/15'
                        }`}
                      />
                    ))}
                  </div>
                  <div
                    className={`text-right font-mono-num font-bold ${
                      !isPlayerAttacker ? 'text-[#e0b86e]' : 'text-rose-300'
                    }`}
                  >
                    {line.countLabel}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Siege Status Banner if territory has active siege */}
          {siege && (() => {
            const siegePct = Math.max(0, Math.min(100, Math.round(siege.progress)));
            return (
              <div className="p-3 rounded-xl bg-[#1b1510] border border-[#caa15a]/45 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AoH3GlyphSvg name="fortress" className="w-5 h-5 text-[#e0b86e] shrink-0" />
                    <div className="text-xs font-bold text-[#f3ead7] truncate">
                      Kuşatma İlerlemesi: {siegePct}/100 · Sur: %{wallHp}
                    </div>
                  </div>
                  <span className="text-xs font-mono-num font-bold text-[#e0b86e] shrink-0">
                    {formatTroopsShort(siege.attackerTroops)}{' '}
                    Kuşatmacı
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isPlayerAttacker
                        ? 'bg-gradient-to-r from-[#b8862d] to-[#facc15]'
                        : 'bg-gradient-to-r from-rose-700 to-rose-400'
                    }`}
                    style={{ width: `${Math.max(siegePct > 0 ? 3 : 0, siegePct)}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {/* Tactical Command Action Buttons */}
          {hasTacticalOrders && onApplyTacticalOrder && (
            <div className="p-3 rounded-xl bg-[#1b1510] border border-[#caa15a]/30 flex flex-wrap items-center justify-between gap-2.5">
              <span className="text-xs font-display font-bold text-[#e0b86e]">
                Komutan Emri:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {battle && (
                  <button
                    type="button"
                    disabled={turanAlreadyUsed}
                    onClick={() => {
                      sound.playWarHorn();
                      onApplyTacticalOrder('TURAN');
                    }}
                    className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#241c13] hover:bg-[#32261a] disabled:opacity-50 disabled:cursor-not-allowed border border-[#caa15a]/50 text-[#f3ead7] text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <AoH3GlyphSvg name="bolt" className="w-3.5 h-3.5 text-[#e0b86e]" />
                    <span>
                      {turanAlreadyUsed
                        ? 'Hilal & Turan (Kullanıldı)'
                        : 'Hilal & Turan (+%18)'}
                    </span>
                  </button>
                )}
                {(battle || canBombardSiegeWalls) && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playWarHorn();
                      onApplyTacticalOrder('BOMBARD');
                    }}
                    disabled={
                      bombardAlreadyUsed ||
                      bombardmentBelowFloor ||
                      cannotAffordBombard ||
                      siegeBombardCooldownRemaining > 0 ||
                      (!battle &&
                        (territory.castleWallHp ?? siege?.wallIntegrity ?? 100) <= 0)
                    }
                    className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-[#241c13] hover:bg-[#32261a] disabled:opacity-50 disabled:cursor-not-allowed border border-[#caa15a]/45 text-[#f3ead7] text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <AoH3GlyphSvg name="artillery" className="w-3.5 h-3.5 text-[#e0b86e]" />
                    <span>
                      {battle
                        ? bombardAlreadyUsed
                          ? 'Topçu Ateşi (Kullanıldı)'
                          : bombardmentBelowFloor
                          ? 'Eşik (200)'
                          : `Topçu Ateşi (${bombardCost}A)`
                        : siegeBombardCooldownRemaining > 0
                        ? `Hazırlık (${siegeBombardCooldownRemaining}g)`
                        : `Surları Bombala (${bombardCost}A)`}
                    </span>
                  </button>
                )}
                {battle && (
                  <button
                    type="button"
                    onClick={() => {
                      sound.playMarch();
                      onApplyTacticalOrder('RETREAT');
                    }}
                    className="min-h-[44px] px-3.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/45 text-rose-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <AoH3GlyphSvg name="speed" className="w-3.5 h-3.5" />
                    <span>Geri Çekil</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#100d09] border-t border-[#caa15a]/25 text-right">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#241c14] hover:bg-[#31261b] border border-[#caa15a]/40 text-[#f3ead7] text-xs font-bold transition-all cursor-pointer"
          >
            Haritaya Dön
          </button>
        </div>
      </div>
    </div>
  );
};

export {
  UnifiedWarAndPeaceModal,
  type UnifiedWarAndPeaceModalProps,
} from "./modals/UnifiedWarAndPeaceModal";
