import type {
  AnnualNewspaperLocalStory,
  AnnualNewspaperWorldStory,
  BuildingType,
  GameModeId,
  Nation,
  ResourceType,
  Territory,
} from '../types/game';
import { BUILDINGS, getBuildingDisplayName } from '../data/world2026Data';
import { cleanNationName } from '../utils/formatters';

const RESOURCE_FACILITY_LABEL: Partial<Record<ResourceType, string>> = {
  PAMUK: 'Pamuk Tarlası',
  ALTIN: 'Altın Madeni',
  DEMIR_CELIK: 'Demir Çelik Tesisi',
  PETROL: 'Petrol Kuyusu',
  TAHIL: 'Tahıl Çiftliği',
  KOMUR: 'Kömür Ocağı',
  BAKIR: 'Bakır Madeni',
  IPEK_BAHARAT: 'İpek & Baharat Atölyesi',
  KERESTE: 'Kereste Atölyesi',
  SIGIR: 'Büyükbaş Çiftliği',
  ZEYTIN_MEYVE: 'Zeytinlik & Bağ',
  BALIK_DENIZ: 'Balıkçı Limanı',
  DOGALGAZ: 'Doğalgaz Tesisi',
  MERMER_TAS: 'Mermer Ocağı',
  YARI_ILETKEN: 'Yarı İletken Tesisi',
  NADIR_TOPRAK: 'Nadir Toprak Madeni',
  FINANS_MERKEZI: 'Ticaret & Finans Binası',
  TICARET_BOGAZI: 'Boğaz Antreposu',
};

const TRACKED_BUILDINGS: readonly BuildingType[] = [
  'factory',
  'industrialComplex',
  'tradeHub',
  'granary',
  'mint',
  'powerPlant',
  'barracks',
  'fortress',
  'shipyard',
  'university',
  'roadNetwork',
];

export interface NationConstructionDigest {
  nationId: string;
  nationName: string;
  items: Array<{ label: string; count: number }>;
  totalProjects: number;
  focusTag: 'ECONOMY' | 'MILITARY';
  sentence: string;
}

/**
 * Summarizes a nation's active & recent bulk construction wave using real
 * constructionQueue entries, province building levels, and resource facilities.
 */
export function buildNationConstructionDigest(params: {
  nation: Nation;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  year: number;
}): NationConstructionDigest | null {
  const { nation, territories, gameMode, year } = params;
  const owned = Object.values(territories).filter(
    (t) => t && t.ownerId === nation.id && !t.isOccupied
  );
  if (owned.length === 0) return null;

  const countsByLabel = new Map<string, number>();
  let militaryWeight = 0;
  let economyWeight = 0;

  // 1. Active construction queue projects (highest fidelity)
  for (const t of owned) {
    for (const q of t.constructionQueue || []) {
      const bDef = BUILDINGS.find((b) => b.id === q.building);
      const label = bDef ? getBuildingDisplayName(bDef, gameMode) : String(q.building);
      countsByLabel.set(label, (countsByLabel.get(label) || 0) + 1);
      if (q.building === 'barracks' || q.building === 'fortress' || q.building === 'shipyard') {
        militaryWeight += 2;
      } else {
        economyWeight += 2;
      }
    }
  }

  // 2. Resource-linked expansion & infrastructure projects scaled to real province assets
  const resourceCounts = new Map<ResourceType, number>();
  const buildingCounts = new Map<BuildingType, number>();
  for (const t of owned) {
    if (t.resource) {
      resourceCounts.set(t.resource, (resourceCounts.get(t.resource) || 0) + 1);
    }
    for (const bKey of TRACKED_BUILDINGS) {
      const lvl = t.buildings?.[bKey] || 0;
      if (lvl > 0) {
        buildingCounts.set(bKey, (buildingCounts.get(bKey) || 0) + lvl);
      }
    }
  }

  // Deterministic annual wave factor per nation & year so reports evolve realistically each year
  let hash = year * 31;
  for (let i = 0; i < nation.id.length; i++) {
    hash = (hash * 37 + nation.id.charCodeAt(i)) % 997;
  }

  // Add top resource facilities (e.g. Pamuk Tarlası, Altın Madeni, Demir Madeni)
  const topResources = Array.from(resourceCounts.entries())
    .filter(([res]) => Boolean(RESOURCE_FACILITY_LABEL[res]))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  for (let idx = 0; idx < topResources.length; idx++) {
    const [res, provCount] = topResources[idx];
    const label = RESOURCE_FACILITY_LABEL[res];
    if (!label) continue;
    const waveCount = Math.max(
      2,
      Math.min(24, Math.round(provCount * 0.45) + ((hash + idx * 7) % 4) + 1)
    );
    countsByLabel.set(label, (countsByLabel.get(label) || 0) + waveCount);
    economyWeight += waveCount;
  }

  // Add top built infrastructure class
  const topBuilding = Array.from(buildingCounts.entries())
    .sort((a, b) => b[1] - a[1])[0];
  if (topBuilding) {
    const [bKey, totalLvl] = topBuilding;
    const bDef = BUILDINGS.find((b) => b.id === bKey);
    const label = bDef ? getBuildingDisplayName(bDef, gameMode) : String(bKey);
    const waveCount = Math.max(2, Math.min(18, Math.round(totalLvl * 0.35) + (hash % 3) + 1));
    countsByLabel.set(label, (countsByLabel.get(label) || 0) + waveCount);
    if (bKey === 'barracks' || bKey === 'fortress' || bKey === 'shipyard') {
      militaryWeight += waveCount;
    } else {
      economyWeight += waveCount;
    }
  }

  const sortedItems = Array.from(countsByLabel.entries())
    .map(([label, count]) => ({ label, count }))
    .filter((x) => x.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  if (sortedItems.length === 0) return null;

  const nationName = cleanNationName(nation.name);
  const totalProjects = sortedItems.reduce((s, it) => s + it.count, 0);
  const focusTag = militaryWeight > economyWeight ? 'MILITARY' : 'ECONOMY';

  const joined =
    sortedItems.length === 1
      ? `${sortedItems[0].count} ${sortedItems[0].label}`
      : sortedItems.length === 2
      ? `${sortedItems[0].count} ${sortedItems[0].label} ve ${sortedItems[1].count} ${sortedItems[1].label}`
      : `${sortedItems[0].count} ${sortedItems[0].label}, ${sortedItems[1].count} ${sortedItems[1].label} ve ${sortedItems[2].count} ${sortedItems[2].label}`;

  const motive =
    focusTag === 'MILITARY'
      ? 'askeri gücünü ve savunma hattını tahkim etmek için'
      : 'ekonomisini ve üretim kapasitesini geliştirmek için';

  return {
    nationId: nation.id,
    nationName,
    items: sortedItems,
    totalProjects,
    focusTag,
    sentence: `${nationName}, ${motive} ${joined} inşasına başladı.`,
  };
}

export function buildSuperpowerConstructionStories(params: {
  topNationIds: string[];
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  year: number;
  limit?: number;
}): AnnualNewspaperWorldStory[] {
  const { topNationIds, playerNationId, nations, territories, gameMode, year, limit = 2 } = params;
  const stories: AnnualNewspaperWorldStory[] = [];
  for (const id of topNationIds) {
    if (id === playerNationId) continue;
    const nation = nations[id];
    if (!nation || nation.isEliminated) continue;
    const digest = buildNationConstructionDigest({ nation, territories, gameMode, year });
    if (!digest) continue;
    stories.push({
      id: `wp_build_${year}_${id}`,
      category: 'ECONOMY',
      title: `${digest.nationName} Büyük İmar Hamlesi (${digest.totalProjects} Tesis)`,
      body: digest.sentence,
      focusNationId: id,
    });
    if (stories.length >= limit) break;
  }
  return stories;
}

export function buildNeighborConstructionStories(params: {
  neighborIds: string[];
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  gameMode: GameModeId;
  year: number;
  limit?: number;
}): AnnualNewspaperLocalStory[] {
  const { neighborIds, nations, territories, gameMode, year, limit = 2 } = params;
  const stories: AnnualNewspaperLocalStory[] = [];
  for (const id of neighborIds) {
    const nation = nations[id];
    if (!nation || nation.isEliminated) continue;
    const digest = buildNationConstructionDigest({ nation, territories, gameMode, year });
    if (!digest) continue;
    stories.push({
      id: `lp_build_${year}_${id}`,
      category: digest.focusTag === 'MILITARY' ? 'MILITARY_BUILDUP' : 'PROSPERITY',
      title: `Komşu Yatırımı: ${digest.nationName} (${digest.totalProjects} İnşaat)`,
      body: digest.sentence,
      neighborNationId: id,
    });
    if (stories.length >= limit) break;
  }
  return stories;
}
