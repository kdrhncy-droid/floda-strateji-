import type { TechDefinition } from '../types/game';
import type { NationEconomyBreakdown } from './simulationEngine';
import type { NationConstructionCapacity, NationEnergyProfile } from './energyAndConstructionEngine';

type RecommendationBuildItem = { id: string; title: string };

export function chooseRecommendedTech(
  techTree: TechDefinition[],
  unlockedTechs: string[],
  economy: NationEconomyBreakdown
): TechDefinition | null {
  const available = techTree.filter((tech) => !unlockedTechs.includes(tech.id) && (!tech.prerequisite || unlockedTechs.includes(tech.prerequisite)));
  if (available.length === 0) return null;
  const supplyWarning = economy.nationalSupply?.status === 'WARNING' || economy.nationalSupply?.status === 'CRITICAL';
  const energyWarning = economy.energyProfile?.productionMultiplier !== undefined && economy.energyProfile.productionMultiplier < 0.95;
  const keywords = energyWarning ? ['enerji', 'elektrik', 'santral', 'füzyon', 'power'] : supplyWarning ? ['lojistik', 'ikmal', 'depo', 'ulaşım', 'yol'] : ['ekonomi', 'ticaret', 'sanayi', 'vergi', 'bilim'];
  return available.map((tech) => ({ tech, score: keywords.reduce((score, keyword) => score + ((tech.name + ' ' + tech.description + ' ' + tech.effectLabel).toLocaleLowerCase('tr-TR').includes(keyword) ? 3 : 0), 0) - tech.tier * 0.05 })).sort((a, b) => b.score - a.score || a.tech.tier - b.tech.tier)[0]?.tech ?? available[0];
}

export function chooseRecommendedBuilding(
  items: RecommendationBuildItem[],
  energy: NationEnergyProfile,
  capacity: NationConstructionCapacity
): { item: RecommendationBuildItem; reason: string } | null {
  const preferredId = energy.hasDeficit ? 'bld:powerPlant' : capacity.isFull ? 'bld:constructionOffice' : 'bld:granary';
  const item = items.find((candidate) => candidate.id === preferredId);
  if (!item) return null;
  return { item, reason: energy.hasDeficit ? `Enerji açığı üretimi ve araştırmayı düşürüyor (${energy.balance.toFixed(1)} net).` : capacity.isFull ? `Şantiye limiti dolu (${capacity.activeCount}/${capacity.maxConcurrent}); önce kapasiteyi artır.` : 'Ekonomik büyümeyi ve şehirlerin temel üretimini güçlendirmek için uygun başlangıç yatırımı.' };
}
