import type { GameModeId, Nation, Territory, CrisisEventDefinition, WorldNewsEvent } from '../types/game';
import type { ActiveEpidemic, EpidemicPolicy } from '../types/economy';

export interface HistoricalEpidemicTemplate {
  id: string;
  name: string;
  pathogen: string;
  durationDays: number;
  severity: 1 | 2 | 3;
  baseMortalityRate: number;
  productionPenaltyPct: number;
  manpowerPenaltyPct: number;
  historicalNote: string;
  artworkSrc: string;
}

export interface EpidemicImpact {
  populationLoss: number;
  manpowerLoss: number;
  productionPenaltyPct: number;
}

export const HISTORICAL_EPIDEMICS: HistoricalEpidemicTemplate[] = [
  {
    id: 'typhus_1934',
    name: 'Savaş Tifüsü Dalgası',
    pathogen: 'Rickettsia prowazekii',
    durationDays: 240,
    severity: 2,
    baseMortalityRate: 0.00022,
    productionPenaltyPct: 8,
    manpowerPenaltyPct: 10,
    historicalNote: 'Tifüs, 20. yüzyılın ilk yarısında savaş, göç ve kötü sağlık koşullarıyla hızla yayılan gerçek bir salgın hastalıktı.',
    artworkSrc: '/assets/images/epidemic_typhus_1934.webp',
  },
  {
    id: 'polio_1938',
    name: 'Çocuk Felci Salgını',
    pathogen: 'Poliovirus',
    durationDays: 210,
    severity: 2,
    baseMortalityRate: 0.00012,
    productionPenaltyPct: 5,
    manpowerPenaltyPct: 7,
    historicalNote: 'Polio salgınları 1930’lu ve 1940’lı yıllarda birçok ülkede çocuk sağlığı ve kamu hizmetlerini zorladı.',
    artworkSrc: '/assets/images/epidemic_polio_1938.webp',
  },
  {
    id: 'cholera_1934',
    name: 'Kolera Su Güvenliği Krizi',
    pathogen: 'Vibrio cholerae',
    durationDays: 170,
    severity: 3,
    baseMortalityRate: 0.00028,
    productionPenaltyPct: 9,
    manpowerPenaltyPct: 12,
    historicalNote: 'Kolera, temiz su ve kanalizasyon altyapısının yetersiz olduğu dönemlerde büyük halk sağlığı krizlerine yol açan gerçek bir hastalıktır.',
    artworkSrc: '/assets/images/epidemic_cholera_1934.webp',
  },
  {
    id: 'tuberculosis_1934',
    name: 'Verem Sanatoryum Dalgası',
    pathogen: 'Mycobacterium tuberculosis',
    durationDays: 260,
    severity: 2,
    baseMortalityRate: 0.00018,
    productionPenaltyPct: 7,
    manpowerPenaltyPct: 9,
    historicalNote: 'Verem, 20. yüzyılın ilk yarısında sanatoryumlar ve uzun süreli tedavi gerektiren gerçek bir salgın hastalık yüküydü.',
    artworkSrc: '/assets/images/epidemic_tuberculosis_1934.webp',
  },
  {
    id: 'malaria_1934',
    name: 'Sıtma Mücadele Seferberliği',
    pathogen: 'Plasmodium falciparum',
    durationDays: 220,
    severity: 2,
    baseMortalityRate: 0.0002,
    productionPenaltyPct: 6,
    manpowerPenaltyPct: 11,
    historicalNote: 'Sıtma, özellikle sıcak ve sulak bölgelerde sivrisineklerle taşınan, gerçek ve tarihsel olarak yaygın bir hastalıktır.',
    artworkSrc: '/assets/images/epidemic_malaria_1934.webp',
  },
  {
    id: 'dysentery_1934',
    name: 'Dizanteri Saha Hastaneleri Krizi',
    pathogen: 'Shigella',
    durationDays: 140,
    severity: 2,
    baseMortalityRate: 0.0002,
    productionPenaltyPct: 8,
    manpowerPenaltyPct: 10,
    historicalNote: 'Dizanteri, savaş ve göç dönemlerinde hijyen koşullarının bozulmasıyla yayılan gerçek bir bağırsak enfeksiyonudur.',
    artworkSrc: '/assets/images/epidemic_dysentery_1934.webp',
  },
  {
    id: 'smallpox_1938',
    name: 'Çiçek Aşısı Seferberliği',
    pathogen: 'Variola virus',
    durationDays: 190,
    severity: 3,
    baseMortalityRate: 0.0003,
    productionPenaltyPct: 10,
    manpowerPenaltyPct: 13,
    historicalNote: 'Çiçek hastalığı, aşılama programları yaygınlaşmadan önce ağır kayıplara yol açan gerçek bir salgın hastalıktı.',
    artworkSrc: '/assets/images/epidemic_smallpox_1938.webp',
  },
  {
    id: 'measles_1938',
    name: 'Kızamık Çocuk Sağlığı Alarmı',
    pathogen: 'Measles morbillivirus',
    durationDays: 120,
    severity: 1,
    baseMortalityRate: 0.00008,
    productionPenaltyPct: 4,
    manpowerPenaltyPct: 6,
    historicalNote: 'Kızamık, aşı öncesi dönemde çocuklar arasında yaygın görülen gerçek bir bulaşıcı hastalıktı.',
    artworkSrc: '/assets/images/epidemic_measles_1938.webp',
  },
  {
    id: 'influenza_2026',
    name: 'Yeni İnfluenza Varyantı',
    pathogen: 'Influenza A',
    durationDays: 180,
    severity: 2,
    baseMortalityRate: 0.0001,
    productionPenaltyPct: 6,
    manpowerPenaltyPct: 8,
    historicalNote: 'İnfluenza salgınları modern ulaşım ağları üzerinden yayılabilen, gerçek ve tekrarlayan küresel sağlık krizleridir.',
    artworkSrc: '/assets/images/epidemic_influenza_2026.webp',
  },
  {
    id: 'covid_2026',
    name: 'COVID-19 Artçı Dalgası',
    pathogen: 'SARS-CoV-2',
    durationDays: 150,
    severity: 1,
    baseMortalityRate: 0.00007,
    productionPenaltyPct: 4,
    manpowerPenaltyPct: 5,
    historicalNote: 'COVID-19, 2020’lerde sağlık kapasitesi ve ekonomik hareketlilik üzerinde küresel etkiler oluşturan gerçek bir salgındı.',
    artworkSrc: '/assets/images/epidemic_covid_2026.webp',
  },
];

function epidemicArtworkForId(id: string): string | undefined {
  return HISTORICAL_EPIDEMICS.find((item) => item.id === id)?.artworkSrc;
}

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function selectHistoricalEpidemic(
  gameMode: GameModeId,
  startTick: number,
  worldSeed: number
): HistoricalEpidemicTemplate {
  const pool = gameMode === 'WW2_1934'
    ? HISTORICAL_EPIDEMICS.filter((item) => item.id.includes('193'))
    : gameMode === 'STANDARD_2026'
    ? HISTORICAL_EPIDEMICS.filter((item) => item.id.includes('2026'))
    : HISTORICAL_EPIDEMICS;
  const candidates = pool.length > 0 ? pool : HISTORICAL_EPIDEMICS;
  return candidates[stableHash(`${worldSeed}:${gameMode}:${startTick}`) % candidates.length];
}

export function createActiveEpidemic(
  template: HistoricalEpidemicTemplate,
  startedTick: number
): ActiveEpidemic {
  return {
    id: template.id,
    name: template.name,
    pathogen: template.pathogen,
    startedTick,
    endsTick: startedTick + template.durationDays,
    severity: template.severity,
    baseMortalityRate: template.baseMortalityRate,
    productionPenaltyPct: template.productionPenaltyPct,
    manpowerPenaltyPct: template.manpowerPenaltyPct,
  };
}

export function chooseAiEpidemicPolicy(nation: Nation): EpidemicPolicy {
  const canFundQuarantine = nation.treasury >= 350;
  const needsProtection = nation.stability < 72 || (nation.warExhaustion ?? 0) >= 40;
  return canFundQuarantine && needsProtection ? 'QUARANTINE' : 'OPEN_TRADE';
}

export function computeEpidemicImpact(
  territory: Territory,
  nation: Nation,
  epidemic: ActiveEpidemic
): EpidemicImpact {
  const hospitalLevel = Math.max(0, territory.buildings.hospital ?? 0);
  const hospitalReduction = Math.min(0.6, hospitalLevel * 0.12);
  const densePopulationFactor = territory.population >= 1500 ? 1.18 : territory.population >= 800 ? 1.08 : 1;
  const healthTech = (nation.unlockedTechs ?? []).some((id) =>
    id.includes('health') || id.includes('hospital') || id === 'sci_11b'
  );
  const reformReduction = healthTech ? 0.82 : 1;
  const policyReduction = epidemic.policy === 'QUARANTINE' ? 0.55 : 1;
  const severityMultiplier = 1 + (epidemic.severity - 1) * 0.2;
  const mortalityRate = epidemic.baseMortalityRate * densePopulationFactor * reformReduction * policyReduction * (1 - hospitalReduction);
  const populationLoss = Math.max(0, Math.min(territory.population, territory.population * mortalityRate * severityMultiplier));
  const manpowerLoss = Math.max(0, populationLoss * 1000 * 0.12 * (1 + epidemic.manpowerPenaltyPct / 100));
  const productionPenaltyPct = Math.min(
    60,
    epidemic.productionPenaltyPct * (epidemic.policy === 'QUARANTINE' ? 1.35 : 1)
  );
  return { populationLoss, manpowerLoss, productionPenaltyPct };
}

export function buildEpidemicCrisis(
  epidemic: ActiveEpidemic,
  template: HistoricalEpidemicTemplate
): CrisisEventDefinition {
  return {
    id: `epidemic_${epidemic.id}_${epidemic.startedTick}`,
    title: `${epidemic.name}: Hekimbaşı Raporu`,
    category: 'EKONOMI',
    artworkSrc: template.artworkSrc,
    description: `${template.historicalNote} ${epidemic.name} eyaletlerinizde görülüyor. Ticaret akışını korumak hazineyi destekler; karantina ise ölüm ve yayılma riskini azaltır.`,
    historicalNote: `Etken: ${epidemic.pathogen}. Olay süresi yaklaşık ${epidemic.endsTick - epidemic.startedTick} gün. Hastane seviyeleri ve sağlık teknolojileri ölüm oranını azaltır.`,
    options: [
      {
        id: 'epidemic_quarantine',
        label: 'Karantina ve sağlık seferberliği uygula',
        effectSummary: '-350 Altın · Salgın ölümleri azalır · Ticaret yavaşlar',
        effects: { treasuryDelta: -350, stabilityDelta: 4, epidemicPolicy: 'QUARANTINE' },
      },
      {
        id: 'epidemic_open_trade',
        label: 'Ticareti açık tut, salgını kontrollü izle',
        effectSummary: '+250 Altın · Ticaret korunur · Salgın ölümleri artar',
        effects: { treasuryDelta: 250, stabilityDelta: -3, epidemicPolicy: 'OPEN_TRADE' },
      },
    ],
  };
}

export function applyEpidemicMonthlyImpact(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  tick: number;
  dateStr: string;
}): { nations: Record<string, Nation>; territories: Record<string, Territory>; newsEvents: WorldNewsEvent[] } {
  const { nations, territories, tick, dateStr } = params;
  let nextNations = nations;
  let nextTerritories = territories;
  const newsEvents: WorldNewsEvent[] = [];

  for (const nation of Object.values(nations)) {
    const epidemic = nation.activeEpidemic;
    if (!epidemic || nation.isEliminated) continue;
    if (tick >= epidemic.endsTick) {
      nextNations = { ...nextNations, [nation.id]: { ...nextNations[nation.id], activeEpidemic: null } };
      newsEvents.push({ id: `news_epidemic_end_${nation.id}_${tick}`, tick, dateStr, title: `${epidemic.name} sona erdi`, description: `${nation.name} sağlık kurumları salgın dalgasını kontrol altına aldı.`, type: 'REFORM', artworkSrc: epidemicArtworkForId(epidemic.id) });
      continue;
    }

    let populationLoss = 0;
    let manpowerLoss = 0;
    for (const territory of Object.values(territories)) {
      if (territory.ownerId !== nation.id) continue;
      const impact = computeEpidemicImpact(territory, nation, epidemic);
      populationLoss += impact.populationLoss;
      manpowerLoss += impact.manpowerLoss;
      if (impact.populationLoss > 0) {
        if (nextTerritories === territories) nextTerritories = { ...territories };
        nextTerritories[territory.id] = { ...territory, population: Math.max(1, territory.population - impact.populationLoss) };
      }
    }
    if (populationLoss > 0 || manpowerLoss > 0) {
      if (nextNations === nations) nextNations = { ...nations };
      nextNations[nation.id] = { ...nextNations[nation.id], manpower: Math.max(0, nation.manpower - manpowerLoss) };
      newsEvents.push({ id: `news_epidemic_wave_${nation.id}_${tick}`, tick, dateStr, title: `${epidemic.name}: sağlık bilançosu`, description: `${nation.name} nüfusunda yaklaşık ${Math.round(populationLoss).toLocaleString('tr-TR')} bin kişilik kayıp ve ${Math.round(manpowerLoss).toLocaleString('tr-TR')} insan gücü düşüşü kaydedildi. Hastane ve karantina yatırımları bu kaybı azaltır.`, type: 'ECONOMY', artworkSrc: epidemicArtworkForId(epidemic.id) });
    }
  }
  return { nations: nextNations, territories: nextTerritories, newsEvents };
}
