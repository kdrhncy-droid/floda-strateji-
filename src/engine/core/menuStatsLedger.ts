import type { Nation } from '../../types/game';
import { getDailyInstallmentTotal, getTotalOutstanding } from '../loanEngine';

export interface BudgetEconomyInput {
  taxIncome: number;
  productionIncome: number;
  tradeIncome: number;
  straitTollIncome: number;
  caravanTradeIncome: number;
  seizedBlockadeIncome: number;
  concessionIncome?: number;
  concessionOutflow?: number;
  vassalIncome: number;
  vassalTributeOut: number;
  militaryUpkeep: number;
  overextensionUpkeep?: number;
  navalUpkeep?: number;
  buildingMaintenanceUpkeep: number;
  governanceUpkeep: number;
  infrastructureUpkeep?: number;
  inflationPenalty: number;
  netDailyGold: number;
  crimeGoldLoss?: number;
  blockadePenaltyLoss?: number;
}

export interface ActiveTroopsEconomyInput {
  totalGarrison: number;
  nationalSupply?: {
    activeTroops: number;
  } | null;
}

export interface NationBudgetLedger {
  /** Daily operating income components (sum === grossDailyIncome). */
  taxIncome: number;
  productionIncome: number;
  domesticTradeIncome: number;
  straitTollIncome: number;
  caravanTradeIncome: number;
  seizedBlockadeIncome: number;
  concessionIncome: number;
  vassalIncome: number;
  grossDailyIncome: number;

  /** Daily operating expense components (sum === totalOperatingExpense). */
  concessionOutflow: number;
  vassalTributeOut: number;
  landArmyUpkeep: number;
  overextensionUpkeep: number;
  navalUpkeep: number;
  militaryUpkeep: number;
  buildingMaintenanceUpkeep: number;
  governanceUpkeep: number;
  infrastructureUpkeep: number;
  /** Difference between rounded infrastructureUpkeep and raw building+governance float sum. */
  infrastructureRoundingDelta: number;
  inflationPenalty: number;
  totalOperatingExpense: number;

  /** Daily operating net gold (exact engine netDailyGold === grossDailyIncome - totalOperatingExpense). */
  netDailyGold: number;

  /** Active bank loan daily installment deducted separately by serviceLoans(). */
  dailyLoanInstallment: number;
  /** True daily treasury delta after loan installments. */
  netDailyCashflow: number;

  /** Pre-deducted informational losses (already applied inside income calculations, NOT double-subtracted). */
  crimeGoldLoss: number;
  blockadePenaltyLoss: number;

  /** Monthly (×30) reconciled figures matching Top HUD & EconomyDrawer "Aylık Hazine Bilançosu". */
  monthly: {
    taxIncome: number;
    productionIncome: number;
    domesticTradeIncome: number;
    straitAndBlockadeIncome: number;
    caravanTradeIncome: number;
    concessionIncome: number;
    vassalIncome: number;
    grossIncome: number;
    concessionOutflow: number;
    vassalTributeOut: number;
    landArmyUpkeep: number;
    overextensionUpkeep: number;
    navalUpkeep: number;
    militaryUpkeep: number;
    buildingMaintenanceUpkeep: number;
    governanceUpkeep: number;
    infrastructureUpkeep: number;
    inflationPenalty: number;
    totalOperatingExpense: number;
    netOperatingGold: number;
    loanInstallment: number;
    netCashflow: number;
  };
}

export interface NationDebtSummary {
  loanDebt: number;
  dailyInstallment: number;
  treasuryDeficit: number;
  totalDebt: number;
}

/**
 * Single source of truth for reconciling EconomyStats across HUD, EconomyDrawer,
 * NationDiplomacyModal/NationEconomyTab, HOI4 EconomyPanel, and QuickSearch.
 *
 * Guarantees:
 * - No double-counting of strait/caravan/seized-blockade trade sub-items
 * - No double-counting of pre-deducted crime/blockade revenue drags as operating expenses
 * - Exact identity: grossDailyIncome - totalOperatingExpense === econ.netDailyGold
 * - Clean separation of bank loan daily installments from operating budget
 */
export function buildNationBudgetLedger(
  econ: BudgetEconomyInput,
  nation?: Pick<Nation, 'loans'> | null
): NationBudgetLedger {
  const taxIncome = econ.taxIncome || 0;
  const productionIncome = econ.productionIncome || 0;
  const straitTollIncome = econ.straitTollIncome || 0;
  const caravanTradeIncome = econ.caravanTradeIncome || 0;
  const seizedBlockadeIncome = econ.seizedBlockadeIncome || 0;
  const tradeIncome = econ.tradeIncome || 0;
  const domesticTradeIncome = Math.max(
    0,
    tradeIncome - straitTollIncome - caravanTradeIncome - seizedBlockadeIncome
  );
  const concessionIncome = econ.concessionIncome || 0;
  const vassalIncome = econ.vassalIncome || 0;
  const grossDailyIncome =
    taxIncome + productionIncome + tradeIncome + vassalIncome + concessionIncome;

  const concessionOutflow = econ.concessionOutflow || 0;
  const vassalTributeOut = econ.vassalTributeOut || 0;
  const overextensionUpkeep = econ.overextensionUpkeep || 0;
  const navalUpkeep = econ.navalUpkeep || 0;
  const militaryUpkeep = econ.militaryUpkeep || 0;
  const landArmyUpkeep = Math.max(
    0,
    militaryUpkeep - overextensionUpkeep - navalUpkeep
  );

  const buildingMaintenanceUpkeep = econ.buildingMaintenanceUpkeep || 0;
  const governanceUpkeep = econ.governanceUpkeep || 0;
  const infrastructureUpkeep =
    econ.infrastructureUpkeep ?? Math.round(buildingMaintenanceUpkeep + governanceUpkeep);
  const infrastructureRoundingDelta = Number(
    (infrastructureUpkeep - (buildingMaintenanceUpkeep + governanceUpkeep)).toFixed(1)
  );
  const inflationPenalty = econ.inflationPenalty || 0;

  const totalOperatingExpense =
    vassalTributeOut +
    concessionOutflow +
    militaryUpkeep +
    infrastructureUpkeep +
    inflationPenalty;

  const netDailyGold = econ.netDailyGold;
  const dailyLoanInstallment = getDailyInstallmentTotal(nation);
  const netDailyCashflow = netDailyGold - dailyLoanInstallment;

  const crimeGoldLoss = econ.crimeGoldLoss || 0;
  const blockadePenaltyLoss = econ.blockadePenaltyLoss || 0;

  const mTax = Math.round(taxIncome * 30);
  const mProd = Math.round(productionIncome * 30);
  const mDomTrade = Math.round(domesticTradeIncome * 30);
  const mStraitBlockade = Math.round((straitTollIncome + seizedBlockadeIncome) * 30);
  const mCaravan = Math.round(caravanTradeIncome * 30);
  const mConcessionIn = Math.round(concessionIncome * 30);
  const mVassalIn = Math.round(vassalIncome * 30);
  const mGross = Math.round(grossDailyIncome * 30);

  const mConcessionOut = Math.round(concessionOutflow * 30);
  const mVassalOut = Math.round(vassalTributeOut * 30);
  const mLandArmy = Math.round(landArmyUpkeep * 30);
  const mOverext = Math.round(overextensionUpkeep * 30);
  const mNaval = Math.round(navalUpkeep * 30);
  const mMil = Math.round(militaryUpkeep * 30);
  const mBldMaint = Math.round(buildingMaintenanceUpkeep * 30);
  const mGov = Math.round(governanceUpkeep * 30);
  const mInfra = Math.round(infrastructureUpkeep * 30);
  const mInflation = Math.round(inflationPenalty * 30);
  const mOpExpense = Math.round(totalOperatingExpense * 30);
  const mNetOperating = Math.round(netDailyGold * 30);
  const mLoanInst = Math.round(dailyLoanInstallment * 30);
  const mNetCashflow = Math.round(netDailyCashflow * 30);

  return {
    taxIncome,
    productionIncome,
    domesticTradeIncome,
    straitTollIncome,
    caravanTradeIncome,
    seizedBlockadeIncome,
    concessionIncome,
    vassalIncome,
    grossDailyIncome,
    concessionOutflow,
    vassalTributeOut,
    landArmyUpkeep,
    overextensionUpkeep,
    navalUpkeep,
    militaryUpkeep,
    buildingMaintenanceUpkeep,
    governanceUpkeep,
    infrastructureUpkeep,
    infrastructureRoundingDelta,
    inflationPenalty,
    totalOperatingExpense,
    netDailyGold,
    dailyLoanInstallment,
    netDailyCashflow,
    crimeGoldLoss,
    blockadePenaltyLoss,
    monthly: {
      taxIncome: mTax,
      productionIncome: mProd,
      domesticTradeIncome: mDomTrade,
      straitAndBlockadeIncome: mStraitBlockade,
      caravanTradeIncome: mCaravan,
      concessionIncome: mConcessionIn,
      vassalIncome: mVassalIn,
      grossIncome: mGross,
      concessionOutflow: mConcessionOut,
      vassalTributeOut: mVassalOut,
      landArmyUpkeep: mLandArmy,
      overextensionUpkeep: mOverext,
      navalUpkeep: mNaval,
      militaryUpkeep: mMil,
      buildingMaintenanceUpkeep: mBldMaint,
      governanceUpkeep: mGov,
      infrastructureUpkeep: mInfra,
      inflationPenalty: mInflation,
      totalOperatingExpense: mOpExpense,
      netOperatingGold: mNetOperating,
      loanInstallment: mLoanInst,
      netCashflow: mNetCashflow,
    },
  };
}

/** Monthly manpower reinforcement (30× dailyManpower) matching TopHudHoldPopover. */
export function computeMonthlyManpowerGrowth(dailyManpower: number): number {
  return Math.round(Math.max(0, Number.isFinite(dailyManpower) ? dailyManpower : 0) * 30);
}

/** Formats monthly manpower gain compactly for Top HUD (e.g. 24.5B or 840). */
export function formatMonthlyManpowerGrowthLabel(dailyManpower: number): string {
  const monthly = computeMonthlyManpowerGrowth(dailyManpower);
  if (monthly >= 1000) {
    return `${(monthly / 1000).toFixed(1)}B`;
  }
  return String(monthly);
}

/** Real debt total (active bank loans + negative treasury deficit if any). */
export function computeNationDebtSummary(
  nation: Pick<Nation, 'loans' | 'treasury'> | null | undefined
): NationDebtSummary {
  const loanDebt = getTotalOutstanding(nation);
  const dailyInstallment = getDailyInstallmentTotal(nation);
  const treasuryDeficit =
    nation && Number.isFinite(nation.treasury) && nation.treasury < 0
      ? Math.abs(Math.round(nation.treasury))
      : 0;
  return {
    loanDebt,
    dailyInstallment,
    treasuryDeficit,
    totalDebt: loanDebt + treasuryDeficit,
  };
}

/** Unified active military strength across HUD, Council, MilitaryDrawer, and HOI4 panels. */
export function getUnifiedActiveTroops(
  playerEconomy?: ActiveTroopsEconomyInput | null,
  fallbackTroops = 0
): number {
  if (!playerEconomy) return Math.max(0, Math.round(fallbackTroops));
  return Math.max(
    0,
    Math.round(playerEconomy.nationalSupply?.activeTroops ?? playerEconomy.totalGarrison ?? fallbackTroops)
  );
}
