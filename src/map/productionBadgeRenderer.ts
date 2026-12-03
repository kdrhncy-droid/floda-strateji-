import {
  BuildingType,
  GameModeId,
  QueuedArmyRecruitment,
  QueuedBuildingConstruction,
  UnitType,
} from '../types/game';

/**
 * Pure URL registry using `import.meta.url` so both Vite asset bundling
 * and Node `tsx --test` unit tests import cleanly without loader hooks.
 */
const PRODUCTION_ART_URLS = {
  // Hand-painted AoH3 soldier emblem for infantry / general troop recruitment
  soldierEmblem: new URL(
    '../assets/images/hud_icon_army_1796004350447.jpg',
    import.meta.url
  ).href,
  // Specialized unit era paintings
  cavalryEra1: new URL(
    '../assets/images/floda_loading_cavalry_charge_1795459893299.jpg',
    import.meta.url
  ).href,
  sipahiEra2: new URL(
    '../assets/images/unit_era2_gunpowder_sipahi_1795830740837.jpg',
    import.meta.url
  ).href,
  tankEra3: new URL(
    '../assets/images/unit_era3_mechanized_tank_1795830742883.jpg',
    import.meta.url
  ).href,
  mbtEra4: new URL(
    '../assets/images/unit_era4_modern_mbt_1795830746627.jpg',
    import.meta.url
  ).href,
  siegeEra1: new URL(
    '../assets/images/floda_loading_siege_bastion_1795459892243.jpg',
    import.meta.url
  ).href,
  artilleryEra2: new URL(
    '../assets/images/tech_siege_artillery_1795539777331.jpg',
    import.meta.url
  ).href,
  artilleryEra3: new URL(
    '../assets/images/unit_era3_field_artillery_1795830744154.jpg',
    import.meta.url
  ).href,
  ucavEra4: new URL(
    '../assets/images/unit_era4_modern_ucav_1795830747226.jpg',
    import.meta.url
  ).href,

  // Building-specific painted oil visuals
  barracks: new URL(
    '../assets/images/bld_barracks_garrison_1795623057346.jpg',
    import.meta.url
  ).href,
  foundry: new URL(
    '../assets/images/bld_foundry_workshop_1795623059165.jpg',
    import.meta.url
  ).href,
  supply: new URL(
    '../assets/images/bld_granary_supply_1795623059617.jpg',
    import.meta.url
  ).href,
  madrasa: new URL(
    '../assets/images/bld_madrasa_academy_1795623061411.jpg',
    import.meta.url
  ).href,
  shipyard: new URL(
    '../assets/images/bld_shipyard_harbor_1795623065246.jpg',
    import.meta.url
  ).href,
  armyHearth: new URL(
    '../assets/images/tech_infantry_ranks_1795539777334.jpg',
    import.meta.url
  ).href,
  fortress: new URL(
    '../assets/images/tech_citadel_fortress_1795539778067.jpg',
    import.meta.url
  ).href,
  artilleryFoundry: new URL(
    '../assets/images/tech_siege_artillery_1795539777331.jpg',
    import.meta.url
  ).href,
  courthouse: new URL(
    '../assets/images/tech_imperial_court_1795539777929.jpg',
    import.meta.url
  ).href,
  trade: new URL(
    '../assets/images/tech_silk_trade_1795539777531.jpg',
    import.meta.url
  ).href,
  observatory: new URL(
    '../assets/images/tech_observatory_science_1795539778908.jpg',
    import.meta.url
  ).href,
  engineering: new URL(
    '../assets/images/tech_engineering_press_1795539778099.jpg',
    import.meta.url
  ).href,
  mint: new URL(
    '../assets/images/tech_treasury_mint_1795539777459.jpg',
    import.meta.url
  ).href,
  granary: new URL(
    '../assets/images/tech_agriculture_harvest_1795539778585.jpg',
    import.meta.url
  ).href,
} as const;

const BUILDING_URL_MAP: Record<BuildingType, string> = {
  factory: PRODUCTION_ART_URLS.foundry,
  barracks: PRODUCTION_ART_URLS.barracks,
  armyHearth: PRODUCTION_ART_URLS.armyHearth,
  fortress: PRODUCTION_ART_URLS.fortress,
  artilleryFoundry: PRODUCTION_ART_URLS.artilleryFoundry,
  courthouse: PRODUCTION_ART_URLS.courthouse,
  roadNetwork: PRODUCTION_ART_URLS.trade,
  observatory: PRODUCTION_ART_URLS.observatory,
  school: PRODUCTION_ART_URLS.madrasa,
  highSchool: PRODUCTION_ART_URLS.engineering,
  university: PRODUCTION_ART_URLS.observatory,
  capitalPalace: PRODUCTION_ART_URLS.courthouse,
  tradeHub: PRODUCTION_ART_URLS.trade,
  supplyDepot: PRODUCTION_ART_URLS.supply,
  shipyard: PRODUCTION_ART_URLS.shipyard,
  mint: PRODUCTION_ART_URLS.mint,
  granary: PRODUCTION_ART_URLS.granary,
  monument: PRODUCTION_ART_URLS.courthouse,
  nationalMuseum: PRODUCTION_ART_URLS.madrasa,
};

export function resolveBuildingProductionImageUrl(
  building: BuildingType,
  specialtyName?: string
): string {
  if (specialtyName) {
    const lower = specialtyName.toLocaleLowerCase('tr-TR');
    if (lower.includes('liman') || lower.includes('tersane')) {
      return PRODUCTION_ART_URLS.shipyard;
    }
    if (lower.includes('darphane') || lower.includes('altın')) {
      return PRODUCTION_ART_URLS.mint;
    }
    if (lower.includes('tahıl') || lower.includes('çiftlik') || lower.includes('hububat')) {
      return PRODUCTION_ART_URLS.granary;
    }
    if (lower.includes('sığır') || lower.includes('hayvan')) {
      return PRODUCTION_ART_URLS.supply;
    }
    if (lower.includes('pamuk') || lower.includes('ipek') || lower.includes('pazar')) {
      return PRODUCTION_ART_URLS.trade;
    }
    if (lower.includes('petrol') || lower.includes('doğalgaz') || lower.includes('rafineri')) {
      return PRODUCTION_ART_URLS.engineering;
    }
    if (lower.includes('finans') || lower.includes('borsa')) {
      return PRODUCTION_ART_URLS.courthouse;
    }
    if (lower.includes('yarı iletken') || lower.includes('bilim')) {
      return PRODUCTION_ART_URLS.observatory;
    }
  }
  return BUILDING_URL_MAP[building] || PRODUCTION_ART_URLS.foundry;
}

export function resolveRecruitProductionImageUrl(
  job?: Pick<QueuedArmyRecruitment, 'unitMode' | 'unitType'>,
  gameMode: GameModeId = 'EMPIRES_1440',
  modernizedTier: number = 0
): string {
  const mode: UnitType | 'MIXED' = job?.unitMode ?? job?.unitType ?? 'infantry';
  const safeTier = Math.max(0, Math.min(7, Math.floor(modernizedTier || 0)));
  const eraIdx =
    gameMode === 'SICK_MAN_1876'
      ? safeTier <= 2
        ? 1
        : safeTier <= 6
        ? 2
        : 3
      : gameMode === 'WW2_1934'
      ? safeTier >= 7
        ? 3
        : 2
      : gameMode !== 'EMPIRES_1440' && gameMode !== 'EMPIRES_1512'
      ? safeTier <= 1
        ? 2
        : 3
      : safeTier <= 1
      ? 0
      : safeTier <= 4
      ? 1
      : safeTier <= 6
      ? 2
      : 3;

  if (mode === 'armor') {
    if (eraIdx === 0) return PRODUCTION_ART_URLS.cavalryEra1;
    if (eraIdx === 1) return PRODUCTION_ART_URLS.sipahiEra2;
    if (eraIdx === 2) return PRODUCTION_ART_URLS.tankEra3;
    return PRODUCTION_ART_URLS.mbtEra4;
  }
  if (mode === 'airDrone') {
    if (eraIdx === 0) return PRODUCTION_ART_URLS.siegeEra1;
    if (eraIdx === 1) return PRODUCTION_ART_URLS.artilleryEra2;
    if (eraIdx === 2) return PRODUCTION_ART_URLS.artilleryEra3;
    return PRODUCTION_ART_URLS.ucavEra4;
  }
  // Infantry & combined recruitment display the crisp painted AoH3 soldier emblem
  return PRODUCTION_ART_URLS.soldierEmblem;
}

export interface ProductionBadgeSlotInput {
  sx: number;
  sy: number;
  count: number;
  zoomK: number;
  nameBox?: { y1: number; y2: number } | null;
  armyBox?: { y1: number; y2: number } | null;
}

export interface ProductionBadgeSlotLayout {
  size: number;
  barH: number;
  barGap: number;
  itemGap: number;
  startX: number;
  y: number;
  totalW: number;
  totalH: number;
  bounds: { x1: number; y1: number; x2: number; y2: number };
}

/**
 * Anchors construction and recruitment icons directly at the city's center (`sx, sy`),
 * vertically stacked with the city label and army plate so icons never drift off into
 * neighboring provinces or sea tiles.
 */
export function computeProductionBadgeLayout(
  input: ProductionBadgeSlotInput
): ProductionBadgeSlotLayout {
  const count = Math.max(1, input.count);
  const size = input.zoomK >= 2.2 ? 24 : input.zoomK >= 1.4 ? 21 : 19;
  const barGap = 2;
  const barH = 3.5;
  const itemGap = 4;
  const totalW = count * size + (count - 1) * itemGap;
  const totalH = size + barGap + barH;
  const startX = input.sx - totalW / 2;

  let y: number;
  if (!input.nameBox && !input.armyBox) {
    // Macro view / bare city: pin directly on the city dot (sx, sy)
    y = input.sy - totalH / 2;
  } else if (input.nameBox && !input.armyBox) {
    // City name is above city center, no army plate below -> place right at the city center spot below name
    y = Math.max(input.sy - totalH / 2, input.nameBox.y2 + 3);
  } else {
    // Army plate (and possibly city name) occupies the center -> stack cleanly right above the top-most element on sx
    const topEdge = Math.min(
      input.nameBox ? input.nameBox.y1 : Infinity,
      input.armyBox ? input.armyBox.y1 : Infinity
    );
    y = topEdge - totalH - 3;
  }

  return {
    size,
    barH,
    barGap,
    itemGap,
    startX,
    y,
    totalW,
    totalH,
    bounds: {
      x1: startX - 2,
      y1: y - 2,
      x2: startX + totalW + 2,
      y2: y + totalH + 2,
    },
  };
}

const imageCache = new Map<string, HTMLImageElement>();
const croppedCanvasCache = new Map<string, HTMLCanvasElement>();

function getOrLoadProductionImage(
  src: string,
  onReady?: () => void
): HTMLImageElement | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const existing = imageCache.get(src);
  if (existing) {
    if (existing.complete && existing.naturalWidth > 0) {
      return existing;
    }
    return null;
  }

  const img = new Image();
  img.decoding = 'sync';
  img.onload = () => {
    onReady?.();
  };
  img.src = src;
  imageCache.set(src, img);
  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

function getCroppedSquareSprite(
  src: string,
  img: HTMLImageElement,
  size: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const px = Math.round(size * 2);
  const key = `${src}|${px}`;
  const cached = croppedCanvasCache.get(key);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = px;
  off.height = px;
  const octx = off.getContext('2d');
  if (!octx || typeof octx.drawImage !== 'function') return null;

  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  if (nw <= 0 || nh <= 0) return null;

  const side = Math.min(nw, nh);
  const sx = Math.floor((nw - side) / 2);
  const sy = Math.floor((nh - side) / 2);
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(img, sx, sy, side, side, 0, 0, px, px);

  if (croppedCanvasCache.size >= 128) {
    const oldest = croppedCanvasCache.keys().next().value;
    if (oldest !== undefined) croppedCanvasCache.delete(oldest);
  }
  croppedCanvasCache.set(key, off);
  return off;
}

export function drawOnMapProductionBadge(params: {
  ctx: CanvasRenderingContext2D;
  x: number;
  y: number;
  size: number;
  barH: number;
  barGap: number;
  kind: 'BUILD' | 'RECRUIT';
  progressRatio: number;
  imageUrl: string;
  onAssetReady?: () => void;
}): void {
  const {
    ctx,
    x,
    y,
    size,
    barH,
    barGap,
    kind,
    progressRatio,
    imageUrl,
    onAssetReady,
  } = params;

  ctx.save();

  // Subtle dark drop halo so badge reads crisply over bright map colors
  ctx.fillStyle = 'rgba(12, 10, 8, 0.96)';
  ctx.beginPath();
  ctx.roundRect(x - 1, y - 1, size + 2, size + 2, 4.5);
  ctx.fill();

  const loadedImg = getOrLoadProductionImage(imageUrl, onAssetReady);
  const sprite = loadedImg
    ? getCroppedSquareSprite(imageUrl, loadedImg, size)
    : null;

  // Clip rounded interior and paint actual building / soldier artwork
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 3.5);
  ctx.clip();

  if (sprite) {
    ctx.drawImage(sprite, x, y, size, size);
  } else if (loadedImg) {
    ctx.drawImage(loadedImg, x, y, size, size);
  } else {
    ctx.fillStyle = kind === 'BUILD' ? '#2c2112' : '#182b20';
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();

  // AoH3 gold / emerald frame border
  ctx.strokeStyle = kind === 'BUILD' ? '#e0b86e' : '#34d399';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 3.5);
  ctx.stroke();

  // Progress bar directly underneath the icon
  const barY = y + size + barGap;
  ctx.fillStyle = 'rgba(10, 12, 16, 0.95)';
  ctx.strokeStyle = 'rgba(202, 161, 90, 0.45)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.roundRect(x, barY, size, barH, 1.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = kind === 'BUILD' ? '#f59e0b' : '#10b981';
  ctx.beginPath();
  ctx.roundRect(x, barY, Math.max(2.5, size * progressRatio), barH, 1.5);
  ctx.fill();

  ctx.restore();
}

// Re-export queue types for callers/tests
export type { QueuedArmyRecruitment, QueuedBuildingConstruction };
