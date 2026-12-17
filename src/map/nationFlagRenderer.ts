import React, { useEffect, useRef } from 'react';
import { normalizeFlagCode } from '../utils/formatters';
import { drawOttomanEraFlag } from './ottomanEraFlagRenderer';
import { drawCustomFlag } from './customFlagRenderer';

function drawRegularStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  points: number,
  outerR: number,
  innerR: number,
  color: string,
  rotationOffset = -Math.PI / 2
) {
  ctx.save();
  ctx.beginPath();
  const totalSteps = points * 2;
  for (let i = 0; i < totalSteps; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points + rotationOffset;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string
) {
  drawRegularStar(ctx, cx, cy, 5, outerR, innerR, color, -Math.PI / 2);
}

function drawEightPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  color: string
) {
  // Authentic Ottoman 8-pointed star (Sekiz Köşeli Yıldız / Rub el Hizb silhouette)
  drawRegularStar(ctx, cx, cy, 8, outerR, outerR * 0.44, color, -Math.PI / 8);
}

function drawStarOfDavid(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.85, r * 0.19);
  ctx.lineJoin = 'miter';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3 + (dir === 1 ? -Math.PI / 2 : Math.PI / 2);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrescentAndStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fgColor: string,
  bgColor: string,
  starPoints: 5 | 8 = 5
) {
  ctx.save();
  // Outer lunar disc
  ctx.beginPath();
  ctx.arc(cx - r * 0.16, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fgColor;
  ctx.fill();

  // Inner cutout shifted right to form a crisp crescent horn
  ctx.beginPath();
  ctx.arc(cx + r * 0.14, cy, r * 0.79, 0, Math.PI * 2);
  ctx.fillStyle = bgColor;
  ctx.fill();

  // Paired star inside crescent opening
  if (starPoints === 8) {
    drawEightPointStar(ctx, cx + r * 0.66, cy, r * 0.44, fgColor);
  } else {
    drawFivePointStar(ctx, cx + r * 0.64, cy, r * 0.42, r * 0.17, fgColor);
  }
  ctx.restore();
}

function drawHorizontalTricolor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c1: string,
  c2: string,
  c3: string
) {
  ctx.fillStyle = c1;
  ctx.fillRect(x, y, w, h / 3);
  ctx.fillStyle = c2;
  ctx.fillRect(x, y + h / 3, w, h / 3);
  ctx.fillStyle = c3;
  ctx.fillRect(x, y + (2 * h) / 3, w, h / 3);
}

function drawVerticalTricolor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c1: string,
  c2: string,
  c3: string
) {
  ctx.fillStyle = c1;
  ctx.fillRect(x, y, w / 3, h);
  ctx.fillStyle = c2;
  ctx.fillRect(x + w / 3, y, w / 3, h);
  ctx.fillStyle = c3;
  ctx.fillRect(x + (2 * w) / 3, y, w / 3, h);
}

function drawUnionJackCanton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const minDim = Math.min(w, h);
  ctx.fillStyle = '#012169';
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1.2, minDim * 0.16);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y + h);
  ctx.moveTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.stroke();

  ctx.strokeStyle = '#C8102E';
  ctx.lineWidth = Math.max(0.7, minDim * 0.08);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y + h);
  ctx.moveTo(x + w, y);
  ctx.lineTo(x, y + h);
  ctx.stroke();

  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(cx - w * 0.14, y, w * 0.28, h);
  ctx.fillRect(x, cy - h * 0.18, w, h * 0.36);
  ctx.fillStyle = '#C8102E';
  ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
  ctx.fillRect(x, cy - h * 0.1, w, h * 0.2);
}

function drawFormableCivilizationFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  code: string
): boolean {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const minDim = Math.min(w, h);

  if (code === 'OS3') {
    // Formed Ottoman Empire: red field, green roundel, three gold crescents.
    // Dimensions are relative to flag height so the roundel stays circular.
    ctx.fillStyle = '#A5000D';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#008000';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.415, 0, Math.PI * 2);
    ctx.fill();
    for (const [dx, dy] of [[-0.105, -0.175], [-0.105, 0.175], [0.18, 0]]) {
      const moonX = cx + minDim * dx;
      const moonY = cy + minDim * dy;
      ctx.fillStyle = '#FFD800';
      ctx.beginPath();
      ctx.arc(moonX, moonY, minDim * 0.145, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#008000';
      ctx.beginPath();
      ctx.arc(moonX + minDim * 0.045, moonY, minDim * 0.125, 0, Math.PI * 2);
      ctx.fill();
    }
    return true;
  }
  if (code === 'ROM') {
    // Roman Empire: Imperial Crimson with Golden Laurel Wreath & SPQR bar
    ctx.fillStyle = '#8B0000';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.2, minDim * 0.08);
    ctx.strokeRect(x + w * 0.07, y + h * 0.1, w * 0.86, h * 0.8);
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.27, 0.25 * Math.PI, 2.75 * Math.PI);
    ctx.stroke();
    drawEightPointStar(ctx, cx, cy, minDim * 0.16, '#FDE047');
    return true;
  }
  if (code === 'BYZ') {
    // Byzantine Empire: Imperial Purple-Crimson with Golden Palaiologos Cross & 4 Betas
    ctx.fillStyle = '#7C1D3A';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.12, w, h * 0.24);
    const qx = [x + w * 0.22, x + w * 0.78];
    const qy = [y + h * 0.22, y + h * 0.78];
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.0, minDim * 0.075);
    for (const px of qx) {
      for (const py of qy) {
        ctx.beginPath();
        ctx.arc(px, py, minDim * 0.1, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    return true;
  }
  if (code === 'SLJ') {
    // Great Seljuk Empire: Turquoise field with golden double-headed eagle emblem
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#0369A1';
    ctx.fillRect(x, y, w, h * 0.14);
    ctx.fillRect(x, y + h * 0.86, w, h * 0.14);
    // Stylized double-headed Seljuk eagle silhouette
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(cx, cy - minDim * 0.28);
    ctx.lineTo(cx + w * 0.28, cy - minDim * 0.08);
    ctx.lineTo(cx + w * 0.16, cy + minDim * 0.26);
    ctx.lineTo(cx, cy + minDim * 0.12);
    ctx.lineTo(cx - w * 0.16, cy + minDim * 0.26);
    ctx.lineTo(cx - w * 0.28, cy - minDim * 0.08);
    ctx.closePath();
    ctx.fill();
    drawEightPointStar(ctx, cx, cy - minDim * 0.02, minDim * 0.13, '#0284C7');
    return true;
  }
  if (code === 'TIM') {
    // Timurid Empire: Obsidian black banner with three golden Tamga rings
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = Math.max(1.2, minDim * 0.09);
    const r = minDim * 0.13;
    const pts: [number, number][] = [
      [cx + w * 0.12, cy],
      [cx - w * 0.1, cy - h * 0.18],
      [cx - w * 0.1, cy + h * 0.18],
    ];
    for (const [px, py] of pts) {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    return true;
  }
  if (code === 'PER') {
    // Persian Empire (Achaemenid / Safavid / Sassanid): Imperial Teal-Green & Gold Sun-Lion emblem
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(x, y, w, h * 0.14);
    ctx.fillRect(x, y + h * 0.86, w, h * 0.14);
    drawEightPointStar(ctx, cx, cy, minDim * 0.29, '#FDE047');
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.13, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }
  if (code === 'MAM') {
    // Mamluk Sultanate: Golden-Ochre banner with white crescent & sword emblem
    ctx.fillStyle = '#D97706';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#92400E';
    ctx.fillRect(x, y, w * 0.14, h);
    drawCrescentAndStar(ctx, cx + w * 0.04, cy, minDim * 0.28, '#FFFBEB', '#D97706', 8);
    return true;
  }
  if (code === 'ABB') {
    // Abbasid Caliphate: Classic black banner with golden geometric border & star
    ctx.fillStyle = '#111827';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1, minDim * 0.07);
    ctx.strokeRect(x + w * 0.08, y + h * 0.12, w * 0.84, h * 0.76);
    drawEightPointStar(ctx, cx, cy, minDim * 0.24, '#FACC15');
    return true;
  }
  if (code === 'UMA') {
    // Umayyad Caliphate: Classic white banner with emerald hoist & golden crescent
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#15803D';
    ctx.fillRect(x, y, w * 0.18, h);
    drawCrescentAndStar(ctx, cx + w * 0.06, cy, minDim * 0.26, '#15803D', '#F8FAFC', 8);
    return true;
  }
  if (code === 'AND') {
    // Al-Andalus (Cordoba): Deep Andalusian emerald with white-and-gold Rub el Hizb star
    ctx.fillStyle = '#15803D';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h * 0.36, w, h * 0.28);
    drawEightPointStar(ctx, cx, cy, minDim * 0.28, '#D97706');
    drawEightPointStar(ctx, cx, cy, minDim * 0.15, '#15803D');
    return true;
  }
  if (code === 'HRE') {
    // Holy Roman Empire: Imperial Gold with Black Imperial Double Eagle
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(cx, cy - minDim * 0.3);
    ctx.lineTo(cx + w * 0.28, cy - minDim * 0.1);
    ctx.lineTo(cx + w * 0.18, cy + minDim * 0.28);
    ctx.lineTo(cx, cy + minDim * 0.14);
    ctx.lineTo(cx - w * 0.18, cy + minDim * 0.28);
    ctx.lineTo(cx - w * 0.28, cy - minDim * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.09, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }
  if (code === 'KSR') {
    // German Empire (Kaiserreich): Black-White-Red tricolor with Iron Cross
    drawHorizontalTricolor(ctx, x, y, w, h, '#111827', '#F8FAFC', '#DC2626');
    const cr = minDim * 0.17;
    ctx.fillStyle = '#111827';
    ctx.fillRect(cx - cr * 0.38, cy - cr, cr * 0.76, cr * 2);
    ctx.fillRect(cx - cr, cy - cr * 0.38, cr * 2, cr * 0.76);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(cx - cr * 0.18, cy - cr * 0.75, cr * 0.36, cr * 1.5);
    ctx.fillRect(cx - cr * 0.75, cy - cr * 0.18, cr * 1.5, cr * 0.36);
    return true;
  }
  if (code === 'AUH') {
    // Austria-Hungary: Red-White top, Red-Green split bottom with dual crowned shields
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x, y, w, h * 0.34);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h * 0.34, w, h * 0.32);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x, y + h * 0.66, w / 2, h * 0.34);
    ctx.fillStyle = '#15803D';
    ctx.fillRect(x + w / 2, y + h * 0.66, w / 2, h * 0.34);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x + w * 0.24, cy - h * 0.14, w * 0.14, h * 0.28);
    ctx.fillRect(x + w * 0.62, cy - h * 0.14, w * 0.14, h * 0.28);
    return true;
  }
  if (code === 'BRI') {
    // British Empire: Imperial Union Jack with subtle golden imperial crown center
    drawUnionJackCanton(ctx, x, y, w, h);
    drawFivePointStar(ctx, cx, cy, minDim * 0.14, minDim * 0.06, '#FACC15');
    return true;
  }
  if (code === 'FRP') {
    // French Empire (Napoleonic): Blue-White-Red tricolor with golden Imperial Eagle
    drawVerticalTricolor(ctx, x, y, w, h, '#1D4ED8', '#F8FAFC', '#DC2626');
    drawEightPointStar(ctx, cx, cy, minDim * 0.19, '#CA8A04');
    return true;
  }
  if (code === 'HIS') {
    // Spanish Empire: White field with red Cross of Burgundy saltire
    ctx.fillStyle = '#FFFBEB';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = Math.max(2, minDim * 0.19);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.12, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }
  if (code === 'ITK') {
    // Kingdom of Italy: Green-White-Red tricolor with Savoy blue-bordered red cross shield
    drawVerticalTricolor(ctx, x, y, w, h, '#15803D', '#F8FAFC', '#DC2626');
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(cx - w * 0.11, cy - h * 0.22, w * 0.22, h * 0.44);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(cx - w * 0.08, cy - h * 0.17, w * 0.16, h * 0.34);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - w * 0.02, cy - h * 0.15, w * 0.04, h * 0.3);
    ctx.fillRect(cx - w * 0.07, cy - h * 0.03, w * 0.14, h * 0.06);
    return true;
  }
  if (code === 'PLC') {
    // Polish-Lithuanian Commonwealth: Red-White-Red banner with crowned royal shield
    drawHorizontalTricolor(ctx, x, y, w, h, '#BE123C', '#FFFFFF', '#BE123C');
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(cx - w * 0.14, cy - h * 0.24, w * 0.28, h * 0.48);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - w * 0.14, cy - h * 0.24, w * 0.28, h * 0.48);
    drawFivePointStar(ctx, cx, cy, minDim * 0.13, minDim * 0.055, '#FFFFFF');
    return true;
  }
  if (code === 'KLM') {
    // Kalmar Union: Golden field with Nordic crimson cross
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x + w * 0.29, y, w * 0.15, h);
    ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
    return true;
  }
  if (code === 'TSR') {
    // Russian Empire (Romanov): Black-Gold-White imperial tricolor
    drawHorizontalTricolor(ctx, x, y, w, h, '#111827', '#F59E0B', '#F8FAFC');
    return true;
  }
  if (code === 'SOV') {
    // Soviet Union: Crimson banner with golden star and emblem in canton
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w, h);
    drawFivePointStar(ctx, x + w * 0.22, y + h * 0.24, minDim * 0.13, minDim * 0.055, '#FACC15');
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.2, minDim * 0.085);
    ctx.beginPath();
    ctx.arc(x + w * 0.22, y + h * 0.5, minDim * 0.14, -Math.PI * 0.35, Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.15, y + h * 0.62);
    ctx.lineTo(x + w * 0.3, y + h * 0.38);
    ctx.stroke();
    return true;
  }
  if (code === 'MGE') {
    // Mongol Empire: Deep Eternal Blue Sky banner with golden sun, crescent & steppe emblem
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w * 0.18, h);
    ctx.fillRect(x + w * 0.82, y, w * 0.18, h);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(cx, cy - minDim * 0.06, minDim * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E3A8A';
    ctx.beginPath();
    ctx.arc(cx, cy - minDim * 0.13, minDim * 0.14, 0, Math.PI * 2);
    ctx.fill();
    drawFivePointStar(ctx, cx, cy - minDim * 0.18, minDim * 0.1, minDim * 0.045, '#FDE047');
    return true;
  }
  if (code === 'QNG') {
    // Great Qing Empire: Imperial Yellow banner with crimson sun & azure dragon silhouette
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(x + w * 0.24, y + h * 0.28, minDim * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = Math.max(2, minDim * 0.18);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.28, y + h * 0.72);
    ctx.quadraticCurveTo(cx, y + h * 0.24, x + w * 0.78, y + h * 0.52);
    ctx.stroke();
    return true;
  }
  if (code === 'MUG') {
    // Mughal Empire: Emerald green banner with rising golden sun
    ctx.fillStyle = '#047857';
    ctx.fillRect(x, y, w, h);
    drawEightPointStar(ctx, cx, cy, minDim * 0.3, '#FACC15');
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.14, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }
  if (code === 'JPE') {
    // Empire of Japan: Rising Sun rays
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#BC002D';
    const sunX = x + w * 0.44;
    const sunY = cy;
    const rays = 16;
    for (let i = 0; i < rays; i++) {
      const a1 = (i * Math.PI * 2) / rays;
      const a2 = a1 + Math.PI / rays;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(a1) * w * 1.4, sunY + Math.sin(a1) * w * 1.4);
      ctx.lineTo(sunX + Math.cos(a2) * w * 1.4, sunY + Math.sin(a2) * w * 1.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(sunX, sunY, minDim * 0.24, 0, Math.PI * 2);
    ctx.fill();
    return true;
  }
  if (code === 'YUG') {
    // Yugoslavia: Blue-White-Red horizontal tricolor with gold-bordered crimson star
    drawHorizontalTricolor(ctx, x, y, w, h, '#1D4ED8', '#FFFFFF', '#DC2626');
    drawFivePointStar(ctx, cx, cy, minDim * 0.25, minDim * 0.1, '#FACC15');
    drawFivePointStar(ctx, cx, cy, minDim * 0.2, minDim * 0.08, '#DC2626');
    return true;
  }
  if (code === 'GCO') {
    // Gran Colombia: Wide Yellow over Blue & Red with golden emblem
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w, h * 0.5);
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(x, y + h * 0.5, w, h * 0.25);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x, y + h * 0.75, w, h * 0.25);
    drawEightPointStar(ctx, cx, cy, minDim * 0.17, '#FFFFFF');
    return true;
  }
  return false;
}

/**
 * Draws an authentic graphical flag for any nation, formable empire, or 1440 historical realm on a 2D Canvas.
 */
/** Keep the existing naval depiction when this formed land/national flag changes. */
export function getNavalFlagCode(flagCode: string): string {
  return normalizeFlagCode(flagCode) === 'NZI' ? 'DE34' : flagCode;
}

export function drawNationFlagOnCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  nationId: string,
  flagCode: string,
  baseColor: string
): void {
  const code = normalizeFlagCode(flagCode);
  const baseId = (nationId || '').split('_')[0];

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  if (drawCustomFlag(ctx, x, y, w, h, flagCode)) {
    ctx.restore();
    return;
  }

  if (drawOttomanEraFlag(ctx, x, y, w, h, code)) {
    ctx.restore();
    return;
  }

  // Unknown / Insurgent Rebel Banner (`rebels` / `REB` / `???`)
  if (baseId === 'rebels' || code === 'REB' || code === '???') {
    const minDim = Math.min(w, h);
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.fillStyle = '#18181B';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
    ctx.lineWidth = Math.max(0.8, minDim * 0.08);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.max(8, Math.round(minDim * 0.78))}px "Inter", system-ui, sans-serif`;
    ctx.lineWidth = Math.max(1.2, minDim * 0.14);
    ctx.strokeStyle = 'rgba(9, 9, 11, 0.9)';
    ctx.strokeText('?', cx, cy + minDim * 0.05);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText('?', cx, cy + minDim * 0.05);

    ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
    ctx.restore();
    return;
  }

  // Highest precedence: explicit Formable Civilization flags ALWAYS override base country IDs
  if (drawFormableCivilizationFlag(ctx, x, y, w, h, code)) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
    ctx.restore();
    return;
  }

  const cx = x + w / 2;
  const cy = y + h / 2;
  const minDim = Math.min(w, h);

  // 0. PREVENT 2-LETTER FLAG-CODE COLLISIONS (Trinidad=TR, Greenland=GR, Suriname=SU, Benin/Belize=BE, Eswatini=ES, Congo=CO, Myanmar=MY)
  if (baseId === '780') {
    // Trinidad & Tobago: Red field with black-bordered white diagonal band
    ctx.fillStyle = '#CE1126';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(2.5, minDim * 0.28);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.stroke();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(1.5, minDim * 0.17);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.stroke();
  } else if (baseId === '304') {
    // Greenland: White over Red with counterchanged circle
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#D00C33'; ctx.fillRect(x, y + h / 2, w, h / 2);
    const gx = x + w * 0.38;
    const gr = minDim * 0.28;
    ctx.fillStyle = '#D00C33';
    ctx.beginPath(); ctx.arc(gx, cy, gr, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(gx, cy, gr, 0, Math.PI); ctx.fill();
  } else if (baseId === '204') {
    // Benin: Green hoist, Yellow top, Red bottom
    ctx.fillStyle = '#FCD116'; ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#E8112D'; ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#008751'; ctx.fillRect(x, y, w * 0.38, h);
  } else if (baseId === '084') {
    // Belize: Royal Blue with top/bottom red bands and white center disc
    ctx.fillStyle = '#171696'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D90F19';
    ctx.fillRect(x, y, w, h * 0.14);
    ctx.fillRect(x, y + h * 0.86, w, h * 0.14);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#15803D';
    ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.14, 0, Math.PI * 2); ctx.fill();
  } else if (baseId === '748') {
    // Eswatini: Blue-Yellow-Crimson-Yellow-Blue with black/white shield
    ctx.fillStyle = '#3E5EB9'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFD900'; ctx.fillRect(x, y + h * 0.18, w, h * 0.64);
    ctx.fillStyle = '#B10C0C'; ctx.fillRect(x, y + h * 0.25, w, h * 0.5);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(cx - w * 0.12, cy - h * 0.1, w * 0.12, h * 0.2);
    ctx.fillStyle = '#000000'; ctx.fillRect(cx, cy - h * 0.1, w * 0.12, h * 0.2);
  } else if (baseId === '740') {
    // Suriname: Green-White-Red-White-Green with yellow star
    ctx.fillStyle = '#377E3F'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y + h * 0.2, w, h * 0.6);
    ctx.fillStyle = '#B40A2D'; ctx.fillRect(x, y + h * 0.28, w, h * 0.44);
    drawFivePointStar(ctx, cx, cy, minDim * 0.18, minDim * 0.075, '#ECC81D');
  } else if (baseId === '178') {
    // Republic of the Congo: Green-Yellow-Red diagonal
    ctx.fillStyle = '#009543'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DC241F';
    ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#FBDE4A';
    ctx.lineWidth = Math.max(2, minDim * 0.26);
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w, y); ctx.stroke();
  } else if (baseId === '104' && code !== 'AVA') {
    // Myanmar (Modern 2026): Yellow-Green-Red horizontal tricolor with white star
    drawHorizontalTricolor(ctx, x, y, w, h, '#FECB00', '#34B233', '#EA2839');
    drawFivePointStar(ctx, cx, cy, minDim * 0.24, minDim * 0.1, '#FFFFFF');
  }
  // 1. OSMANLI DEVLETİ (OSM) & TÜRKİYE (TR / 792)
  else if (code === 'OSM' || code === 'TR' || baseId === '792') {
    const bg = '#E30A17';
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    const isOttoman = code === 'OSM';
    drawCrescentAndStar(
      ctx,
      cx - w * 0.03,
      cy,
      minDim * 0.32,
      '#FFFFFF',
      bg,
      isOttoman ? 8 : 5
    );
  }
  // 2. KURULABİLİR İMPARATORLUKLAR (Formable Empires)
  else if (code === 'TRN') {
    // Büyük Turan Hakanlığı
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.3, '#F8FAFC', '#0284C7', 8);
  } else if (code === 'IMP') {
    // Kayser-i Rum & Doğu Akdeniz İmparatorluğu
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
    drawEightPointStar(ctx, cx, cy, minDim * 0.24, '#FFFBEB');
  } else if (code === 'EUF') {
    // Birleşik Avrupa İmparatorluğu
    ctx.fillStyle = '#003399';
    ctx.fillRect(x, y, w, h);
    const ringR = minDim * 0.28;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12 - Math.PI / 2;
      drawFivePointStar(
        ctx,
        cx + Math.cos(a) * ringR,
        cy + Math.sin(a) * ringR,
        minDim * 0.07,
        minDim * 0.03,
        '#FFCC00'
      );
    }
  } else if (code === 'HEG') {
    // Nizam-ı Alem & Cihan İmparatorluğu
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x, y, w, h);
    drawEightPointStar(ctx, cx, cy, minDim * 0.31, '#FBBF24');
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  // 2B. 1440 TARİHSEL DEVLET SANCAKLARI (Özel 1440 bayrak kodları modern baseId'den önce gelir)
  else if (code === 'OZB') {
    ctx.fillStyle = '#0E7490';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(x, y, w, h * 0.12);
    ctx.fillRect(x, y + h * 0.88, w, h * 0.12);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.25, '#F8FAFC', '#0E7490', 8);
  } else if (code === 'SIR') {
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - w * 0.07, y, w * 0.14, h);
    ctx.fillRect(x, cy - h * 0.1, w, h * 0.2);
    drawFivePointStar(ctx, cx, cy, minDim * 0.18, minDim * 0.08, '#FFFBEB');
  } else if (code === 'LIT') {
    ctx.fillStyle = '#881337';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(cx - w * 0.14, cy - h * 0.26, w * 0.28, h * 0.52);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - w * 0.04, cy - h * 0.2, w * 0.08, h * 0.4);
    ctx.fillRect(cx - w * 0.11, cy - h * 0.08, w * 0.22, h * 0.08);
  } else if (code === 'SU') {
    // Soviet Union (1934): Crimson field with golden star & hammer-and-sickle emblem in canton
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w, h);
    drawFivePointStar(ctx, x + w * 0.22, y + h * 0.24, minDim * 0.13, minDim * 0.055, '#FACC15');
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.2, minDim * 0.085);
    ctx.beginPath();
    ctx.arc(x + w * 0.22, y + h * 0.5, minDim * 0.14, -Math.PI * 0.35, Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.15, y + h * 0.62);
    ctx.lineTo(x + w * 0.3, y + h * 0.38);
    ctx.stroke();
  } else if (code === 'DE34') {
    // Germany's 1933–1935 black-white-red national tricolor.
    drawHorizontalTricolor(ctx, x, y, w, h, '#000000', '#FFFFFF', '#DD0000');
  } else if (code === 'NZI') {
    // Historical state flag, shown for the explicitly formed civilization only.
    ctx.fillStyle = '#D71920';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    const unit = minDim * 0.07;
    ctx.fillStyle = '#000000';
    ctx.fillRect(-unit / 2, -unit * 2.5, unit, unit * 5);
    ctx.fillRect(-unit * 2.5, -unit / 2, unit * 5, unit);
    ctx.fillRect(-unit / 2, -unit * 2.5, unit * 2.5, unit);
    ctx.fillRect(unit * 1.5, -unit / 2, unit, unit * 2.5);
    ctx.fillRect(-unit * 2.5, unit * 1.5, unit * 2.5, unit);
    ctx.fillRect(-unit * 2.5, -unit * 2.5, unit, unit * 2.5);
    ctx.restore();
  } else if (code === 'ES34') {
    // Second Spanish Republic (1931–1939): Red - Yellow - Murrey Purple horizontal tricolor
    drawHorizontalTricolor(ctx, x, y, w, h, '#CE1126', '#FACC15', '#6B21A8');
    ctx.fillStyle = '#B45309';
    ctx.fillRect(cx - w * 0.08, cy - h * 0.13, w * 0.16, h * 0.26);
  } else if (code === 'YU') {
    // Kingdom of Yugoslavia (1918–1941): Blue - White - Red horizontal tricolor
    drawHorizontalTricolor(ctx, x, y, w, h, '#1D4ED8', '#FFFFFF', '#DC2626');
  } else if (code === 'ROC') {
    // Republic of China (Nanjing 1934): Crimson field, Navy canton, 12-ray White Sun
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(x, y, w * 0.5, h * 0.52);
    drawEightPointStar(ctx, x + w * 0.25, y + h * 0.26, minDim * 0.18, '#FFFFFF');
    ctx.fillStyle = '#1E3A8A';
    ctx.beginPath();
    ctx.arc(x + w * 0.25, y + h * 0.26, minDim * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x + w * 0.25, y + h * 0.26, minDim * 0.085, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'MAN') {
    // Manchukuo (1932–1945): Yellow field with 4-stripe Red/Blue/White/Black canton
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w, h);
    const cw = w * 0.46;
    const sh = (h * 0.52) / 4;
    const colors = ['#DC2626', '#1D4ED8', '#FFFFFF', '#111827'];
    colors.forEach((col, idx) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y + idx * sh, cw, sh);
    });
  } else if (code === 'JP34') {
    // Imperial Japan (1934): White field with Rising Sun disc & crimson rays
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    const sunX = x + w * 0.44;
    ctx.strokeStyle = '#BC002D';
    ctx.lineWidth = Math.max(1, minDim * 0.07);
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 8;
      ctx.beginPath();
      ctx.moveTo(sunX - Math.cos(ang) * w * 0.7, cy - Math.sin(ang) * w * 0.7);
      ctx.lineTo(sunX + Math.cos(ang) * w * 0.7, cy + Math.sin(ang) * w * 0.7);
      ctx.stroke();
    }
    ctx.fillStyle = '#BC002D';
    ctx.beginPath();
    ctx.arc(sunX, cy, minDim * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'IT34') {
    // Kingdom of Italy (1861–1946): Green-White-Red with Savoy Red/White cross shield
    drawVerticalTricolor(ctx, x, y, w, h, '#009246', '#FFFFFF', '#CE2B37');
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(cx - w * 0.095, cy - h * 0.2, w * 0.19, h * 0.4);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(cx - w * 0.075, cy - h * 0.16, w * 0.15, h * 0.32);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - w * 0.02, cy - h * 0.16, w * 0.04, h * 0.32);
    ctx.fillRect(cx - w * 0.075, cy - h * 0.03, w * 0.15, h * 0.06);
  } else if (code === 'RAJ') {
    // British Raj Red Ensign with Union canton & golden Star of India
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w, h);
    drawUnionJackCanton(ctx, x, y, w * 0.5, h * 0.52);
    drawEightPointStar(ctx, x + w * 0.73, y + h * 0.56, minDim * 0.2, '#FACC15');
  } else if (code === 'BOH') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x, y + h / 2, w, h / 2);
    drawFivePointStar(ctx, cx, cy, minDim * 0.2, minDim * 0.09, '#F59E0B');
  } else if (code === 'BRG') {
    // Cross of Burgundy (red jagged saltire on white)
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = Math.max(2, minDim * 0.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
  } else if (code === 'ISV') {
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - minDim * 0.1, cy - minDim * 0.3, minDim * 0.2, minDim * 0.6);
    ctx.fillRect(cx - minDim * 0.3, cy - minDim * 0.1, minDim * 0.6, minDim * 0.2);
  } else if (code === 'BOS') {
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = Math.max(2, minDim * 0.18);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.stroke();
    drawFivePointStar(ctx, x + w * 0.72, y + h * 0.26, minDim * 0.14, minDim * 0.06, '#FACC15');
    drawFivePointStar(ctx, x + w * 0.28, y + h * 0.74, minDim * 0.14, minDim * 0.06, '#FACC15');
  } else if (code === 'HIR') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#DC2626', '#FFFFFF', '#1D4ED8');
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(cx - minDim * 0.16, cy - minDim * 0.16, minDim * 0.32, minDim * 0.32);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - minDim * 0.16, cy - minDim * 0.16, minDim * 0.16, minDim * 0.16);
    ctx.fillRect(cx, cy, minDim * 0.16, minDim * 0.16);
  } else if (code === 'BOG') {
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    drawEightPointStar(ctx, cx, cy, minDim * 0.26, '#FACC15');
  } else if (code === 'TOT') {
    // Teutonic Order black cross on white
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#111827';
    ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
  } else if (code === 'DAN') {
    ctx.fillStyle = '#C8102E';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + w * 0.3, y, w * 0.12, h);
    ctx.fillRect(x, cy - h * 0.09, w, h * 0.18);
  } else if (code === 'NOR') {
    ctx.fillStyle = '#BA0C2F';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + w * 0.28, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.12, w, h * 0.24);
    ctx.fillStyle = '#00205B';
    ctx.fillRect(x + w * 0.32, y, w * 0.08, h);
    ctx.fillRect(x, cy - h * 0.06, w, h * 0.12);
  } else if (code === 'KIB') {
    // Lusignan Kingdom of Cyprus (Jerusalem gold cross on white)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D97706';
    ctx.fillRect(cx - w * 0.07, y + h * 0.12, w * 0.14, h * 0.76);
    ctx.fillRect(x + w * 0.2, cy - h * 0.09, w * 0.6, h * 0.18);
  } else if (code === 'GUR') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
    for (const [qx, qy] of [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]]) {
      ctx.fillRect(x + w * qx - 1.5, y + h * qy - 3, 3, 6);
      ctx.fillRect(x + w * qx - 3, y + h * qy - 1.5, 6, 3);
    }
  } else if (code === 'KIR') {
    // Crimean Khanate: Sky blue + golden Tarak Tamga
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - w * 0.16, cy - h * 0.16, w * 0.32, h * 0.08);
    ctx.fillRect(cx - w * 0.16, cy - h * 0.16, w * 0.06, h * 0.32);
    ctx.fillRect(cx - w * 0.03, cy - h * 0.16, w * 0.06, h * 0.36);
    ctx.fillRect(cx + w * 0.1, cy - h * 0.16, w * 0.06, h * 0.32);
  } else if (code === 'KAZ') {
    ctx.fillStyle = '#00AFCA';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FEC50C';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'YEM') {
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.28, '#FFFFFF', '#991B1B', 5);
  } else if (code === 'NUB') {
    ctx.fillStyle = '#D97706';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.26, '#111827', '#D97706', 5);
  } else if (code === 'ADL' || code === 'MLK') {
    ctx.fillStyle = '#047857';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(
      ctx,
      cx,
      cy,
      minDim * 0.28,
      code === 'MLK' ? '#FACC15' : '#FFFFFF',
      '#047857',
      8
    );
  } else if (code === 'MLI') {
    ctx.fillStyle = '#CA8A04';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.16);
    ctx.lineTo(x + w * 0.72, cy);
    ctx.lineTo(cx, y + h * 0.84);
    ctx.lineTo(x + w * 0.28, cy);
    ctx.closePath();
    ctx.fill();
  } else if (code === 'KLV') {
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.27, '#FACC15', '#0F766E', 5);
  } else if (code === 'KON') {
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
  } else if (code === 'BNG') {
    ctx.fillStyle = '#006A4E';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F42A41';
    ctx.beginPath();
    ctx.arc(cx - w * 0.04, cy, minDim * 0.27, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'SEY') {
    ctx.fillStyle = '#8D153A';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FFBE29';
    ctx.lineWidth = Math.max(1.5, minDim * 0.12);
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    drawFivePointStar(ctx, cx, cy, minDim * 0.22, minDim * 0.1, '#FFBE29');
  } else if (code === 'SUL') {
    ctx.fillStyle = '#1E40AF';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.26, '#F8FAFC', '#1E40AF', 5);
  } else if (code === 'DAI') {
    ctx.fillStyle = '#DA251D';
    ctx.fillRect(x, y, w, h);
    drawFivePointStar(ctx, cx, cy, minDim * 0.28, minDim * 0.11, '#FFFF00');
  } else if (code === 'AVA') {
    ctx.fillStyle = '#EAB308';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.26, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'KHM') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#032EA1', '#E00025', '#032EA1');
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(cx - w * 0.16, cy - h * 0.1, w * 0.32, h * 0.2);
  } else if (code === 'MOG') {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.25, '#FACC15', '#334155', 8);
  } else if (code === 'SAF') {
    // Safavid Empire (1512): Emerald green field with golden Lion & Sun emblem
    ctx.fillStyle = '#047857';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(cx, cy - h * 0.04, minDim * 0.23, 0, Math.PI * 2);
    ctx.fill();
    drawEightPointStar(ctx, cx, cy - h * 0.04, minDim * 0.28, '#FACC15');
    ctx.fillStyle = '#D97706';
    ctx.fillRect(cx - w * 0.16, cy + h * 0.06, w * 0.32, h * 0.14);
  } else if (code === 'BAB') {
    // Baburid / Early Mughal Realm (1512): Deep emerald with golden Timurid three-orb sun & lion
    ctx.fillStyle = '#065F46';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.2, minDim * 0.07);
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    drawEightPointStar(ctx, cx, cy, minDim * 0.26, '#FACC15');
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'ESP15') {
    // Habsburg / Trastámara Imperial Spain (1512): White field with crimson Cross of Burgundy & golden crown
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = Math.max(2, minDim * 0.19);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - minDim * 0.14, cy - minDim * 0.14, minDim * 0.28, minDim * 0.28);
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(cx - minDim * 0.08, cy - minDim * 0.08, minDim * 0.16, minDim * 0.16);
  } else if (code === 'POR15' || code === 'POR') {
    // Kingdom of Portugal (Aviz 1440/1512): White royal standard with 5 blue Quinas shields & crimson border
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + w * 0.12, y + h * 0.14, w * 0.76, h * 0.72);
    ctx.fillStyle = '#1D4ED8';
    const qSize = Math.max(2, minDim * 0.13);
    for (const [qx, qy] of [
      [0.5, 0.5],
      [0.5, 0.28],
      [0.5, 0.72],
      [0.36, 0.5],
      [0.64, 0.5],
    ]) {
      ctx.fillRect(x + w * qx - qSize / 2, y + h * qy - qSize / 2, qSize, qSize);
    }
  } else if (code === 'KNT') {
    // Knights Hospitaller of Rhodes (1512): Crimson field with white Latin/Maltese cross
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - w * 0.09, y, w * 0.18, h);
    ctx.fillRect(x, cy - h * 0.13, w, h * 0.26);
  } else if (code === 'DE71') {
    // German Empire (1871–1918): Black-White-Red horizontal tricolor with Imperial Iron Cross / Eagle
    drawHorizontalTricolor(ctx, x, y, w, h, '#111827', '#FFFFFF', '#DC2626');
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.fillRect(cx - minDim * 0.05, cy - minDim * 0.14, minDim * 0.1, minDim * 0.28);
    ctx.fillRect(cx - minDim * 0.14, cy - minDim * 0.05, minDim * 0.28, minDim * 0.1);
  } else if (code === 'AHE') {
    // Austria-Hungary Dual Monarchy (1867–1918): Split civil ensign (Red-White-Red left, Red-White-Green right, dual gold shields)
    const h3 = h / 3;
    ctx.fillStyle = '#C8102E';
    ctx.fillRect(x, y, w, h3);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h3, w, h3);
    ctx.fillStyle = '#C8102E';
    ctx.fillRect(x, y + h3 * 2, w / 2, h3);
    ctx.fillStyle = '#008751';
    ctx.fillRect(x + w / 2, y + h3 * 2, w / 2, h3);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x + w * 0.28, cy - h * 0.16, w * 0.14, h * 0.32);
    ctx.fillRect(x + w * 0.58, cy - h * 0.16, w * 0.14, h * 0.32);
  } else if (code === 'RU76') {
    // Russian Empire (1876): White-Blue-Red tricolor with Imperial Black-Gold Romanov eagle canton
    drawHorizontalTricolor(ctx, x, y, w, h, '#FFFFFF', '#0039A6', '#D52B1E');
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w * 0.38, h * 0.52);
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(x + w * 0.19, y + h * 0.26, minDim * 0.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'QNG') {
    // Great Qing Empire (1876): Imperial Golden-Yellow banner with Azure Dragon & Red Pearl
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(x + w * 0.26, y + h * 0.32, minDim * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = Math.max(2, minDim * 0.16);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.38, y + h * 0.72);
    ctx.quadraticCurveTo(x + w * 0.55, y + h * 0.18, x + w * 0.82, y + h * 0.42);
    ctx.stroke();
  } else if (code === 'EGP') {
    // Khedivate of Egypt (1876 Ottoman Autonomous Vassal): Crimson with 3 white crescents & stars
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, x + w * 0.34, y + h * 0.34, minDim * 0.16, '#FFFFFF', '#B91C1C', 5);
    drawCrescentAndStar(ctx, x + w * 0.34, y + h * 0.68, minDim * 0.16, '#FFFFFF', '#B91C1C', 5);
    drawCrescentAndStar(ctx, x + w * 0.68, cy, minDim * 0.16, '#FFFFFF', '#B91C1C', 5);
  } else if (code === 'RO19') {
    // United Principalities of Romania (1876): Blue-Yellow-Red vertical tricolor with princely crown shield
    drawVerticalTricolor(ctx, x, y, w, h, '#002B7F', '#FCD116', '#CE1126');
    ctx.fillStyle = '#111827';
    ctx.fillRect(cx - w * 0.08, cy - h * 0.16, w * 0.16, h * 0.32);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx - w * 0.05, cy - h * 0.1, w * 0.1, h * 0.2);
  } else if (code === 'SR19') {
    // Principality of Serbia (1876): Red-Blue-White horizontal tricolor with royal white cross coat of arms
    drawHorizontalTricolor(ctx, x, y, w, h, '#C6363C', '#0C4076', '#FFFFFF');
    ctx.fillStyle = '#C6363C';
    ctx.fillRect(cx - w * 0.09, cy - h * 0.18, w * 0.18, h * 0.36);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - w * 0.02, cy - h * 0.16, w * 0.04, h * 0.32);
    ctx.fillRect(cx - w * 0.08, cy - h * 0.03, w * 0.16, h * 0.06);
  } else if (code === 'MN19') {
    // Principality of Montenegro (1876): Crimson field with white border and golden double eagle
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x + w * 0.08, y + h * 0.1, w * 0.84, h * 0.8);
    drawEightPointStar(ctx, cx, cy, minDim * 0.24, '#FACC15');
  } else if (code === 'QAJ') {
    // Sublime State of Qajar Iran (1876): Green-White-Red with large golden Lion & Sun
    const h3 = h / 3;
    ctx.fillStyle = '#15803D';
    ctx.fillRect(x, y, w, h * 0.22);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h * 0.22, w, h * 0.56);
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y + h * 0.78, w, h * 0.22);
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.2, 0, Math.PI * 2);
    ctx.fill();
    void h3;
  } else if (code === 'BR19') {
    // Empire of Brazil (1822–1889): Emerald green with golden lozenge & Imperial Crown coat of arms
    ctx.fillStyle = '#009B3A';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FEDF00';
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.12);
    ctx.lineTo(x + w * 0.88, cy);
    ctx.lineTo(cx, y + h * 0.88);
    ctx.lineTo(x + w * 0.12, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803D';
    ctx.fillRect(cx - minDim * 0.12, cy - minDim * 0.04, minDim * 0.24, minDim * 0.08);
  } else if (code === 'KR19') {
    // Joseon Dynasty Royal Standard (1876): Crimson field with golden-ivory royal Taegeuk emblem
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.2, minDim * 0.08);
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.23, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E3A8A';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.23, 0, Math.PI);
    ctx.fill();
  } else if (code === 'MOS') {
    // Grand Principality of Muscovy (1440/1512): Crimson banner with golden St. George / Rurikid emblem
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.2, minDim * 0.08);
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D97706';
    ctx.fillRect(cx - minDim * 0.05, cy - minDim * 0.16, minDim * 0.1, minDim * 0.32);
    ctx.fillRect(cx - minDim * 0.16, cy - minDim * 0.05, minDim * 0.32, minDim * 0.1);
  } else if (code === 'EFL') {
    // Principality of Wallachia (1440/1512): Golden field with dark eagle & sun/crescent
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.2);
    ctx.lineTo(x + w * 0.72, cy + h * 0.08);
    ctx.lineTo(cx, y + h * 0.78);
    ctx.lineTo(x + w * 0.28, cy + h * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(cx - w * 0.04, y + h * 0.12, w * 0.08, h * 0.24);
  } else if (code === 'AVU') {
    // Archduchy of Austria (1440/1512): Babenberg Red-White-Red with golden Habsburg shield
    drawHorizontalTricolor(ctx, x, y, w, h, '#C8102E', '#FFFFFF', '#C8102E');
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'IRL' || code === 'İRL') {
    // Gaelic Ireland / Lordship of Ireland (1440/1512): Deep royal blue/emerald with golden Gaelic Harp
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.34, y + h * 0.2);
    ctx.lineTo(x + w * 0.68, y + h * 0.28);
    ctx.lineTo(x + w * 0.44, y + h * 0.8);
    ctx.closePath();
    ctx.fill();
  } else if (code === 'CEZ') {
    // Zayyanid Kingdom of Tlemcen (1440/1512): Blue & white Maghrebi banner with golden crescent
    ctx.fillStyle = '#1E40AF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x + w * 0.14, y + h * 0.16, w * 0.72, h * 0.68);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.24, '#D97706', '#F8FAFC', 5);
  } else if (code === 'FAS') {
    // Marinid / Wattasid Sultanate of Fez (1440/1512): Crimson banner with golden 8-pointed Marinid Rub el Hizb
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(1.2, minDim * 0.08);
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    drawEightPointStar(ctx, cx, cy, minDim * 0.28, '#FACC15');
  } else if (code === 'TUN') {
    // Hafsid Sultanate of Tunis (1440/1512): Crimson field with white Almohad crescent & golden star
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.28, '#F8FAFC', '#991B1B', 5);
  } else if (code === 'NEC') {
    // Emirate of Najd & Hormuz (1440/1512): Deep emerald with golden crossed scimitars / crescent
    ctx.fillStyle = '#065F46';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.26, '#FACC15', '#065F46', 8);
  } else if (code === 'KHO') {
    // Khoisan Tribal Confederation (1440/1512): Warm ochre earth field with crimson diamond & sun
    ctx.fillStyle = '#D97706';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#7C2D12';
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.14);
    ctx.lineTo(x + w * 0.82, cy);
    ctx.lineTo(cx, y + h * 0.86);
    ctx.lineTo(x + w * 0.18, cy);
    ctx.closePath();
    ctx.fill();
    drawEightPointStar(ctx, cx, cy, minDim * 0.2, '#FEF08A');
  } else if (code === 'OKY') {
    // Oceania & Polynesian Navigators (1440/1512): Deep ocean teal with golden wayfinding star & wave
    ctx.fillStyle = '#0369A1';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(x, y + h * 0.68, w, h * 0.16);
    drawEightPointStar(ctx, cx, y + h * 0.38, minDim * 0.25, '#FACC15');
  } else if (code === 'KAR') {
    // Caribbean Taíno Caciquedoms (1440): Turquoise sea field with golden Zemi sun emblem
    ctx.fillStyle = '#0E7490';
    ctx.fillRect(x, y, w, h);
    drawEightPointStar(ctx, cx, cy, minDim * 0.28, '#FACC15');
    ctx.fillStyle = '#B91C1C';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.11, 0, Math.PI * 2);
    ctx.fill();
  } else if (code === 'IRO' || code === 'İRO') {
    // Haudenosaunee Iroquois Confederacy (1440/1512): Purple Hiawatha Wampum belt with 4 white squares & central pine tree
    ctx.fillStyle = '#581C87';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + w * 0.08, cy - h * 0.04, w * 0.84, h * 0.08);
    for (const bx of [0.14, 0.28, 0.64, 0.78]) {
      ctx.fillRect(x + w * bx, cy - h * 0.14, w * 0.1, h * 0.28);
    }
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.18);
    ctx.lineTo(cx + w * 0.11, y + h * 0.82);
    ctx.lineTo(cx - w * 0.11, y + h * 0.82);
    ctx.closePath();
    ctx.fill();
  } else if (code === 'ALG') {
    // Algonquin & Cree Woodland Confederation (1440/1512): Forest green with golden sun & birch chevron
    ctx.fillStyle = '#14532D';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = Math.max(2, minDim * 0.14);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.15, y + h * 0.75);
    ctx.lineTo(cx, y + h * 0.25);
    ctx.lineTo(x + w * 0.85, y + h * 0.75);
    ctx.stroke();
    drawFivePointStar(ctx, cx, y + h * 0.65, minDim * 0.18, minDim * 0.08, '#FACC15');
  } else if (code === 'MUI') {
    // Muisca Confederation of El Dorado (1440/1512): Gold & emerald diagonal with sacred sun disc
    ctx.fillStyle = '#047857';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#EAB308';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    drawEightPointStar(ctx, cx, cy, minDim * 0.27, '#FEF08A');
  } else if (code === 'GUA') {
    // Guaraní & Tupi Confederation (1440/1512): Terracotta crimson & jungle green with golden sun
    ctx.fillStyle = '#15803D';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y + h / 2, w, h / 2);
    drawEightPointStar(ctx, cx, cy, minDim * 0.26, '#FACC15');
  }
  // 3. BİZANS (BIZ) & YUNANİSTAN (300, GR)
  else if (code === 'BIZ') {
    // Palaiologos Imperial Banner: Crimson/Tyrian field + Golden Cross + 4 Gold Symmetrical B Crests
    ctx.fillStyle = '#881337';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
    const qx = w * 0.27;
    const qy = h * 0.26;
    const arcR = Math.max(1.4, minDim * 0.1);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = Math.max(0.9, minDim * 0.07);
    [
      [cx - qx, cy - qy, true],
      [cx + qx, cy - qy, false],
      [cx - qx, cy + qy, true],
      [cx + qx, cy + qy, false],
    ].forEach(([px, py, flip]) => {
      const startA = flip ? -Math.PI * 0.5 : Math.PI * 0.5;
      const endA = flip ? Math.PI * 0.5 : Math.PI * 1.5;
      ctx.beginPath();
      ctx.arc(Number(px), Number(py) - arcR * 0.45, arcR * 0.6, startA, endA);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Number(px), Number(py) + arcR * 0.45, arcR * 0.6, startA, endA);
      ctx.stroke();
    });
  } else if (baseId === '300' || code === 'GR') {
    ctx.fillStyle = '#0D5EAF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    for (let s = 1; s < 9; s += 2) {
      ctx.fillRect(x, y + (s * h) / 9, w, h / 9);
    }
    ctx.fillStyle = '#0D5EAF';
    ctx.fillRect(x, y, w * 0.42, (5 * h) / 9);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + w * 0.17, y, w * 0.08, (5 * h) / 9);
    ctx.fillRect(x, y + (2 * h) / 9, w * 0.42, h / 9);
  }
  // 4. AZERBAYCAN (AZ / 031) & KARAKOYUNLU / AKKOYUNLU (AKK)
  else if (code === 'AKK') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(x, y + h * 0.14, w, h * 0.12);
    drawCrescentAndStar(ctx, cx, cy + h * 0.05, minDim * 0.27, '#F8FAFC', '#0F172A', 8);
  } else if (baseId === '031' || code === 'AZ') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#00B5E2', '#EF3340', '#509E2F');
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.2, '#FFFFFF', '#EF3340', 8);
  }
  // 5. MEMLÜK SULTANLIĞI (MEM) & MISIR / SURİYE / IRAK
  else if (code === 'MEM') {
    ctx.fillStyle = '#CA8A04';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(x, y, w * 0.16, h);
    drawCrescentAndStar(ctx, cx + w * 0.04, cy, minDim * 0.28, '#FFFFFF', '#CA8A04', 5);
  } else if (baseId === '760' || code === 'SY') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#CE1126', '#FFFFFF', '#000000');
    drawFivePointStar(ctx, cx - w * 0.16, cy, minDim * 0.11, minDim * 0.045, '#007A3D');
    drawFivePointStar(ctx, cx + w * 0.16, cy, minDim * 0.11, minDim * 0.045, '#007A3D');
  } else if (baseId === '368' || code === 'IQ') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#CE1126', '#FFFFFF', '#000000');
    ctx.fillStyle = '#007A3D';
    ctx.fillRect(cx - w * 0.18, cy - h * 0.05, w * 0.36, h * 0.1);
  } else if (baseId === '818' || code === 'EG') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#CE1126', '#FFFFFF', '#000000');
    drawFivePointStar(ctx, cx, cy, minDim * 0.13, minDim * 0.06, '#C09300');
  }
  // 6. TİMUR İMPARATORLUĞU (TIM) & İRAN (364, IR)
  else if (code === 'TIM') {
    // Authentic Black Silk Timurid Banner with 3 Golden Çintemani circles
    ctx.fillStyle = '#141418';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FACC15';
    const r = minDim * 0.13;
    [
      [cx, cy - h * 0.18],
      [cx - w * 0.15, cy + h * 0.16],
      [cx + w * 0.15, cy + h * 0.16],
    ].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (baseId === '364' || code === 'IR') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#239F40', '#FFFFFF', '#DA0000');
    // Stylized Red Emblem Silhouette
    ctx.strokeStyle = '#DA0000';
    ctx.lineWidth = Math.max(0.9, minDim * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.11, 0.25 * Math.PI, 0.75 * Math.PI, true);
    ctx.stroke();
    ctx.fillStyle = '#DA0000';
    ctx.fillRect(cx - w * 0.025, cy - h * 0.11, w * 0.05, h * 0.22);
  }
  // 7. ALTIN ORDA (ORD) & RUSYA (643, RU)
  else if (code === 'ORD') {
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(x, y, w, h);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.29, '#FACC15', '#991B1B', 8);
  } else if (baseId === '643' || code === 'RU') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#FFFFFF', '#0039A6', '#D52B1E');
  }
  // 8. KUTSAL ROMA (KRI) & ALMANYA (276, DE) & AVUSTURYA (040, AT) & BELÇİKA (056, BE)
  else if (code === 'KRI') {
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#0F172A';
    // Stylized Imperial Eagle silhouette
    ctx.beginPath();
    ctx.arc(cx, cy - h * 0.06, minDim * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.3, cy - h * 0.12);
    ctx.lineTo(cx + w * 0.3, cy - h * 0.12);
    ctx.lineTo(cx, cy + h * 0.26);
    ctx.closePath();
    ctx.fill();
  } else if (baseId === '276' || code === 'DE') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#000000', '#DD0000', '#FFCE00');
  } else if (baseId === '040' || code === 'AT') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#ED2939', '#FFFFFF', '#ED2939');
  } else if (baseId === '056' || code === 'BE') {
    drawVerticalTricolor(ctx, x, y, w, h, '#000000', '#FDDA24', '#EF3340');
  }
  // 9. MACARİSTAN (MAC/348/HU), BULGARİSTAN (100/BG), HOLLANDA (528/NL), ROMANYA (642/RO)
  else if (baseId === '348' || code === 'MAC' || code === 'HU') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#CD2A3E', '#FFFFFF', '#436F4D');
    if (code === 'MAC') {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(cx - w * 0.03, y + h * 0.18, w * 0.06, h * 0.64);
      ctx.fillRect(cx - w * 0.11, y + h * 0.36, w * 0.22, h * 0.1);
    }
  } else if (baseId === '100' || code === 'BG') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#FFFFFF', '#00966E', '#D62612');
  } else if (baseId === '528' || code === 'NL') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#AE1C28', '#FFFFFF', '#21468B');
  } else if (baseId === '642' || code === 'RO') {
    drawVerticalTricolor(ctx, x, y, w, h, '#002B7F', '#FCD116', '#CE1126');
  }
  // 10. FRANSA (250, FRA, FR) & İRLANDA (372, IE)
  else if (code === 'FRA') {
    ctx.fillStyle = '#1E3A8A';
    ctx.fillRect(x, y, w, h);
    drawFivePointStar(ctx, cx - w * 0.2, cy - h * 0.15, minDim * 0.14, minDim * 0.06, '#FACC15');
    drawFivePointStar(ctx, cx + w * 0.2, cy - h * 0.15, minDim * 0.14, minDim * 0.06, '#FACC15');
    drawFivePointStar(ctx, cx, cy + h * 0.18, minDim * 0.14, minDim * 0.06, '#FACC15');
  } else if (baseId === '250' || code === 'FR') {
    drawVerticalTricolor(ctx, x, y, w, h, '#002654', '#FFFFFF', '#ED2939');
  } else if (baseId === '372' || code === 'IE') {
    drawVerticalTricolor(ctx, x, y, w, h, '#169B62', '#FFFFFF', '#FF883E');
  }
  // 11. VENEDİK (VEN) & İTALYA (380, IT) & İSVİÇRE (756, CH)
  else if (code === 'VEN') {
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x + w * 0.08, y + h * 0.12, w * 0.28, h * 0.76);
    ctx.fillStyle = '#7C2D12';
    ctx.fillRect(x + w * 0.14, cy - h * 0.12, w * 0.16, h * 0.24);
  } else if (baseId === '380' || code === 'IT') {
    drawVerticalTricolor(ctx, x, y, w, h, '#009246', '#FFFFFF', '#CE2B37');
  } else if (baseId === '756' || code === 'CH') {
    ctx.fillStyle = '#FF0000';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - minDim * 0.1, cy - minDim * 0.3, minDim * 0.2, minDim * 0.6);
    ctx.fillRect(cx - minDim * 0.3, cy - minDim * 0.1, minDim * 0.6, minDim * 0.2);
  }
  // 12. İNGİLTERE / BİRLEŞİK KRALLIK (826, ING, GB)
  else if (baseId === '826' || code === 'ING' || code === 'GB') {
    if (code === 'ING') {
      // St George's Cross (1440 Kingdom of England)
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#CE1124';
      ctx.fillRect(cx - w * 0.09, y, w * 0.18, h);
      ctx.fillRect(x, cy - h * 0.12, w, h * 0.24);
    } else {
      drawUnionJackCanton(ctx, x, y, w, h);
    }
  }
  // 13. KASTİLYA-ARAGON (KAS) & İSPANYA (724, ES) & PORTEKİZ (620, PT)
  else if (code === 'KAS') {
    // Castile-Leon-Aragon Quartered Banner
    ctx.fillStyle = '#AA151B';
    ctx.fillRect(x, y, w / 2, h / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx, y, w / 2, h / 2);
    ctx.fillRect(x, cy, w / 2, h / 2);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx, cy, w / 2, h / 2);
    // Aragon Crimson Vertical Bars in bottom-right quarter
    ctx.fillStyle = '#AA151B';
    ctx.fillRect(cx + w * 0.12, cy, w * 0.08, h / 2);
    ctx.fillRect(cx + w * 0.3, cy, w * 0.08, h / 2);
    // Castile golden castle dot in top-left quarter
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(x + w * 0.17, y + h * 0.14, w * 0.16, h * 0.22);
  } else if (baseId === '724' || code === 'ES') {
    ctx.fillStyle = '#AA151B';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F1BF00';
    ctx.fillRect(x, y + h * 0.25, w, h * 0.5);
    ctx.fillStyle = '#AA151B';
    ctx.fillRect(x + w * 0.22, cy - h * 0.12, w * 0.13, h * 0.24);
  } else if (baseId === '620' || code === 'PT') {
    ctx.fillStyle = '#046A38';
    ctx.fillRect(x, y, w * 0.4, h);
    ctx.fillStyle = '#DA291C';
    ctx.fillRect(x + w * 0.4, y, w * 0.6, h);
    ctx.fillStyle = '#FFE900';
    ctx.beginPath();
    ctx.arc(x + w * 0.4, cy, minDim * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // 14. LEHİSTAN-LİTVANYA (LEH) & POLONYA (616, PL)
  else if (code === 'LEH') {
    // Polish-Lithuanian Red-White-Red Chorągiew banner with centered golden royal escutcheon
    drawHorizontalTricolor(ctx, x, y, w, h, '#DC143C', '#FFFFFF', '#DC143C');
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(cx - w * 0.12, cy - h * 0.18, w * 0.24, h * 0.36);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(0.8, minDim * 0.07);
    ctx.strokeRect(cx - w * 0.12, cy - h * 0.18, w * 0.24, h * 0.36);
  } else if (baseId === '616' || code === 'PL') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#DC143C';
    ctx.fillRect(x, y + h / 2, w, h / 2);
  }
  // 15. UKRAYNA (804, UA), KAZAKİSTAN (398, KZ), BELARUS (112, BY), ÇEKYA (203, CZ)
  else if (baseId === '804' || code === 'UA') {
    ctx.fillStyle = '#0057B7';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#FFD700';
    ctx.fillRect(x, y + h / 2, w, h / 2);
  } else if (baseId === '398' || code === 'KZ') {
    ctx.fillStyle = '#00AFCA';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FEC50C';
    ctx.fillRect(x + w * 0.07, y, w * 0.06, h);
    ctx.beginPath();
    ctx.arc(cx + w * 0.04, cy, minDim * 0.21, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '112' || code === 'BY') {
    ctx.fillStyle = '#D22730';
    ctx.fillRect(x, y, w, h * 0.67);
    ctx.fillStyle = '#009739';
    ctx.fillRect(x, y + h * 0.67, w, h * 0.33);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w * 0.14, h);
  } else if (baseId === '203' || code === 'CZ') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#D7141A';
    ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#11457E';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(cx, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
  }
  // 16. İSKANDİNAVYA / KALMAR BİRLİĞİ (752, 578, 208, 246, 352, KAL, SE, NO)
  else if (
    baseId === '752' ||
    baseId === '578' ||
    baseId === '208' ||
    baseId === '246' ||
    baseId === '352' ||
    code === 'KAL' ||
    code === 'SE' ||
    code === 'NO'
  ) {
    const bg =
      code === 'KAL'
        ? '#FACC15'
        : baseId === '578' || code === 'NO' || baseId === '208'
        ? '#BA0C2F'
        : baseId === '352'
        ? '#02529C'
        : baseId === '246'
        ? '#FFFFFF'
        : '#006AA7';
    const cross =
      code === 'KAL'
        ? '#DC2626'
        : baseId === '578' || code === 'NO' || baseId === '246'
        ? '#00205B'
        : baseId === '352'
        ? '#DC1E35'
        : baseId === '208'
        ? '#FFFFFF'
        : '#FECC02';
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = cross;
    ctx.fillRect(x + w * 0.28, y, w * 0.14, h);
    ctx.fillRect(x, cy - h * 0.1, w, h * 0.2);
  }
  // 17. KUZEY & GÜNEY AMERİKA (US, CA, MX, AR, CL, CO, PE, BR, AZT, INK)
  else if (baseId === '840' || code === 'US') {
    ctx.fillStyle = '#B22234';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    for (let i = 1; i < 6; i += 2) {
      ctx.fillRect(x, y + (i * h) / 6, w, h / 6);
    }
    ctx.fillStyle = '#3C3B6E';
    ctx.fillRect(x, y, w * 0.48, h * 0.55);
    drawFivePointStar(ctx, x + w * 0.24, y + h * 0.27, minDim * 0.16, minDim * 0.07, '#FFFFFF');
  } else if (baseId === '124' || code === 'CA') {
    drawVerticalTricolor(ctx, x, y, w, h, '#D80621', '#FFFFFF', '#D80621');
    // Maple leaf diamond-star silhouette
    drawRegularStar(ctx, cx, cy, 7, minDim * 0.26, minDim * 0.11, '#D80621', -Math.PI / 2);
  } else if (code === 'AZT') {
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(x, y, w, h * 0.16);
    ctx.fillRect(x, y + h * 0.84, w, h * 0.16);
    drawEightPointStar(ctx, cx, cy, minDim * 0.27, '#FACC15');
  } else if (baseId === '484' || code === 'MX') {
    drawVerticalTricolor(ctx, x, y, w, h, '#006847', '#FFFFFF', '#CE1126');
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.13, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '032' || code === 'AR') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#74ACDF', '#FFFFFF', '#74ACDF');
    drawEightPointStar(ctx, cx, cy, minDim * 0.15, '#F6B40E');
  } else if (baseId === '152' || code === 'CL') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#D52B1E';
    ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#0039A6';
    ctx.fillRect(x, y, w * 0.36, h / 2);
    drawFivePointStar(ctx, x + w * 0.18, y + h * 0.25, minDim * 0.13, minDim * 0.055, '#FFFFFF');
  } else if (baseId === '170' || code === 'CO') {
    ctx.fillStyle = '#FCD116';
    ctx.fillRect(x, y, w, h * 0.5);
    ctx.fillStyle = '#003893';
    ctx.fillRect(x, y + h * 0.5, w, h * 0.25);
    ctx.fillStyle = '#CE1126';
    ctx.fillRect(x, y + h * 0.75, w, h * 0.25);
  } else if (baseId === '604' || code === 'PE') {
    drawVerticalTricolor(ctx, x, y, w, h, '#D91023', '#FFFFFF', '#D91023');
  } else if (code === 'INK') {
    // Inka Tawantinsuyu Rainbow Solar Standard
    const stripes = ['#DC2626', '#F97316', '#FACC15', '#22C55E', '#38BDF8', '#6366F1'];
    stripes.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y + (i * h) / stripes.length, w, h / stripes.length + 0.5);
    });
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '076' || code === 'BR') {
    ctx.fillStyle = '#009739';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FEDD00';
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.12);
    ctx.lineTo(x + w * 0.88, cy);
    ctx.lineTo(cx, y + h * 0.88);
    ctx.lineTo(x + w * 0.12, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#012169';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  // 18. DOĞU & GÜNEYDOĞU ASYA + OKYANUSYA (MIN, CN, SOG, JP, KR, KP, MAJ, ID, VN, TH, MY, PH, AU, NZ)
  else if (baseId === '156' || code === 'MIN' || code === 'CN') {
    ctx.fillStyle = '#DE2910';
    ctx.fillRect(x, y, w, h);
    if (code === 'MIN') {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * 0.25, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawFivePointStar(ctx, x + w * 0.24, y + h * 0.34, minDim * 0.2, minDim * 0.08, '#FFDE00');
    }
  } else if (baseId === '392' || code === 'SOG' || code === 'JP') {
    ctx.fillStyle = code === 'SOG' ? '#FEF3C7' : '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#BC002D';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.27, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '410' || code === 'KR') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    // Taegeuk
    ctx.fillStyle = '#CD2E3A';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.24, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#0047A0';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.24, 0, Math.PI);
    ctx.fill();
    // Black corner trigrams
    ctx.fillStyle = '#0F172A';
    const bx = w * 0.28;
    const by = h * 0.26;
    ctx.fillRect(cx - bx - 2, cy - by - 1, 5, 2.2);
    ctx.fillRect(cx + bx - 3, cy - by - 1, 5, 2.2);
    ctx.fillRect(cx - bx - 2, cy + by - 1, 5, 2.2);
    ctx.fillRect(cx + bx - 3, cy + by - 1, 5, 2.2);
  } else if (baseId === '408' || code === 'KP') {
    ctx.fillStyle = '#024FA2';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h * 0.18, w, h * 0.64);
    ctx.fillStyle = '#ED1C27';
    ctx.fillRect(x, y + h * 0.24, w, h * 0.52);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x + w * 0.34, cy, minDim * 0.2, 0, Math.PI * 2);
    ctx.fill();
    drawFivePointStar(ctx, x + w * 0.34, cy, minDim * 0.16, minDim * 0.065, '#ED1C27');
  } else if (code === 'MAJ') {
    // Majapahit 7 red-and-white stripes
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#CE1126' : '#FFFFFF';
      ctx.fillRect(x, y + (i * h) / 7, w, h / 7 + 0.4);
    }
  } else if (baseId === '360' || code === 'ID') {
    ctx.fillStyle = '#FF0000';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h / 2, w, h / 2);
  } else if (baseId === '704' || code === 'VN') {
    ctx.fillStyle = '#DA251D';
    ctx.fillRect(x, y, w, h);
    drawFivePointStar(ctx, cx, cy, minDim * 0.28, minDim * 0.11, '#FFFF00');
  } else if (baseId === '764' || code === 'TH') {
    ctx.fillStyle = '#A51931';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F4F5F8';
    ctx.fillRect(x, y + h * 0.18, w, h * 0.64);
    ctx.fillStyle = '#2D2A4A';
    ctx.fillRect(x, y + h * 0.34, w, h * 0.32);
  } else if (baseId === '458' || code === 'MY') {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#CC0001' : '#FFFFFF';
      ctx.fillRect(x, y + (i * h) / 6, w, h / 6 + 0.4);
    }
    ctx.fillStyle = '#010066';
    ctx.fillRect(x, y, w * 0.5, h * 0.55);
    drawCrescentAndStar(ctx, x + w * 0.24, y + h * 0.28, minDim * 0.18, '#FFCC00', '#010066', 8);
  } else if (baseId === '608' || code === 'PH') {
    ctx.fillStyle = '#0038A8';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#CE1126';
    ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.45, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    drawEightPointStar(ctx, x + w * 0.17, cy, minDim * 0.14, '#FCD116');
  } else if (baseId === '036' || code === 'AU' || baseId === '554' || code === 'NZ') {
    ctx.fillStyle = '#012169';
    ctx.fillRect(x, y, w, h);
    drawUnionJackCanton(ctx, x, y, w * 0.48, h * 0.52);
    const starCol = baseId === '554' || code === 'NZ' ? '#C8102E' : '#FFFFFF';
    drawFivePointStar(ctx, x + w * 0.74, y + h * 0.25, minDim * 0.1, minDim * 0.04, starCol);
    drawFivePointStar(ctx, x + w * 0.85, y + h * 0.45, minDim * 0.09, minDim * 0.036, starCol);
    drawFivePointStar(ctx, x + w * 0.74, y + h * 0.76, minDim * 0.11, minDim * 0.045, starCol);
    if (baseId === '036' || code === 'AU') {
      drawFivePointStar(ctx, x + w * 0.24, y + h * 0.76, minDim * 0.14, minDim * 0.06, '#FFFFFF');
    }
  }
  // 19. GÜNEY ASYA (DEL, 356/IN, 050/BD)
  else if (baseId === '356' || code === 'DEL' || code === 'IN') {
    if (code === 'DEL') {
      ctx.fillStyle = '#047857';
      ctx.fillRect(x, y, w, h);
      drawCrescentAndStar(ctx, cx, cy, minDim * 0.28, '#FACC15', '#047857', 8);
    } else {
      drawHorizontalTricolor(ctx, x, y, w, h, '#FF9933', '#FFFFFF', '#138808');
      ctx.strokeStyle = '#000080';
      ctx.lineWidth = Math.max(0.8, minDim * 0.07);
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (baseId === '050' || code === 'BD') {
    ctx.fillStyle = '#006A4E';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F42A41';
    ctx.beginPath();
    ctx.arc(cx - w * 0.04, cy, minDim * 0.27, 0, Math.PI * 2);
    ctx.fill();
  }
  // 20. İSRAİL (376, IL)
  else if (baseId === '376' || code === 'IL') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#0038B8';
    ctx.fillRect(x, y + h * 0.13, w, h * 0.13);
    ctx.fillRect(x, y + h * 0.74, w, h * 0.13);
    drawStarOfDavid(ctx, cx, cy, minDim * 0.2, '#0038B8');
  }
  // 21. AFRİKA (HAB/231/ET, MAL, ZIM/710/ZA, 566/NG)
  else if (code === 'HAB' || baseId === '231' || code === 'ET') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#078930', '#FCDD09', '#DA121A');
    ctx.fillStyle = code === 'HAB' ? '#B45309' : '#0F47AF';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.17, 0, Math.PI * 2);
    ctx.fill();
    drawFivePointStar(ctx, cx, cy, minDim * 0.13, minDim * 0.055, '#FCDD09');
  } else if (code === 'MAL') {
    // Mali & Songhay Imperial Gold/Crimson/Emerald Standard
    drawVerticalTricolor(ctx, x, y, w, h, '#14B53A', '#FCD116', '#CE1126');
    drawEightPointStar(ctx, cx, cy, minDim * 0.19, '#78350F');
  } else if (code === 'ZIM') {
    // Kilwa & Great Zimbabwe Banner
    ctx.fillStyle = '#006400';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFD200';
    ctx.fillRect(x, cy - h * 0.14, w, h * 0.28);
    ctx.fillStyle = '#D40000';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.38, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    drawFivePointStar(ctx, x + w * 0.14, cy, minDim * 0.12, minDim * 0.05, '#FFD200');
  } else if (baseId === '710' || code === 'ZA') {
    ctx.fillStyle = '#E03C31';
    ctx.fillRect(x, y, w, h * 0.42);
    ctx.fillStyle = '#001489';
    ctx.fillRect(x, y + h * 0.58, w, h * 0.42);
    ctx.fillStyle = '#007749';
    ctx.fillRect(x, y + h * 0.36, w, h * 0.28);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(cx, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.15);
    ctx.lineTo(cx * 0.78, cy);
    ctx.lineTo(x, y + h * 0.85);
    ctx.closePath();
    ctx.fill();
  } else if (baseId === '566' || code === 'NG') {
    drawVerticalTricolor(ctx, x, y, w, h, '#008751', '#FFFFFF', '#008751');
  }
  // 22. İSLAM ÜLKELERİ & KÖRFEZ (SA, PK, MAG, AE, KW, QA, OM, JO, LY, DZ, MA, TN, UZ, TM)
  else if (
    baseId === '784' ||
    baseId === '414' ||
    baseId === '400' ||
    code === 'AE' ||
    code === 'KW' ||
    code === 'JO'
  ) {
    drawHorizontalTricolor(ctx, x, y, w, h, '#00732F', '#FFFFFF', '#000000');
    ctx.fillStyle = '#FF0000';
    if (baseId === '784' || code === 'AE') {
      ctx.fillRect(x, y, w * 0.26, h);
    } else {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w * 0.36, cy);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
    }
  } else if (
    baseId === '682' ||
    baseId === '586' ||
    baseId === '012' ||
    baseId === '504' ||
    baseId === '788' ||
    baseId === '434' ||
    code === 'SA' ||
    code === 'PK' ||
    code === 'MAG'
  ) {
    const bg = baseId === '504' || baseId === '788' ? '#C1272D' : '#006C35';
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    if (baseId === '586' || code === 'PK') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y, w * 0.25, h);
      drawCrescentAndStar(ctx, cx + w * 0.1, cy, minDim * 0.26, '#FFFFFF', bg, 5);
    } else if (baseId === '504') {
      // Morocco red with green pentagram star
      drawFivePointStar(ctx, cx, cy, minDim * 0.25, minDim * 0.1, '#006233');
    } else {
      drawCrescentAndStar(ctx, cx, cy, minDim * 0.28, '#FFFFFF', bg, 5);
    }
  }
  // 22B. GENİŞLETİLMİŞ MODERN ÜLKE BAYRAKLARI (Avrupa, Asya, Afrika, Amerika)
  else if (baseId === '191') {
    // Hırvatistan
    drawHorizontalTricolor(ctx, x, y, w, h, '#FF0000', '#FFFFFF', '#171796');
    ctx.fillStyle = '#FF0000';
    ctx.fillRect(cx - minDim * 0.14, cy - minDim * 0.14, minDim * 0.28, minDim * 0.28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - minDim * 0.14, cy - minDim * 0.14, minDim * 0.14, minDim * 0.14);
    ctx.fillRect(cx, cy, minDim * 0.14, minDim * 0.14);
  } else if (baseId === '268') {
    // Gürcistan
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FF0000';
    ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
    for (const [qx, qy] of [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]]) {
      ctx.fillRect(x + w * qx - 1.5, y + h * qy - 3, 3, 6);
      ctx.fillRect(x + w * qx - 3, y + h * qy - 1.5, 6, 3);
    }
  } else if (baseId === '417') {
    // Kırgızistan
    ctx.fillStyle = '#E8112D';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFEF00';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '196') {
    // Kıbrıs
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D57800';
    ctx.beginPath();
    ctx.ellipse(cx, cy - h * 0.04, w * 0.22, h * 0.14, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4E5B31';
    ctx.fillRect(cx - w * 0.14, cy + h * 0.16, w * 0.28, h * 0.06);
  } else if (baseId === '192') {
    // Küba
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#002A8F' : '#FFFFFF';
      ctx.fillRect(x, y + (i * h) / 5, w, h / 5 + 0.5);
    }
    ctx.fillStyle = '#CF142B';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.44, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    drawFivePointStar(ctx, x + w * 0.16, cy, minDim * 0.15, minDim * 0.06, '#FFFFFF');
  } else if (baseId === '275' || baseId === '729') {
    // Filistin & Sudan
    drawHorizontalTricolor(
      ctx, x, y, w, h,
      baseId === '275' ? '#000000' : '#D21034',
      '#FFFFFF',
      baseId === '275' ? '#007A3D' : '#000000'
    );
    ctx.fillStyle = baseId === '275' ? '#CE1126' : '#007229';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.38, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
  } else if (baseId === '422') {
    // Lübnan
    ctx.fillStyle = '#ED1C24';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h * 0.25, w, h * 0.5);
    ctx.fillStyle = '#00A651';
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.3);
    ctx.lineTo(cx + w * 0.12, y + h * 0.68);
    ctx.lineTo(cx - w * 0.12, y + h * 0.68);
    ctx.closePath();
    ctx.fill();
  } else if (baseId === '440') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#FDB913', '#006A44', '#C1272D');
  } else if (baseId === '428') {
    ctx.fillStyle = '#9E3039';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h * 0.4, w, h * 0.2);
  } else if (baseId === '233') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#0072CE', '#000000', '#FFFFFF');
  } else if (baseId === '158') {
    // Tayvan
    ctx.fillStyle = '#FE0000';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#000095';
    ctx.fillRect(x, y, w * 0.5, h * 0.5);
    drawEightPointStar(ctx, x + w * 0.25, y + h * 0.25, minDim * 0.16, '#FFFFFF');
  } else if (baseId === '144') {
    // Sri Lanka
    ctx.fillStyle = '#FFBE29';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#00534E';
    ctx.fillRect(x + w * 0.05, y + h * 0.1, w * 0.14, h * 0.8);
    ctx.fillStyle = '#EB7400';
    ctx.fillRect(x + w * 0.19, y + h * 0.1, w * 0.14, h * 0.8);
    ctx.fillStyle = '#8D153A';
    ctx.fillRect(x + w * 0.38, y + h * 0.1, w * 0.57, h * 0.8);
  } else if (baseId === '008') {
    // Arnavutluk
    ctx.fillStyle = '#E41E20';
    ctx.fillRect(x, y, w, h);
    drawEightPointStar(ctx, cx, cy, minDim * 0.24, '#000000');
  } else if (baseId === '499') {
    // Karadağ
    ctx.fillStyle = '#C40308';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = Math.max(1.2, minDim * 0.09);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    drawFivePointStar(ctx, cx, cy, minDim * 0.2, minDim * 0.09, '#D4AF37');
  } else if (baseId === '608') {
    // Filipinler
    ctx.fillStyle = '#0038A8';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#CE1126';
    ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.4, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    drawEightPointStar(ctx, x + w * 0.15, cy, minDim * 0.15, '#FCD116');
  } else if (baseId === '068') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#D52B1E', '#F9E300', '#007934');
  } else if (baseId === '050') {
    ctx.fillStyle = '#006A4E';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#F42A41';
    ctx.beginPath();
    ctx.arc(cx - w * 0.04, cy, minDim * 0.27, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '218') {
    ctx.fillStyle = '#FFD100';
    ctx.fillRect(x, y, w, h * 0.5);
    ctx.fillStyle = '#0033A0';
    ctx.fillRect(x, y + h * 0.5, w, h * 0.25);
    ctx.fillStyle = '#EF3340';
    ctx.fillRect(x, y + h * 0.75, w, h * 0.25);
  } else if (baseId === '404') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#000000', '#BB0000', '#006600');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h * 0.31, w, h * 0.04);
    ctx.fillRect(x, y + h * 0.65, w, h * 0.04);
  } else if (baseId === '288') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#CE1126', '#FCD116', '#006B3F');
    drawFivePointStar(ctx, cx, cy, minDim * 0.16, minDim * 0.07, '#000000');
  } else if (baseId === '180') {
    ctx.fillStyle = '#007FFF';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#F7D618';
    ctx.lineWidth = Math.max(2, minDim * 0.24);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y);
    ctx.stroke();
    ctx.strokeStyle = '#CE1021';
    ctx.lineWidth = Math.max(1.2, minDim * 0.14);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y);
    ctx.stroke();
    drawFivePointStar(ctx, x + w * 0.2, y + h * 0.24, minDim * 0.14, minDim * 0.06, '#F7D618');
  } else if (baseId === '116') {
    ctx.fillStyle = '#032EA1';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#E00025';
    ctx.fillRect(x, y + h * 0.25, w, h * 0.5);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - w * 0.16, cy - h * 0.1, w * 0.32, h * 0.2);
  } else if (baseId === '120') {
    drawVerticalTricolor(ctx, x, y, w, h, '#007A5E', '#CE1126', '#FCD116');
    drawFivePointStar(ctx, cx, cy, minDim * 0.15, minDim * 0.06, '#FCD116');
  } else if (baseId === '214') {
    ctx.fillStyle = '#002D62';
    ctx.fillRect(x, y, w / 2, h / 2);
    ctx.fillRect(x + w / 2, y + h / 2, w / 2, h / 2);
    ctx.fillStyle = '#CE1126';
    ctx.fillRect(x + w / 2, y, w / 2, h / 2);
    ctx.fillRect(x, y + h / 2, w / 2, h / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
  } else if (baseId === '516' || baseId === '834') {
    // Namibya & Tanzanya
    ctx.fillStyle = baseId === '516' ? '#003580' : '#1EB53A';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = baseId === '516' ? '#009543' : '#00A3DD';
    ctx.beginPath();
    ctx.moveTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = baseId === '516' ? '#D21034' : '#000000';
    ctx.lineWidth = Math.max(2, minDim * 0.2);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y);
    ctx.stroke();
  } else if (baseId === '894') {
    ctx.fillStyle = '#198A00';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DE2010';
    ctx.fillRect(x + w * 0.67, y + h * 0.45, w * 0.11, h * 0.55);
    ctx.fillStyle = '#000000';
    ctx.fillRect(x + w * 0.78, y + h * 0.45, w * 0.11, h * 0.55);
    ctx.fillStyle = '#EF7D00';
    ctx.fillRect(x + w * 0.89, y + h * 0.45, w * 0.11, h * 0.55);
  } else if (baseId === '716') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#006400', '#FFD200', '#D40000');
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.36, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    drawFivePointStar(ctx, x + w * 0.13, cy, minDim * 0.13, minDim * 0.05, '#D40000');
  } else if (baseId === '024') {
    ctx.fillStyle = '#CC092F';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#000000';
    ctx.fillRect(x, y + h / 2, w, h / 2);
    drawFivePointStar(ctx, cx, cy, minDim * 0.18, minDim * 0.08, '#FFCB00');
  } else if (baseId === '466' || baseId === '324' || baseId === '686') {
    // Mali, Gine, Senegal
    if (baseId === '324') {
      drawVerticalTricolor(ctx, x, y, w, h, '#CE1126', '#FCD116', '#009460');
    } else {
      drawVerticalTricolor(ctx, x, y, w, h, '#14B53A', '#FCD116', '#CE1126');
      if (baseId === '686') {
        drawFivePointStar(ctx, cx, cy, minDim * 0.15, minDim * 0.06, '#00853F');
      }
    }
  } else if (baseId === '148') {
    drawVerticalTricolor(ctx, x, y, w, h, '#002664', '#FECB00', '#C60C30');
  } else if (baseId === '562') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#E05206', '#FFFFFF', '#0DB02B');
    ctx.fillStyle = '#E05206';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '728') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#000000', '#DA121A', '#078930');
    ctx.fillStyle = '#0F47AF';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w * 0.38, cy);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    drawFivePointStar(ctx, x + w * 0.14, cy, minDim * 0.13, minDim * 0.05, '#FCDD09');
  } else if (baseId === '706') {
    ctx.fillStyle = '#4189DD';
    ctx.fillRect(x, y, w, h);
    drawFivePointStar(ctx, cx, cy, minDim * 0.25, minDim * 0.1, '#FFFFFF');
  } else if (baseId === '450') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w * 0.34, h);
    ctx.fillStyle = '#FC3D32';
    ctx.fillRect(x + w * 0.34, y, w * 0.66, h / 2);
    ctx.fillStyle = '#007E3A';
    ctx.fillRect(x + w * 0.34, y + h / 2, w * 0.66, h / 2);
  } else if (baseId === '384') {
    drawVerticalTricolor(ctx, x, y, w, h, '#F77F00', '#FFFFFF', '#009E60');
  } else if (baseId === '498') {
    drawVerticalTricolor(ctx, x, y, w, h, '#0046AE', '#FFD200', '#CC092F');
  } else if (baseId === '051') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#D90012', '#0033A0', '#F2A800');
  } else if (baseId === '795') {
    ctx.fillStyle = '#00843D';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D22630';
    ctx.fillRect(x + w * 0.16, y, w * 0.14, h);
    drawCrescentAndStar(ctx, cx + w * 0.08, cy - h * 0.12, minDim * 0.18, '#FFFFFF', '#00843D', 5);
  } else if (baseId === '762') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#CC0000', '#FFFFFF', '#006600');
    drawFivePointStar(ctx, cx, cy, minDim * 0.13, minDim * 0.05, '#F8C300');
  } else if (baseId === '112') {
    ctx.fillStyle = '#C8313E';
    ctx.fillRect(x, y, w, h * 0.67);
    ctx.fillStyle = '#4AA657';
    ctx.fillRect(x, y + h * 0.67, w, h * 0.33);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w * 0.12, h);
  } else if (baseId === '703' || baseId === '705') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#FFFFFF', '#0B4EA2', '#EE1C25');
    ctx.fillStyle = '#EE1C25';
    ctx.fillRect(x + w * 0.22, cy - h * 0.16, w * 0.16, h * 0.32);
  } else if (baseId === '807') {
    // Kuzey Makedonya
    ctx.fillStyle = '#D20000';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FFE600';
    ctx.lineWidth = Math.max(1.2, minDim * 0.1);
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y); ctx.lineTo(x, y + h);
    ctx.moveTo(cx, y); ctx.lineTo(cx, y + h);
    ctx.moveTo(x, cy); ctx.lineTo(x + w, cy);
    ctx.stroke();
    ctx.fillStyle = '#FFE600';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.17, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '383') {
    // Kosova
    ctx.fillStyle = '#244AA5';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D0A650';
    ctx.beginPath();
    ctx.moveTo(cx, cy - h * 0.14);
    ctx.lineTo(cx + w * 0.14, cy + h * 0.16);
    ctx.lineTo(cx - w * 0.14, cy + h * 0.16);
    ctx.closePath();
    ctx.fill();
  } else if (baseId === '858') {
    // Uruguay
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#0038A8';
    for (let i = 1; i < 9; i += 2) ctx.fillRect(x, y + (i * h) / 9, w, h / 9);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w * 0.38, (5 * h) / 9);
    ctx.fillStyle = '#FCD116';
    ctx.beginPath();
    ctx.arc(x + w * 0.19, y + (2.5 * h) / 9, minDim * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '600' || baseId === '442') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#D52B1E', '#FFFFFF', baseId === '442' ? '#00A1DE' : '#0038A8');
  } else if (baseId === '591') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D21034';
    ctx.fillRect(x + w / 2, y, w / 2, h / 2);
    ctx.fillStyle = '#005293';
    ctx.fillRect(x, y + h / 2, w / 2, h / 2);
  } else if (baseId === '188') {
    ctx.fillStyle = '#002B7F';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y + h * 0.18, w, h * 0.64);
    ctx.fillStyle = '#CE1126';
    ctx.fillRect(x, y + h * 0.34, w, h * 0.32);
  } else if (baseId === '320') {
    drawVerticalTricolor(ctx, x, y, w, h, '#4997D0', '#FFFFFF', '#4997D0');
  } else if (baseId === '340' || baseId === '222' || baseId === '558') {
    drawHorizontalTricolor(ctx, x, y, w, h, '#0073CF', '#FFFFFF', '#0073CF');
  } else if (baseId === '388') {
    // Jamaika
    ctx.fillStyle = '#009B3A';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(cx, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w, y); ctx.lineTo(cx, cy); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#FED100';
    ctx.lineWidth = Math.max(1.5, minDim * 0.15);
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y); ctx.lineTo(x, y + h);
    ctx.stroke();
  } else if (baseId === '332') {
    ctx.fillStyle = '#00209F';
    ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#D21034';
    ctx.fillRect(x, y + h / 2, w, h / 2);
  } else if (baseId === '352') {
    ctx.fillStyle = '#02529C';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + w * 0.28, y, w * 0.16, h);
    ctx.fillRect(x, cy - h * 0.12, w, h * 0.24);
    ctx.fillStyle = '#DC1E35';
    ctx.fillRect(x + w * 0.32, y, w * 0.08, h);
    ctx.fillRect(x, cy - h * 0.06, w, h * 0.12);
  } else if (baseId === '496') {
    drawVerticalTricolor(ctx, x, y, w, h, '#DA2032', '#0066B3', '#DA2032');
    ctx.fillStyle = '#FFD900';
    ctx.fillRect(x + w * 0.1, cy - h * 0.2, w * 0.12, h * 0.4);
  } else if (baseId === '418') {
    ctx.fillStyle = '#CE1126';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#002868';
    ctx.fillRect(x, y + h * 0.25, w, h * 0.5);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, minDim * 0.18, 0, Math.PI * 2);
    ctx.fill();
  } else if (baseId === '096') {
    ctx.fillStyle = '#F7E017';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, minDim * 0.16);
    ctx.beginPath(); ctx.moveTo(x, y + h * 0.2); ctx.lineTo(x + w, y + h * 0.65); ctx.stroke();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = Math.max(1.5, minDim * 0.16);
    ctx.beginPath(); ctx.moveTo(x, y + h * 0.36); ctx.lineTo(x + w, y + h * 0.82); ctx.stroke();
  }
  // 22B. COMPLETE AUTHENTIC FLAGS FOR ALL REMAINING 1440 / 1934 / 2026 & STRATEGIC ISLAND NATIONS
  else if (code === 'ISK' || baseId === '905') {
    // Scotland (1440): Blue field with White St. Andrew's Saltire
    ctx.fillStyle = '#005EB8'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(2, minDim * 0.2);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.stroke();
  } else if (code === 'SIB' || baseId === '903') {
    // Sibir & Manchuria Khanate (1440): Deep Indigo banner with golden steppe crescent & borders
    ctx.fillStyle = '#1E3A5F'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#EAB308'; ctx.fillRect(x, y, w, h * 0.14); ctx.fillRect(x, y + h * 0.86, w, h * 0.14);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.26, '#F8FAFC', '#1E3A5F', 8);
  } else if (code === 'VIJ' || baseId === '904') {
    // Vijayanagara Empire (1440): Saffron banner with golden sun & crescent
    ctx.fillStyle = '#D97706'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.24, 0, Math.PI * 2); ctx.fill();
    drawEightPointStar(ctx, cx, cy, minDim * 0.18, '#B45309');
  } else if (code === 'APA' || baseId === '906') {
    // Plains & Apache Confederations (1440): Terracotta with turquoise & ochre diamond
    ctx.fillStyle = '#9A3412'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#0D9488'; ctx.fillRect(x, y + h * 0.36, w, h * 0.28);
    drawEightPointStar(ctx, cx, cy, minDim * 0.22, '#FDE047');
  } else if (code === 'TUP' || baseId === '907') {
    // Tupinambá (1440): Forest Green with crimson feather band and gold sun
    ctx.fillStyle = '#166534'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#DC2626'; ctx.fillRect(x, y + h * 0.38, w, h * 0.24);
    ctx.fillStyle = '#FACC15'; ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (baseId === '470' || code === 'MT') {
    // Malta: White hoist, Red fly with George Cross in canton
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w / 2, h);
    ctx.fillStyle = '#CF142B'; ctx.fillRect(x + w / 2, y, w / 2, h);
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(x + w * 0.12, y + h * 0.14, w * 0.12, h * 0.06);
    ctx.fillRect(x + w * 0.15, y + h * 0.11, w * 0.06, h * 0.12);
  } else if (baseId === '702' || code === 'SG') {
    // Singapore: Red over White with crescent & 5 stars in canton
    ctx.fillStyle = '#EF3340'; ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y + h / 2, w, h / 2);
    drawCrescentAndStar(ctx, x + w * 0.24, y + h * 0.25, minDim * 0.18, '#FFFFFF', '#EF3340', 5);
  } else if (baseId === '048') {
    // Bahrain: White hoist with serrated edge, Red fly
    ctx.fillStyle = '#CE1126'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w * 0.3, h);
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, y + (i * h) / 5);
      ctx.lineTo(x + w * 0.42, y + ((i + 0.5) * h) / 5);
      ctx.lineTo(x + w * 0.3, y + ((i + 1) * h) / 5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (baseId === '292') {
    // Gibraltar: White top (2/3) with red castle, Red bottom (1/3)
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w, h * 0.66);
    ctx.fillStyle = '#DA000C'; ctx.fillRect(x, y + h * 0.66, w, h * 0.34);
    ctx.fillStyle = '#DA000C'; ctx.fillRect(cx - w * 0.16, y + h * 0.22, w * 0.32, h * 0.38);
    ctx.fillStyle = '#FACC15'; ctx.fillRect(cx - w * 0.03, y + h * 0.62, w * 0.06, h * 0.22);
  } else if (baseId === '688') {
    // Serbia: Red-Blue-White horizontal tricolor with royal crest
    drawHorizontalTricolor(ctx, x, y, w, h, '#C6363C', '#0C4076', '#FFFFFF');
    ctx.fillStyle = '#FACC15'; ctx.fillRect(x + w * 0.26, cy - h * 0.18, w * 0.14, h * 0.34);
  } else if (baseId === '070') {
    // Bosnia and Herzegovina: Navy with yellow triangle and diagonal white stars
    ctx.fillStyle = '#002395'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FECB00';
    ctx.beginPath(); ctx.moveTo(x + w * 0.28, y); ctx.lineTo(x + w * 0.78, y); ctx.lineTo(x + w * 0.78, y + h); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 4; i++) {
      drawFivePointStar(ctx, x + w * (0.24 + i * 0.13), y + h * (0.15 + i * 0.22), minDim * 0.08, minDim * 0.035, '#FFFFFF');
    }
  } else if (baseId === '90160') {
    // TRNC (Kuzey Kıbrıs): White field with 2 red stripes and red crescent-star
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#E30A17';
    ctx.fillRect(x, y + h * 0.1, w, h * 0.12);
    ctx.fillRect(x, y + h * 0.78, w, h * 0.12);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.22, '#E30A17', '#FFFFFF', 5);
  } else if (baseId === '90174') {
    // Kosovo: Blue field with golden silhouette and 6 white stars
    ctx.fillStyle = '#244AA5'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D0A650';
    ctx.beginPath(); ctx.moveTo(cx, cy - h * 0.12); ctx.lineTo(cx + w * 0.15, cy + h * 0.06); ctx.lineTo(cx, cy + h * 0.24); ctx.lineTo(cx - w * 0.14, cy + h * 0.06); ctx.closePath(); ctx.fill();
    for (let i = -2; i <= 2; i++) {
      drawFivePointStar(ctx, cx + i * w * 0.09, y + h * 0.22, minDim * 0.065, minDim * 0.03, '#FFFFFF');
    }
  } else if (baseId === '860') {
    // Uzbekistan: Blue-White-Green with thin red fimbriations & white crescent
    drawHorizontalTricolor(ctx, x, y, w, h, '#0099B5', '#FFFFFF', '#1EB53A');
    ctx.fillStyle = '#CE1126';
    ctx.fillRect(x, y + h * 0.32, w, h * 0.04);
    ctx.fillRect(x, y + h * 0.64, w, h * 0.04);
    drawCrescentAndStar(ctx, x + w * 0.18, y + h * 0.16, minDim * 0.12, '#FFFFFF', '#0099B5', 5);
  } else if (baseId === '862') {
    // Venezuela: Yellow-Blue-Red tricolor with white star arc
    drawHorizontalTricolor(ctx, x, y, w, h, '#FCE300', '#0033A0', '#CF142B');
    for (let i = -2; i <= 2; i++) {
      drawFivePointStar(ctx, cx + i * w * 0.09, cy + Math.abs(i) * h * 0.025, minDim * 0.06, minDim * 0.025, '#FFFFFF');
    }
  } else if (baseId === '634') {
    // Qatar: White hoist with serrated edge, Maroon fly
    ctx.fillStyle = '#8D1B3D'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, w * 0.28, h);
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.28, y + (i * h) / 6);
      ctx.lineTo(x + w * 0.38, y + ((i + 0.5) * h) / 6);
      ctx.lineTo(x + w * 0.28, y + ((i + 1) * h) / 6);
      ctx.closePath(); ctx.fill();
    }
  } else if (baseId === '512') {
    // Oman: White-Red-Green horizontal with Red vertical hoist
    drawHorizontalTricolor(ctx, x, y, w, h, '#FFFFFF', '#DB161B', '#008000');
    ctx.fillStyle = '#DB161B'; ctx.fillRect(x, y, w * 0.28, h);
    drawEightPointStar(ctx, x + w * 0.14, y + h * 0.24, minDim * 0.1, '#FFFFFF');
  } else if (baseId === '887') {
    // Yemen: Red-White-Black horizontal tricolor
    drawHorizontalTricolor(ctx, x, y, w, h, '#CE1126', '#FFFFFF', '#000000');
  } else if (baseId === '004') {
    // Afghanistan: Black-Red-Green vertical tricolor with gold emblem
    drawVerticalTricolor(ctx, x, y, w, h, '#000000', '#BF0000', '#009900');
    ctx.fillStyle = '#FACC15'; ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.14, 0, Math.PI * 2); ctx.fill();
  } else if (baseId === '524') {
    // Nepal: Crimson with navy border and white sun/moon
    ctx.fillStyle = '#DC143C'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#003893'; ctx.lineWidth = Math.max(1.5, minDim * 0.12); ctx.strokeRect(x, y, w, h);
    drawEightPointStar(ctx, cx, y + h * 0.68, minDim * 0.16, '#FFFFFF');
    drawCrescentAndStar(ctx, cx, y + h * 0.3, minDim * 0.14, '#FFFFFF', '#DC143C', 5);
  } else if (baseId === '064') {
    // Bhutan: Saffron/Orange diagonal with white dragon emblem
    ctx.fillStyle = '#FFCC33'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FF4E12';
    ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (baseId === '430') {
    // Liberia: Red & white stripes with blue canton & white star
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#BF0A30' : '#FFFFFF';
      ctx.fillRect(x, y + (i * h) / 7, w, h / 7 + 0.5);
    }
    ctx.fillStyle = '#002868'; ctx.fillRect(x, y, w * 0.42, h * 0.52);
    drawFivePointStar(ctx, x + w * 0.21, y + h * 0.26, minDim * 0.16, minDim * 0.065, '#FFFFFF');
  } else if (baseId === '044') {
    // Bahamas: Aquamarine-Yellow-Aquamarine with black hoist triangle
    drawHorizontalTricolor(ctx, x, y, w, h, '#00778B', '#FFC72C', '#00778B');
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.4, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
  } else if (baseId === '072') {
    // Botswana: Sky blue with black white-bordered center stripe
    ctx.fillStyle = '#75AADB'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y + h * 0.34, w, h * 0.32);
    ctx.fillStyle = '#000000'; ctx.fillRect(x, y + h * 0.4, w, h * 0.2);
  } else if (baseId === '108') {
    // Burundi: White saltire over red/green with white center disc & 3 red stars
    ctx.fillStyle = '#CE1126'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1EB53A';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(cx, cy); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(1.5, minDim * 0.14);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.22, 0, Math.PI * 2); ctx.fill();
  } else if (baseId === '140') {
    // Central African Republic: 4 horizontal stripes + central red vertical band
    const stripes = ['#003082', '#FFFFFF', '#289728', '#FFCE00'];
    stripes.forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(x, y + (i * h) / 4, w, h / 4 + 0.5); });
    ctx.fillStyle = '#D21034'; ctx.fillRect(cx - w * 0.08, y, w * 0.16, h);
    drawFivePointStar(ctx, x + w * 0.16, y + h * 0.13, minDim * 0.09, minDim * 0.04, '#FFCE00');
  } else if (baseId === '226') {
    // Equatorial Guinea: Green-White-Red with blue hoist triangle
    drawHorizontalTricolor(ctx, x, y, w, h, '#3E9A00', '#FFFFFF', '#E32118');
    ctx.fillStyle = '#0073CE';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.32, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
  } else if (baseId === '232') {
    // Eritrea: Green top, Blue bottom, Red hoist triangle with gold emblem
    ctx.fillStyle = '#4189DD'; ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#12AD2B'; ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#EA0437';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFC726'; ctx.beginPath(); ctx.arc(x + w * 0.24, cy, minDim * 0.16, 0, Math.PI * 2); ctx.fill();
  } else if (baseId === '238' || baseId === '242') {
    // Falkland Islands / Fiji: Blue ensign with Union Jack canton
    ctx.fillStyle = baseId === '242' ? '#68BFE5' : '#012169';
    ctx.fillRect(x, y, w, h);
    drawUnionJackCanton(ctx, x, y, w * 0.5, h * 0.52);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x + w * 0.68, cy - h * 0.15, w * 0.16, h * 0.3);
  } else if (baseId === '260' || baseId === '540') {
    // French Overseas Territories: Blue with French Tricolor canton
    ctx.fillStyle = '#002395'; ctx.fillRect(x, y, w, h);
    drawVerticalTricolor(ctx, x, y, w * 0.45, h * 0.48, '#002395', '#FFFFFF', '#ED2939');
    drawFivePointStar(ctx, x + w * 0.74, cy + h * 0.1, minDim * 0.14, minDim * 0.06, '#FFFFFF');
  } else if (baseId === '262') {
    // Djibouti: Light Blue over Green with white hoist triangle & red star
    ctx.fillStyle = '#6AB2E7'; ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#12AD2B'; ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.45, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    drawFivePointStar(ctx, x + w * 0.17, cy, minDim * 0.12, minDim * 0.05, '#D7141A');
  } else if (baseId === '266') {
    // Gabon: Green-Yellow-Blue horizontal tricolor
    drawHorizontalTricolor(ctx, x, y, w, h, '#009E60', '#FCD116', '#3A75C4');
  } else if (baseId === '270') {
    // Gambia: Red-White-Blue-White-Green
    ctx.fillStyle = '#CE1126'; ctx.fillRect(x, y, w, h * 0.34);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y + h * 0.34, w, h * 0.32);
    ctx.fillStyle = '#0C1C8C'; ctx.fillRect(x, y + h * 0.4, w, h * 0.2);
    ctx.fillStyle = '#3A7728'; ctx.fillRect(x, y + h * 0.66, w, h * 0.34);
  } else if (baseId === '328') {
    // Guyana: Green with yellow arrowhead and red hoist triangle
    ctx.fillStyle = '#009E49'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FCD116';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.95, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#CE1126';
    ctx.beginPath(); ctx.moveTo(x, y + h * 0.08); ctx.lineTo(x + w * 0.46, cy); ctx.lineTo(x, y + h * 0.92); ctx.closePath(); ctx.fill();
  } else if (baseId === '426') {
    // Lesotho: Blue-White-Green horizontal with black Mokorotlo
    drawHorizontalTricolor(ctx, x, y, w, h, '#00209F', '#FFFFFF', '#009543');
    ctx.fillStyle = '#000000'; ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.12, 0, Math.PI * 2); ctx.fill();
  } else if (baseId === '454') {
    // Malawi: Black-Red-Green with red rising sun
    drawHorizontalTricolor(ctx, x, y, w, h, '#000000', '#CE1126', '#339E35');
    ctx.fillStyle = '#CE1126'; ctx.beginPath(); ctx.arc(cx, y + h * 0.34, minDim * 0.16, Math.PI, 0); ctx.fill();
  } else if (baseId === '478') {
    // Mauritania: Green with red top/bottom bands and golden crescent & star
    ctx.fillStyle = '#00A95C'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#D01C1F'; ctx.fillRect(x, y, w, h * 0.15); ctx.fillRect(x, y + h * 0.85, w, h * 0.15);
    drawCrescentAndStar(ctx, cx, cy, minDim * 0.22, '#FFD700', '#00A95C', 5);
  } else if (baseId === '508') {
    // Mozambique: Green-Black-Yellow horizontal with red hoist triangle & gold star
    drawHorizontalTricolor(ctx, x, y, w, h, '#007168', '#000000', '#FCE100');
    ctx.fillStyle = '#D21034';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.4, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    drawFivePointStar(ctx, x + w * 0.15, cy, minDim * 0.14, minDim * 0.06, '#FCE100');
  } else if (baseId === '548') {
    // Vanuatu: Red over Green with black/yellow Y-band
    ctx.fillStyle = '#D21034'; ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#009543'; ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.42, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FDCE12'; ctx.fillRect(x + w * 0.35, cy - h * 0.08, w * 0.65, h * 0.16);
  } else if (baseId === '598') {
    // Papua New Guinea: Red top-right, Black bottom-left with yellow bird & white stars
    ctx.fillStyle = '#000000'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#CE1126';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
    drawFivePointStar(ctx, x + w * 0.72, y + h * 0.32, minDim * 0.18, minDim * 0.08, '#FCD116');
    drawFivePointStar(ctx, x + w * 0.25, y + h * 0.68, minDim * 0.11, minDim * 0.05, '#FFFFFF');
  } else if (baseId === '624') {
    // Guinea-Bissau: Red hoist with black star, Yellow top, Green bottom
    ctx.fillStyle = '#FCD116'; ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#009E49'; ctx.fillRect(x, y + h / 2, w, h / 2);
    ctx.fillStyle = '#CE1126'; ctx.fillRect(x, y, w * 0.36, h);
    drawFivePointStar(ctx, x + w * 0.18, cy, minDim * 0.16, minDim * 0.07, '#000000');
  } else if (baseId === '626') {
    // Timor-Leste: Red field with yellow & black hoist triangles and white star
    ctx.fillStyle = '#DC241F'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#FFC726';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.5, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.34, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    drawFivePointStar(ctx, x + w * 0.14, cy, minDim * 0.13, minDim * 0.055, '#FFFFFF');
  } else if (baseId === '630') {
    // Puerto Rico: Red & white stripes with blue hoist triangle & white star
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#EE0000' : '#FFFFFF';
      ctx.fillRect(x, y + (i * h) / 5, w, h / 5 + 0.5);
    }
    ctx.fillStyle = '#0050F0';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.44, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    drawFivePointStar(ctx, x + w * 0.16, cy, minDim * 0.14, minDim * 0.06, '#FFFFFF');
  } else if (baseId === '646') {
    // Rwanda: Sky Blue (50%) - Yellow (25%) - Green (25%) with yellow sun
    ctx.fillStyle = '#00A1DE'; ctx.fillRect(x, y, w, h * 0.5);
    ctx.fillStyle = '#FAD201'; ctx.fillRect(x, y + h * 0.5, w, h * 0.25);
    ctx.fillStyle = '#20603D'; ctx.fillRect(x, y + h * 0.75, w, h * 0.25);
    drawEightPointStar(ctx, x + w * 0.78, y + h * 0.24, minDim * 0.13, '#FAD201');
  } else if (baseId === '694') {
    // Sierra Leone: Green-White-Blue horizontal tricolor
    drawHorizontalTricolor(ctx, x, y, w, h, '#1EB53A', '#FFFFFF', '#0072C6');
  } else if (baseId === '732') {
    // Western Sahara: Black-White-Green with red hoist triangle & red crescent
    drawHorizontalTricolor(ctx, x, y, w, h, '#000000', '#FFFFFF', '#007A3D');
    ctx.fillStyle = '#C4111B';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.36, cy); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    drawCrescentAndStar(ctx, cx + w * 0.08, cy, minDim * 0.12, '#C4111B', '#FFFFFF', 5);
  } else if (baseId === '768') {
    // Togo: Green & yellow stripes with red canton & white star
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#006A4E' : '#FFCE00';
      ctx.fillRect(x, y + (i * h) / 5, w, h / 5 + 0.5);
    }
    ctx.fillStyle = '#D21034'; ctx.fillRect(x, y, w * 0.4, h * 0.6);
    drawFivePointStar(ctx, x + w * 0.2, y + h * 0.3, minDim * 0.15, minDim * 0.06, '#FFFFFF');
  } else if (baseId === '800') {
    // Uganda: Black-Yellow-Red repeated x2 with white center disc
    const uCols = ['#000000', '#FCDC04', '#D90000', '#000000', '#FCDC04', '#D90000'];
    uCols.forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(x, y + (i * h) / 6, w, h / 6 + 0.5); });
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(cx, cy, minDim * 0.18, 0, Math.PI * 2); ctx.fill();
  } else if (baseId === '854') {
    // Burkina Faso: Red over Green with centered yellow star
    ctx.fillStyle = '#EF2B2D'; ctx.fillRect(x, y, w, h / 2);
    ctx.fillStyle = '#009E49'; ctx.fillRect(x, y + h / 2, w, h / 2);
    drawFivePointStar(ctx, cx, cy, minDim * 0.2, minDim * 0.085, '#FCD116');
  } else if (baseId === '090') {
    // Solomon Islands: Blue top-left, Green bottom-right, yellow diagonal & stars
    ctx.fillStyle = '#0051BA'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#215B33';
    ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#FCD116'; ctx.lineWidth = Math.max(1.5, minDim * 0.14);
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x + w, y); ctx.stroke();
    drawFivePointStar(ctx, x + w * 0.2, y + h * 0.26, minDim * 0.1, minDim * 0.045, '#FFFFFF');
  } else if (baseId === '90167') {
    // Somaliland: Green-White-Red with black star
    drawHorizontalTricolor(ctx, x, y, w, h, '#006D21', '#FFFFFF', '#D31C23');
    drawFivePointStar(ctx, cx, cy, minDim * 0.14, minDim * 0.06, '#000000');
  }
  // 23. REMAINING NATIONS FALLBACK HERALDIC GENERATOR (Deterministic & clean)
  else {
    const hash =
      (code.charCodeAt(0) || 65) * 17 + (code.charCodeAt(1) || 70) * 31;
    const style = hash % 4;
    ctx.fillStyle = baseColor || '#3B82F6';
    ctx.fillRect(x, y, w, h);

    if (style === 0) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y + h * 0.33, w, h * 0.34);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(x, y + h * 0.67, w, h * 0.33);
    } else if (style === 1) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(x, y, w * 0.38, h);
      drawFivePointStar(ctx, x + w * 0.68, cy, minDim * 0.22, minDim * 0.09, '#FACC15');
    } else if (style === 2) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(cx - w * 0.09, y, w * 0.18, h);
      ctx.fillRect(x, cy - h * 0.11, w, h * 0.22);
    } else {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.5, minDim * 0.18);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(cx, cy, minDim * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp subtle cloth border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
  ctx.restore();
}

/**
 * Reusable React Badge component that renders the nation's graphical flag on a crisp HTML5 Canvas.
 */
export const NationFlagCanvasBadge: React.FC<{
  nationId: string;
  flagCode: string;
  color: string;
  width?: number;
  height?: number;
  className?: string;
}> = ({
  nationId,
  flagCode,
  color,
  width = 36,
  height = 26,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    drawNationFlagOnCanvas(ctx, 0, 0, width, height, nationId, flagCode, color);
    ctx.restore();
  }, [nationId, flagCode, color, width, height]);

  return React.createElement('canvas', {
    ref,
    style: { width: `${width}px`, height: `${height}px` },
    className: `rounded-md border border-white/25 shadow-sm shrink-0 ${className}`,
  });
};
