import React, { useMemo } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { isNavalLandingMovement } from '../../engine/actions/redirectMarchingArmy';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import {
  ActiveBattle,
  GameModeId,
  Nation,
  Territory,
  UnitType,
} from '../../types/game';
import { getArmyGenerationInfo, getNationModernizedTier } from '../../data/world2026Data';
import { LAND_UNIT_CATALOG, getLandUnitStats } from '../../data/landUnitCatalog';
import { computeArmyCombatQualityProfile } from '../../engine/core/combatAndNavalCalc';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { UnitEraArtworkThumb } from '../drawers/UnitEraArtworkThumb';
import {
  cleanNationName,
  formatTroopsShort,
} from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import {
  ORDERED_UNIT_TYPES,
  resolvePrimaryUnitType,
  resolveSelectedArmyViewModel,
  type InspectedLandArmy,
} from './selectedArmyViewModel';

export type { InspectedLandArmy };

interface SelectedArmyHudBarProps {
  inspected: InspectedLandArmy;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  battles?: ActiveBattle[];
  gameMode: GameModeId;
  armyOrderSourceId: string | null;
  redirectOrderActive?: boolean;
  onToggleRedirect?: () => void;
  onStartArmyOrder: (territoryId: string | null, stackId?: string | null) => void;
  onSplitProvinceArmy: (territoryId: string, stackId?: string | null) => void;
  onMergeProvinceArmies: (territoryId: string) => void;
  onOpenProvinceBar: (territoryId: string) => void;
  onInspectNation?: (nationId: string) => void;
  onFocusCoords: (coords: [number, number]) => void;
  onClear: () => void;
}

export const SelectedArmyHudBar: React.FC<SelectedArmyHudBarProps> = ({
  inspected,
  playerNationId,
  nations,
  territories,
  battles = [],
  gameMode,
  armyOrderSourceId,
  redirectOrderActive = false,
  onToggleRedirect,
  onStartArmyOrder,
  onSplitProvinceArmy,
  onMergeProvinceArmies,
  onOpenProvinceBar,
  onInspectNation,
  onFocusCoords,
  onClear,
}) => {
  const armyView = useMemo(
    () =>
      resolveSelectedArmyViewModel({
        inspected,
        territories,
        battles,
        playerNationId,
      }),
    [inspected, territories, battles, playerNationId]
  );

  const owner = nations[armyView.ownerId];
  if (!owner) return null;

  const isPlayerOwned = armyView.ownerId === playerNationId;
  const tier = getNationModernizedTier(owner);
  const primaryUnit = resolvePrimaryUnitType(armyView.units);
  const isOrderActive =
    !armyView.isMarching &&
    Boolean(armyView.territoryId) &&
    armyOrderSourceId === armyView.territoryId;

  // Real combat quality profile directly from the combat engine (Moral, Disiplin, Teknoloji/Nesil, Savaş Gücü)
  const combatQuality = useMemo(
    () =>
      computeArmyCombatQualityProfile({
        nation: owner,
        units: armyView.units,
        territory: armyView.territory ?? undefined,
        isDefender: armyView.isDefender,
        morale: armyView.moralePct,
      }),
    [owner, armyView.units, armyView.territory, armyView.isDefender, armyView.moralePct]
  );

  const disciplinePct = Math.round(combatQuality.disciplineMultiplier * 100);
  const powerMultLabel = `×${combatQuality.totalQualityMultiplier.toFixed(2)}`;
  const techMultLabel = `×${combatQuality.techMultiplier.toFixed(2)}`;

  const armyGen = getArmyGenerationInfo(gameMode, tier);
  const shortUnitLabelByType: Partial<Record<UnitType, string>> = {
    infantry: armyGen.infantryShort,
    armor: armyGen.armorShort,
    airDrone: armyGen.airArtilleryShort,
  };

  const unitBreakdown = ORDERED_UNIT_TYPES.map((ut) => {
    const count = Math.max(0, Math.round(armyView.units?.[ut] || 0));
    if (count <= 0) return null;
    const def = LAND_UNIT_CATALOG.find((u) => u.id === ut);
    const stats = getLandUnitStats(ut, tier, gameMode);
    return {
      id: ut,
      shortName: shortUnitLabelByType[ut] || stats.name || def?.era2026.name || ut,
      name: stats.name || def?.era2026.name || ut,
      count,
    };
  }).filter(
    (x): x is { id: UnitType; shortName: string; name: string; count: number } =>
      Boolean(x)
  );

  const moraleColor =
    armyView.moralePct >= 75
      ? 'text-emerald-300'
      : armyView.moralePct >= 45
      ? 'text-amber-300'
      : 'text-rose-300';
  const moraleBarColor =
    armyView.moralePct >= 75
      ? 'bg-emerald-400'
      : armyView.moralePct >= 45
      ? 'bg-amber-400'
      : 'bg-rose-500';
  const disciplineColor =
    disciplinePct >= 108
      ? 'text-emerald-300'
      : disciplinePct >= 98
      ? 'text-[#f3d285]'
      : 'text-rose-300';
  const statusTextClass =
    armyView.statusTone === 'rose'
      ? 'text-rose-300'
      : armyView.statusTone === 'amber'
      ? 'text-amber-300'
      : armyView.statusTone === 'sky'
      ? 'text-sky-300'
      : armyView.statusTone === 'emerald'
      ? 'text-emerald-300'
      : 'text-[#d8cbb5]';

  const canRedirectMarch =
    inspected.kind === 'MARCHING' &&
    inspected.movement.ownerId === playerNationId &&
    (!inspected.movement.isNaval || isNavalLandingMovement(inspected.movement)) &&
    !inspected.movement.isRetreating;

  const isSupplyCut =
    armyView.supplyStatus === 'CRITICAL' ||
    (armyView.supplyStatus === 'LOW' && armyView.supplyShort.startsWith('Kesik'));

  return (
    <div
      data-testid="selected-army-hud-bar"
      className="hud-province-quickbar absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:w-[468px] sm:max-w-[calc(100vw-8rem)] z-20 rounded-2xl bg-[#14100c]/96 border border-[#caa15a]/60 shadow-2xl px-3 py-2 flex flex-col gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5"
    >
      {(isOrderActive || redirectOrderActive) && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#241c13] border border-[#e0b86e]/60 text-[11px]">
          <span className="font-bold text-[#faf3e3] truncate">
            {redirectOrderActive
              ? 'Yeni rota için hedef eyalete tıklayın'
              : 'Sevk hedefi için bir eyalete veya denize tıklayın'}
          </span>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              if (redirectOrderActive) onToggleRedirect?.();
              else onStartArmyOrder(null);
            }}
            className="px-2 py-0.5 rounded-lg bg-[#14100c] hover:bg-[#32271b] text-[#f3ead7] text-[10px] font-bold border border-[#caa15a]/40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            İptal
          </button>
        </div>
      )}

      {/* Header: Portrait + Flag + Concise Identity + Close */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              if (!isPlayerOwned && onInspectNation) {
                sound.playClick();
                onInspectNation(owner.id);
              }
            }}
            title={!isPlayerOwned ? `${cleanNationName(owner.name)} diplomasisini aç` : armyView.title}
            className={`relative shrink-0 ${!isPlayerOwned && onInspectNation ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <UnitEraArtworkThumb
              unitType={primaryUnit}
              gameMode={gameMode}
              tier={tier}
              className="w-10 h-9 rounded-xl"
              alt={armyView.title}
            />
            <div className="absolute -bottom-1 -right-1">
              <NationFlagCanvasBadge
                nationId={owner.id}
                flagCode={owner.flagCode}
                color={owner.color}
                width={19}
                height={12}
              />
            </div>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="text-xs sm:text-[13px] font-bold text-[#faf3e3] truncate">
                {armyView.title}
              </span>
              <span className="text-[#6e604c] text-[10px]">·</span>
              <span className={`text-[10.5px] font-bold shrink-0 ${statusTextClass}`}>
                {armyView.statusLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-[#d8cbb5] truncate mt-0.5 font-mono-num tabular-nums">
              <span className="text-[#b8a990] truncate max-w-[110px] font-sans">
                {cleanNationName(owner.name)}
              </span>
              <span className="text-[#6e604c]">·</span>
              <span className="font-extrabold text-[#f3d285] shrink-0">
                {formatTroopsShort(armyView.troops)} Asker
              </span>
              <span className="text-[#6e604c]">·</span>
              <span className="text-[10.5px] text-[#c5b79e] font-sans truncate">
                {armyView.routeSummary}
                {armyView.extraHops > 0 ? ` (+${armyView.extraHops})` : ''}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onClear();
          }}
          aria-label="Ordu bilgisini kapat"
          className="w-8 h-8 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#3a2f22] flex items-center justify-center text-[#b8a990] hover:text-[#faf3e3] shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Unsupplied / Severed Supply Warning Banner */}
      {isSupplyCut && (
        <div
          data-testid="selected-army-unsupplied-banner"
          role="alert"
          className={`flex items-start gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] leading-snug ${
            armyView.supplyStatus === 'CRITICAL'
              ? 'bg-[#3b0d14]/95 border-rose-500/80 text-rose-100'
              : 'bg-[#351a0a]/95 border-amber-500/75 text-amber-100'
          }`}
        >
          <AlertTriangle
            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
              armyView.supplyStatus === 'CRITICAL' ? 'text-rose-300' : 'text-amber-300'
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="font-extrabold tracking-tight">
              Ordu ikmal alamıyor!
            </div>
            <div className="text-[10px] opacity-90">
              {armyView.supplyStatus === 'CRITICAL'
                ? 'Çember altında — moral ve savaş gücü düşüyor, koridor açın!'
                : `İkmal hattı kesik (${armyView.supplyShort}) — bağlantı kurulmazsa yıpranma başlayacak.`}
            </div>
          </div>
        </div>
      )}

      {/* Compact 4-Metric Combat Profile: Moral · Disiplin · Savaş Gücü · İkmal */}
      <div
        data-testid="selected-army-combat-stats"
        className="grid grid-cols-4 divide-x divide-[#caa15a]/20 rounded-xl bg-[#0e0b08]/90 border border-[#caa15a]/25 py-1.5 px-1 text-[10.5px] font-mono-num tabular-nums"
      >
        <div
          className="px-2 flex flex-col gap-0.5 min-w-0"
          title={
            armyView.isInBattle
              ? 'Anlık muharebe morali: kayıp ve çatışma baskısıyla düşer, %15 altında ordu bozulur.'
              : 'Moral savaş gücünü ve hat tutma dayanıklılığını doğrudan belirler.'
          }
        >
          <div className="flex items-center justify-between gap-1">
            <span className="font-sans text-[9.5px] text-[#9b8e78]">Moral</span>
            <span className={`font-extrabold ${moraleColor}`}>%{armyView.moralePct}</span>
          </div>
          <div className="h-1 rounded-full bg-[#241c13] overflow-hidden">
            <div
              className={`h-full ${moraleBarColor} transition-all duration-300`}
              style={{ width: `${Math.max(6, Math.min(100, armyView.moralePct))}%` }}
            />
          </div>
        </div>

        <div
          className="px-2 flex flex-col justify-center min-w-0"
          title="Disiplin: muharebede verilen hasarı artırır, alınan kaybı ve moral şokunu doğrudan azaltır."
        >
          <span className="font-sans text-[9.5px] text-[#9b8e78]">Disiplin</span>
          <span className={`font-extrabold leading-tight ${disciplineColor}`}>
            %{disciplinePct}
          </span>
        </div>

        <div
          className="px-2 flex flex-col justify-center min-w-0"
          title={`Toplam Muharebe Çarpanı ${powerMultLabel} · Teknoloji/Nesil ${techMultLabel} (Nesil ${tier}) · Komutan/Birim Kalitesi ×${combatQuality.combatPowerMultiplier.toFixed(2)}`}
        >
          <span className="font-sans text-[9.5px] text-[#9b8e78]">Savaş Gücü</span>
          <span className="font-extrabold leading-tight text-[#faf3e3] truncate">
            {powerMultLabel}
            <span className="text-[9px] text-[#a79880] font-semibold ml-1">
              N{tier}
            </span>
          </span>
        </div>

        <div
          className="px-2 flex flex-col justify-center min-w-0"
          title="İkmal durumu: ikmal kesilirse ordu morali ve savaş gücü hızla düşer."
        >
          <span className="font-sans text-[9.5px] text-[#9b8e78]">İkmal</span>
          <span
            className={`font-extrabold leading-tight truncate ${
              armyView.supplyStatus === 'CRITICAL'
                ? 'text-rose-300'
                : armyView.supplyStatus === 'LOW'
                ? 'text-amber-300'
                : 'text-emerald-300'
            }`}
          >
            {armyView.supplyShort}
          </span>
        </div>
      </div>

      {/* Compact Unit Composition Strip */}
      {unitBreakdown.length > 0 && (
        <div
          data-testid="selected-army-units-list"
          className="grid grid-cols-3 gap-1.5"
        >
          {unitBreakdown.map((u) => (
            <div
              key={u.id}
              title={`${u.name}: ${u.count.toLocaleString('tr-TR')} Asker`}
              className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#1b1510]/90 border border-[#caa15a]/25 min-w-0"
            >
              <UnitEraArtworkThumb
                unitType={u.id}
                gameMode={gameMode}
                tier={tier}
                className="w-5 h-5 rounded shrink-0"
                alt={u.name}
              />
              <span className="text-[10px] font-semibold text-[#d8cbb5] truncate">
                {u.shortName}
              </span>
              <span className="ml-auto text-[10px] font-mono-num tabular-nums font-extrabold text-[#f3d285] shrink-0">
                {formatTroopsShort(u.count)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Clean Focused Actions */}
      <div className="hud-province-actions flex items-center gap-1.5 shrink-0 flex-wrap">
        {canRedirectMarch && (
          <button
            type="button"
            data-testid="army-hud-redirect-btn"
            onClick={() => {
              sound.playClick();
              onToggleRedirect?.();
            }}
            className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              redirectOrderActive
                ? 'bg-[#f3ead7] text-[#14100c] animate-pulse'
                : 'bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c]'
            }`}
          >
            <AoH3GlyphSvg name="compass" className="w-3.5 h-3.5 shrink-0" />
            <span>{redirectOrderActive ? 'Hedef Seç' : 'Rotayı Değiştir'}</span>
          </button>
        )}

        {armyView.canMove && armyView.territoryId && (
          <button
            type="button"
            data-testid="army-hud-move-btn"
            onClick={() => {
              sound.playClick();
              onStartArmyOrder(
                isOrderActive ? null : armyView.territoryId,
                armyView.stackId
              );
            }}
            className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
              isOrderActive
                ? 'bg-[#f3ead7] text-[#14100c] animate-pulse'
                : 'bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c]'
            }`}
          >
            <AoH3GlyphSvg name={isOrderActive ? 'sword' : 'compass'} className="w-3.5 h-3.5 shrink-0" />
            <span>{isOrderActive ? 'Hedef Seç' : 'Hareket Ettir'}</span>
          </button>
        )}

        {armyView.canSplit && armyView.territoryId && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onSplitProvinceArmy(armyView.territoryId!, armyView.stackId);
            }}
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#f3ead7] inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <AoH3GlyphSvg name="flag" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>İkiye Böl</span>
          </button>
        )}

        {armyView.canMerge && armyView.territoryId && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onMergeProvinceArmies(armyView.territoryId!);
            }}
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#f3ead7] inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <AoH3GlyphSvg name="users" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>Birleştir</span>
          </button>
        )}

        {armyView.isMarching && armyView.focusTargetCoords && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onFocusCoords(armyView.focusTargetCoords!);
            }}
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#f3ead7] inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <AoH3GlyphSvg name="pin" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>Odaklan</span>
          </button>
        )}

        {!isPlayerOwned && onInspectNation && (
          <button
            type="button"
            data-testid="army-hud-nation-btn"
            onClick={() => {
              sound.playClick();
              onInspectNation(owner.id);
            }}
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#f3ead7] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <NationFlagCanvasBadge
              nationId={owner.id}
              flagCode={owner.flagCode}
              color={owner.color}
              width={16}
              height={11}
            />
            <span>Ülke</span>
          </button>
        )}

        {armyView.territoryId && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenProvinceBar(armyView.territoryId!);
            }}
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#d8cbb5] hover:text-[#faf3e3] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <AoH3PaintedEmblem
              id="nav_province"
              size="2xs"
              className="w-3.5 h-3.5"
              fallback={<AoH3GlyphSvg name="pin" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
            />
            <span>Eyalet</span>
          </button>
        )}
      </div>
    </div>
  );
};
