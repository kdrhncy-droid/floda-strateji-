import type { GeoProjection } from 'd3-geo';
import type {
  ActiveWar,
  DiplomaticRelation,
  MapMode,
  Nation,
  Territory,
} from '../types/game';
import { evaluateActiveStraits } from '../engine/straitsAndTradeEngine';
import { getActiveStraitPolicy } from '../engine/straitPolicyEngine';
import {
  computeNavalStraitTransitFee,
  resolveNationStraitAccess,
} from '../engine/straitTransitToll';

/**
 * Renders strategic strait status & estimated naval toll badges in `ECONOMIC` (Ticaret & Ekonomi) map mode.
 * Closed straits render without lock symbols or "KAPALI" map overlays to keep coastlines clean.
 */
export function renderClosedStraitMarkers(params: {
  ctx: CanvasRenderingContext2D;
  projection: GeoProjection;
  transform: { k: number; x: number; y: number };
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars: ActiveWar[];
  relations?: Record<string, DiplomaticRelation>;
  playerNationId?: string;
  mapMode?: MapMode;
}): void {
  const {
    ctx,
    projection,
    transform,
    territories,
    nations,
    wars,
    relations = {},
    playerNationId,
    mapMode = 'POLITICAL',
  } = params;

  if (mapMode !== 'ECONOMIC') return;

  const activeStraits = evaluateActiveStraits(territories, wars);

  for (const st of activeStraits) {
    const { policy, controllerId } = getActiveStraitPolicy(st, nations);
    const isOwnStrait = Boolean(playerNationId && controllerId === playerNationId);

    const playerAccess =
      playerNationId && controllerId && controllerId !== playerNationId
        ? resolveNationStraitAccess({
            straitId: st.def.id,
            moverNationId: playerNationId,
            controllerId,
            nations,
            relations,
            wars,
          })
        : null;

    // Never draw lock icons or "KAPALI" overlays on closed straits
    if (policy === 'CLOSED' && !(playerAccess && playerAccess.allowed)) {
      continue;
    }

    const pt = projection(st.def.anchorCoord);
    if (!pt) continue;
    const [x, y] = pt;

    let fillColor = 'rgba(20, 16, 12, 0.92)';
    let strokeColor = '#E0B86E';
    let labelColor = '#F3DFAC';
    let tag = 'AÇIK';

    if (isOwnStrait) {
      const ownRules = nations[playerNationId!]?.straitNationAccess?.[st.def.id] || {};
      const denyCount = Object.values(ownRules).filter((r) => r === 'DENY').length;
      if (policy === 'HIGH_TOLL') {
        fillColor = 'rgba(120, 53, 15, 0.92)';
        strokeColor = '#FBBF24';
        labelColor = '#FDE68A';
        tag = denyCount > 0 ? `+%45 · ${denyCount}Y` : 'GÜMRÜK +%45';
      } else {
        fillColor = 'rgba(20, 83, 45, 0.9)';
        strokeColor = '#86EFAC';
        labelColor = '#BBF7D0';
        tag = denyCount > 0 ? `AÇIK · ${denyCount}Y` : 'SENİN BOĞAZIN';
      }
    } else if (playerAccess) {
      if (!playerAccess.allowed) {
        fillColor = 'rgba(136, 19, 55, 0.94)';
        strokeColor = '#F2D699';
        labelColor = '#FDA4AF';
        tag = playerAccess.reasonCode === 'EMBARGO' ? 'AMBARGO' : 'YASAKLI';
      } else {
        const est = computeNavalStraitTransitFee({
          baseDailyToll: st.def.baseDailyToll,
          shipCount: 5,
          controllerPolicy: playerAccess.policy,
          isAllied: playerAccess.isAllied,
          isVassalPair: playerAccess.isVassalPair,
          hasTradeAgreement: playerAccess.hasTradeAgreement,
        });
        fillColor =
          playerAccess.explicitRule === 'ALLOW'
            ? 'rgba(6, 78, 59, 0.92)'
            : playerAccess.policy === 'HIGH_TOLL'
            ? 'rgba(120, 53, 15, 0.9)'
            : 'rgba(22, 34, 46, 0.92)';
        strokeColor =
          playerAccess.explicitRule === 'ALLOW' ? '#6EE7B7' : '#E0B86E';
        labelColor =
          playerAccess.explicitRule === 'ALLOW' ? '#A7F3D0' : '#F3DFAC';
        const feeText = est.tollGold === 0 ? 'ÜCRETSİZ' : `~${est.tollGold}A`;
        tag =
          playerAccess.explicitRule === 'ALLOW' ? `İZİNLİ · ${feeText}` : feeText;
      }
    }

    const badgeScale = 1 / Math.max(0.6, transform.k);
    const radius = 3.8 * badgeScale;
    const fontSize = Math.min(7.8, 6.4 * badgeScale);

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.lineWidth = 1.05 * badgeScale;
    ctx.strokeStyle = strokeColor;
    ctx.stroke();

    // Crisp compass diamond glyph
    ctx.beginPath();
    ctx.moveTo(x, y - 1.8 * badgeScale);
    ctx.lineTo(x + 1.55 * badgeScale, y);
    ctx.lineTo(x, y + 1.8 * badgeScale);
    ctx.lineTo(x - 1.55 * badgeScale, y);
    ctx.closePath();
    ctx.fillStyle = '#FFF7ED';
    ctx.fill();

    ctx.font = `700 ${fontSize.toFixed(2)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 1.8 * badgeScale;
    ctx.strokeStyle = 'rgba(14, 10, 8, 0.94)';
    ctx.strokeText(tag, x, y + 4.7 * badgeScale);
    ctx.fillStyle = labelColor;
    ctx.fillText(tag, x, y + 4.7 * badgeScale);

    ctx.restore();
  }
}
