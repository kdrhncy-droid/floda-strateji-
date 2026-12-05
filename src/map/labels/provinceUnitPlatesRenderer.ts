import { drawArmyCounter } from './armyCounterRenderer';
import { computeArmySupplyBarStatus } from './armySupplyStatus';
import { RESOURCE_INFO } from '../../data/world2026Data';
import {
  DiplomaticRelation,
  GameModeId,
  MapMode,
  Nation,
  Territory,
} from '../../types/game';
import { calculateProvinceDevelopment } from '../../engine/simulationEngine';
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
  formatProvinceMapLabel,
  formatTroopBadgeNumber,
  isNationPlayerOrAlly,
  measureCachedTextWidth,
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
  placedBoxes: PlacedBox[];
}): DrawProvinceNameLabelResult {
  const {
    ctx,
    territory: t,
    sx,
    sy,
    zoomK,
    isSelected,
    isPlayerTerritory,
    isEnemy,
    isCapital,
    isDistrictTier,
    isMobileViewport,
    mapLabelScaleMultiplier,
    placedBoxes,
  } = params;

  const { lines } = formatProvinceMapLabel(
    t.name,
    isCapital,
    isSelected,
    zoomK,
    isMobileViewport
  );

  const mobileScale = (isMobileViewport ? 0.87 : 1.0) * mapLabelScaleMultiplier;
  const baseFontSize = isSelected
    ? 10.2
    : isCapital
    ? Math.min(10.4, Math.max(7.8, 7.4 + Math.min(12, zoomK) * 0.22))
    : isDistrictTier
    ? Math.min(8.2, Math.max(6.4, 6.0 + Math.min(12, zoomK) * 0.17))
    : Math.min(9.2, Math.max(7.1, 6.7 + Math.min(12, zoomK) * 0.19));
  const fontSize = baseFontSize * mobileScale;
  const labelWeight: '500' | '600' | '700' =
    isCapital || isSelected ? '700' : isDistrictTier ? '500' : '600';
  const labelFont = `${labelWeight} ${fontSize.toFixed(1)}px "Plus Jakarta Sans", system-ui, sans-serif`;

  const lineHeight = fontSize + 1.8;
  const widestLine = lines.reduce((maxW, ln) => {
    const mW = measureCachedTextWidth(ctx, labelFont, ln);
    return Math.max(maxW, mW, ln.length * (fontSize * 0.52));
  }, 0);
  const estW = widestLine + 8;
  const estH = lines.length * lineHeight + 3;
  const baseCenterY = lines.length > 1 ? sy - 14 : sy - 10;

  // Try primary position + gentle vertical/horizontal nudges so dense city clusters never overlap
  const candidateOffsets: [number, number][] = isSelected
    ? [[0, 0]]
    : [
        [0, 0],
        [0, -11],
        [0, 14],
        [-14, -6],
        [14, -6],
      ];

  let chosenX = sx;
  let chosenY = baseCenterY;
  let chosenBox: PlacedBox | null = null;

  for (const [ox, oy] of candidateOffsets) {
    const cx = sx + ox;
    const cy = baseCenterY + oy;
    const box: PlacedBox = {
      x1: cx - estW / 2,
      y1: cy - estH / 2,
      x2: cx + estW / 2,
      y2: cy + estH / 2,
    };
    if (isSelected || !boxesCollide(box, placedBoxes)) {
      chosenX = cx;
      chosenY = cy;
      chosenBox = box;
      break;
    }
  }

  if (!chosenBox) {
    return { namePlaced: false, placedNameBox: null };
  }

  placedBoxes.push(chosenBox);

  ctx.font = labelFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = isSelected ? 2.7 : isDistrictTier ? 1.9 : 2.25;
  ctx.strokeStyle = 'rgba(2, 6, 20, 0.94)';
  ctx.fillStyle = isSelected
    ? '#FDE68A'
    : isPlayerTerritory
    ? '#E2FBE8'
    : isEnemy
    ? '#FECDD3'
    : isCapital
    ? '#FEF3C7'
    : isDistrictTier
    ? '#CBD5E1'
    : '#F1F5F9';

  const startY = chosenY - ((lines.length - 1) * lineHeight) / 2;
  for (let idx = 0; idx < lines.length; idx++) {
    const ly = startY + idx * lineHeight;
    ctx.strokeText(lines[idx], chosenX, ly);
    ctx.fillText(lines[idx], chosenX, ly);
  }

  return {
    namePlaced: true,
    placedNameBox: { y1: chosenBox.y1, y2: chosenBox.y2 },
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
    placedBoxes,
  } = params;
  const siege = t.siege;
  if (!siege) return;

  const siegeAttacker = nations[siege.attackerId];
  const isPlayerBesieging = siege.attackerId === playerNationId;
  const unitScale = computeMapUnitScale(zoomK);
  const plateW = 68;
  const plateH = 18;
  const totalH = plateH;
  const siegeBadgeY = namePlaced
    ? sy + Math.max(10, (totalH * 0.5 + 2) * unitScale)
    : sy;
  const sBox: PlacedBox = {
    x1: sx - (plateW * unitScale) / 2 - 2 * unitScale,
    y1: siegeBadgeY - (totalH * unitScale) / 2 - 2 * unitScale,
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
    placedBoxes,
  } = params;

  const resMeta = RESOURCE_INFO[t.resource] || RESOURCE_INFO.TAHIL;
  const dev = calculateProvinceDevelopment(t, owner);
  const resY = namePlaced ? sy + 8 : sy;
  const showDetailText = isSelected || zoomK >= 2.25;
  const pillText =
    mapMode === 'RESOURCES'
      ? showDetailText
        ? `${resMeta.shortName} ${dev.effectiveResourceValue}A`
        : `${resMeta.shortName.slice(0, 3).toUpperCase()} ${dev.effectiveResourceValue}A`
      : showDetailText
      ? `${dev.developmentScore}P · ${resMeta.shortName} ${dev.effectiveResourceValue}A`
      : `${dev.developmentScore}P`;

  const fontPx = isSelected ? 10 : zoomK >= 1.8 ? 9.2 : 8.4;
  const pillFont = `700 ${fontPx}px "JetBrains Mono", "Plus Jakarta Sans", sans-serif`;
  const textW = measureCachedTextWidth(ctx, pillFont, pillText);
  const dotReserve = 9;
  const pillW = Math.max(38, textW + 10 + dotReserve);
  const pillH = isSelected ? 17 : 15;
  const rBox: PlacedBox = {
    x1: sx - pillW / 2 - 1,
    y1: resY - pillH / 2 - 1,
    x2: sx + pillW / 2 + 1,
    y2: resY + pillH / 2 + 1,
  };

  if (!isSelected && boxesCollide(rBox, placedBoxes)) {
    return;
  }

  placedBoxes.push(rBox);
  const rx = sx - pillW / 2;
  const ry = resY - pillH / 2;

  ctx.save();
  ctx.font = pillFont;
  ctx.fillStyle = 'rgba(7, 12, 24, 0.92)';
  ctx.strokeStyle =
    mapMode === 'RESOURCES'
      ? resMeta.color
      : dev.developmentScore >= 68
      ? '#34D399'
      : '#F59E0B';
  ctx.lineWidth = isSelected ? 1.6 : 1.15;
  ctx.beginPath();
  ctx.roundRect(rx, ry, pillW, pillH, 5);
  ctx.fill();
  ctx.stroke();

  // Crisp colored resource indicator dot
  ctx.fillStyle = resMeta.color;
  ctx.beginPath();
  ctx.arc(rx + 6.5, resY, 2.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isSelected ? '#FEF08A' : '#F8FAFC';
  ctx.fillText(pillText, sx + 4, resY + 0.5);
  ctx.restore();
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
      (hasIntel ||
        st.ownerId === playerNationId ||
        isAlliedNation(st.ownerId))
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
  const canShowLocalGarrison = isRebelProvince
    ? isPlayerTerritory ||
      (hasIntel &&
        (isSelected || zoomK >= armyThresholds.enemyBorderArmyMinZoom))
    : isPlayerTerritory ||
      isAlliedOrVassal ||
      (hasIntel &&
        (isSelected ||
          (isEnemy && zoomK >= armyThresholds.enemyBorderArmyMinZoom) ||
          zoomK >= armyThresholds.foreignArmyMinZoom));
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
        ctx.strokeStyle = `rgba(251, 191, 36, ${(0.85 * pulseRatio).toFixed(2)})`;
        ctx.lineWidth = 2.4 + (1 - pulseRatio) * 1.4;
        ctx.shadowColor = 'rgba(251, 191, 36, 0.75)';
        ctx.shadowBlur = 10 * pulseRatio;
        ctx.beginPath();
        ctx.roundRect(bx - 1.5, by - 1.5, badgeW + 3, badgeH + 3, 5);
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
        (mapMode === 'TERRAIN' || isSelected) &&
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
