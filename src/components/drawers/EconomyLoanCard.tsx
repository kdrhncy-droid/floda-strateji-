import React, { useState } from 'react';
import type { Nation } from '../../types/game';
import {
  annualizeIncome,
  computeLoanOffer,
  getCreditScoreLabel,
  getDailyInstallmentTotal,
  getTotalOutstanding,
  refineLoanOffer,
} from '../../engine/loanEngine';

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
 * v1.7.18 — Ekonomi ekranındaki "Banka & Kredi" kartı.
 *
 * Oyuncuya üç şeyi tek bakışta gösterir: kredi notu, kalan limit, mevcut borç ve
 * günlük taksit yükü. Kredi çekme/erken ödeme aksiyonları store'daki
 * `takeLoan` / `repayLoan` üzerinden yürür; teklif burada da aynı motor
 * fonksiyonuyla hesaplandığı için ekranda görünen sayı ile çekilen kredi
 * birbirini tutar.
 */
export const EconomyLoanCard: React.FC<EconomyLoanCardProps> = ({
  nation,
  dailyGrossIncome,
  onTakeLoan,
  onRepayLoan,
}) => {
  // Hook'lar erken çıkıştan önce çağrılmalı (React kuralı)
  const [requested, setRequested] = useState<number | null>(null);
  const annualIncome = annualizeIncome(dailyGrossIncome);
  if (!onTakeLoan) return null;
  const offer = computeLoanOffer(nation, annualIncome);
  // Oyuncu tek tuşta tüm limiti çekmek zorunda kalmasın: 250 / 500 / 1.000 / Tümü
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

  const creditTone =
    offer.creditScore >= 70
      ? 'border-emerald-500/40 text-emerald-300'
      : offer.creditScore >= 25
        ? 'border-amber-500/40 text-amber-300'
        : 'border-rose-500/40 text-rose-300';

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
      className="mt-1.5 rounded-xl border border-[#caa15a]/35 bg-[#15110d] p-2.5"
      data-testid="economy-loan-card"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-[#e8d9bd]">Banka &amp; Kredi</span>
        <span
          className={`text-[10px] font-mono-num px-1.5 py-0.5 rounded-md border ${creditTone}`}
          title="Kredi notu: yeni kredi limitini ve faiz oranını belirler. Borç ödendikçe yükselir, taksit kaçırıldıkça düşer."
        >
          Not {offer.creditScore} · {creditLabel}
        </span>
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[10.5px]">
        <span className="text-[#b9ab93]">Toplam Borç</span>
        <span
          className={`font-mono-num font-bold ${
            outstanding > 0 ? 'text-rose-300' : 'text-[#8f8474]'
          }`}
          data-testid="economy-loan-outstanding"
        >
          {outstanding} A
        </span>
      </div>
      {outstanding > 0 && (
        <div className="flex items-center justify-between text-[10.5px]">
          <span className="text-[#b9ab93]">Günlük Taksit</span>
          <span className="font-mono-num font-bold text-amber-300">-{installment} A/gün</span>
        </div>
      )}
      <div className="flex items-center justify-between text-[10.5px]">
        <span className="text-[#b9ab93]">Kalan Limit</span>
        <span className="font-mono-num text-[#d8cbb5]">{offer.available} A</span>
      </div>

      {offer.eligible && (
        <div className="mt-2 flex items-center gap-1" data-testid="economy-loan-tranches">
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
                  className={`flex-1 min-h-[26px] rounded-lg border text-[10px] font-mono-num transition-colors cursor-pointer ${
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
            className={`flex-1 min-h-[26px] rounded-lg border text-[10px] font-mono-num transition-colors cursor-pointer ${
              isFullAmount
                ? 'bg-[#caa15a]/25 border-[#caa15a] text-[#f7ecd6]'
                : 'bg-[#1b1510] border-[#caa15a]/25 text-[#c3b69f] hover:bg-[#261d14]'
            }`}
          >
            Tümü
          </button>
        </div>
      )}

      <div className="mt-2 grid grid-cols-2 gap-1.5">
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
          <span>Kredi Çek</span>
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
          <span>Borç Öde</span>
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
