import {
  computeArmySupplyBarStatus,
  drawArmyCounter,
} from './armyCounterRenderer';
import { drawSiegeProgressBar } from './siegeProgressBarRenderer';
import { isHoi4HybridMapActive } from '../hoi4CartographyMode';
import { RESOURCE_INFO } from '../../data/world2026Data';
import {
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
  Territory,
} from '../../types/game';
import { calculateProvinceDevelopment } from '../../engine/simulationEngine';
import { drawProvinceResourceIconSprite } from './provinceResourceIconsCanvas';
import { TERRAIN_INFO } from '../../engine/core/terrainAndRulerHelpers';
import { getTerritorySupplyGraceDays } from '../../engine/supplyLineEngine';
import { formatTroopsShort } from '../../utils/formatters';
import { getProvinceOwnArmies } from '../../engine/core/separateArmiesHelpers';
import { addUnitCompositions } from '../../engine/core/unitHelpers';
import {
  REBEL_DEFENDER_ID,
  REBEL_TERRITORY_COLOR,
} from '../../engine/core/rebelHelpers';
import {
  computeProductionBadgeLayout,
  drawOnMapProductionBadge,
  resolveBuildingProductionImageUrl,
  resolveRecruitProductionImageUrl,
} from '../productionBadgeRenderer';
import {
  ArmyVisibilityZoomThresholds,
  MapLabelThresholds,
  PlacedBox,
  boxesCollide,
  computeMapUnitScale,
  computeWorldLockedCityLabelStyle,
  computeWorldLockedResourceIconSize,
  formatTroopBadgeNumber,
  isNationPlayerOrAlly,
  measureCachedTextWidth,
  resolveProvinceNameLabelPlacement,
  shouldRenderConstructionBadgeOnMap,
  shouldRenderRecruitmentBadgeOnMap,
} from './mapLabelPolicy';

export interface DrawProvinceNameLabelResult {
  namePlaced: boolean;
  placedNameBox: { y1: number; y2: number } | null;
}

export function drawProvinceNameLabel(params: {
  ctx: CanvasRenderingContext2D;
  territory: Territory;
  sx: number;
  sy: number;
  zoomK: number;
  isSelected: boolean;
  isPlayerTerritory: boolean;
  isEnemy: boolean;
  isCapital: boolean;
  isDistrictTier: boolean;
  isMobileViewport: boolean;
  mapLabelScaleMultiplier: number;
  worldBounds?: { width: number; height: number };
  placedBoxes: PlacedBox[];
}): DrawProvinceNameLabelResult {
  const {
    ctx,
    territory: t,
    sx,
    sy,
    zoomK,
    isSelected,
    isEnemy,
    isCapital,
    isDistrictTier,
    isMobileViewport,
    mapLabelScaleMultiplier,
    worldBounds,
    placedBoxes,
  } = params;

  const style = computeWorldLockedCityLabelStyle({
    rawName: t.name,
    isCapital,
    isDistrictTier,
    isSelected,
    zoomK,
    isMobileViewport,
    mapLabelScaleMultiplier,
    worldBounds,
  });
  const labelWeight: '400' | '500' | '600' | '700' =
    isCapital || isSelected ? '700' : '600';
  const placed = resolveProvinceNameLabelPlacement({
    ctx,
    style,
    labelWeight,
    sx,
    sy,
    zoomK,
    isSelected,
    isCapital,
    worldBounds,
    placedBoxes,
  });
  if (!placed) {
    return { namePlaced: false, placedNameBox: null };
  }

  const { lines } = style;
  const { font, lineHeight, chosenY, box } = placed;
  placedBoxes.push(box);

  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = isSelected ? 1.8 : 1.05;
  ctx.strokeStyle = isSelected
    ? 'rgba(254, 240, 138, 0.85)'
    : isEnemy
    ? 'rgba(254, 205, 211, 0.42)'
    : 'rgba(255, 252, 242, 0.34)';
  ctx.fillStyle = isDistrictTier ? '#0D1117' : '#05070B';

  const startY = chosenY - ((lines.length - 1) * lineHeight) / 2;
  for (let idx = 0; idx < lines.length; idx++) {
    const ly = startY + idx * lineHeight;
    ctx.strokeText(lines[idx], sx, ly);
    ctx.fillText(lines[idx], sx, ly);
  }

  return {
    namePlaced: true,
    placedNameBox: { y1: box.y1, y2: box.y2 },
  };
}

export function drawProvinceSiegePlate(params: {
  ctx: CanvasRenderingContext2D;
  territory: Territory;
  nations: Record<string, Nation>;
  playerNationId: string;
  sx: number;
  sy: number;
  zoomK?: number;
  namePlaced: boolean;
  placedNameBox?: { y1: number; y2: number } | null;
  placedBoxes: PlacedBox[];
}): void {
  const {
    ctx,
    territory: t,
    nations,
    playerNationId,
    sx,
    sy,
    zoomK = 7.0,
    namePlaced,
    placedNameBox,
    placedBoxes,
  } = params;
  const siege = t.siege;
  if (!siege) return;

  const siegeAttacker = nations[siege.attackerId];
  const isPlayerBesieging = siege.attackerId === playerNationId;
  const unitScale = computeMapUnitScale(zoomK);
  const plateW = 68;
  const plateH = 18;
  const barGap = 2.5;
  const barH = Math.max(10.2, Math.min(12.8, 4.8 / Math.max(0.3, unitScale)));
  const totalH = plateH + barGap + barH;
  const siegeBadgeY = placedNameBox
    ? placedNameBox.y2 + (totalH * 0.5 + 11) * unitScale
    : namePlaced
    ? sy + Math.max(10, (totalH * 0.5 + 2) * unitScale)
    : sy;
  const sBox: PlacedBox = {
    x1: sx - (plateW * unitScale) / 2 - 2 * unitScale,
    y1: siegeBadgeY - (totalH * 0.5 + 10) * unitScale,
    x2: sx + (plateW * unitScale) / 2 + 2 * unitScale,
    y2: siegeBadgeY + (totalH * unitScale) / 2 + 2 * unitScale,
  };

  placedBoxes.push(sBox);

  const bx = -plateW / 2;
  const by = -totalH / 2;

  ctx.save();
  ctx.translate(sx, siegeBadgeY);
  ctx.scale(unitScale, unitScale);

  const siegeStationedUnsupplied = (t.stationedArmies || [])
    .filter((s) => s.ownerId === siege.attackerId)
    .reduce((max, s) => Math.max(max, s.unsuppliedDays || 0), 0);
  const siegeSupplyBar = computeArmySupplyBarStatus(
    siegeStationedUnsupplied,
    getTerritorySupplyGraceDays(t)
  );
  drawArmyCounter(ctx, {
    x: bx, y: by, width: plateW, height: plateH,
    nationId: siege.attackerId, flagCode: siegeAttacker?.flagCode || 'ORD',
    nationColor: siegeAttacker?.color || '#DC2626',
    text: formatTroopsShort(siege.attackerTroops, 1),
    statusFraction: siegeSupplyBar.fraction,
    statusColor: siegeSupplyBar.color,
  });

  drawSiegeProgressBar(ctx, {
    x: bx, y: by + plateH + barGap, width: plateW, height: barH,
    progress: siege.progress ?? 0, isPlayerOrAlliedBesieging: isPlayerBesieging,
  });

  // Crossed rifles / sabers siege crest badge directly above the besieging army plate
  const crestX = bx + plateW / 2;
  const crestY = by - 5.5;
  ctx.save();
  ctx.fillStyle = 'rgba(20, 15, 11, 0.96)';
  ctx.strokeStyle = isPlayerBesieging ? '#FBBF24' : '#FB7185';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(crestX, crestY, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = isPlayerBesieging ? '#FDE68A' : '#FFE4E6';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(crestX - 2.7, crestY + 2.5);
  ctx.lineTo(crestX + 2.7, crestY - 2.5);
  ctx.moveTo(crestX + 2.7, crestY + 2.5);
  ctx.lineTo(crestX - 2.7, crestY - 2.5);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

export function drawProvinceResourceBadge(params: {
  ctx: CanvasRenderingContext2D;
  territory: Territory;
  owner: Nation | undefined;
  mapMode: MapMode;
  sx: number;
  sy: number;
  zoomK: number;
  namePlaced: boolean;
  isSelected: boolean;
  worldBounds?: { width: number; height: number };
  placedBoxes: PlacedBox[];
}): void {
  const {
    ctx,
    territory: t,
    owner,
    mapMode,
    sx,
    sy,
    zoomK,
    namePlaced,
    isSelected,
    worldBounds,
    placedBoxes,
  } = params;

  const resMeta = RESOURCE_INFO[t.resource] || RESOURCE_INFO.TAHIL;
  const dev = calculateProvinceDevelopment(t, owner);

  // AoH3-style standalone illustrated resource icon rendered across ALL nations (ours + foreign)
  // in ECONOMIC (Ekonomiye Yatırım) and RESOURCES map modes, locked to province world bounds.
  const isEcoMode = mapMode === 'ECONOMIC';
  const { iconSize } = computeWorldLockedResourceIconSize({
    worldBounds,
    zoomK,
    isSelected,
  });
  const iconY = namePlaced ? sy + iconSize * 0.48 : sy;
  // Tighter collision box in ECONOMIC mode so closely packed neighboring provinces still display their resource icons
  const hitHalf = isEcoMode ? iconSize * 0.28 : iconSize * 0.46;
  const rBox: PlacedBox = {
    x1: sx - hitHalf,
    y1: iconY - hitHalf,
    x2: sx + hitHalf,
    y2: iconY + hitHalf,
  };

  if (!isSelected && boxesCollide(rBox, placedBoxes)) {
    return;
  }

  placedBoxes.push(rBox);
  drawProvinceResourceIconSprite(ctx, t.resource, sx, iconY, iconSize);

  const half = iconSize * 0.5;

  // Keep ECONOMIC mode pure icon-only like AoH3; show value tag only in RESOURCES mode when zoomed/selected
  if (!isEcoMode && (isSelected || (mapMode === 'RESOURCES' && zoomK >= 2.35))) {
    const labelText =
      mapMode === 'RESOURCES'
        ? `${resMeta.shortName} ${dev.effectiveResourceValue}A`
        : `${resMeta.shortName} · ${dev.effectiveResourceValue}A`;
    const fontPx = isSelected ? 9.5 : 8.5;
    const tagFont = `700 ${fontPx}px "JetBrains Mono", "Plus Jakarta Sans", sans-serif`;
    const textW = measureCachedTextWidth(ctx, tagFont, labelText);
    const pillW = Math.max(32, textW + 8);
    const pillH = 13;
    const tagY = iconY + half + 7;
    const rx = sx - pillW / 2;
    const ry = tagY - pillH / 2;

    ctx.save();
    ctx.font = tagFont;
    ctx.fillStyle = 'rgba(7, 12, 24, 0.88)';
    ctx.strokeStyle = isSelected ? '#FACC15' : resMeta.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pillW, pillH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isSelected ? '#FEF08A' : '#F8FAFC';
    ctx.fillText(labelText, sx, tagY + 0.5);
    ctx.restore();
  }
}

export function drawProvinceArmyPlates(params: {
  ctx: CanvasRenderingContext2D;
  territory: Territory;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  playerNationId: string;
  mapMode: MapMode;
  sx: number;
  sy: number;
  zoomK: number;
  namePlaced: boolean;
  isSelected: boolean;
  selectedArmyStackId?: string | null;
  isPlayerTerritory: boolean;
  isEnemy: boolean;
  isAlliedOrVassal: boolean;
  isInLocalTheater?: boolean;
  hasIntel: boolean;
  armyThresholds: ArmyVisibilityZoomThresholds;
  isAlliedNation: (ownerId: string) => boolean;
  garrisonPulseUntilMs?: Record<string, number>;
  nowMs?: number;
  placedBoxes: PlacedBox[];
}): { y1: number; y2: number } | null {
  const {
    ctx,
    territory: t,
    nations,
    relations,
    playerNationId,
    mapMode,
    sx,
    sy,
    zoomK,
    namePlaced,
    isSelected,
    selectedArmyStackId = null,
    isPlayerTerritory,
    isEnemy,
    isAlliedOrVassal,
    isInLocalTheater = true,
    hasIntel,
    armyThresholds,
    isAlliedNation,
    garrisonPulseUntilMs,
    nowMs,
    placedBoxes,
  } = params;

  const garrison = t.garrison || 0;
  const stationedList = (t.stationedArmies || []).filter(
    (st) =>
      st &&
      st.troops > 0 &&
      (st.ownerId === playerNationId ||
        (isInLocalTheater && (hasIntel || isAlliedNation(st.ownerId))))
  );
  const hasStationedArmies = stationedList.length > 0;
  if (!(garrison > 0 || hasStationedArmies)) {
    return null;
  }

  const unitScale = computeMapUnitScale(zoomK);
  const badgeH = 18;
  const flagBoxW = 24;
  const baseBadgeY = namePlaced
    ? sy + Math.max(8, (badgeH * 0.5 + 1.5) * unitScale)
    : sy + 2 * unitScale;
  let placedArmyBox: { y1: number; y2: number } | null = null;

  interface StackPlate {
    stackId?: string;
    ownerId: string;
    troops: number;
    /** Optional badge shown next to this plate (e.g. `×2` on base stack or `+3` overflow) */
    stackBadgeLabel?: string;
    units?: Territory['units'];
    unsuppliedDays: number;
    isPlayer: boolean;
    isEnemyPlate: boolean;
    isAlliedPlate: boolean;
    isRebelPlate?: boolean;
    isLocalGarrison: boolean;
  }

  const MAX_VISIBLE_OWN_PLATES = 4;
  const MAX_VISIBLE_TOTAL_PLATES = 5;
  const platesToDraw: StackPlate[] = [];
  const isRebelProvince = Boolean(t.rebelHeld);
  const canShowLocalGarrison =
    (isPlayerTerritory || isInLocalTheater) &&
    (isRebelProvince
      ? isPlayerTerritory ||
        (hasIntel &&
          (isSelected || zoomK >= armyThresholds.enemyBorderArmyMinZoom))
      : isPlayerTerritory ||
        isAlliedOrVassal ||
        (hasIntel &&
          (isSelected ||
            (isEnemy && zoomK >= armyThresholds.enemyBorderArmyMinZoom) ||
            zoomK >= armyThresholds.foreignArmyMinZoom)));
  if (
    canShowLocalGarrison &&
    garrison > 0
  ) {
    if (isRebelProvince && garrison > 0) {
      platesToDraw.push({
        stackId: undefined,
        ownerId: REBEL_DEFENDER_ID,
        troops: garrison,
        units: t.units,
        unsuppliedDays: 0,
        isPlayer: false,
        isEnemyPlate: isPlayerTerritory || isEnemy,
        isAlliedPlate: false,
        isRebelPlate: true,
        isLocalGarrison: true,
      });
    } else {
      const ownStacks = garrison > 0 ? getProvinceOwnArmies(t) : [];
      const canSeeIndividualStacks =
        hasIntel || isPlayerTerritory || isAlliedOrVassal;

      if (ownStacks.length >= 2 && canSeeIndividualStacks) {
        // AoH3-style vertical stacking: each separate army in the province stands as its own plate one above another
        const visibleCount = Math.min(ownStacks.length, MAX_VISIBLE_OWN_PLATES);
        const overflowCount = ownStacks.length - visibleCount;

        for (let i = 0; i < visibleCount; i++) {
          const isLastOverflowSlot = overflowCount > 0 && i === visibleCount - 1;
          if (isLastOverflowSlot) {
            const folded = ownStacks.slice(i);
            const foldedTroops = folded.reduce((s, st) => s + st.troops, 0);
            const foldedUnits = folded.reduce(
              (acc, st) => addUnitCompositions(acc, st.units),
              { infantry: 0, armor: 0, airDrone: 0 }
            );
            platesToDraw.push({
              stackId: folded[0]?.id,
              ownerId: t.ownerId,
              troops: foldedTroops,
              stackBadgeLabel: `+${overflowCount}`,
              units: foldedUnits,
              unsuppliedDays: t.unsuppliedDays || 0,
              isPlayer: isPlayerTerritory,
              isEnemyPlate: isEnemy,
              isAlliedPlate: isAlliedOrVassal,
              isLocalGarrison: true,
            });
          } else {
            const st = ownStacks[i];
            platesToDraw.push({
              stackId: st.id,
              ownerId: t.ownerId,
              troops: st.troops,
              units: st.units,
              unsuppliedDays: t.unsuppliedDays || 0,
              isPlayer: isPlayerTerritory,
              isEnemyPlate: isEnemy,
              isAlliedPlate: isAlliedOrVassal,
              isLocalGarrison: true,
            });
          }
        }
      } else {
        platesToDraw.push({
          stackId: ownStacks[0]?.id,
          ownerId: t.ownerId,
          troops: garrison,
          units: t.units,
          unsuppliedDays: t.unsuppliedDays || 0,
          isPlayer: isPlayerTerritory,
          isEnemyPlate: isEnemy,
          isAlliedPlate: isAlliedOrVassal,
          isLocalGarrison: true,
        });
      }
    }
  }

  // Stationed allied / player armies inside this province also stack individually one above another
  for (let idx = 0; idx < stationedList.length; idx++) {
    const st = stationedList[idx];
    const stIsPlayer = st.ownerId === playerNationId;
    const stIsAllied =
      stIsPlayer ||
      isNationPlayerOrAlly(st.ownerId, playerNationId, nations, relations);

    if (platesToDraw.length >= MAX_VISIBLE_TOTAL_PLATES - 1 && idx < stationedList.length - 1) {
      // Fold remaining stationed stacks cleanly into the top slot to prevent excessive vertical climb
      const remaining = stationedList.slice(idx);
      const sumTroops = remaining.reduce((s, r) => s + r.troops, 0);
      const sumUnits = remaining.reduce(
        (acc, r) => addUnitCompositions(acc, r.units),
        { infantry: 0, armor: 0, airDrone: 0 }
      );
      const maxUnsup = remaining.reduce(
        (mx, r) => Math.max(mx, r.unsuppliedDays || 0),
        0
      );
      platesToDraw.push({
        stackId: st.id,
        ownerId: st.ownerId,
        troops: sumTroops,
        stackBadgeLabel: `+${remaining.length - 1}`,
        units: sumUnits,
        unsuppliedDays: maxUnsup,
        isPlayer: stIsPlayer,
        isEnemyPlate: !stIsAllied && isEnemy,
        isAlliedPlate: stIsAllied && !stIsPlayer,
        isLocalGarrison: false,
      });
      break;
    }

    platesToDraw.push({
      stackId: st.id,
      ownerId: st.ownerId,
      troops: st.troops,
      units: st.units,
      unsuppliedDays: st.unsuppliedDays || 0,
      isPlayer: stIsPlayer,
      isEnemyPlate: !stIsAllied && isEnemy,
      isAlliedPlate: stIsAllied && !stIsPlayer,
      isLocalGarrison: false,
    });
  }

  // Never hide player, player stationed, or allied armies behind label collision boxes!
  const allowForcePlace =
    isSelected || isPlayerTerritory || isAlliedOrVassal || hasStationedArmies;
  const nowStamp = nowMs ?? Date.now();
  const pulseUntil = garrisonPulseUntilMs?.[t.id] || 0;
  const pulseRemaining = Math.max(0, pulseUntil - nowStamp);
  const pulseRatio =
    pulseRemaining > 0 ? Math.min(1, pulseRemaining / 1400) : 0;

  const stackStepY = badgeH + 2.5;
  platesToDraw.forEach((plate, stackIdx) => {
    const isRebelPlate = Boolean(plate.isRebelPlate);
    const plateOwner = isRebelPlate ? undefined : nations[plate.ownerId];
    const localPlateY = -stackIdx * stackStepY;
    const screenPlateY = baseBadgeY + localPlateY * unitScale;
    const isStackHighlighted = Boolean(
      isSelected &&
        selectedArmyStackId &&
        plate.stackId &&
        plate.stackId === selectedArmyStackId
    );
    const canSeeTroopCount =
      hasIntel ||
      plate.isPlayer ||
      plate.isAlliedPlate ||
      (isRebelPlate && isPlayerTerritory);
    const troopStr = canSeeTroopCount
      ? formatTroopBadgeNumber(plate.troops, zoomK)
      : '?';
    const flagCode = isRebelPlate
      ? 'REB'
      : plateOwner?.flagCode || '??';
    const flagBaseColor = isRebelPlate
      ? REBEL_TERRITORY_COLOR
      : plateOwner?.color || '#475569';
    const numBoxW = Math.max(34, troopStr.length * 6.2 + 8);
    const badgeW = flagBoxW + numBoxW;

    const showMultiStackPill =
      canSeeTroopCount &&
      Boolean(plate.stackBadgeLabel);
    const multiStackLabel = showMultiStackPill ? plate.stackBadgeLabel! : '';
    const multiPillW = showMultiStackPill
      ? Math.max(17, multiStackLabel.length * 5.8 + 7)
      : 0;

    const halfScaledW = (badgeW * unitScale) / 2;
    const halfScaledH = (badgeH * unitScale) / 2;
    const scaledMultiExtraW = showMultiStackPill
      ? (multiPillW + 3) * unitScale
      : 0;

    const badgeBox: PlacedBox = {
      x1: sx - halfScaledW - 2 * unitScale,
      y1: screenPlateY - halfScaledH - 2 * unitScale,
      x2: sx + halfScaledW + 2 * unitScale + scaledMultiExtraW,
      y2: screenPlateY + halfScaledH + 2 * unitScale,
    };

    if (allowForcePlace || stackIdx > 0 || !boxesCollide(badgeBox, placedBoxes)) {
      placedBoxes.push(badgeBox);
      placedArmyBox = placedArmyBox
        ? {
            y1: Math.min(placedArmyBox.y1, badgeBox.y1),
            y2: Math.max(placedArmyBox.y2, badgeBox.y2),
          }
        : { y1: badgeBox.y1, y2: badgeBox.y2 };

      const bx = -badgeW / 2;
      const by = localPlateY - badgeH / 2;

      ctx.save();
      ctx.translate(sx, baseBadgeY);
      ctx.scale(unitScale, unitScale);

      // Subtle animated gold pulse glow when troops were recruited or garrison grew!
      if (plate.isLocalGarrison && plate.isPlayer && pulseRatio > 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.32 * pulseRatio).toFixed(2)})`;
        ctx.lineWidth = 4.6 + (1 - pulseRatio) * 1.4;
        ctx.beginPath();
        ctx.roundRect(bx - 1.5, by - 1.5, badgeW + 3, badgeH + 3, 5);
        ctx.stroke();
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.88 * pulseRatio).toFixed(2)})`;
        ctx.lineWidth = 2.0 + (1 - pulseRatio) * 1.1;
        ctx.stroke();
        ctx.restore();
      }

      // Subtle stacked drop shadow so upper AoH3 army plates visually sit cleanly above the lower plate
      if (stackIdx > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 12, 0.45)';
        ctx.beginPath();
        ctx.roundRect(bx + 1, by + 2, badgeW, badgeH, 3.5);
        ctx.fill();
        ctx.restore();
      }

      const supplyBar = computeArmySupplyBarStatus(
        plate.unsuppliedDays,
        getTerritorySupplyGraceDays(t)
      );
      drawArmyCounter(ctx, {
        x: bx, y: by, width: badgeW, height: badgeH,
        nationId: plate.ownerId, flagCode, nationColor: flagBaseColor, text: troopStr,
        highlighted: isStackHighlighted || (plate.isLocalGarrison && plate.isPlayer && pulseRatio > 0) || (isSelected && !selectedArmyStackId && stackIdx === 0),
        statusFraction: !isRebelPlate && canSeeTroopCount && plate.troops > 0 ? supplyBar.fraction : undefined,
        statusColor: supplyBar.color,
      });

      if (showMultiStackPill) {
        const pillH = Math.max(13, badgeH - 2);
        const pillX = bx + badgeW + 2.5;
        const pillY = localPlateY - pillH / 2;
        ctx.save();
        ctx.fillStyle = 'rgba(120, 53, 15, 0.96)';
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, multiPillW, pillH, 4);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#FEF3C7';
        ctx.fillText(multiStackLabel, pillX + multiPillW / 2, localPlateY + 0.2);
        ctx.restore();
      }

      if (
        stackIdx === platesToDraw.length - 1 &&
        (mapMode === 'TERRAIN' || (isSelected && !isHoi4HybridMapActive())) &&
        zoomK >= 2.2
      ) {
        const tMeta = TERRAIN_INFO[t.terrain || 'OVA'] || TERRAIN_INFO.OVA;
        const wallHp = t.castleWallHp ?? 100;
        const subTag = `${tMeta.name}${wallHp < 100 ? ` %${wallHp}` : ''}`;
        ctx.font = '600 8px Inter, sans-serif';
        ctx.fillStyle = '#CBD5E1';
        ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
        ctx.lineWidth = 2.2;
        ctx.strokeText(subTag, 0, localPlateY + badgeH / 2 + 11);
        ctx.fillText(subTag, 0, localPlateY + badgeH / 2 + 11);
      }

      ctx.restore();
    }
  });

  return placedArmyBox;
}

export function drawProvinceProductionBadges(params: {
  ctx: CanvasRenderingContext2D;
  territory: Territory;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode: GameModeId;
  sx: number;
  sy: number;
  zoomK: number;
  timelapseMode: boolean;
  isPlayerTerritory: boolean;
  showConstructionBadgesOnMap: boolean;
  showRecruitmentBadgesOnMap: boolean;
  labelThresholds: MapLabelThresholds;
  armyThresholds: ArmyVisibilityZoomThresholds;
  placedNameBox: { y1: number; y2: number } | null;
  placedArmyBox: { y1: number; y2: number } | null;
  placedBoxes: PlacedBox[];
  onAssetReady?: () => void;
}): void {
  const {
    ctx,
    territory: t,
    nations,
    playerNationId,
    gameMode,
    sx,
    sy,
    zoomK,
    timelapseMode,
    isPlayerTerritory,
    showConstructionBadgesOnMap,
    showRecruitmentBadgesOnMap,
    placedNameBox,
    placedArmyBox,
    placedBoxes,
    onAssetReady,
  } = params;

  const canShowBuildNow = shouldRenderConstructionBadgeOnMap(
    zoomK,
    showConstructionBadgesOnMap
  );
  const canShowRecruitNow = shouldRenderRecruitmentBadgeOnMap(
    zoomK,
    showRecruitmentBadgesOnMap
  );
  const activeBuild =
    isPlayerTerritory && canShowBuildNow ? t.constructionQueue?.[0] : undefined;
  const activeRecruit =
    isPlayerTerritory && canShowRecruitNow
      ? t.recruitmentQueue?.[0]
      : undefined;

  if (timelapseMode || !isPlayerTerritory || (!activeBuild && !activeRecruit)) {
    return;
  }

  const queueItems: Array<{
    kind: 'BUILD' | 'RECRUIT';
    progressRatio: number;
    imageUrl: string;
  }> = [];

  if (activeBuild) {
    queueItems.push({
      kind: 'BUILD',
      progressRatio: Math.max(
        0.05,
        Math.min(1, activeBuild.progressDays / Math.max(1, activeBuild.totalDays))
      ),
      imageUrl: resolveBuildingProductionImageUrl(
        activeBuild.building,
        activeBuild.specialtyName
      ),
    });
  }
  if (activeRecruit) {
    const playerTier = nations[playerNationId]?.modernizedArmyTier ?? 0;
    queueItems.push({
      kind: 'RECRUIT',
      progressRatio: Math.max(
        0.05,
        Math.min(
          1,
          activeRecruit.progressDays / Math.max(1, activeRecruit.totalDays)
        )
      ),
      imageUrl: resolveRecruitProductionImageUrl(
        activeRecruit,
        gameMode,
        playerTier
      ),
    });
  }

  const layout = computeProductionBadgeLayout({
    sx,
    sy,
    count: queueItems.length,
    zoomK,
    nameBox: placedNameBox,
    armyBox: placedArmyBox,
  });

  placedBoxes.push(layout.bounds);

  queueItems.forEach((qi, qIdx) => {
    const qx = layout.startX + qIdx * (layout.size + layout.itemGap);
    drawOnMapProductionBadge({
      ctx,
      x: qx,
      y: layout.y,
      size: layout.size,
      barH: layout.barH,
      barGap: layout.barGap,
      kind: qi.kind,
      progressRatio: qi.progressRatio,
      imageUrl: qi.imageUrl,
      onAssetReady,
    });
  });
}
