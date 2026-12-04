import type { BuildingType, Nation, Territory } from '../types/game';
import { calculateProvinceDevelopment } from './core/provinceDevelopmentCalc';

/** Immediate hypothetical local development after completion, with all other inputs unchanged.
 * This is not national income: assimilation, taxes, maintenance, blockades and other effects
 * are applied elsewhere. Queued construction or future changes may alter the result.
 */
export function previewLocalBuildingImpact(
  territory: Territory,
  nation: Pick<Nation, 'unlockedTechs' | 'enactedReforms' | 'budget'>,
  building: BuildingType,
  extraBaseGdp = 0,
) {
  const before = calculateProvinceDevelopment(territory, nation);
  const after = calculateProvinceDevelopment({
    ...territory,
    baseGdp: extraBaseGdp > 0 ? Math.round((territory.baseGdp || 40) + extraBaseGdp) : territory.baseGdp,
    buildings: { ...territory.buildings, [building]: (territory.buildings[building] || 0) + 1 },
  }, nation);
  return { before, after };
}

/** Qualitative purpose only; exact effects depend on other game systems and context. */
export const BUILDING_PURPOSE: Record<BuildingType, string> = {
  factory: 'Üretim ve eyalet kalkınması',
  barracks: 'İnsan gücü ve asker yetiştirme',
  fortress: 'Eyalet savunması ve kuşatma direnci',
  university: 'Araştırma ve eyalet kalkınması',
  tradeHub: 'Ticaret ve eyalet kalkınması',
  supplyDepot: 'Ordu ikmali ve eyalet kalkınması',
  shipyard: 'Denizcilik ve ticaret',
  mint: 'Vergi ve eyalet kalkınması',
  granary: 'İnsan gücü ve eyalet kalkınması',
  school: 'Araştırma ve eyalet kalkınması',
  highSchool: 'Araştırma ve eyalet kalkınması',
  observatory: 'Araştırma ve eyalet kalkınması',
  armyHearth: 'Yerel ordu bakımı ve asker yetiştirme',
  artilleryFoundry: 'Topçu ve eyalet kalkınması',
  courthouse: 'İdare ve eyalet kalkınması',
  roadNetwork: 'Ulaşım, ticaret ve kalkınma',
  monument: 'Medeniyet mirası ve eyalet kalkınması',
  nationalMuseum: 'Medeniyet mirası ve araştırma',
  capitalPalace: 'Başkent idaresi ve medeniyet mirası',
};
