import type { Nation } from '../types/game';
import type { NationLoan } from '../types/economy';
import { computeCivilizationLegacyModifiers } from './civilizationLegacyEngine';
import { computeTechAdvantageModifiers } from './researchAndAdvantagesEngine';

/**
 * v1.7.18 — Devlet kredisi (borç) motoru.
 *
 * Tasarım hedefi: v1.7.15'te başlangıç kasası küçültüldükten sonra ilk ayların
 * gerçek bir karar hâline gelmesi. Oyuncu hazinesi boşken **faizli kredi**
 * çekebilir; kredi her gün otomatik taksitle ödenir, ödenemezse temerrüt olur ve
 * kredi notu düşer. Not düştükçe limit daralır, faiz yükselir.
 *
 * Tüm fonksiyonlar saftır: `Nation` kopyası alır, yeni değer döndürür. Böylece
 * tick döngüsünde doğrudan mutasyon yapılmaz ve test edilebilir kalır.
 */

export const LOAN_DEFAULT_TERM_DAYS = 90;
export const LOAN_MIN_CREDIT_SCORE = 25;
export const LOAN_BASE_ANNUAL_RATE_PCT = 6;
export const LOAN_DEFAULT_CREDIT_SCORE = 70;
export const LOAN_MISSED_DAYS_BEFORE_DEFAULT = 5;
export const LOAN_MAX_PRINCIPAL = 6000;
export const LOAN_MIN_PRINCIPAL = 150;

export interface LoanOffer {
  /** Kredi notu (0-100) */
  creditScore: number;
  /** Bu ülke için toplam borç tavanı (Altın) */
  creditLimit: number;
  /** Halen kullanılan borç (Altın) */
  outstandingTotal: number;
  /** Şu an çekilebilecek ek kredi (Altın) */
  available: number;
  /** Bu teklifte verilecek anapara (Altın) */
  principal: number;
  /** Yıllık faiz oranı (%) */
  annualRatePct: number;
  /** Günlük faiz oranı (%) */
  dailyRatePct: number;
  /** Her gün hazineden kesilecek taksit (Altın) */
  dailyInstallment: number;
  /** Vade (gün) */
  termDays: number;
  /** Toplam geri ödeme (Altın) */
  totalRepayment: number;
  /** Teklif verilebilir mi? */
  eligible: boolean;
  /** Verilemiyorsa gerekçe */
  reason: 'OK' | 'LOW_CREDIT' | 'LIMIT_REACHED' | 'NO_INCOME';
  /** Miras/teknolojiyle açılan finansal kurum kademesi (0-3). */
  financialInstitutionTier: number;
  /** Gelire uygulanan toplam kredi çarpanı. */
  limitMultiplier: number;
}

/** Ülkenin mevcut toplam borcu. */
export function getTotalOutstanding(nation: Pick<Nation, 'loans'> | null | undefined): number {
  const loans = nation?.loans ?? [];
  let total = 0;
  for (let i = 0; i < loans.length; i++) total += Math.max(0, loans[i].outstanding);
  return Math.round(total);
}

/** Ülkenin günlük toplam taksit yükü. */
export function getDailyInstallmentTotal(
  nation: Pick<Nation, 'loans'> | null | undefined
): number {
  const loans = nation?.loans ?? [];
  let total = 0;
  for (let i = 0; i < loans.length; i++) total += Math.max(0, loans[i].dailyInstallment);
  return Math.round(total);
}

/**
 * Kredi notuna göre yıllık faiz oranı. Not düştükçe ve enflasyon yükseldikçe
 * faiz artar; yüksek notta taban oran korunur.
 */
export function computeAnnualRatePct(creditScore: number, inflationPct = 0): number {
  const score = clamp(creditScore, 0, 100);
  const risk = ((100 - score) / 100) * 22; // 0 → 0, 100 → 22 puan risk primi
  const inflationPremium = Math.max(0, inflationPct) * 0.18;
  return round2(LOAN_BASE_ANNUAL_RATE_PCT + risk + inflationPremium);
}

/** Yıllık gelire ve kredi notuna göre toplam borç tavanı. */
export function computeCreditLimit(
  annualIncome: number,
  creditScore: number,
  developmentBonus = 0
): number {
  const income = Math.max(0, annualIncome);
  if (income <= 0) return 0;
  const score = clamp(creditScore, 0, 100);
  // Not 100 → 1,10 × yıllık gelir, not 0 → 0,33 × yıllık gelir
  const multiplier = 0.33 + (score / 100) * 0.77 + Math.max(0, developmentBonus);
  return Math.round(clamp(income * multiplier, 0, LOAN_MAX_PRINCIPAL));
}

/** Finansal kurumlar mevcut Miras/Avantaj ağacından açılır; yeni bir puan türü yoktur. */
export function getFinancialInstitutionProgress(
  nation: Pick<Nation, 'civilizationLegacies' | 'techAdvantages'> | null | undefined
): { tier: number; limitBonus: number; rateDiscount: number; label: string } {
  const legacy = computeCivilizationLegacyModifiers(nation);
  const tech = computeTechAdvantageModifiers(nation);
  const total = Math.max(0, Math.floor(legacy.totalUnlockedTiers + tech.totalSpentTiers));
  const tier = total >= 12 ? 3 : total >= 6 ? 2 : total >= 2 ? 1 : 0;
  return {
    tier,
    limitBonus: tier === 0 ? 0 : tier === 1 ? 0.08 : tier === 2 ? 0.16 : 0.24,
    rateDiscount: tier === 0 ? 0 : tier === 1 ? 0.5 : tier === 2 ? 1.1 : 1.8,
    label:
      tier === 3
        ? 'Tahvil Piyasası'
        : tier === 2
          ? 'Devlet Bankası'
          : tier === 1
            ? 'Finansal Kurumlar'
            : 'Kayıt dışı kredi düzeni',
  };
}

/**
 * Oyuncu/YZ için kredi teklifi hesaplar.
 * @param nation kredi alacak ülke
 * @param annualIncome yıllık net hazine geliri (altın/yıl)
 */
export function computeLoanOffer(
  nation: Pick<Nation, 'loans' | 'creditScore' | 'inflation' | 'civilizationLegacies' | 'techAdvantages'>,
  annualIncome: number
): LoanOffer {
  const creditScore = clamp(
    Math.round(nation.creditScore ?? LOAN_DEFAULT_CREDIT_SCORE),
    0,
    100
  );
  const inflation = Math.max(0, nation.inflation ?? 0);
  const institutions = getFinancialInstitutionProgress(nation);
  const creditLimit = computeCreditLimit(annualIncome, creditScore, institutions.limitBonus);
  const outstandingTotal = getTotalOutstanding(nation);
  const available = Math.max(0, creditLimit - outstandingTotal);
  const annualRatePct = round2(
    Math.max(3.5, computeAnnualRatePct(creditScore, inflation) - institutions.rateDiscount)
  );
  const dailyRatePct = round4(annualRatePct / 365);
  const termDays = LOAN_DEFAULT_TERM_DAYS;

  const rawPrincipal = Math.max(LOAN_MIN_PRINCIPAL, Math.round(available));
  const principal = Math.min(rawPrincipal, available);

  const interestFactor = 1 + (annualRatePct / 100) * (termDays / 365);
  const totalRepayment = Math.round(principal * interestFactor);
  const dailyInstallment = Math.max(1, Math.round(totalRepayment / termDays));

  let reason: LoanOffer['reason'] = 'OK';
  if (annualIncome <= 0 || creditLimit <= 0) reason = 'NO_INCOME';
  else if (creditScore < LOAN_MIN_CREDIT_SCORE) reason = 'LOW_CREDIT';
  else if (available < LOAN_MIN_PRINCIPAL) reason = 'LIMIT_REACHED';

  return {
    creditScore,
    creditLimit,
    outstandingTotal,
    available: Math.round(available),
    principal: reason === 'OK' ? principal : 0,
    annualRatePct,
    dailyRatePct,
    dailyInstallment: reason === 'OK' ? dailyInstallment : 0,
    termDays,
    totalRepayment: reason === 'OK' ? totalRepayment : 0,
    eligible: reason === 'OK',
    reason,
    financialInstitutionTier: institutions.tier,
    limitMultiplier: Number((0.33 + (creditScore / 100) * 0.77 + institutions.limitBonus).toFixed(2)),
  };
}

/**
 * Teklifteki anaparayı oyuncunun seçtiği tutara göre daraltır; taksit, toplam
 * geri ödeme ve faiz oranı aynı kurallarla yeniden hesaplanır.
 */
export function refineLoanOffer(offer: LoanOffer, requestedPrincipal: number): LoanOffer {
  if (!offer.eligible) return offer;
  const principal = Math.max(
    0,
    Math.min(Math.floor(requestedPrincipal), offer.available)
  );
  if (principal < LOAN_MIN_PRINCIPAL) {
    return { ...offer, eligible: false, principal: 0, reason: 'LIMIT_REACHED' };
  }
  const interestFactor = 1 + (offer.annualRatePct / 100) * (offer.termDays / 365);
  const totalRepayment = Math.round(principal * interestFactor);
  return {
    ...offer,
    principal,
    totalRepayment,
    dailyInstallment: Math.max(1, Math.round(totalRepayment / offer.termDays)),
  };
}

/**
 * Kredi çeker: hazineye anapara girer, borç kaydı açılır, kredi notu bir tık düşer
 * (her yeni borç bir miktar risk sayılır) ve enflasyon hafifçe artar.
 */
export function applyLoan(
  nation: Nation,
  offer: LoanOffer,
  tick: number
): { nation: Nation; loan: NationLoan | null } {
  if (!offer.eligible || offer.principal <= 0) return { nation, loan: null };

  const loan: NationLoan = {
    id: `loan_${tick}_${nation.id}_${(nation.loans?.length ?? 0) + 1}`,
    principal: offer.principal,
    outstanding: offer.totalRepayment,
    dailyRatePct: offer.dailyRatePct,
    dailyInstallment: offer.dailyInstallment,
    takenTick: tick,
    missedDays: 0,
  };

  return {
    nation: {
      ...nation,
      treasury: round2(nation.treasury + offer.principal),
      loans: [...(nation.loans ?? []), loan],
      creditScore: clamp((nation.creditScore ?? LOAN_DEFAULT_CREDIT_SCORE) - 2, 0, 100),
      inflation: round2(Math.min(65, (nation.inflation ?? 0) + 0.6)),
    },
    loan,
  };
}

/** Borcu erken kapatmak için gereken tutar (anapara + o güne kadarki faiz). */
export function getPayoffAmount(nation: Pick<Nation, 'loans'>): number {
  return getTotalOutstanding(nation);
}

/**
 * Oyuncunun elle yaptığı ek ödeme. En eski borçtan başlayarak kapatır.
 * Ödenen tutar hazineden düşülür; borç sıfırlanan dilimler silinir ve kredi notu
 * toparlanır.
 */
export function applyManualRepayment(
  nation: Nation,
  amount: number
): { nation: Nation; paid: number; closedLoans: number } {
  let remaining = Math.max(0, Math.floor(amount));
  const paid0 = Math.min(remaining, Math.floor(nation.treasury), getTotalOutstanding(nation));
  if (paid0 <= 0) return { nation, paid: 0, closedLoans: 0 };

  remaining = paid0;
  let closedLoans = 0;
  const nextLoans: NationLoan[] = [];

  for (const loan of nation.loans ?? []) {
    if (remaining <= 0) {
      nextLoans.push(loan);
      continue;
    }
    const outstanding = Math.max(0, loan.outstanding);
    if (outstanding <= remaining) {
      remaining = round2(remaining - outstanding);
      closedLoans += 1;
      continue;
    }
    nextLoans.push({
      ...loan,
      outstanding: round2(outstanding - remaining),
      missedDays: 0,
    });
    remaining = 0;
  }

  const creditGain = closedLoans > 0 ? closedLoans * 4 : 1;
  return {
    nation: {
      ...nation,
      treasury: round2(nation.treasury - paid0),
      loans: nextLoans,
      creditScore: clamp(
        (nation.creditScore ?? LOAN_DEFAULT_CREDIT_SCORE) + creditGain,
        0,
        100
      ),
    },
    paid: paid0,
    closedLoans,
  };
}

export interface LoanServiceResult {
  nation: Nation;
  /** Hazineden kesilen taksit (Altın) */
  paid: number;
  /** Bu gün ödenemeyen taksit (Altın) */
  shortfall: number;
  /** Kapanan kredi sayısı */
  closedLoans: number;
  /** Bu gün temerrüt gerçekleşti mi? */
  defaulted: boolean;
  /** Temerrütte silinen (yapılandırılan) borç */
  restructured: number;
}

/**
 * Günlük kredi servisi: faiz işlet, taksitleri kes, ödenemeyeni işaretle.
 * Günlük fazda her ulus için bir kez çağrılır.
 */
export function serviceLoans(nation: Nation, tick: number): LoanServiceResult {
  const loans = nation.loans ?? [];
  if (loans.length === 0) {
    return {
      nation,
      paid: 0,
      shortfall: 0,
      closedLoans: 0,
      defaulted: false,
      restructured: 0,
    };
  }

  let treasury = nation.treasury;
  let paid = 0;
  let shortfall = 0;
  let closedLoans = 0;
  let defaulted = false;
  let restructured = 0;
  let creditScore = nation.creditScore ?? LOAN_DEFAULT_CREDIT_SCORE;
  const nextLoans: NationLoan[] = [];

  for (const raw of loans) {
    const loan: NationLoan = { ...raw };
    // 1) Günlük faiz işlet
    loan.outstanding = round2(
      Math.max(0, loan.outstanding) * (1 + Math.max(0, loan.dailyRatePct) / 100)
    );

    // 2) Taksiti kes (hazine yettiği kadar)
    const due = Math.min(loan.dailyInstallment, loan.outstanding);
    const payable = Math.min(due, Math.max(0, treasury));
    treasury = round2(treasury - payable);
    loan.outstanding = round2(loan.outstanding - payable);
    paid = round2(paid + payable);

    const unpaid = round2(due - payable);
    if (unpaid > 0.5) {
      loan.missedDays += 1;
      shortfall = round2(shortfall + unpaid);
      creditScore = clamp(creditScore - 1, 0, 100);
    } else {
      loan.missedDays = 0;
    }

    // 3) Temerrüt: üst üste 5 gün ödenemedi → borç yapılandırılır
    if (loan.missedDays >= LOAN_MISSED_DAYS_BEFORE_DEFAULT) {
      defaulted = true;
      const forgiven = round2(loan.outstanding * 0.45);
      restructured = round2(restructured + forgiven);
      loan.outstanding = round2(loan.outstanding - forgiven);
      loan.missedDays = 0;
      creditScore = clamp(creditScore - 8, 0, 100);
      // Yeniden yapılandırma gerçek bir rahatlama sağlamalı: taksit kalan borcun
      // %1'i olarak yeniden hesaplanır (~100 günlük yeni vade). Aksi hâlde borç
      // aynı taksitle her 5 günde yeniden temerrüde düşer ve döngü kilitlenir.
      loan.dailyInstallment = Math.max(1, Math.round(loan.outstanding * 0.01));
    }

    // 4) Kapandı mı?
    if (loan.outstanding <= 0.5) {
      closedLoans += 1;
      creditScore = clamp(creditScore + 3, 0, 100);
      continue;
    }
    nextLoans.push(loan);
  }

  void tick;

  return {
    nation: {
      ...nation,
      treasury: round2(treasury),
      loans: nextLoans,
      creditScore: clamp(creditScore, 0, 100),
    },
    paid,
    shortfall,
    closedLoans,
    defaulted,
    restructured,
  };
}

/** Kredi notunu oyuncuya gösterilecek etikete çevirir. */
export function getCreditScoreLabel(creditScore: number): string {
  const score = clamp(Math.round(creditScore), 0, 100);
  if (score >= 85) return 'Çok İyi';
  if (score >= 70) return 'İyi';
  if (score >= 55) return 'Orta';
  if (score >= LOAN_MIN_CREDIT_SCORE) return 'Zayıf';
  return 'Kredi Kapalı';
}

/** Yıllık gelir tahmini: günlük net gelir × 365 (negatifse 0). */
export function annualizeIncome(netDailyGold: number): number {
  return Math.max(0, Math.round(netDailyGold * 365));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}
