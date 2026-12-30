import React from "react";
import type { Nation } from "../../../types/game";
import type { NationEconomyBreakdown } from "../../../engine/simulationEngine";
import type { NationBudgetLedger } from "../../../engine/core/menuStatsLedger";
import { formatTroopsShort } from "../../../utils/formatters";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { AoH3PaintedEmblem } from "../../common/AoH3PaintedEmblem";

interface EconomyBudgetLedgerCardProps {
  playerNation: Nation;
  playerEconomy: NationEconomyBreakdown;
  budgetLedger: NationBudgetLedger;
  activeTroopsTotal: number;
  is1440: boolean;
  onCentralBankIntervention: () => void;
  onIssueWarBonds: () => void;
  children?: React.ReactNode;
}

export const EconomyBudgetLedgerCard: React.FC<EconomyBudgetLedgerCardProps> = ({
  playerNation,
  playerEconomy,
  budgetLedger,
  activeTroopsTotal,
  is1440,
  onCentralBankIntervention,
  onIssueWarBonds,
  children,
}) => {
  const m = budgetLedger.monthly;
  const fmtSignedMonthly = (val: number) =>
    `${val >= 0 ? "+" : ""}${val.toLocaleString("tr-TR")}`;

  return (
    <div className="bg-[#14100c] border border-[#caa15a]/35 rounded-xl p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-display font-bold text-[#f3ead7] flex items-center gap-2">
          <AoH3PaintedEmblem id="gold" size="xs" />
          <span>Aylık Hazine Bilançosu</span>
        </h3>
        <span className="text-[10px] font-mono-num text-[#a69882]">
          Aylık (Günlük)
        </span>
      </div>

      <div className="space-y-1 text-[11.5px]">
        <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
          <span className="text-[#d8cbb5]">Vergi Geliri</span>
          <span className="font-mono-num font-bold text-emerald-400">
            +{m.taxIncome.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (+{budgetLedger.taxIncome}/g)
            </span>
          </span>
        </div>
        <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
          <span className="text-[#d8cbb5]">Üretim &amp; Kaynak Geliri</span>
          <span className="font-mono-num font-bold text-emerald-400">
            +{m.productionIncome.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (+{budgetLedger.productionIncome}/g)
            </span>
          </span>
        </div>
        <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
          <span className="text-[#d8cbb5]">İç Pazar &amp; Ticaret</span>
          <span className="font-mono-num font-bold text-emerald-400">
            +{m.domesticTradeIncome.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (+{budgetLedger.domesticTradeIncome}/g)
            </span>
          </span>
        </div>
        <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
          <span className="text-[#f3ead7] flex items-center gap-1">
            <AoH3GlyphSvg name="anchor" className="w-3 h-3 text-[#e0b86e]" />
            <span>Boğaz &amp; Abluka Geliri</span>
          </span>
          <span className="font-mono-num font-bold text-emerald-400">
            +{m.straitAndBlockadeIncome.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (+{budgetLedger.straitTollIncome + budgetLedger.seizedBlockadeIncome}/g)
            </span>
          </span>
        </div>
        <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
          <span className="text-[#f3ead7] flex items-center gap-1">
            <AoH3GlyphSvg
              name={is1440 ? "caravan" : "anchor"}
              className="w-3 h-3 text-[#e0b86e]"
            />
            <span>{is1440 ? "Kervan Ticareti" : "Dış Ticaret Hatları"}</span>
          </span>
          <span className="font-mono-num font-bold text-emerald-400">
            +{m.caravanTradeIncome.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (+{budgetLedger.caravanTradeIncome}/g)
            </span>
          </span>
        </div>
        {budgetLedger.vassalIncome > 0 && (
          <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
            <span className="text-[#d8cbb5]">Vasal Haracı</span>
            <span className="font-mono-num font-bold text-emerald-400">
              +{m.vassalIncome.toLocaleString("tr-TR")} A{" "}
              <span className="text-[10px] font-normal text-[#a69882]">
                (+{budgetLedger.vassalIncome}/g)
              </span>
            </span>
          </div>
        )}
        {budgetLedger.concessionIncome > 0 && (
          <div
            className="flex justify-between py-1 border-b border-[#caa15a]/15"
            data-testid="economy-concession-income-row"
          >
            <span className="text-[#d8cbb5]">Ticari İmtiyaz Geliri</span>
            <span className="font-mono-num font-bold text-emerald-400">
              +{m.concessionIncome.toLocaleString("tr-TR")} A{" "}
              <span className="text-[10px] font-normal text-[#a69882]">
                (+{budgetLedger.concessionIncome}/g)
              </span>
            </span>
          </div>
        )}
        {budgetLedger.vassalTributeOut > 0 && (
          <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
            <span className="text-[#d8cbb5]">Üst Devlet Haracı</span>
            <span className="font-mono-num font-bold text-rose-400">
              -{m.vassalTributeOut.toLocaleString("tr-TR")} A{" "}
              <span className="text-[10px] font-normal text-[#a69882]">
                (-{budgetLedger.vassalTributeOut}/g)
              </span>
            </span>
          </div>
        )}
        {budgetLedger.concessionOutflow > 0 && (
          <div
            className="flex justify-between py-1 border-b border-[#caa15a]/15"
            data-testid="economy-concession-outflow-row"
          >
            <span className="text-[#d8cbb5]">Ticari İmtiyaz Ödemesi</span>
            <span className="font-mono-num font-bold text-rose-400">
              -{m.concessionOutflow.toLocaleString("tr-TR")} A{" "}
              <span className="text-[10px] font-normal text-[#a69882]">
                (-{budgetLedger.concessionOutflow}/g)
              </span>
            </span>
          </div>
        )}
        <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
          <span className="text-[#d8cbb5] flex items-center gap-1.5 flex-wrap">
            <span>
              Askerî Maaş &amp; Bakım ({formatTroopsShort(activeTroopsTotal)})
            </span>
            {playerEconomy.nationalSupply &&
              playerEconomy.nationalSupply.upkeepSurchargePct > 0 && (
                <span
                  data-testid="economy-supply-surcharge-tag"
                  className={`font-mono-num text-[10px] font-extrabold ${
                    playerEconomy.nationalSupply.status === "CRITICAL"
                      ? "text-rose-400"
                      : "text-amber-300"
                  }`}
                >
                  (+%{playerEconomy.nationalSupply.upkeepSurchargePct} İkmal Aşımı)
                </span>
              )}
          </span>
          <span className="font-mono-num font-bold text-rose-400 shrink-0">
            -{m.militaryUpkeep.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (-{budgetLedger.militaryUpkeep}/g)
            </span>
          </span>
        </div>
        <div
          className="flex justify-between py-1 border-b border-[#caa15a]/15"
          data-testid="economy-building-maintenance-row"
          title="Kale, yol, okul, liman, kışla… her bina seviyesi günlük bakım ister; adliye ve başkent sarayı maliyeti düşürür."
        >
          <span className="text-[#d8cbb5]">Bina &amp; Altyapı Bakımı</span>
          <span className="font-mono-num font-bold text-rose-400">
            -{m.buildingMaintenanceUpkeep.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (-{budgetLedger.buildingMaintenanceUpkeep}/g)
            </span>
          </span>
        </div>
        <div
          className="flex justify-between py-1 border-b border-[#caa15a]/15"
          data-testid="economy-governance-row"
          title="Doğrudan yönetilen 12 eyaletin ötesindeki her eyalet için valilik, vergi memuru ve ulak gideri."
        >
          <span className="text-[#d8cbb5]">Eyalet Yönetim Gideri</span>
          <span className="font-mono-num font-bold text-rose-400">
            -{m.governanceUpkeep.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (-{budgetLedger.governanceUpkeep}/g)
            </span>
          </span>
        </div>
        <div className="flex justify-between py-1 border-b border-[#caa15a]/15">
          <span className="text-[#d8cbb5]">
            Enflasyon Kaybı (%{playerNation.inflation.toFixed(1)})
          </span>
          <span className="font-mono-num font-bold text-rose-400">
            -{m.inflationPenalty.toLocaleString("tr-TR")} A{" "}
            <span className="text-[10px] font-normal text-[#a69882]">
              (-{budgetLedger.inflationPenalty}/g)
            </span>
          </span>
        </div>
        {budgetLedger.dailyLoanInstallment > 0 && (
          <div
            className="flex justify-between py-1 border-b border-[#caa15a]/15"
            data-testid="economy-loan-installment-row"
            title="Aktif devlet kredileri için hazineden her gün otomatik kesilen taksitler."
          >
            <span className="text-amber-300">Kredi Taksitleri</span>
            <span className="font-mono-num font-bold text-rose-400">
              -{m.loanInstallment.toLocaleString("tr-TR")} A{" "}
              <span className="text-[10px] font-normal text-[#a69882]">
                (-{budgetLedger.dailyLoanInstallment}/g)
              </span>
            </span>
          </div>
        )}

        {budgetLedger.blockadePenaltyLoss > 0 && (
          <div className="flex justify-between py-1 border-b border-[#caa15a]/15 text-[10.5px]">
            <span className="text-rose-300/90">Deniz Ablukası Ticaret Kaybı (Gelire Yansıdı)</span>
            <span className="font-mono-num font-bold text-rose-300">
              -{Math.round(budgetLedger.blockadePenaltyLoss * 30).toLocaleString("tr-TR")} A/ay
            </span>
          </div>
        )}

        <div className="flex justify-between pt-1.5 text-xs font-bold">
          <span className="text-[#f3ead7]">
            {budgetLedger.dailyLoanInstallment > 0
              ? "Aylık Net Hazine Akışı"
              : "Aylık Net Bütçe"}
          </span>
          <span
            data-testid="economy-monthly-net-budget"
            className={`font-mono-num ${
              m.netCashflow >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {fmtSignedMonthly(m.netCashflow)} A/ay
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 pt-1">
        <button
          type="button"
          onClick={onCentralBankIntervention}
          className="min-h-[42px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[11px] font-bold flex flex-col items-center justify-center transition-colors cursor-pointer"
        >
          <span>{is1440 ? "Sikke Tashihi" : "Enflasyon Düşür"}</span>
          <span className="text-[9.5px] font-mono-num text-emerald-400">
            800A · -%2.5 Enf
          </span>
        </button>
        <button
          type="button"
          onClick={onIssueWarBonds}
          className="min-h-[42px] px-2 py-1.5 rounded-xl bg-[#1b1510] hover:bg-[#261d14] border border-[#caa15a]/45 text-[#f3ead7] text-[11px] font-bold flex flex-col items-center justify-center transition-colors cursor-pointer"
        >
          <span>{is1440 ? "Hazine Tahvili" : "Devlet Tahvili"}</span>
          <span className="text-[9.5px] font-mono-num text-[#e0b86e]">
            +850A · +%4.5 Enf
          </span>
        </button>
      </div>
      {children}
    </div>
  );
};
