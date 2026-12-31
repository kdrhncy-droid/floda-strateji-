import type {
  ActiveWar,
  BuildingType,
  DiplomaticRelation,
  Nation,
  Territory,
} from '../types/game';
import type { StrategicResourceKey } from './strategicEquipmentEconomy';
import { evaluateOilTradeQuote } from './oilEconomyAndTrade';

export type BottleneckQuickFixAction =
  | {
      kind: 'OPEN_OIL_TRADE';
      label: string;
    }
  | {
      kind: 'OPEN_CONSTRUCTION';
      building: BuildingType;
      label: string;
      hintTr: string;
    }
  | {
      kind: 'OPEN_ECONOMY';
      label: string;
      hintTr: string;
    };

export interface OilSupplierMatch {
  nationId: string;
  nationName: string;
  oilStockpile: number;
  goldPerOil: number;
  isAllied: boolean;
}

/**
 * Resolves 1-tap Turkish quick-fix actions for a missing or bottleneck resource
 * so players can immediately jump to building the matching factory or buying oil.
 */
export function resolveResourceQuickFixOptions(
  resourceKey: StrategicResourceKey | null | undefined
): BottleneckQuickFixAction[] {
  if (!resourceKey) return [];
  switch (resourceKey) {
    case 'oil':
      return [
        {
          kind: 'OPEN_OIL_TRADE',
          label: 'Petrol Satın Al',
        },
        {
          kind: 'OPEN_CONSTRUCTION',
          building: 'oilRefinery',
          label: 'Rafineri Kur',
          hintTr: 'İnşaat menüsü açıldı — Petrol Rafinerisi kurarak aylık petrol üretimi ve depo kapasitesi artırabilirsiniz.',
        },
      ];
    case 'weapons':
      return [
        {
          kind: 'OPEN_CONSTRUCTION',
          building: 'weaponsFactory',
          label: 'Silah Fabrikası Kur',
          hintTr: 'İnşaat menüsü açıldı — Silah Fabrikası kurarak aylık Silah Teçhizatı üretebilirsiniz.',
        },
      ];
    case 'tankParts':
      return [
        {
          kind: 'OPEN_CONSTRUCTION',
          building: 'tankFactory',
          label: 'Tank Fabrikası Kur',
          hintTr: 'İnşaat menüsü açıldı — Tank Fabrikası kurarak aylık Tank Parçası üretebilirsiniz.',
        },
      ];
    case 'navalParts':
      return [
        {
          kind: 'OPEN_CONSTRUCTION',
          building: 'shipyard',
          label: 'Tersane Kur',
          hintTr: 'İnşaat menüsü açıldı — Kıyı eyaletine Tersane kurarak aylık Deniz Parçası üretebilirsiniz.',
        },
      ];
    case 'gold':
      return [
        {
          kind: 'OPEN_ECONOMY',
          label: 'Ekonomi / Bütçe',
          hintTr: 'Ekonomi paneli açıldı — Vergi ve bütçe dengesini düzenleyebilirsiniz.',
        },
      ];
    case 'manpower':
      return [
        {
          kind: 'OPEN_CONSTRUCTION',
          building: 'barracks',
          label: 'Kışla / Hastane Kur',
          hintTr: 'İnşaat menüsü açıldı — Kışla veya Hastane kurarak insan gücü kapasitesini artırabilirsiniz.',
        },
      ];
    default:
      return [];
  }
}

/**
 * Selects the best available oil-exporting nation for a 1-tap "Petrol Satın Al" shortcut,
 * preferring friendly/allied nations with abundant surplus oil and reasonable pricing.
 */
export function findBestOilSupplierNation(params: {
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): OilSupplierMatch | null {
  const { playerNationId, nations, territories, relations, wars } = params;
  const buyer = nations[playerNationId];
  if (!buyer) return null;

  let best: (OilSupplierMatch & { score: number }) | null = null;

  for (const seller of Object.values(nations)) {
    if (!seller || seller.id === playerNationId || seller.isEliminated || seller.id === 'UNCLAIMED') continue;
    if (typeof seller.oilStockpile === 'number' && seller.oilStockpile < 25) continue;

    const quote = evaluateOilTradeQuote({
      buyer,
      seller,
      territories,
      relations,
      wars,
    });
    if (!quote.canTrade || quote.sellerCurrentOil < 25) continue;

    const stock = quote.sellerCurrentOil;
    const score =
      (quote.acceptsOffer ? 500 : 0) +
      (quote.isAllied ? 220 : 0) +
      Math.min(400, stock) +
      quote.relationScore * 1.5 -
      quote.goldPerOil * 6;

    if (!best || score > best.score) {
      best = {
        nationId: seller.id,
        nationName: seller.name,
        oilStockpile: stock,
        goldPerOil: quote.goldPerOil,
        isAllied: quote.isAllied,
        score,
      };
    }
  }

  if (!best) return null;
  return {
    nationId: best.nationId,
    nationName: best.nationName,
    oilStockpile: best.oilStockpile,
    goldPerOil: best.goldPerOil,
    isAllied: best.isAllied,
  };
}
