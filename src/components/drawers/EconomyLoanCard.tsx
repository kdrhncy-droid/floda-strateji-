import React, { useState } from 'react';
import type { Nation } from '../../types/game';
import {
  annualizeIncome,
  computeLoanOffer,
  getFinancialInstitutionProgress,
  getCreditScoreLabel,
  getDailyInstallmentTotal,
  getTotalOutstanding,
  refineLoanOffer,
} from '../../engine/loanEngine';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { AoH3GlyphSvg } from '../illustrations/AoH3Illustrations';

interface EconomyLoanCardProps {
  nation: Nation;
  /**
   * Günlük brüt hazine geliri (vergi + üretim + ticaret + vassal).
   * Net gelir değil brüt kullanılır: açık veren ülke de kredi alabilmelidir,
   * zaten kredi tam olarak o durumda gerekir.
   */
  dailyGrossIncome: number;
  onTakeLoan?: (annualIncome: number, requestedAmount?: number) => void;
  onRepayLoan?: () => void;
}

/**
 * v1.8.3 — Ekonomi ekranındaki "Banka & Kredi" kartı.
 * Özgün banka kasası amblemi, 3'lü okunur durum göstergesi ve dilimli kredi çekimi.
 */
export const EconomyLoanCard: React.FC<EconomyLoanCardProps> = ({
  nation,
  dailyGrossIncome,
  onTakeLoan,
  onRepayLoan,
}) => {
  const [requested, setRequested] = useState<number | null>(null);
  const annualIncome = annualizeIncome(dailyGrossIncome);
  if (!onTakeLoan) return null;
  const offer = computeLoanOffer(nation, annualIncome);
  const institutions = getFinancialInstitutionProgress(nation);
  const presets = [250, 500, 1000];
  const chosenAmount = offer.eligible
    ? Math.min(requested ?? Math.min(500, offer.available), offer.available)
    : 0;
  const isFullAmount = chosenAmount >= offer.available;
  const tranche = refineLoanOffer(offer, chosenAmount);
  const outstanding = getTotalOutstanding(nation);
  const installment = getDailyInstallmentTotal(nation);
  const creditLabel = getCreditScoreLabel(offer.creditScore);
  const canRepay = outstanding > 0 && nation.treasury >= 1 && Boolean(onRepayLoan);

  const creditColor =
    offer.creditScore >= 70
      ? 'text-emerald-300'
      : offer.creditScore >= 25
        ? 'text-amber-300'
        : 'text-rose-300';

  const offerHint = offer.eligible
    ? `+${chosenAmount}A · %${offer.annualRatePct}`
    : offer.reason === 'LOW_CREDIT'
      ? 'Not düşük'
      : offer.reason === 'LIMIT_REACHED'
        ? 'Limit dolu'
        : 'Gelir yok';

  const offerTitle = offer.eligible
    ? `%${offer.annualRatePct} yıllık faiz · ${offer.termDays} gün vade · günlük ${tranche.dailyInstallment} Altın × ${offer.termDays} gün = toplam ${tranche.totalRepayment} Altın geri ödeme.`
    : offer.reason === 'LOW_CREDIT'
      ? 'Kredi notu 25 altında: banka yeni kredi vermiyor. Borç ödeyerek notu toparlayın.'
      : offer.reason === 'LIMIT_REACHED'
        ? 'Kredi limiti dolu: önce mevcut borcu azaltın.'
        : 'Yeterli gelir görünmüyor: kredi limiti hesaplanamadı.';

  return (
    <div
      className="mt-1.5 rounded-xl border border-[#caa15a]/35 bg-[#15110d] p-2.5 space-y-2"
      data-testid="economy-loan-card"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AoH3PaintedEmblem id="bank_vault" size="sm" />
          <div className="min-w-0">
            <div className="text-[11px] font-display font-bold text-[#f3ead7] truncate">
              Banka &amp; Kredi
            </div>
            <div
              className={`text-[10px] font-mono-num font-bold inline-flex items-center gap-1 ${creditColor}`}
              title="Kredi notu: yeni kredi limitini ve faiz oranını belirler. Borç ödendikçe yükselir, taksit kaçırıldıkça düşer."
            >
              <AoH3GlyphSvg name="scale" className="w-2.5 h-2.5 shrink-0" />
              <span>Not {offer.creditScore} · {creditLabel}</span>
            </div>
          </div>
        </div>
        <span className="font-mono-num text-[10px] text-[#b9ab93] shrink-0">
          %{offer.annualRatePct} Faiz
        </span>
      </div>

      <div
        data-testid="economy-loan-institution"
        className="rounded-lg border border-sky-400/20 bg-sky-950/20 px-2 py-1.5 text-[9.5px] leading-snug text-sky-100/85"
        title="Medeniyet Mirası kademeleri ve Teknoloji Avantajı puanları finansal kurumları geliştirir."
      >
        <span className="font-bold text-sky-200">{institutions.label}</span>
        <span className="ml-1.5">Kademe {institutions.tier}/3 · Limit çarpanı ×{offer.limitMultiplier.toFixed(2)}</span>
        {institutions.tier === 0 && (
          <span className="block text-[#b9ab93]">2 toplam Miras/Avantaj kademesinde Finansal Kurumlar açılır.</span>
        )}
      </div>

      {/* Scannable KPI strip */}
      <div className={`grid ${outstanding > 0 ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5`}>
        <div className="rounded-lg bg-[#1b1510] border border-[#caa15a]/20 px-2 py-1.5">
          <div className="text-[9.5px] text-[#b9ab93] flex items-center gap-1">
            <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 text-[#e0b86e]" />
            <span>Toplam Borç</span>
          </div>
          <div
            className={`font-mono-num text-[11px] font-extrabold mt-0.5 ${
              outstanding > 0 ? 'text-rose-300' : 'text-[#8f8474]'
            }`}
            data-testid="economy-loan-outstanding"
          >
            {outstanding} A
          </div>
        </div>
        {outstanding > 0 && (
          <div className="rounded-lg bg-[#1b1510] border border-[#caa15a]/20 px-2 py-1.5">
            <div className="text-[9.5px] text-[#b9ab93] flex items-center gap-1">
              <AoH3GlyphSvg name="alert" className="w-2.5 h-2.5 text-amber-300" />
              <span>Günlük Taksit</span>
            </div>
            <div className="font-mono-num text-[11px] font-extrabold text-amber-300 mt-0.5">
              -{installment} A/gün
            </div>
          </div>
        )}
        <div className="rounded-lg bg-[#1b1510] border border-[#caa15a]/20 px-2 py-1.5">
          <div className="text-[9.5px] text-[#b9ab93] flex items-center gap-1">
            <AoH3GlyphSvg name="check" className="w-2.5 h-2.5 text-emerald-400" />
            <span>Kalan Limit</span>
          </div>
          <div className="font-mono-num text-[11px] font-extrabold text-[#d8cbb5] mt-0.5">
            {offer.available} A
          </div>
        </div>
      </div>

      {offer.eligible && (
        <div className="flex items-center gap-1" data-testid="economy-loan-tranches">
          {presets
            .filter((amount) => amount <= offer.available)
            .map((amount) => {
              const active = !isFullAmount && chosenAmount === amount;
              return (
                <button
                  key={amount}
                  type="button"
                  data-testid={`economy-loan-tranche-${amount}`}
                  onClick={() => setRequested(amount)}
                  aria-pressed={active}
                  className={`flex-1 min-h-[28px] rounded-lg border text-[10px] font-mono-num font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#caa15a]/25 border-[#caa15a] text-[#f7ecd6]'
                      : 'bg-[#1b1510] border-[#caa15a]/25 text-[#c3b69f] hover:bg-[#261d14]'
                  }`}
                >
                  {amount}A
                </button>
              );
            })}
          <button
            type="button"
            data-testid="economy-loan-tranche-max"
            onClick={() => setRequested(offer.available)}
            aria-pressed={isFullAmount}
            className={`flex-1 min-h-[28px] rounded-lg border text-[10px] font-mono-num font-bold transition-colors cursor-pointer ${
              isFullAmount
                ? 'bg-[#caa15a]/25 border-[#caa15a] text-[#f7ecd6]'
                : 'bg-[#1b1510] border-[#caa15a]/25 text-[#c3b69f] hover:bg-[#261d14]'
            }`}
          >
            Tümü
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          data-testid="economy-take-loan-btn"
          disabled={!offer.eligible}
          onClick={() => onTakeLoan(annualIncome, chosenAmount)}
          className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center transition-colors ${
            offer.eligible
              ? 'bg-[#1b1510] hover:bg-[#261d14] border-[#caa15a]/45 text-[#f3ead7] cursor-pointer'
              : 'bg-[#161310] border-[#caa15a]/15 text-[#7d7466] cursor-not-allowed'
          }`}
          title={offerTitle}
        >
          <span className="inline-flex items-center gap-1">
            <AoH3GlyphSvg name="gold" className="w-3 h-3 text-[#e0b86e]" />
            <span>Kredi Çek</span>
          </span>
          <span className="text-[9.5px] font-mono-num text-[#e0b86e]">{offerHint}</span>
        </button>
        <button
          type="button"
          data-testid="economy-repay-loan-btn"
          disabled={!canRepay}
          onClick={onRepayLoan}
          className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center transition-colors ${
            canRepay
              ? 'bg-[#1b1510] hover:bg-[#261d14] border-[#caa15a]/45 text-[#f3ead7] cursor-pointer'
              : 'bg-[#161310] border-[#caa15a]/15 text-[#7d7466] cursor-not-allowed'
          }`}
          title="Hazinedeki altınla borcu erken kapat; kredi notu yükselir."
        >
          <span className="inline-flex items-center gap-1">
            <AoH3GlyphSvg name="check" className="w-3 h-3 text-emerald-400" />
            <span>Borç Öde</span>
          </span>
          <span className="text-[9.5px] font-mono-num text-[#9fd8b0]">
            {outstanding > 0
              ? `-${Math.min(outstanding, Math.floor(nation.treasury))}A`
              : 'Borç yok'}
          </span>
        </button>
      </div>
    </div>
  );
};
