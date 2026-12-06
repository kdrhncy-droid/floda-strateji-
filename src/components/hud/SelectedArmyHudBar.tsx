import { isNavalLandingMovement } from '../../engine/actions/redirectMarchingArmy';
import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import {
  ArmyMovement,
  GameModeId,
  Nation,
  Territory,
  UnitComposition,
  UnitType,
} from '../../types/game';
import { getNationModernizedTier } from '../../data/world2026Data';
import { LAND_UNIT_CATALOG, getLandUnitStats } from '../../data/landUnitCatalog';
import {
  computeSupplyMoraleAndCombatPenalty,
  getTerritorySupplyGraceDays,
} from '../../engine/supplyLineEngine';
import { getProvinceOwnArmies } from '../../engine/core/separateArmiesHelpers';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { UnitEraArtworkThumb } from '../drawers/UnitEraArtworkThumb';
import {
  cleanNationName,
  cleanProvinceName,
  formatTroopsShort,
} from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

export type InspectedLandArmy =
  | {
      kind: 'MARCHING';
      movement: ArmyMovement;
    }
  | {
      kind: 'PROVINCE_STACK';
      territory: Territory;
      stackId: string | null;
    };

interface SelectedArmyHudBarProps {
  inspected: InspectedLandArmy;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  armyOrderSourceId: string | null;
  redirectOrderActive?: boolean;
  onToggleRedirect?: () => void;
  onStartArmyOrder: (territoryId: string | null, stackId?: string | null) => void;
  onSplitProvinceArmy: (territoryId: string, stackId?: string | null) => void;
  onMergeProvinceArmies: (territoryId: string) => void;
  onOpenProvinceBar: (territoryId: string) => void;
  onFocusCoords: (coords: [number, number]) => void;
  onClear: () => void;
}

const ORDERED_UNIT_TYPES: UnitType[] = [
  'infantry',
  'pikeGuard',
  'skirmisher',
  'lightCavalry',
  'heavyCavalry',
  'armor',
  'siegeEngine',
  'airDrone',
  'fieldMedic',
  'commando',
  'airDefenseUnit',
];

function resolvePrimaryUnitType(units: UnitComposition | undefined): UnitType {
  if (!units) return 'infantry';
  let bestType: UnitType = 'infantry';
  let bestCount = -1;
  for (const ut of ORDERED_UNIT_TYPES) {
    const val = Math.max(0, Math.round(units[ut] || 0));
    if (val > bestCount) {
      bestCount = val;
      bestType = ut;
    }
  }
  return bestCount > 0 ? bestType : 'infantry';
}

export const SelectedArmyHudBar: React.FC<SelectedArmyHudBarProps> = ({
  inspected,
  playerNationId,
  nations,
  territories,
  gameMode,
  armyOrderSourceId,
  redirectOrderActive = false,
  onToggleRedirect,
  onStartArmyOrder,
  onSplitProvinceArmy,
  onMergeProvinceArmies,
  onOpenProvinceBar,
  onFocusCoords,
  onClear,
}) => {
  const armyView = useMemo(() => {
    if (inspected.kind === 'MARCHING') {
      const mv = inspected.movement;
      const fromT = territories[mv.fromTerritoryId];
      const toT = territories[mv.toTerritoryId];
      const fromName = fromT ? cleanProvinceName(fromT.name) : 'Deniz';
      const toName = toT ? cleanProvinceName(toT.name) : 'Hedef';
      const moralePct = mv.isRetreating ? 42 : 100;
      const supplyText = mv.isRetreating
        ? 'Ricat Halinde · Toparlanma Yolunda'
        : mv.isAttack
        ? 'Taarruz İntikali'
        : 'Tam İkmal · İntikal';
      return {
        ownerId: mv.ownerId,
        title: mv.isRetreating
          ? 'Ricat Eden Ordu'
          : mv.isAttack
          ? 'Taarruz Ordusu'
          : 'Yürüyen Ordu',
        subtitle: `${fromName} → ${toName} (%${Math.round(mv.progress)})`,
        troops: mv.troops,
        units: mv.units,
        moralePct,
        supplyStatus: mv.isRetreating ? ('LOW' as const) : ('OK' as const),
        supplyText,
        isMarching: true,
        isRetreating: Boolean(mv.isRetreating),
        isAttack: Boolean(mv.isAttack),
        territoryId: toT?.id || fromT?.id || null,
        stackId: null as string | null,
        canSplit: false,
        canMerge: false,
        canMove: false,
        focusTargetCoords: toT?.centroid || mv.toCoords || null,
        extraHops: mv.routeQueue?.length || 0,
      };
    }

    const t = inspected.territory;
    const ownStacks = getProvinceOwnArmies(t);
    const stationedMatch = inspected.stackId
      ? (t.stationedArmies || []).find((s) => s.id === inspected.stackId)
      : undefined;

    if (stationedMatch) {
      const grace = getTerritorySupplyGraceDays(t);
      const unsup = stationedMatch.unsuppliedDays || 0;
      const supplyProf =
        unsup > 0 ? computeSupplyMoraleAndCombatPenalty(unsup, grace) : null;
      const moralePct = supplyProf ? Math.round(supplyProf.moraleCap) : 100;
      return {
        ownerId: stationedMatch.ownerId,
        title: `Konuşlu Ordu · ${cleanProvinceName(t.name)}`,
        subtitle: `${cleanProvinceName(t.name)} içinde konuşlu`,
        troops: stationedMatch.troops,
        units: stationedMatch.units,
        moralePct,
        supplyStatus: !supplyProf
          ? ('OK' as const)
          : supplyProf.status === 'STARVING'
          ? ('CRITICAL' as const)
          : ('LOW' as const),
        supplyText: !supplyProf
          ? stationedMatch.supplySource === 'NAVAL' ? 'Denizden İkmal' : 'Tam İkmal'
          : supplyProf.status === 'STARVING'
          ? `Çemberde / İkmal Kesik (${unsup} gün)`
          : `İkmal Kesik · Erzak (${unsup}/${grace} gün)`,
        isMarching: false,
        isRetreating: false,
        isAttack: false,
        territoryId: t.id,
        stackId: stationedMatch.id,
        canSplit: false,
        canMerge: false,
        canMove: false,
        focusTargetCoords: t.centroid,
        extraHops: 0,
      };
    }

    const stackIdx = inspected.stackId
      ? Math.max(
          0,
          ownStacks.findIndex((s) => s.id === inspected.stackId)
        )
      : 0;
    const activeStack = ownStacks[stackIdx] || ownStacks[0];
    const troops = activeStack ? activeStack.troops : t.garrison || 0;
    const units = activeStack ? activeStack.units : t.units;
    const unsup = t.unsuppliedDays || 0;
    const grace = getTerritorySupplyGraceDays(t);
    const supplyProf =
      unsup > 0 ? computeSupplyMoraleAndCombatPenalty(unsup, grace) : null;
    const moralePct = supplyProf ? Math.round(supplyProf.moraleCap) : 100;
    const isPlayerOwn = t.ownerId === playerNationId;

    return {
      ownerId: t.ownerId,
      title:
        activeStack?.name ||
        (ownStacks.length > 1
          ? `${stackIdx + 1}. Ordu · ${cleanProvinceName(t.name)}`
          : `${cleanProvinceName(t.name)} Ordusu`),
      subtitle:
        ownStacks.length > 1
          ? `${cleanProvinceName(t.name)} · ${stackIdx + 1}/${ownStacks.length} Ordu`
          : `${cleanProvinceName(t.name)} Garnizonu`,
      troops,
      units,
      moralePct,
      supplyStatus: !supplyProf
        ? ('OK' as const)
        : supplyProf.status === 'STARVING'
        ? ('CRITICAL' as const)
        : ('LOW' as const),
      supplyText: !supplyProf
        ? 'Tam İkmal'
        : supplyProf.status === 'STARVING'
        ? `Çemberde / İkmal Kesik (${unsup} gün)`
        : `İkmal Kesik · Erzak (${unsup}/${grace} gün)`,
      isMarching: false,
      isRetreating: false,
      isAttack: false,
      territoryId: t.id,
      stackId: activeStack?.id ?? null,
      canSplit: isPlayerOwn && troops >= 1000,
      canMerge: isPlayerOwn && ownStacks.length >= 2,
      canMove: isPlayerOwn && troops > 0,
      focusTargetCoords: t.centroid,
      extraHops: 0,
    };
  }, [inspected, territories, playerNationId]);

  const owner = nations[armyView.ownerId];
  if (!owner) return null;

  const isPlayerOwned = armyView.ownerId === playerNationId;
  const tier = getNationModernizedTier(owner);
  const primaryUnit = resolvePrimaryUnitType(armyView.units);
  const isOrderActive =
    !armyView.isMarching &&
    Boolean(armyView.territoryId) &&
    armyOrderSourceId === armyView.territoryId;

  const unitBreakdown = ORDERED_UNIT_TYPES.map((ut) => {
    const count = Math.max(0, Math.round(armyView.units?.[ut] || 0));
    if (count <= 0) return null;
    const def = LAND_UNIT_CATALOG.find((u) => u.id === ut);
    const stats = getLandUnitStats(ut, tier, gameMode);
    return {
      id: ut,
      name: stats.name || def?.era2026.name || ut,
      count,
    };
  }).filter((x): x is { id: UnitType; name: string; count: number } => Boolean(x));

  const moraleBarColor =
    armyView.moralePct >= 75
      ? 'bg-emerald-400'
      : armyView.moralePct >= 45
      ? 'bg-amber-400'
      : 'bg-rose-500';

  return (
    <div
      data-testid="selected-army-hud-bar"
      className="hud-province-quickbar absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto sm:w-[540px] sm:max-w-[calc(100vw-8rem)] z-20 rounded-2xl bg-[#14100c]/96 border border-[#caa15a]/60 shadow-2xl px-2.5 sm:px-3 py-2 flex flex-col gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5"
    >
      {(isOrderActive || redirectOrderActive) && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#241c13]/95 border border-[#e0b86e]/60 text-[11px]">
          <span className="font-bold text-[#faf3e3] truncate">
            {redirectOrderActive ? 'Yeni rota için hedef eyalete tıklayın' : 'Bu orduyu sevk etmek istediğiniz hedef eyalete veya denize tıklayın'}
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

      {/* Header: Era Unit Portrait + Flag + Name + Total Troops + Close */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="relative shrink-0">
            <UnitEraArtworkThumb
              unitType={primaryUnit}
              gameMode={gameMode}
              tier={tier}
              className="w-11 h-10 rounded-xl"
              alt={armyView.title}
            />
            <div className="absolute -bottom-1 -right-1">
              <NationFlagCanvasBadge
                nationId={owner.id}
                flagCode={owner.flagCode}
                color={owner.color}
                width={20}
                height={13}
              />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-[#faf3e3] truncate">
                {armyView.title}
              </span>
              <span
                className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold border shrink-0 ${
                  armyView.isRetreating
                    ? 'bg-amber-950/90 text-amber-300 border-amber-400/50'
                    : armyView.isAttack
                    ? 'bg-rose-950/90 text-rose-200 border-rose-400/50'
                    : armyView.isMarching
                    ? 'bg-sky-950/90 text-sky-200 border-sky-400/50'
                    : isPlayerOwned
                    ? 'bg-emerald-950/90 text-emerald-200 border-emerald-400/45'
                    : 'bg-[#241c13] text-[#d8cbb5] border-[#caa15a]/35'
                }`}
              >
                {armyView.isRetreating
                  ? 'RİCAT'
                  : armyView.isAttack
                  ? 'TAARRUZ'
                  : armyView.isMarching
                  ? 'YÜRÜYÜŞTE'
                  : 'KARA ORDUSU'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-[#d8cbb5] truncate mt-0.5 font-mono-num">
              <span className="text-[#b8a990] truncate max-w-[115px] font-sans">
                {cleanNationName(owner.name)}
              </span>
              <span className="text-[#6e604c]">·</span>
              <span className="font-extrabold text-[#e0b86e] shrink-0">
                {formatTroopsShort(armyView.troops)} Asker
              </span>
              <span className="text-[#6e604c]">·</span>
              <span className="text-[10.5px] text-[#c5b79e] font-sans truncate">
                {armyView.subtitle}
                {armyView.extraHops > 0 ? ` (+${armyView.extraHops} durak)` : ''}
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
          className="w-7 h-9 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#3a2f22] flex items-center justify-center text-[#b8a990] hover:text-[#faf3e3] shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Morale & Supply Strip */}
      <div className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl bg-[#0e0b08]/90 border border-[#caa15a]/25 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <AoH3GlyphSvg
            name="heart"
            className={`w-3.5 h-3.5 shrink-0 ${
              armyView.moralePct >= 75
                ? 'text-emerald-400'
                : armyView.moralePct >= 45
                ? 'text-amber-400'
                : 'text-rose-400'
            }`}
          />
          <span className="text-[#b8a990] font-semibold whitespace-nowrap">
            Moral:
          </span>
          <div className="w-20 h-2 rounded-full bg-[#241c13] border border-[#3a2f22] overflow-hidden shrink-0">
            <div
              className={`h-full ${moraleBarColor} transition-all duration-300`}
              style={{ width: `${Math.max(8, Math.min(100, armyView.moralePct))}%` }}
            />
          </div>
          <span className="font-mono-num font-bold text-[#faf3e3]">
            %{armyView.moralePct}
          </span>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          {armyView.supplyStatus !== 'OK' ? (
            <AoH3GlyphSvg
              name="alert"
              className={`w-3.5 h-3.5 shrink-0 ${
                armyView.supplyStatus === 'CRITICAL'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            />
          ) : (
            <AoH3GlyphSvg name="caravan" className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          <span
            className={`text-[10.5px] font-bold truncate ${
              armyView.supplyStatus === 'CRITICAL'
                ? 'text-rose-300'
                : armyView.supplyStatus === 'LOW'
                ? 'text-amber-300'
                : 'text-emerald-300'
            }`}
          >
            {armyView.supplyText}
          </span>
        </div>
      </div>

      {/* Unit Composition Chips */}
      {unitBreakdown.length > 0 && (
        <div
          data-testid="selected-army-units-list"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
        >
          {unitBreakdown.map((u) => (
            <div
              key={u.id}
              className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#1b1510] border border-[#caa15a]/30 shrink-0"
            >
              <UnitEraArtworkThumb
                unitType={u.id}
                gameMode={gameMode}
                tier={tier}
                className="w-6 h-6 rounded-md"
                alt={u.name}
              />
              <div className="flex flex-col leading-tight">
                <span className="text-[10px] font-bold text-[#f3ead7] whitespace-nowrap">
                  {u.name}
                </span>
                <span className="text-[10px] font-mono-num font-extrabold text-[#e0b86e]">
                  {formatTroopsShort(u.count)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Action Buttons */}
      <div className="hud-province-actions flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
        {inspected.kind === 'MARCHING' && inspected.movement.ownerId === playerNationId && (!inspected.movement.isNaval || isNavalLandingMovement(inspected.movement)) && !inspected.movement.isRetreating && (
          <button type="button" data-testid="army-hud-redirect-btn" onClick={onToggleRedirect} className="min-h-[34px] px-3 rounded-xl text-[11px] font-bold bg-[#caa15a] hover:bg-[#e0b86e] text-[#14100c] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer">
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
            className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#f3ead7] flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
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
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#f3ead7] flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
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
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#f3ead7] flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AoH3GlyphSvg name="pin" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>Hedefe Odaklan</span>
          </button>
        )}

        {armyView.territoryId && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onOpenProvinceBar(armyView.territoryId!);
            }}
            className="min-h-[34px] px-2.5 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-bold text-[#d8cbb5] hover:text-[#faf3e3] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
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
