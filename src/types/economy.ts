/**
 * v1.7.18 — Tek bir kredi dilimi.
 * `outstanding` günlük faiz işleyen kalan borçtur; `dailyInstallment` her gün
 * hazineden otomatik kesilen taksittir. Taksit ödenemezse `missedDays` artar,
 * 5 günü aşarsa borç yeniden yapılandırılır (temerrüt).
 */
export interface NationLoan {
  id: string;
  /** Alınan anapara (Altın) */
  principal: number;
  /** Kalan borç (anapara + işlemiş faiz) */
  outstanding: number;
  /** Günlük faiz oranı (%) — yıllık oran / 365 */
  dailyRatePct: number;
  /** Her gün hazineden otomatik kesilen taksit (Altın) */
  dailyInstallment: number;
  /** Kredinin alındığı tick */
  takenTick: number;
  /** Üst üste ödenemeyen gün sayısı */
  missedDays: number;
}
