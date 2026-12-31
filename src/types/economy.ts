import type { UnitTemplate } from './unitDesigner';

export type ResourceType =
  | 'KERESTE'
  | 'SIGIR'
  | 'PAMUK'
  | 'TAHIL'
  | 'DEMIR_CELIK'
  | 'ALTIN'
  | 'PETROL'
  | 'DOGALGAZ'
  | 'TICARET_BOGAZI'
  | 'FINANS_MERKEZI'
  | 'YARI_ILETKEN'
  | 'NADIR_TOPRAK'
  | 'KOMUR'
  | 'BAKIR'
  | 'IPEK_BAHARAT'
  | 'ZEYTIN_MEYVE'
  | 'BALIK_DENIZ'
  | 'MERMER_TAS';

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

export type EpidemicPolicy = 'QUARANTINE' | 'OPEN_TRADE';

export interface ActiveEpidemic {
  id: string;
  name: string;
  pathogen: string;
  startedTick: number;
  endsTick: number;
  severity: 1 | 2 | 3;
  baseMortalityRate: number;
  productionPenaltyPct: number;
  manpowerPenaltyPct: number;
  policy?: EpidemicPolicy;
}

/** v1.8.0 — Vasal özerklik kademesi */
export type VassalAutonomyLevel = 'AUTONOMOUS' | 'STANDARD' | 'STRICT';

/** v1.8.0 — Vasal haraç oranı (%) */
export type VassalTributeRate = 0 | 10 | 20 | 35;

/** v1.8.0 — Stratejik boğaz geçiş politikası */
export type StraitPolicyMode = 'OPEN' | 'HIGH_TOLL' | 'CLOSED';

/** v1.8.1 — Boğaz başına ülke bazlı geçiş izni kuralı */
export type StraitNationAccessRule = 'ALLOW' | 'DENY';

/**
 * v1.8.0 / v1.8.1 — Strateji sistemleri için devlet alanları (eski kayıtlarla %100 opsiyonel & uyumlu):
 * - Başkent taşıma geçmişi (2 yıl bekleme + 90 gün geçiş süreci)
 * - Vasal yönetimi (haraç oranı, özerklik, yatıştırma ve bağımsızlık isteği)
 * - Boğaz geçiş kontrolü (Açık / Yüksek Gümrük / Kapalı Kilit + ülke bazlı geçiş izinleri)
 */
export interface SpyNetworkState {
  targetNationId: string;
  startedTick: number;
  progress: number;
  dailyUpkeepGold: number;
  deployedTick?: number;
  intelLevel?: number;
  compromisedUntilTick?: number;
  lastIntelTick?: number;
}

export type TradeConcessionDirection = 'BUY_CONCESSION' | 'SELL_CONCESSION';

/** v1.14.0 — 5 veya 10 yıllık ürün bazlı ticari imtiyaz sözleşmesi */
export interface TradeConcession {
  id: string;
  resource: ResourceType;
  /** Ürün gelir hakkını devreden (üretici) devlet */
  grantorNationId: string;
  /** Peşin altın ödeyip ürün gelirini kiralayan (alan) devlet */
  holderNationId: string;
  durationYears: 5 | 10;
  startedTick: number;
  expiresTick: number;
  upfrontGold: number;
  dailyTransferGold: number;
}

export interface NationStrategyFields {
  /** Aktif tarihsel salgın; eski kayıtlarla uyum için opsiyoneldir. */
  activeEpidemic?: ActiveEpidemic | null;
  /** Günlük AI hazine gelirinin küsuratı; aylık toplamı kaybetmeden günlere yayar. */
  treasuryIncomeRemainder?: number;
  /** Başkentin son taşındığı oyun günü (bekleme süresi ve 90 günlük geçiş için) */
  capitalRelocatedTick?: number;
  /** Bu devlet bir vasalsa efendisine ödediği haraç oranı (%) */
  vassalTributeRate?: VassalTributeRate;
  /** Bu devlet bir vasalsa efendisinin belirlediği özerklik statüsü */
  vassalAutonomy?: VassalAutonomyLevel;
  /** Hesaplanan güncel bağımsızlık isteği (0..100) */
  libertyDesire?: number;
  /** Efendinin yatıştırma hamlesinden kalan bağımsızlık isteği indirimi (0..25) */
  vassalPacifyBonus?: number;
  /** Son yatıştırma hamlesinin yapıldığı oyun günü */
  vassalLastPacifiedTick?: number;
  /** Kontrol edilen stratejik boğazlar için geçiş politikası */
  straitPolicies?: Record<string, StraitPolicyMode>;
  /** Boğaz başına ülke bazlı özel geçiş izinleri (`straitId -> targetNationId -> 'ALLOW' | 'DENY'`) */
  straitNationAccess?: Record<string, Record<string, StraitNationAccessRule>>;
  /** Askeri sanayi payı (0..100%). Kalan kısım sivil inşaat ve üretime ayrılır. */
  militaryFactoryShare?: number;
  /** Hafif askeri teçhizat stoku (piyade tüfeği / zırh / mühimmat) */
  equipmentLight?: number;
  /** Ağır askeri teçhizat stoku (topçu / zırhlı / hava aracı) */
  equipmentHeavy?: number;
  /** Petrol stoku (tank ve deniz birimleri yakıt ikmali) */
  oilStockpile?: number;
  /** Tank parçası stoku (zırhlı birim üretimi) */
  tankPartsStockpile?: number;
  /** Deniz parçası stoku (savaş gemisi üretimi) */
  navalPartsStockpile?: number;
  /** Ülkenin aktif birim tasarım şablonları (Asker, Tank, Deniz) */
  unitTemplates?: UnitTemplate[];
  /** Aktif ilerleyen Ulusal Odak projesi */
  activeNationalFocus?: ActiveNationalFocus | null;
  /** Tamamlanmış Ulusal Odak kimlikleri */
  completedFocusIds?: string[];
  /** Yabancı ülkelere gönderilen istihbarat casus ağları (`targetNationId -> SpyNetworkState`) */
  spyNetworks?: Record<string, SpyNetworkState>;
  /** Bu devletin üretici olarak verdiği aktif 5–10 yıllık ürün imtiyazları */
  tradeConcessions?: TradeConcession[];
}

export interface ActiveNationalFocus {
  focusId: string;
  startedTick: number;
  durationDays: number;
  progressDays: number;
}

/** v1.8.2 — Donanma rotası üzerinde ücretli yabancı boğaz özeti */
export interface PendingStraitTransitGate {
  straitId: string;
  straitName: string;
  controllerId: string;
  controllerName: string;
  controllerFlagCode: string;
  controllerColor: string;
  policy: StraitPolicyMode;
  tollGold: number;
  discountLabel?: string;
  hasTradeAgreement: boolean;
}

/** v1.8.2 — Oyuncu donanmasının yabancı boğazdan geçiş onayı bekleyen emri */
export interface PendingStraitTransitOrder {
  fleetId: string;
  fleetName: string;
  shipCount: number;
  targetCoords: [number, number];
  isTargetLand: boolean;
  targetTerritoryId: string | null;
  destinationLabel: string;
  totalTollGold: number;
  straits: PendingStraitTransitGate[];
}
