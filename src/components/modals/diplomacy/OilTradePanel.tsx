import React, { useMemo, useState } from 'react';
import type { ActiveWar, DiplomaticRelation, Nation, Territory } from '../../../types/game';
import {
  evaluateOilTradeQuote,
  findPairRelation,
  OIL_BULK_PRESETS,
  OIL_FULL_ERROR_TR,
  OIL_MONTHLY_PRESETS,
} from '../../../engine/oilEconomyAndTrade';
import { computeNationFactoryProduction } from '../../../engine/militaryFactoryEconomy';
import { useGameStore } from '../../../store/useGameStore';
import { cleanNationName } from '../../../utils/formatters';
import { OilBarrelIcon } from '../../hud/OilHudSlot';

export interface OilTradePanelProps {
  buyerNation: Nation;
  sellerNation: Nation;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  tick?: number;
}

export const OilTradePanel: React.FC<OilTradePanelProps> = ({
  buyerNation,
  sellerNation,
  territories,
  relations,
  wars,
}) => {
  const buyOilBulkFromNation = useGameStore((s) => s.buyOilBulkFromNation);
  const createMonthlyOilDealWithNation = useGameStore(
    (s) => s.createMonthlyOilDealWithNation
  );
  const cancelMonthlyOilDealWithNation = useGameStore(
    (s) => s.cancelMonthlyOilDealWithNation
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const sellerMonthlyProd = useMemo(() => {
    const owned = Object.values(territories).filter(
      (t) => t && t.ownerId === sellerNation.id && !t.rebelHeld && !t.isOccupied
    );
    const factory = computeNationFactoryProduction(sellerNation.id, owned);
    const oilProvs = owned.filter((t) => t.resource === 'PETROL' || t.resource === 'DOGALGAZ').length;
    return Math.max(1, Math.round(factory.oilMonthly + 2 + oilProvs * 4));
  }, [territories, sellerNation.id]);

  const quote = useMemo(
    () =>
      evaluateOilTradeQuote({
        buyer: buyerNation,
        seller: sellerNation,
        territories,
        relations,
        wars,
        sellerMonthlyProduction: sellerMonthlyProd,
      }),
    [buyerNation, sellerNation, territories, relations, wars, sellerMonthlyProd]
  );

  const pairRel = useMemo(
    () => findPairRelation(relations, buyerNation.id, sellerNation.id),
    [relations, buyerNation.id, sellerNation.id]
  );
  const activeDeal = pairRel?.oilTradeDeal;
  const buyerFull = quote.buyerRemainingSpace <= 0;
  const sellerName = cleanNationName(sellerNation.name);

  const handleBulkBuy = (requested: number) => {
    const res = buyOilBulkFromNation(sellerNation.id, requested);
    setFeedback({ ok: res.ok, msg: res.reasonTr });
  };

  const handleStartMonthly = (monthlyAmount: number) => {
    const res = createMonthlyOilDealWithNation(sellerNation.id, monthlyAmount);
    setFeedback({ ok: res.ok, msg: res.reasonTr });
  };

  const handleCancelMonthly = () => {
    const res = cancelMonthlyOilDealWithNation(sellerNation.id);
    if (res.ok) {
      setFeedback({ ok: true, msg: res.reasonTr });
    }
  };

  return (
    <section
      data-testid="oil-trade-panel"
      className="rounded-xl border border-[#caa15a]/40 bg-[#14100c] p-3 space-y-2.5 text-[#f0e6d2]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <OilBarrelIcon className="w-5 h-5" full={buyerFull} />
          <div className="leading-tight min-w-0">
            <h3 className="text-xs font-extrabold text-[#f6ecd7] truncate">
              Petrol Ticareti · {sellerName}
            </h3>
            <p className="text-[10px] text-[#b5a48a]">
              Birim Fiyat: <strong className="font-mono-num text-[#e8c67a]">{quote.goldPerOil} Altın</strong> / Petrol
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
            quote.canTrade
              ? 'bg-emerald-950/70 border-emerald-500/45 text-emerald-200'
              : buyerFull
              ? 'bg-amber-950/70 border-amber-400/55 text-amber-200'
              : 'bg-rose-950/70 border-rose-500/45 text-rose-200'
          }`}
        >
          {quote.acceptanceLabelTr}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
        <div className="rounded-lg bg-[#1d1711] border border-[#342a1f] px-2 py-1.5">
          <div className="text-[#a8987e]">Mevcut / Maks</div>
          <div className="font-mono-num font-bold text-[#faf2e0]">
            {quote.buyerCurrentOil}/{quote.buyerMaxOil}
          </div>
        </div>
        <div className="rounded-lg bg-[#1d1711] border border-[#342a1f] px-2 py-1.5">
          <div className="text-[#a8987e]">Kalan Depo Alanı</div>
          <div className={`font-mono-num font-bold ${buyerFull ? 'text-amber-300' : 'text-emerald-300'}`}>
            {quote.buyerRemainingSpace}
          </div>
        </div>
        <div className="rounded-lg bg-[#1d1711] border border-[#342a1f] px-2 py-1.5">
          <div className="text-[#a8987e]">Satıcı Rezervi</div>
          <div className="font-mono-num font-bold text-sky-200">
            {quote.sellerCurrentOil}/{quote.sellerMaxOil}
          </div>
        </div>
      </div>

      {buyerFull && (
        <div
          data-testid="oil-trade-full-notice"
          className="rounded-lg border border-amber-400/60 bg-amber-950/60 px-2.5 py-1.5 text-[10.5px] font-bold text-amber-200"
        >
          {OIL_FULL_ERROR_TR}
        </div>
      )}

      {!quote.canTrade && !buyerFull && (
        <div className="rounded-lg border border-rose-500/45 bg-rose-950/45 px-2.5 py-1.5 text-[10.5px] text-rose-200">
          {quote.reasonTr}
        </div>
      )}

      {/* One-time bulk purchases */}
      <div className="space-y-1">
        <div className="text-[10px] font-bold text-[#d8be85]">Tek Seferlik Petrol Alımı</div>
        <div className="grid grid-cols-3 gap-1.5">
          {OIL_BULK_PRESETS.map((preset) => {
            const effectiveAmount = Math.min(preset, quote.buyerRemainingSpace);
            const cost = Math.max(1, Math.round(effectiveAmount * quote.goldPerOil));
            const disabled = !quote.canTrade || effectiveAmount <= 0 || buyerNation.treasury < cost;
            return (
              <button
                key={preset}
                type="button"
                data-testid={`oil-buy-${preset}-btn`}
                disabled={disabled}
                onClick={() => handleBulkBuy(preset)}
                className={`min-h-[40px] rounded-lg border px-2 py-1 text-center transition-colors ${
                  disabled
                    ? 'bg-[#1a1612] border-[#332a20] text-[#736754] cursor-not-allowed'
                    : 'bg-[#261e13] hover:bg-[#342818] border-[#caa15a]/50 text-[#f6ecd7] cursor-pointer'
                }`}
              >
                <div className="font-mono-num text-[11px] font-extrabold">
                  +{effectiveAmount > 0 ? effectiveAmount : preset} Petrol
                </div>
                <div className="font-mono-num text-[9.5px] text-[#d8c18b]">
                  {effectiveAmount > 0 ? `${cost.toLocaleString('tr-TR')} Altın` : 'Dolu'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Monthly oil trade agreement */}
      <div className="space-y-1">
        <div className="text-[10px] font-bold text-[#d8be85]">Aylık Petrol Anlaşması</div>
        {activeDeal ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-500/45 bg-sky-950/35 px-2.5 py-2 text-[10.5px]">
            <div>
              <div className="font-bold text-sky-200">
                Aktif: +{activeDeal.monthlyAmount} Petrol/ay
              </div>
              <div className="text-[9.5px] text-sky-300/85 font-mono-num">
                -{activeDeal.monthlyGoldCost.toLocaleString('tr-TR')} Altın/ay
              </div>
            </div>
            <button
              type="button"
              data-testid="oil-deal-cancel-btn"
              onClick={handleCancelMonthly}
              className="px-2.5 py-1.5 rounded-md border border-rose-400/50 bg-rose-950/70 hover:bg-rose-900/70 text-rose-200 text-[10px] font-bold cursor-pointer"
            >
              İptal Et
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            {OIL_MONTHLY_PRESETS.map((monthly) => {
              const monthlyGold = Math.max(10, Math.round(monthly * quote.goldPerOil));
              const disabled = !quote.canTrade;
              return (
                <button
                  key={monthly}
                  type="button"
                  data-testid={`oil-monthly-${monthly}-btn`}
                  disabled={disabled}
                  onClick={() => handleStartMonthly(monthly)}
                  className={`min-h-[40px] rounded-lg border px-2 py-1 text-center transition-colors ${
                    disabled
                      ? 'bg-[#1a1612] border-[#332a20] text-[#736754] cursor-not-allowed'
                      : 'bg-[#142228] hover:bg-[#1a2e36] border-sky-500/45 text-sky-100 cursor-pointer'
                  }`}
                >
                  <div className="font-mono-num text-[10.5px] font-extrabold">
                    +{monthly}/ay
                  </div>
                  <div className="font-mono-num text-[9px] text-sky-300">
                    {monthlyGold} A/ay
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
            feedback.ok
              ? 'bg-emerald-950/60 text-emerald-200 border border-emerald-500/35'
              : 'bg-rose-950/60 text-rose-200 border border-rose-500/35'
          }`}
        >
          {feedback.msg}
        </div>
      )}
    </section>
  );
};
