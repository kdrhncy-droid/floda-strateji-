import { armyPlateTone } from './armyPlateStyle';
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
import {
  computeSupplyMoraleAndCombatPenalty,
  getTerritorySupplyGraceDays,
} from '../../engine/supplyLineEngine';
import { drawCachedNationFlagOnCanvas } from '../flagSpriteCache';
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
  const siegePct = Math.max(0, Math.min(100, Math.round(siege.progress)));
  const unitScale = computeMapUnitScale(zoomK);
  const plateW = 68;
  const plateH = 18;
  const barH = 4;
  const barGap = 2.5;
  const totalH = plateH + barGap + barH;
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

  // Besieging army plate (attacker flag + troop count, matching normal map army badges)
  ctx.fillStyle = 'rgba(13, 18, 28, 0.94)';
  ctx.strokeStyle = isPlayerBesieging
    ? 'rgba(245, 158, 11, 0.9)'
    : 'rgba(244, 63, 94, 0.85)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(bx, by, plateW, plateH, 4);
  ctx.fill();
  ctx.stroke();

  drawCachedNationFlagOnCanvas(
    ctx,
    bx + 2,
    by + 2,
    18,
    plateH - 4,
    siege.attackerId,
    (siegeAttacker?.flagCode || 'ORD').slice(0, 3),
    siegeAttacker?.color || '#DC2626'
  );

  const troopText = formatTroopsShort(siege.attackerTroops, 1);
  ctx.font = '800 9.5px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(troopText, bx + 22 + (plateW - 24) / 2, by + plateH / 2 + 0.5);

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

  // Simple slim siege progress bar directly underneath the besieging army plate
  const barX = bx;
  const barY = by + plateH + barGap;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.7)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(barX, barY, plateW, barH, 2);
  ctx.fill();
  ctx.stroke();

  const fillW = Math.max(siegePct > 0 ? 3 : 0, (plateW * siegePct) / 100);
  if (fillW > 0) {
    const grad = ctx.createLinearGradient(barX, 0, barX + plateW, 0);
    if (isPlayerBesieging) {
      grad.addColorStop(0, '#D97706');
      grad.addColorStop(1, '#FACC15');
    } else {
      grad.addColorStop(0, '#BE123C');
      grad.addColorStop(1, '#FB7185');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(barX, barY, fillW, barH, 2);
    ctx.fill();
  }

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
  if (!(garrison > 0 || isSelected || hasStationedArmies)) {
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
    (garrison > 0 || (isSelected && !hasStationedArmies))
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
      : (plateOwner?.flagCode || '??').slice(0, 3);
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

      ctx.fillStyle = isRebelPlate
        ? 'rgba(46, 16, 22, 0.96)'
        : plate.isPlayer
        ? 'rgba(15, 34, 28, 0.96)'
        : plate.isEnemyPlate
        ? 'rgba(80, 18, 24, 0.95)'
        : plate.isAlliedPlate
        ? 'rgba(14, 46, 72, 0.96)'
        : 'rgba(18, 22, 30, 0.94)';

      const relationTone = armyPlateTone(isRebelPlate ? 'rebel' : plate.isPlayer ? 'player' : plate.isEnemyPlate ? 'enemy' : plate.isAlliedPlate ? 'ally' : 'neutral');
      ctx.fillStyle = relationTone.background;

      ctx.strokeStyle =
        isStackHighlighted
          ? '#FBBF24'
          : plate.isLocalGarrison && plate.isPlayer && pulseRatio > 0
          ? '#FBBF24'
          : isSelected && !selectedArmyStackId && stackIdx === 0
          ? '#F8FAFC'
          : isRebelPlate
          ? '#FB7185'
          : plate.isPlayer
          ? 'rgba(110, 231, 183, 0.65)'
          : plate.isEnemyPlate
          ? '#F87185'
          : plate.isAlliedPlate
          ? '#38BDF8'
          : 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth =
        isStackHighlighted
          ? 1.7
          : isSelected && !selectedArmyStackId && stackIdx === 0
          ? 1.45
          : 1.05;

      ctx.beginPath();
      ctx.roundRect(bx, by, badgeW, badgeH, 3.5);
      ctx.fill();
      ctx.stroke();

      // Relationship stripe remains visible alongside the flag and number.
      ctx.fillStyle = relationTone.accent;
      ctx.fillRect(bx + flagBoxW + 1, by + 2, 2, badgeH - 4);

      drawCachedNationFlagOnCanvas(
        ctx,
        bx + 1.5,
        by + 1.5,
        flagBoxW - 2,
        badgeH - 3,
        plate.ownerId,
        flagCode,
        flagBaseColor
      );

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx + flagBoxW, by + 1.5);
      ctx.lineTo(bx + flagBoxW, by + badgeH - 1.5);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillStyle =
        !canSeeTroopCount
          ? '#94A3B8'
          : isRebelPlate || plate.isEnemyPlate
          ? '#FFE4E6'
          : plate.isPlayer && pulseRatio > 0
          ? '#FDE68A'
          : '#F8FAFC';
      ctx.fillText(
        troopStr,
        bx + flagBoxW + numBoxW / 2,
        localPlateY - (canSeeTroopCount ? 1.0 : 0)
      );

      if ((hasIntel || plate.isPlayer || isRebelPlate) && plate.troops > 0) {
        const barX = bx + flagBoxW + 2;
        const barY = by + badgeH - 3.0;
        const fullBarW = Math.max(4, numBoxW - 6);

        // Vertical morale/supply status bar on the right inner edge of the army plate
        const supplyProf =
          plate.unsuppliedDays > 0
            ? computeSupplyMoraleAndCombatPenalty(
                plate.unsuppliedDays,
                getTerritorySupplyGraceDays(t)
              )
            : null;
        const moraleFrac = supplyProf
          ? Math.max(0.18, Math.min(1, supplyProf.moraleCap / 100))
          : 1;
        const vBarX = bx + badgeW - 3.1;
        const vBarTop = by + 2;
        const vBarFullH = Math.max(4, badgeH - 4);
        const vBarFillH = Math.max(2, vBarFullH * moraleFrac);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(vBarX, vBarTop, 1.8, vBarFullH);
        ctx.fillStyle = !supplyProf
          ? '#10B981'
          : supplyProf.status === 'STARVING'
          ? '#EF4444'
          : '#F59E0B';
        ctx.fillRect(
          vBarX,
          vBarTop + (vBarFullH - vBarFillH),
          1.8,
          vBarFillH
        );

        if (plate.unsuppliedDays > 0 && supplyProf) {
          // Out-of-Supply Morale Bar + Corner `!` Alert Dot
          const isStarving = supplyProf.status === 'STARVING';
          const moraleW = Math.max(
            2,
            fullBarW * (supplyProf.moraleCap / 100)
          );
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(barX, barY, fullBarW, 2.0);
          ctx.fillStyle = isStarving ? '#EF4444' : '#F59E0B';
          ctx.fillRect(barX, barY, moraleW, 2.0);

          // Crisp corner supply-cut alert dot (`!`)
          const dotX = bx + badgeW - 2;
          const dotY = by + 1.5;
          ctx.beginPath();
          ctx.arc(dotX, dotY, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = isStarving ? '#DC2626' : '#D97706';
          ctx.fill();
          ctx.lineWidth = 0.9;
          ctx.strokeStyle = '#FEF2F2';
          ctx.stroke();
          ctx.font = '800 6.5px Inter, sans-serif';
          ctx.fillStyle = '#FFFBEB';
          ctx.fillText('!', dotX, dotY + 0.4);
        } else if (plate.units) {
          const totalU = Math.max(
            1,
            (plate.units.infantry || 0) +
              (plate.units.armor || 0) +
              (plate.units.airDrone || 0)
          );
          const infW = ((plate.units.infantry || 0) / totalU) * fullBarW;
          const armW = ((plate.units.armor || 0) / totalU) * fullBarW;
          const airW = Math.max(0, fullBarW - infW - armW);

          ctx.fillStyle = '#34D399';
          ctx.fillRect(barX, barY, infW, 1.8);
          ctx.fillStyle = '#FBBF24';
          ctx.fillRect(barX + infW, barY, armW, 1.8);
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(barX + infW + armW, barY, airW, 1.8);
        }
      }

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
