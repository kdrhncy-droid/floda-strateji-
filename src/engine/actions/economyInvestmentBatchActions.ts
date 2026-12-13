import type { Nation, Territory } from '../../types/game';
import {
  computeInvestInProvinceEconomyCost,
} from '../civilizationLegacyEngine';
import { cleanProvinceName } from '../../utils/formatters';
import type { EmpireActionPatch } from './empireActionTypes';
import { investInProvinceEconomyDomain } from './legacyAndInvestmentActions';

export const ECONOMY_INVEST_MAX_REPEAT = 10;
export const PROVINCE_EXPLOIT_MIN_BASE_GDP = 12;

export interface ProvinceExploitReward {
  canExploit: boolean;
  goldGain: number;
  gdpLoss: number;
  investedLoss: number;
}

/**
 * Computes the immediate gold payout and economic reduction for one "Ekonomiyi Sömür"
 * (Exploit Economy) action on a player-owned province.
 */
export function computeProvinceExploitEconomyReward(
  territory: Territory,
  nation: Nation
): ProvinceExploitReward {
  const invested = Math.max(0, Math.floor(territory.economyInvested ?? 0));
  const baseGdp = Math.max(0, Math.floor(territory.baseGdp || 20));
  const canExploit = invested > 0 || baseGdp > PROVINCE_EXPLOIT_MIN_BASE_GDP;
  if (!canExploit) {
    return { canExploit: false, goldGain: 0, gdpLoss: 0, investedLoss: 0 };
  }

  const investInfo = computeInvestInProvinceEconomyCost(territory, nation);
  const goldGain = Math.max(45, Math.round(investInfo.goldCost * 0.68));
  const investedLoss = invested > 0 ? Math.min(invested, 2) : 0;
  const gdpLoss =
    investedLoss > 0
      ? Math.min(Math.max(1, baseGdp - PROVINCE_EXPLOIT_MIN_BASE_GDP), investedLoss)
      : Math.min(2, Math.max(1, baseGdp - PROVINCE_EXPLOIT_MIN_BASE_GDP));

  return {
    canExploit: true,
    goldGain,
    gdpLoss,
    investedLoss,
  };
}

/**
 * Repeats `investInProvinceEconomyDomain` up to `times` iterations (1..10) on the chosen
 * territory, stopping cleanly if the population cap or treasury/legacy limit is reached.
 */
export function investInProvinceEconomyMultiDomain(params: {
  territoryId?: string;
  times?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const repeat = Math.max(
    1,
    Math.min(ECONOMY_INVEST_MAX_REPEAT, Math.floor(params.times ?? 1))
  );
  if (repeat <= 1) {
    return investInProvinceEconomyDomain(params);
  }

  let curNations = params.nations;
  let curTerritories = params.territories;
  let completed = 0;
  let lastWarning: EmpireActionPatch['economyCapWarning'];
  let lastToast: string | undefined;

  const startTreasury = params.nations[params.playerNationId]?.treasury ?? 0;
  const startGdp = params.territoryId
    ? params.territories[params.territoryId]?.baseGdp ?? 0
    : 0;

  for (let i = 0; i < repeat; i++) {
    const step = investInProvinceEconomyDomain({
      territoryId: params.territoryId,
      territories: curTerritories,
      nations: curNations,
      playerNationId: params.playerNationId,
    });
    if (step.economyCapWarning) lastWarning = step.economyCapWarning;
    if (step.toastMessage) lastToast = step.toastMessage;
    if (!step.nations || !step.territories) {
      if (completed === 0) return step;
      break;
    }
    curNations = step.nations;
    curTerritories = step.territories;
    completed += 1;
  }

  const targetName = params.territoryId && curTerritories[params.territoryId]
    ? cleanProvinceName(curTerritories[params.territoryId].name)
    : 'Eyalet';
  const totalSpentGold = Math.max(
    0,
    Math.round(startTreasury - (curNations[params.playerNationId]?.treasury ?? startTreasury))
  );
  const totalGdpGain = params.territoryId
    ? Math.max(0, (curTerritories[params.territoryId]?.baseGdp ?? startGdp) - startGdp)
    : completed;

  return {
    soundCue: 'build',
    nations: curNations,
    territories: curTerritories,
    ...(lastWarning ? { economyCapWarning: lastWarning } : {}),
    toastMessage:
      completed === 1 && lastToast
        ? lastToast
        : `${targetName} ekonomisine ${completed}x yatırım yapıldı (+${totalGdpGain} Üretim · -${totalSpentGold}A).`,
  };
}

/**
 * AoH3-style "Ekonomiyi Sömür" (Exploit Economy): reduces a province's economic development
 * in exchange for an immediate gold cash injection into the national treasury.
 */
export function exploitProvinceEconomyDomain(params: {
  territoryId?: string;
  times?: number;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { territoryId, territories, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p || !territoryId) return {};

  const initialTarget = territories[territoryId];
  if (!initialTarget || initialTarget.ownerId !== playerNationId || initialTarget.isOccupied) {
    return {
      toastMessage: 'Ekonomiyi sömürmek için kendi kontrolünüzdeki bir şehri seçin.',
    };
  }

  const repeat = Math.max(
    1,
    Math.min(ECONOMY_INVEST_MAX_REPEAT, Math.floor(params.times ?? 1))
  );

  let curNation = p;
  let curTerr = initialTarget;
  let completed = 0;
  let totalGold = 0;
  let totalGdpLoss = 0;

  for (let i = 0; i < repeat; i++) {
    const reward = computeProvinceExploitEconomyReward(curTerr, curNation);
    if (!reward.canExploit) break;

    curNation = {
      ...curNation,
      treasury: curNation.treasury + reward.goldGain,
    };
    curTerr = {
      ...curTerr,
      economyInvested: Math.max(0, (curTerr.economyInvested ?? 0) - reward.investedLoss),
      baseGdp: Math.max(PROVINCE_EXPLOIT_MIN_BASE_GDP, (curTerr.baseGdp || 20) - reward.gdpLoss),
    };
    completed += 1;
    totalGold += reward.goldGain;
    totalGdpLoss += reward.gdpLoss;
  }

  if (completed === 0) {
    return {
      economyCapWarning: {
        id: `eexp_min_${initialTarget.id}_${Date.now()}`,
        text: 'Ekonomi en alt seviyede',
        territoryId: initialTarget.id,
        createdAtMs: Date.now(),
      },
      toastMessage: `${cleanProvinceName(initialTarget.name)} ekonomisi sömürülebilecek en alt seviyede!`,
    };
  }

  return {
    soundCue: 'coin',
    nations: {
      ...nations,
      [playerNationId]: curNation,
    },
    territories: {
      ...territories,
      [curTerr.id]: curTerr,
    },
    toastMessage: `${cleanProvinceName(curTerr.name)} ekonomisi ${completed}x sömürüldü (+${totalGold} Altın · -${totalGdpLoss} Üretim).`,
  };
}
