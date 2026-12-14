import type { Nation, Territory } from '../../types/game';
import { cleanProvinceName } from '../../utils/formatters';
import { getNationLegacyPoints } from '../civilizationLegacyEngine';
import {
  computeInvestInProvincePopGrowthCost,
  computeInvestInProvinceTaxEfficiencyCost,
} from '../provinceInvestmentCosts';
import { ECONOMY_INVEST_MAX_REPEAT } from './economyInvestmentBatchActions';
import type { EmpireActionPatch } from './empireActionTypes';
import { investInProvinceManpowerDomain } from './legacyAndInvestmentActions';

export const PROVINCE_INVESTMENT_DESCRIPTIONS = {
  MANPOWER_INVEST:
    'Eyaletin yerel insan gücü seviyesini yükselterek maksimum asker havuzunu ve aylık insan gücü üretimini artırır.',
  POPULATION_GROWTH:
    'Eyaletin aylık nüfus büyüme oranını hızlandırarak uzun vadede vergi ve insan gücü tabanını genişletir.',
  TAX_EFFICIENCY:
    'Eyaletteki nüfustan toplanan vergi oranını ve doğrudan hazine gelirini artırır.',
  ECONOMY_INVEST:
    'Eyaletin taban ekonomi puanını ve aylık üretim gelirini yükseltmek için kullanılır.',
} as const;

export function investInProvincePopGrowthDomain(params: {
  territoryId?: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryId, territories, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  let target: Territory | undefined = territoryId
    ? territories[territoryId]
    : undefined;

  if (!target || target.ownerId !== playerNationId || target.isOccupied) {
    const candidates = Object.values(territories)
      .filter((t) => t && t.ownerId === playerNationId && !t.isOccupied)
      .map((t) => ({
        t,
        info: computeInvestInProvincePopGrowthCost(t, p),
      }))
      .filter((x) => x.info.currentLevel < x.info.maxLevel)
      .sort(
        (a, b) =>
          Number(b.t.isCapital) - Number(a.t.isCapital) ||
          a.info.goldCost - b.info.goldCost
      );
    target = candidates[0]?.t;
  }

  if (!target) {
    return {
      toastMessage:
        'Tüm şehirleriniz azami Nüfus Artış Hızı yatırım kademesine ulaştı!',
    };
  }

  const info = computeInvestInProvincePopGrowthCost(target, p);
  if (info.currentLevel >= info.maxLevel) {
    return {
      toastMessage: `${cleanProvinceName(target.name)} eyaleti azami Nüfus Artış Hızı kademesine (${info.maxLevel}) ulaştı!`,
    };
  }

  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Nüfus artış hızı yatırımı için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Nüfus artış hızı yatırımı için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextLevel = info.currentLevel + 1;
  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
      },
    },
    territories: {
      ...territories,
      [target.id]: {
        ...target,
        populationGrowthInvested: nextLevel,
      },
    },
    toastMessage: `${cleanProvinceName(target.name)} nüfus artış hızı artırıldı (Kademe ${nextLevel}/${info.maxLevel} · +%${info.monthlyGrowthBonusPct}/ay · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}

export function investInProvinceTaxEfficiencyDomain(params: {
  territoryId?: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryId, territories, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  let target: Territory | undefined = territoryId
    ? territories[territoryId]
    : undefined;

  if (!target || target.ownerId !== playerNationId || target.isOccupied) {
    const candidates = Object.values(territories)
      .filter((t) => t && t.ownerId === playerNationId && !t.isOccupied)
      .map((t) => ({
        t,
        info: computeInvestInProvinceTaxEfficiencyCost(t, p),
      }))
      .filter((x) => x.info.currentLevel < x.info.maxLevel)
      .sort(
        (a, b) =>
          Number(b.t.isCapital) - Number(a.t.isCapital) ||
          b.t.baseGdp - a.t.baseGdp ||
          a.info.goldCost - b.info.goldCost
      );
    target = candidates[0]?.t;
  }

  if (!target) {
    return {
      toastMessage:
        'Tüm şehirleriniz azami Vergi Verimliliği yatırım kademesine ulaştı!',
    };
  }

  const info = computeInvestInProvinceTaxEfficiencyCost(target, p);
  if (info.currentLevel >= info.maxLevel) {
    return {
      toastMessage: `${cleanProvinceName(target.name)} eyaleti azami Vergi Verimliliği kademesine (${info.maxLevel}) ulaştı!`,
    };
  }

  const availLegacy = getNationLegacyPoints(p);
  if (p.treasury < info.goldCost) {
    return {
      toastMessage: `Vergi verimliliği yatırımı için yetersiz hazine! (${info.goldCost} Altın gerekli)`,
    };
  }
  if (availLegacy < info.legacyCost) {
    return {
      toastMessage: `Vergi verimliliği yatırımı için yetersiz Miras Puanı! (${info.legacyCost} Miras gerekli)`,
    };
  }

  const nextLevel = info.currentLevel + 1;
  return {
    soundCue: 'build',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - info.goldCost,
        legacyPoints: Number((availLegacy - info.legacyCost).toFixed(2)),
      },
    },
    territories: {
      ...territories,
      [target.id]: {
        ...target,
        taxEfficiencyInvested: nextLevel,
      },
    },
    toastMessage: `${cleanProvinceName(target.name)} vergi verimliliği artırıldı (Kademe ${nextLevel}/${info.maxLevel} · +%${info.taxBonusPct} Vergi · -${info.goldCost}A · -${info.legacyCost} Miras).`,
  };
}

function runMultiProvinceInvestment(
  repeatInput: number | undefined,
  label: string,
  params: {
    territoryId?: string;
    territories: Record<string, Territory>;
    nations: Record<string, Nation>;
    playerNationId: string;
  },
  stepFn: (p: {
    territoryId?: string;
    territories: Record<string, Territory>;
    nations: Record<string, Nation>;
    playerNationId: string;
  }) => EmpireActionPatch
): EmpireActionPatch {
  const repeat = Math.max(
    1,
    Math.min(ECONOMY_INVEST_MAX_REPEAT, Math.floor(repeatInput ?? 1))
  );
  if (repeat <= 1) {
    return stepFn(params);
  }

  let curNations = params.nations;
  let curTerritories = params.territories;
  let completed = 0;
  let lastToast: string | undefined;

  const startTreasury = params.nations[params.playerNationId]?.treasury ?? 0;
  const startLegacy = getNationLegacyPoints(params.nations[params.playerNationId]);

  for (let i = 0; i < repeat; i++) {
    const step = stepFn({
      territoryId: params.territoryId,
      territories: curTerritories,
      nations: curNations,
      playerNationId: params.playerNationId,
    });
    if (step.toastMessage) lastToast = step.toastMessage;
    if (!step.nations || !step.territories) {
      if (completed === 0) return step;
      break;
    }
    curNations = step.nations;
    curTerritories = step.territories;
    completed += 1;
  }

  const targetName =
    params.territoryId && curTerritories[params.territoryId]
      ? cleanProvinceName(curTerritories[params.territoryId].name)
      : 'Eyalet';
  const totalSpentGold = Math.max(
    0,
    Math.round(startTreasury - (curNations[params.playerNationId]?.treasury ?? startTreasury))
  );
  const totalSpentLegacy = Math.max(
    0,
    Math.round(startLegacy - getNationLegacyPoints(curNations[params.playerNationId]))
  );

  return {
    soundCue: 'build',
    nations: curNations,
    territories: curTerritories,
    toastMessage:
      completed === 1 && lastToast
        ? lastToast
        : `${targetName} ${label} ${completed}x artırıldı (-${totalSpentGold}A · -${totalSpentLegacy} Miras).`,
  };
}

export function investInProvincePopGrowthMultiDomain(params: {
  territoryId?: string;
  times?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  return runMultiProvinceInvestment(
    params.times,
    'nüfus artış hızı',
    params,
    investInProvincePopGrowthDomain
  );
}

export function investInProvinceTaxEfficiencyMultiDomain(params: {
  territoryId?: string;
  times?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  return runMultiProvinceInvestment(
    params.times,
    'vergi verimliliği',
    params,
    investInProvinceTaxEfficiencyDomain
  );
}

export function investInProvinceManpowerMultiDomain(params: {
  territoryId?: string;
  times?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  return runMultiProvinceInvestment(
    params.times,
    'insan gücü',
    params,
    investInProvinceManpowerDomain
  );
}
