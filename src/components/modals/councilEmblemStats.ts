import type { GameModeId, Nation, Territory } from '../../types/game';
import type { AoH3StatEmblemItem } from '../common/AoH3StatEmblemStrip';
import type {
  NationEconomyBreakdown,
  computeNationEconomySummary,
  computeNationRegimentStats,
} from '../../engine/simulationEngine';
import type { NationConstructionCapacity } from '../../engine/energyAndConstructionEngine';
import {
  buildNationBudgetLedger,
  computeNationDebtSummary,
} from '../../engine/core/menuStatsLedger';
import {
  cleanProvinceName,
  formatNumber,
  formatPopulation,
  formatTroops,
} from '../../utils/formatters';

export interface BuildCouncilStatItemsParams {
  playerNation: Nation;
  capitalTerritory: Territory | undefined;
  ownedTerritoryCount: number;
  totalPlayerPop: number;
  gameMode?: GameModeId;
  treasury: number;
  playerWorldRank: number;
  techLevel: number;
  totalTechNodes: number;
  totalFocusNodes: number;
  unlockedLegacyTiers: number;
  unspentAdvPoints: number;
  councilEconomySummary: ReturnType<typeof computeNationEconomySummary>;
  councilRegiments: ReturnType<typeof computeNationRegimentStats>;
  councilConstructionCap: NationConstructionCapacity;
  playerEconomy?: NationEconomyBreakdown | null;
  onFocusTerritory?: (territoryId: string) => void;
  onOpenInvestmentsTab: () => void;
  onOpenTechTree: () => void;
}

export function buildCouncilStatItems(
  params: BuildCouncilStatItemsParams
): AoH3StatEmblemItem[] {
  const {
    playerNation,
    capitalTerritory,
    ownedTerritoryCount,
    totalPlayerPop,
    gameMode,
    treasury,
    playerWorldRank,
    techLevel,
    totalTechNodes,
    totalFocusNodes,
    unlockedLegacyTiers,
    unspentAdvPoints,
    councilEconomySummary,
    councilRegiments,
    councilConstructionCap,
    playerEconomy,
    onFocusTerritory,
    onOpenInvestmentsTab,
    onOpenTechTree,
  } = params;

  const capName = capitalTerritory
    ? cleanProvinceName(capitalTerritory.name)
    : 'Yok';
  const monthlyNet = playerEconomy
    ? buildNationBudgetLedger(playerEconomy, playerNation).monthly.netCashflow
    : null;
  const debt = computeNationDebtSummary(playerNation);
  const monthlyDebtInstallment = Math.round(debt.dailyInstallment * 30);

  return [
    // Row 1 (Core Empire Overview): Rank · Provinces · Population · Economy · Technology
    {
      key: 'rank',
      emblemId: 'trophy_rank',
      shortValue: `#${playerWorldRank}`,
      valueColorClass: 'text-[#e0b86e]',
      label: 'Dünya Güç Sıralaması',
      detail: `Dünya sıralamasında #${playerWorldRank}`,
    },
    {
      key: 'provinces',
      emblemId: 'nav_province',
      shortValue: String(ownedTerritoryCount),
      valueColorClass: 'text-[#fbf4e4]',
      label: 'Eyalet Sayısı',
      detail: `${ownedTerritoryCount} Toprak · Başkent: ${capName}`,
      actionLabel: capitalTerritory && onFocusTerritory ? 'Başkent' : undefined,
      onAction:
        capitalTerritory && onFocusTerritory
          ? () => onFocusTerritory(capitalTerritory.id)
          : undefined,
    },
    {
      key: 'population',
      emblemId: 'population',
      shortValue: formatPopulation(totalPlayerPop, gameMode),
      valueColorClass: 'text-[#fbf4e4]',
      label: 'Toplam Nüfus',
      detail: `Toplam nüfus: ${formatPopulation(totalPlayerPop, gameMode)}`,
    },
    {
      key: 'economy',
      emblemId: 'nav_economy',
      shortValue: formatNumber(councilEconomySummary.totalEconomy),
      valueColorClass: 'text-emerald-300',
      label: 'Ekonomi Gücü',
      detail:
        monthlyNet !== null
          ? `Toplam Ekonomi: ${councilEconomySummary.totalEconomy.toLocaleString('tr-TR')} · Aylık Net: ${monthlyNet >= 0 ? '+' : ''}${monthlyNet.toLocaleString('tr-TR')}/ay`
          : `Toplam Ekonomi: ${councilEconomySummary.totalEconomy.toLocaleString('tr-TR')} · Vergi: %${Math.round(playerNation.taxRate ?? 25)}`,
      actionLabel: 'Yatırım',
      onAction: onOpenInvestmentsTab,
    },
    {
      key: 'technology',
      emblemId: 'tech',
      shortValue: String(techLevel),
      valueColorClass: 'text-sky-300',
      label: 'Teknoloji Seviyesi',
      detail: `Seviye ${techLevel} · ${(playerNation.unlockedTechs || []).length}/${totalTechNodes} Araştırma`,
      actionLabel: 'Ağaç',
      onAction: onOpenTechTree,
    },
    // Row 2 (Treasury, Military & War): Treasury · Manpower · Regiments · Debt · War Exhaustion
    {
      key: 'treasury',
      emblemId: 'gold',
      shortValue: formatNumber(treasury),
      valueColorClass: 'text-[#f0ca7d]',
      label: 'Devlet Hazinesi',
      detail: `${treasury.toLocaleString('tr-TR')} Altın · İstikrar: %${Math.round(playerNation.stability ?? 75)}`,
    },
    {
      key: 'manpower_pool',
      emblemId: 'manpower',
      shortValue: formatTroops(Math.floor(playerNation.manpower || 0)),
      valueColorClass: 'text-[#fbf4e4]',
      label: 'İnsan Gücü',
      detail: `Yedek insan gücü: ${formatTroops(Math.floor(playerNation.manpower || 0))}`,
    },
    {
      key: 'regiments',
      emblemId: 'army',
      shortValue: `${councilRegiments.currentRegiments}/${councilRegiments.regimentLimit}`,
      valueColorClass:
        councilRegiments.currentRegiments > councilRegiments.regimentLimit
          ? 'text-amber-300'
          : 'text-[#fbf4e4]',
      label: 'Alay Sınırı (Toprak · Nüfus · İnsan Gücü)',
      detail: `${councilRegiments.currentRegiments}/${councilRegiments.regimentLimit} Alay (${formatTroops(councilRegiments.limitTroops)}) · Toprak (${councilRegiments.ownedTerritoryCount}): +${councilRegiments.territoryRegiments} · Nüfus: +${councilRegiments.populationRegiments} · İG: +${councilRegiments.manpowerRegiments} · Altyapı: +${councilRegiments.infrastructureRegiments}`,
      actionLabel: 'Yatırım',
      onAction: onOpenInvestmentsTab,
    },
    {
      key: 'credits_debt',
      emblemId: 'bank_vault',
      shortValue: formatNumber(debt.totalDebt),
      valueColorClass: debt.totalDebt > 0 ? 'text-rose-300' : 'text-emerald-300',
      label: 'Krediler / Borçlar',
      detail:
        debt.totalDebt > 0
          ? `Toplam Borç: ${debt.totalDebt.toLocaleString('tr-TR')} altın${monthlyDebtInstallment > 0 ? ` · Aylık Taksit: -${monthlyDebtInstallment.toLocaleString('tr-TR')} A/ay` : ''}`
          : 'Aktif devlet borcu yok (0 altın)',
    },
    {
      key: 'war_exhaustion',
      emblemId: 'war',
      shortValue: `%${Math.round(playerNation.warExhaustion || 0)}`,
      valueColorClass: (playerNation.warExhaustion || 0) >= 60 ? 'text-rose-300' : 'text-amber-300',
      label: 'Savaş Yorgunluğu',
      detail: `Savaş yorgunluğu: %${Math.round(playerNation.warExhaustion || 0)} / 100`,
    },
    // Row 3 (Diplomacy, Legacy & State Capacity): AE · Legacies · Tech Points · Focuses · Construction Sites
    {
      key: 'aggressive_expansion',
      emblemId: 'aggressive_threat',
      shortValue: `%${Math.round(playerNation.aggressiveExpansion || 0)}`,
      valueColorClass: (playerNation.aggressiveExpansion || 0) >= 75 ? 'text-rose-300' : 'text-emerald-300',
      label: 'Agresif Genişleme',
      detail: `Agresif genişleme: %${Math.round(playerNation.aggressiveExpansion || 0)} / 100`,
    },
    {
      key: 'legacy_unlocked',
      emblemId: 'legacy',
      shortValue: String(unlockedLegacyTiers),
      valueColorClass: 'text-amber-300',
      label: 'Açılan Miraslar',
      detail: `${unlockedLegacyTiers} medeniyet mirası kademesi açıldı`,
    },
    {
      key: 'tech_points',
      emblemId: 'advantages_crest',
      shortValue: String(unspentAdvPoints),
      valueColorClass: 'text-sky-300',
      label: 'Teknoloji Puanı',
      detail: `Harcanabilir teknoloji avantaj puanı: ${unspentAdvPoints}`,
    },
    {
      key: 'focuses',
      emblemId: 'reforms_edict',
      shortValue: `${playerNation.completedFocusIds?.length ?? 0}/${totalFocusNodes}`,
      valueColorClass: 'text-[#e0b86e]',
      label: 'Açılan Odaklar',
      detail: `${playerNation.completedFocusIds?.length ?? 0} / ${totalFocusNodes} ulusal odak tamamlandı`,
    },
    {
      key: 'construction_sites',
      emblemId: 'nav_construction',
      shortValue: `${councilConstructionCap.activeCount}/${councilConstructionCap.maxConcurrent}`,
      valueColorClass:
        councilConstructionCap.remainingSlots === 0
          ? 'text-amber-300'
          : 'text-[#f0ca7d]',
      label: 'Şantiye Kapasitesi',
      detail: `Eşzamanlı şantiye: ${councilConstructionCap.activeCount}/${councilConstructionCap.maxConcurrent} (${councilConstructionCap.remainingSlots} boş)`,
      actionLabel: 'Yatırım',
      onAction: onOpenInvestmentsTab,
    },
  ];
}
