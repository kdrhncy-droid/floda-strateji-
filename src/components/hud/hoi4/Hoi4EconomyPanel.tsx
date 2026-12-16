import React, { useMemo, useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { CommandDrawersProps } from '../../drawers/drawerTypes';
import { EconomyLoanCard } from '../../drawers/EconomyLoanCard';
import { RESOURCE_INFO, BUILDINGS, getBuildingDisplayName } from '../../../data/world2026Data';
import {
  calculateProvinceDevelopment,
  computeNationEconomySummary,
} from '../../../engine/simulationEngine';
import {
  buildNationBudgetLedger,
  getUnifiedActiveTroops,
} from '../../../engine/core/menuStatsLedger';
import { estimateProvinceEconomyInvestmentRoi } from '../../../engine/core/economyInvestmentRoi';
import { computeNationIndustrialEquipmentProfile } from '../../../engine/industrialEquipmentEngine';
import { evaluateActiveStraits } from '../../../engine/straitsAndTradeEngine';
import { cleanProvinceName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { ResourceIllustratedBadge } from '../../illustrations/AoH3Illustrations';
import {
  FactoryEmblem,
  ProductionAnvilEmblem,
  SupplyCrateEmblem,
  TradeScaleEmblem,
  TreasuryCoinsEmblem,
} from './Hoi4TacticalIcons';

export const Hoi4EconomyPanel: React.FC<CommandDrawersProps> = ({
  playerNation,
  playerEconomy,
  selectedTerritory,
  territories,
  wars,
  onClose,
  onSetActiveTab,
  onUpdateTaxRate,
  onUpdateBudget,
  onUpdateMilitaryFactoryShare,
  onCentralBankIntervention,
  onIssueWarBonds,
  onTakeLoan,
  onRepayLoan,
  onInvestInProvinceEconomy,
  onOpenPlayerInvestments,
  onSelectTerritory,
  gameMode = 'EMPIRES_1440',
}) => {
  const [provinceSearch, setProvinceSearch] = useState('');

  const ownedTerritories = useMemo(
    () =>
      Object.values(territories)
        .filter((t) => t && t.ownerId === playerNation.id && !t.isOccupied)
        .sort(
          (a, b) =>
            Number(b.isCapital) - Number(a.isCapital) ||
            b.baseGdp - a.baseGdp ||
            a.name.localeCompare(b.name, 'tr')
        ),
    [territories, playerNation.id]
  );

  const economySummary = useMemo(
    () => computeNationEconomySummary(playerNation, territories),
    [playerNation, territories]
  );

  const equipmentProfile = useMemo(
    () =>
      computeNationIndustrialEquipmentProfile({
        nation: playerNation,
        territories: ownedTerritories,
        wars,
        energyProductionMult: playerEconomy.energyProfile?.productionMultiplier ?? 1.0,
        gameMode,
      }),
    [playerNation, ownedTerritories, wars, playerEconomy.energyProfile?.productionMultiplier, gameMode]
  );

  const provinceInvestRows = useMemo(() => {
    const q = provinceSearch.trim().toLocaleLowerCase('tr-TR');
    return ownedTerritories
      .filter((t) => !q || cleanProvinceName(t.name).toLocaleLowerCase('tr-TR').includes(q))
      .map((t) => {
        const dev = calculateProvinceDevelopment(t, playerNation);
        const roi = estimateProvinceEconomyInvestmentRoi(t, playerNation);
        return {
          territory: t,
          devScore: Math.round(dev.developmentScore),
          cost: roi.goldCost,
          dailyGain: roi.estimatedDailyGoldGain,
          invested: Math.round(t.economyInvested || 0),
        };
      })
      .slice(0, 18);
  }, [ownedTerritories, provinceSearch, playerNation]);

  const activeConstructions = useMemo(() => {
    const rows: Array<{
      territoryId: string;
      provinceName: string;
      buildingName: string;
      progressPct: number;
      remainingDays: number;
    }> = [];
    for (const t of ownedTerritories) {
      for (const q of t.constructionQueue || []) {
        const bDef = BUILDINGS.find((b) => b.id === q.building);
        const pct = Math.max(
          4,
          Math.min(100, Math.round((q.progressDays / Math.max(1, q.totalDays)) * 100))
        );
        rows.push({
          territoryId: t.id,
          provinceName: cleanProvinceName(t.name),
          buildingName: bDef ? getBuildingDisplayName(bDef, gameMode) : q.building,
          progressPct: pct,
          remainingDays: Math.max(1, q.totalDays - q.progressDays),
        });
      }
    }
    return rows.slice(0, 6);
  }, [ownedTerritories, gameMode]);

  const allWorldStraits = useMemo(
    () => evaluateActiveStraits(territories, wars),
    [territories, wars]
  );

  const totalFactories = ownedTerritories.reduce(
    (sum, t) => sum + (t.buildings?.factory || 0),
    0
  );
  const totalWorkshops = ownedTerritories.reduce(
    (sum, t) => sum + (t.buildings?.tradeHub || 0) + (t.buildings?.barracks || 0),
    0
  );
  const taxPct = Math.round(playerNation.taxRate ?? 25);
  const milShare = Math.round(equipmentProfile.militaryFactoryShare);
  const civShare = Math.max(0, 100 - milShare);
  const budgetLedger = useMemo(
    () => buildNationBudgetLedger(playerEconomy, playerNation),
    [playerEconomy, playerNation]
  );
  const activeTroopsTotal = getUnifiedActiveTroops(playerEconomy);

  const focusProvince =
    selectedTerritory &&
    selectedTerritory.ownerId === playerNation.id &&
    !selectedTerritory.isOccupied
      ? selectedTerritory
      : ownedTerritories[0];

  return (
    <div
      data-testid="hoi4-economy-panel"
      className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs text-slate-100"
    >
      {/* Column 1: BÜTÇE, VERGİ & MALİYE */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2 flex flex-col max-h-[540px] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-2">
          <div className="flex items-center gap-2 font-extrabold tracking-wide uppercase text-amber-200">
            <TreasuryCoinsEmblem className="w-4 h-4" />
            <span>Bütçe &amp; Maliye</span>
          </div>
          <span
            className={`font-mono-num font-extrabold ${
              budgetLedger.netDailyCashflow >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {budgetLedger.netDailyCashflow >= 0 ? '+' : ''}
            {budgetLedger.netDailyCashflow} A/g
          </span>
        </div>

        {/* Income vs Expenses */}
        <div className="space-y-1 font-mono-num text-[11px] bg-[#0d1219] rounded border border-slate-700/60 p-2">
          <div className="flex justify-between">
            <span className="text-slate-300 font-sans">Vergi &amp; Üretim</span>
            <span className="text-emerald-400 font-bold">
              +{budgetLedger.taxIncome + budgetLedger.productionIncome} A
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300 font-sans">Ticaret &amp; Boğazlar</span>
            <span className="text-emerald-400 font-bold">
              +{playerEconomy.tradeIncome} A
            </span>
          </div>
          {budgetLedger.vassalIncome > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-300 font-sans">Vasal Haracı</span>
              <span className="text-emerald-400 font-bold">
                +{budgetLedger.vassalIncome} A
              </span>
            </div>
          )}
          {budgetLedger.vassalTributeOut > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-300 font-sans">Üst Devlet Haracı</span>
              <span className="text-rose-400 font-bold">
                -{budgetLedger.vassalTributeOut} A
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-300 font-sans">
              Ordu ({formatTroopsShort(activeTroopsTotal)})
            </span>
            <span className="text-rose-400 font-bold">-{budgetLedger.militaryUpkeep} A</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300 font-sans">Altyapı, Yönetim &amp; Enf.</span>
            <span className="text-rose-400 font-bold">
              -{budgetLedger.infrastructureUpkeep + budgetLedger.inflationPenalty} A
            </span>
          </div>
          {budgetLedger.dailyLoanInstallment > 0 && (
            <div className="flex justify-between">
              <span className="text-amber-300 font-sans">Kredi Taksitleri</span>
              <span className="text-rose-400 font-bold">
                -{budgetLedger.dailyLoanInstallment} A
              </span>
            </div>
          )}
        </div>

        {/* Tax & Budget Sliders */}
        <div className="space-y-2 bg-[#0d1219] rounded border border-slate-700/60 p-2.5">
          <label className="block space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="font-bold text-slate-200">Vergi Oranı</span>
              <span className="font-mono-num font-bold text-amber-300">%{taxPct}</span>
            </div>
            <input
              type="range"
              min={5}
              max={60}
              value={taxPct}
              onChange={(e) => onUpdateTaxRate(Number(e.target.value))}
              className="w-full accent-sky-400 cursor-pointer"
            />
          </label>

          {(
            [
              { key: 'military' as const, label: 'Askerî Harcama' },
              { key: 'research' as const, label: 'Bilim & Ar-Ge' },
              { key: 'economy' as const, label: 'Ekonomi & Yatırım' },
            ] as const
          ).map(({ key, label }) => {
            const val = Math.round(playerNation.budget?.[key] ?? 30);
            return (
              <label key={key} className="block space-y-0.5">
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-slate-300">{label}</span>
                  <span className="font-mono-num text-sky-300">%{val}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={val}
                  onChange={(e) => onUpdateBudget(key, Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
            );
          })}
        </div>

        {/* Monetary Interventions */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              sound.playCoin();
              onCentralBankIntervention();
            }}
            className="min-h-[36px] px-2 py-1 rounded bg-[#1b222e] hover:bg-slate-700 border border-slate-600 text-[10.5px] font-bold flex flex-col items-center justify-center cursor-pointer"
          >
            <span>Enflasyon Düşür</span>
            <span className="text-[9.5px] font-mono-num text-emerald-300">800A · -%2.5</span>
          </button>
          <button
            type="button"
            onClick={() => {
              sound.playCoin();
              onIssueWarBonds();
            }}
            className="min-h-[36px] px-2 py-1 rounded bg-[#1b222e] hover:bg-slate-700 border border-slate-600 text-[10.5px] font-bold flex flex-col items-center justify-center cursor-pointer"
          >
            <span>Devlet Tahvili</span>
            <span className="text-[9.5px] font-mono-num text-amber-300">+850A · +%4.5 Enf</span>
          </button>
        </div>

        <EconomyLoanCard
          nation={playerNation}
          dailyGrossIncome={
            playerEconomy.taxIncome +
            playerEconomy.productionIncome +
            playerEconomy.tradeIncome +
            playerEconomy.vassalIncome
          }
          onTakeLoan={onTakeLoan}
          onRepayLoan={onRepayLoan}
        />

        {onOpenPlayerInvestments && (
          <button
            type="button"
            data-testid="eco-open-permanent-investments-btn"
            onClick={() => {
              sound.playCoin();
              onOpenPlayerInvestments();
            }}
            className="w-full min-h-[34px] px-2.5 rounded bg-sky-800/85 hover:bg-sky-700 border border-sky-400/60 text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Kalıcı Milli Yatırımlar</span>
          </button>
        )}
      </section>

      {/* Column 2: YATIRIM YAPILAN EYALETLER & FABRİKA PAYI */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2 flex flex-col max-h-[540px] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-2">
          <div className="flex items-center gap-2 font-extrabold tracking-wide uppercase text-sky-200">
            <FactoryEmblem className="w-4 h-4" />
            <span>Eyalet Yatırımları</span>
          </div>
          <span className="font-mono-num text-sky-300 font-bold">
            {totalFactories} Fab · {totalWorkshops} Tesis
          </span>
        </div>

        {/* Military vs Civilian Share */}
        <div className="p-2 rounded bg-[#0d1219] border border-slate-700/60 space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] font-bold">
            <span className="text-sky-300">Sivil: %{civShare}</span>
            <span className="font-mono-num text-emerald-300">
              Hazırlık %{equipmentProfile.readinessPct}
            </span>
            <span className="text-rose-300">Askerî: %{milShare}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-900 border border-slate-700 overflow-hidden flex">
            <div className="bg-sky-500 h-full" style={{ width: `${civShare}%` }} />
            <div className="bg-rose-500 h-full" style={{ width: `${milShare}%` }} />
          </div>
          {onUpdateMilitaryFactoryShare && (
            <input
              type="range"
              min={15}
              max={85}
              step={5}
              aria-label="Askerî fabrika üretim payı"
              value={milShare}
              onChange={(e) => onUpdateMilitaryFactoryShare(Number(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
          )}
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num">
            <div className="px-2 py-1 rounded bg-[#141a24] border border-slate-700/60 flex justify-between">
              <span className="text-slate-400">Hafif Teç.</span>
              <span className="font-bold text-slate-100">
                {equipmentProfile.netDailyLight >= 0 ? '+' : ''}
                {equipmentProfile.netDailyLight}/g
              </span>
            </div>
            <div className="px-2 py-1 rounded bg-[#141a24] border border-slate-700/60 flex justify-between">
              <span className="text-slate-400">Ağır Teç.</span>
              <span className="font-bold text-amber-300">
                {equipmentProfile.netDailyHeavy >= 0 ? '+' : ''}
                {equipmentProfile.netDailyHeavy}/g
              </span>
            </div>
          </div>
        </div>

        {/* Province Search + Direct Investment Picker */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={provinceSearch}
            onChange={(e) => setProvinceSearch(e.target.value)}
            placeholder="Yatırım için şehir ara..."
            className="w-full pl-8 pr-3 py-1.5 rounded bg-[#0c1017] border border-slate-700 focus:border-sky-400 focus:outline-none text-xs text-slate-100"
          />
        </div>

        <div className="space-y-1.5 flex-1 min-h-[160px] overflow-y-auto pr-0.5">
          {provinceInvestRows.map((row) => {
            const canAfford = playerNation.treasury >= row.cost;
            return (
              <div
                key={row.territory.id}
                className="p-2 rounded bg-[#0d1219] border border-slate-700/75 flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => {
                    sound.playSelectTerritory();
                    onSelectTerritory(row.territory.id);
                  }}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="font-bold text-slate-100 truncate">
                    {cleanProvinceName(row.territory.name)}{' '}
                    <span className="font-mono-num text-[10px] text-sky-300">
                      · +{row.invested} Yatırım
                    </span>
                  </div>
                  <div className="text-[10px] font-mono-num text-emerald-300">
                    Gelişim {row.devScore} · +{row.dailyGain} A/gün
                  </div>
                </button>
                {onInvestInProvinceEconomy && (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => {
                      sound.playCoin();
                      onInvestInProvinceEconomy(row.territory.id);
                    }}
                    className="px-2 py-1 rounded bg-emerald-800/85 hover:bg-emerald-700 disabled:opacity-40 border border-emerald-400/55 text-[10px] font-mono-num font-extrabold text-white shrink-0 cursor-pointer"
                  >
                    Yatır {row.cost}A
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Column 3: STRATEJİK KAYNAKLAR, TİCARET & İNŞAAT ÖZETİ */}
      <section className="lg:col-span-4 rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2 flex flex-col max-h-[540px] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-2">
          <div className="flex items-center gap-2 font-extrabold tracking-wide uppercase text-emerald-300">
            <TradeScaleEmblem className="w-4 h-4" />
            <span>Kaynaklar &amp; Ticaret</span>
          </div>
          <span className="font-mono-num text-emerald-300 font-bold">
            {economySummary.resourceSources.length} Kaynak
          </span>
        </div>

        <div className="space-y-1.5 max-h-[165px] overflow-y-auto pr-0.5">
          {economySummary.resourceSources.length === 0 ? (
            <div className="p-3 rounded bg-[#0d1219] border border-slate-700/60 text-slate-400 text-center">
              Aktif kaynak üretimi yok.
            </div>
          ) : (
            economySummary.resourceSources.map((src) => {
              const meta = RESOURCE_INFO[src.resource] || RESOURCE_INFO.TAHIL;
              return (
                <div
                  key={src.resource}
                  className="p-1.5 rounded bg-[#0d1219] border border-slate-700/70 flex items-center gap-2"
                >
                  <ResourceIllustratedBadge
                    resource={src.resource}
                    color={meta.color}
                    sizeClass="w-7 h-7 rounded"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between text-[10.5px] font-bold">
                      <span className="text-slate-100 truncate">{meta.name}</span>
                      <span className="font-mono-num text-amber-300">
                        {src.provinceCount} Şehir (%{src.sharePct})
                      </span>
                    </div>
                    <div className="text-[9.5px] text-emerald-300/90 truncate">
                      {meta.bonusText}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Active Constructions compact tracker */}
        <div className="rounded bg-[#0d1219] border border-slate-700/60 p-2 space-y-1">
          <div className="flex justify-between text-[10px] font-bold uppercase text-sky-200">
            <span>Aktif Şantiyeler ({activeConstructions.length})</span>
            {onSetActiveTab && (
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  onSetActiveTab('CONSTRUCTION');
                }}
                className="text-amber-300 hover:underline cursor-pointer"
              >
                Kataloğu Aç
              </button>
            )}
          </div>
          {activeConstructions.length === 0 ? (
            <div className="text-[10px] text-slate-400">Aktif bina inşaatı bulunmuyor.</div>
          ) : (
            activeConstructions.slice(0, 3).map((row, idx) => (
              <div key={`${row.territoryId}-${idx}`} className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-slate-200 truncate">
                    {row.buildingName} · {row.provinceName}
                  </span>
                  <span className="font-mono-num text-amber-300">{row.remainingDays}g</span>
                </div>
                <div className="h-1 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${row.progressPct}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded bg-[#0d1219] border border-slate-700/60 p-2 space-y-1">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase text-slate-300">
            <span className="inline-flex items-center gap-1">
              <SupplyCrateEmblem className="w-3.5 h-3.5" />
              <span>Ticaret Hatları &amp; Boğazlar</span>
            </span>
            <span className="font-mono-num text-emerald-400">
              +{playerEconomy.straitTollIncome + playerEconomy.caravanTradeIncome} A/g
            </span>
          </div>
          {playerEconomy.tradeDetails.activeCorridors.length > 0 ? (
            <div className="space-y-1 max-h-[84px] overflow-y-auto">
              {playerEconomy.tradeDetails.activeCorridors.map((c) => (
                <div
                  key={c.corridorId}
                  className="flex justify-between text-[10px] py-0.5 border-b border-slate-800 last:border-0"
                >
                  <span className={c.isBlockadedByEnemy ? 'text-rose-300' : 'text-slate-200'}>
                    {c.name} {c.isBlockadedByEnemy ? '(Abluka)' : ''}
                  </span>
                  <span className="font-mono-num font-bold text-emerald-400">
                    +{c.dailyIncome}A
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[10px] text-slate-400">
              Boğazlar: {allWorldStraits.length} · İç pazar +{playerEconomy.tradeIncome} A/g
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="grid grid-cols-3 gap-1.5 pt-1 mt-auto">
          {onSetActiveTab && (
            <button
              type="button"
              onClick={() => {
                sound.playClick();
                onSetActiveTab('CONSTRUCTION');
              }}
              className="min-h-[34px] px-2 rounded bg-sky-800/85 hover:bg-sky-700 border border-sky-400/60 text-white text-[10.5px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
            >
              <ProductionAnvilEmblem className="w-3.5 h-3.5" />
              <span>İnşaat</span>
            </button>
          )}
          {onInvestInProvinceEconomy && focusProvince && (
            <button
              type="button"
              onClick={() => {
                sound.playCoin();
                onInvestInProvinceEconomy(focusProvince.id);
              }}
              className="min-h-[34px] px-2 rounded bg-emerald-800/85 hover:bg-emerald-700 border border-emerald-400/60 text-white text-[10.5px] font-extrabold cursor-pointer truncate"
            >
              {cleanProvinceName(focusProvince.name)} Yatır
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[34px] px-2 rounded bg-rose-950/85 hover:bg-rose-900 border border-rose-500/55 text-rose-100 text-[10.5px] font-extrabold cursor-pointer"
          >
            Haritaya Dön
          </button>
        </div>
      </section>
    </div>
  );
};
