import { GameModeId, TechDefinition } from '../../types/game';
import { getTechArtwork, TechArtworkAsset } from './techArtwork';
import {
  BUILDING_ARTWORK_MAP,
  UNIT_ERA_ARTWORK,
  UnitVisualEraIndex,
} from './buildingArtwork';

export interface TechUnlockThumbnail {
  id: string;
  label: string;
  asset: TechArtworkAsset;
}

function resolveEraIdxForTech(
  tier: number,
  gameMode: GameModeId
): UnitVisualEraIndex {
  if (gameMode === 'WW2_1934') {
    return tier >= 9 ? 3 : 2;
  }
  if (gameMode === 'STANDARD_2026') {
    return tier <= 3 ? 2 : 3;
  }
  if (gameMode === 'SICK_MAN_1876') {
    if (tier <= 3) return 1;
    if (tier <= 9) return 2;
    return 3;
  }
  // EMPIRES_1440 & EMPIRES_1512 (1..12 eras)
  if (tier <= 2) return 0;
  if (tier <= 5) return 1;
  if (tier <= 8) return 2;
  return 3;
}

/**
 * Produces 2–3 distinct AoH3-style square oil-painting unlock thumbnails
 * for a technology card (e.g., new unit type, building, economic/admin law).
 */
export function getTechUnlockThumbnails(
  tech: TechDefinition,
  gameMode: GameModeId = 'EMPIRES_1440'
): TechUnlockThumbnail[] {
  const items: TechUnlockThumbnail[] = [];
  const seenSrc = new Set<string>();

  const pushUnique = (id: string, label: string, asset: TechArtworkAsset) => {
    if (items.length >= 3) return;
    if (!asset?.src || seenSrc.has(asset.src)) return;
    seenSrc.add(asset.src);
    items.push({ id, label, asset });
  };

  const eraIdx = resolveEraIdxForTech(tech.tier, gameMode);
  const eraUnits = UNIT_ERA_ARTWORK[eraIdx] || UNIT_ERA_ARTWORK[0];
  const combinedText = `${tech.name} ${tech.effectLabel} ${tech.description}`.toLowerCase();

  // 1. Specific unlocks inferred from tech text / effectLabel / branch
  if (
    combinedText.includes('nesil') ||
    combinedText.includes('piyade') ||
    combinedText.includes('ordu') ||
    tech.branch === 'MILITARY'
  ) {
    if (
      combinedText.includes('topçu') ||
      combinedText.includes('kuşatma') ||
      combinedText.includes('obüs') ||
      combinedText.includes('füze') ||
      combinedText.includes('siha') ||
      combinedText.includes('roket')
    ) {
      pushUnique('unit_art', 'Topçu / Hava Birimi', eraUnits.airDrone);
    } else if (
      combinedText.includes('donanma') ||
      combinedText.includes('deniz') ||
      combinedText.includes('kadırga') ||
      combinedText.includes('kalyon') ||
      combinedText.includes('tersane')
    ) {
      pushUnique('naval', 'Donanma & Tersane', BUILDING_ARTWORK_MAP.shipyard);
      pushUnique('naval_armada', 'Deniz Hâkimiyeti', getTechArtwork('NAVAL', 'MILITARY', gameMode));
    } else if (
      combinedText.includes('süvari') ||
      combinedText.includes('sipahi') ||
      combinedText.includes('zırh') ||
      combinedText.includes('tank')
    ) {
      pushUnique('unit_arm', 'Zırhlı / Süvari Birliği', eraUnits.armor);
    } else {
      pushUnique('unit_inf', 'Nizami Piyade Birliği', eraUnits.infantry);
    }
  }

  if (
    combinedText.includes('hisar') ||
    combinedText.includes('kale') ||
    combinedText.includes('savunma') ||
    combinedText.includes('tahkim')
  ) {
    pushUnique('fortress', 'Kale & Tahkimat', BUILDING_ARTWORK_MAP.fortress);
  }
  if (combinedText.includes('kışla') || combinedText.includes('ocak')) {
    pushUnique('barracks', 'Kışla & Talim', BUILDING_ARTWORK_MAP.barracks);
  }
  if (
    combinedText.includes('fabrika') ||
    combinedText.includes('sanayi') ||
    combinedText.includes('üretim') ||
    combinedText.includes('dökümhane')
  ) {
    pushUnique('factory', 'Sanayi Atölyesi', BUILDING_ARTWORK_MAP.factory);
  }
  if (
    combinedText.includes('vergi') ||
    combinedText.includes('hazine') ||
    combinedText.includes('darphane') ||
    combinedText.includes('enflasyon')
  ) {
    pushUnique('mint', 'Maliye & Darphane', BUILDING_ARTWORK_MAP.mint);
  }
  if (
    combinedText.includes('ticaret') ||
    combinedText.includes('liman') ||
    combinedText.includes('lonca')
  ) {
    pushUnique('trade', 'Ticaret Merkezi', BUILDING_ARTWORK_MAP.tradeHub);
  }
  if (
    combinedText.includes('tarım') ||
    combinedText.includes('nüfus') ||
    combinedText.includes('ambar') ||
    combinedText.includes('tahıl') ||
    combinedText.includes('ikmal')
  ) {
    pushUnique('granary', 'Tahıl Ambarı & İkmal', BUILDING_ARTWORK_MAP.granary);
  }
  if (
    combinedText.includes('okul') ||
    combinedText.includes('medrese') ||
    combinedText.includes('akademi') ||
    combinedText.includes('üniversite') ||
    combinedText.includes('bilim') ||
    combinedText.includes('araştırma')
  ) {
    pushUnique('school', 'Akademi & Medrese', BUILDING_ARTWORK_MAP.school);
    pushUnique('obs', 'Rasathane & Kuram', BUILDING_ARTWORK_MAP.observatory);
  }
  if (
    combinedText.includes('asimil') ||
    combinedText.includes('hukuk') ||
    combinedText.includes('diplom') ||
    combinedText.includes('istikrar') ||
    combinedText.includes('saray') ||
    combinedText.includes('devlet')
  ) {
    pushUnique('court', 'Devlet Kanunu & Divan', BUILDING_ARTWORK_MAP.courthouse);
  }

  // 2. Fallback to ensure every technology always renders 2–3 distinct AoH3 square paintings
  const branchFallbacks: Record<TechDefinition['branch'], TechUnlockThumbnail[]> = {
    MILITARY: [
      { id: 'fb_inf', label: 'Ordu Düzeni', asset: eraUnits.infantry },
      { id: 'fb_art', label: 'Ateş Gücü', asset: eraUnits.airDrone },
      { id: 'fb_fort', label: 'Müstahkem Mevki', asset: BUILDING_ARTWORK_MAP.fortress },
    ],
    ECONOMY: [
      { id: 'fb_mint', label: 'Hazine Geliri', asset: BUILDING_ARTWORK_MAP.mint },
      { id: 'fb_trade', label: 'Ticaret Ağı', asset: BUILDING_ARTWORK_MAP.tradeHub },
      { id: 'fb_fac', label: 'Üretim Kapasitesi', asset: BUILDING_ARTWORK_MAP.factory },
    ],
    ADMINISTRATION: [
      { id: 'fb_court', label: 'Devlet Nizamı', asset: BUILDING_ARTWORK_MAP.courthouse },
      { id: 'fb_palace', label: 'İdari Otorite', asset: getTechArtwork('COURT', 'ADMINISTRATION', gameMode) },
      { id: 'fb_road', label: 'Eyalet Ağı', asset: BUILDING_ARTWORK_MAP.roadNetwork },
    ],
    SCIENCE: [
      { id: 'fb_obs', label: 'Bilim Kürsüsü', asset: getTechArtwork('OBSERVATORY', 'SCIENCE', gameMode) },
      { id: 'fb_sch', label: 'Eğitim Kurumu', asset: BUILDING_ARTWORK_MAP.school },
      { id: 'fb_eng', label: 'Mühendislik', asset: getTechArtwork('ENGINEERING', 'SCIENCE', gameMode) },
    ],
  };

  // Start with primary artKey if not already added
  const primary = getTechArtwork(tech.artKey, tech.branch, gameMode);
  if (primary) {
    pushUnique(`art_${tech.artKey}`, tech.shortTitle ?? tech.name, primary);
  }

  for (const fb of branchFallbacks[tech.branch]) {
    pushUnique(fb.id, fb.label, fb.asset);
  }

  return items.slice(0, 3);
}
