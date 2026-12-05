/**
 * 2026 senaryosu — gerçek dünya güç profilleri.
 *
 * Sorun (v1.7.8 öncesi): `countries2026.json` içindeki `baseGdp` değerleri
 * birbirine çok yakındı (ABD 460, Türkiye 185 → yalnızca 2,5 kat). Gerçekte
 * 2026 nominal GSYH farkı ~22 kattır. Bu sıkışma yüzünden "Dünya Güç
 * Sıralaması" GSYH yerine eyalet/bina sayısına göre şekilleniyor ve Türkiye
 * 4. sıraya çıkıyordu.
 *
 * Çözüm: gerçek GSYH'yı oyunun kendi ölçeğine, belgelenmiş bir kuvvet
 * yasasıyla taşıyoruz. Oyun içi GSYH = 185 × (gerçek GSYH / 1400)^0,45.
 * - 185 ve 1400 referansı Türkiye'dir: Türkiye'nin ekonomisi (oynanabilirlik
 *   için kalibre edilmiş hâli) hiç değişmez, sadece büyük ekonomiler hak
 *   ettikleri mesafeye açılır.
 * - 0,45 üssü, sıkıştırmayı korur (ABD/Türkiye oyun içi 4,0 kat; gerçek 21,8
 *   kat) ama sıralamayı gerçeğe yaklaştırır. Küçük ülkeler oynanabilir kalır.
 * - Tek tek elle değer yazmak yerine tek bir fonksiyon kullanılır; böylece
 *   veri ile formül birbirinden ayrışamaz.
 *
 * GSYH değerleri 2026 tahmini nominal GSYH'dir (milyar $, IMF/DB
 * projeksiyonlarının yuvarlanmış hâli). Bu tablo yalnızca ölçek referansıdır;
 * oyun içi ekonomi hâlâ kendi kurallarıyla işler.
 */

/** Gerçek 2026 nominal GSYH (milyar $) — yalnızca ölçek referansı. */
export const REAL_GDP_2026: Record<string, number> = {
  USA: 30500,
  CHN: 19200,
  DEU: 4900,
  JPN: 4400,
  IND: 4300,
  GBR: 3800,
  FRA: 3300,
  ITA: 2500,
  CAN: 2300,
  BRA: 2300,
  RUS: 2200,
  KOR: 1900,
  MEX: 1900,
  AUS: 1800,
  ESP: 1800,
  IDN: 1500,
  TUR: 1400,
  NLD: 1250,
  SAU: 1100,
  CHE: 950,
  POL: 900,
  ARG: 630,
  SWE: 620,
  BEL: 700,
  AUT: 540,
  ISR: 550,
  ARE: 570,
  THA: 550,
  VNM: 500,
  NOR: 500,
  IRN: 450,
  COL: 420,
  ZAF: 400,
  NGA: 400,
  EGY: 400,
  PAK: 380,
  ROU: 380,
  CHL: 350,
  CZE: 350,
  PRT: 300,
  PER: 280,
  DZA: 260,
  KAZ: 260,
  GRC: 260,
  HUN: 230,
  UKR: 190,
  MAR: 160,
  SRB: 90,
  AZE: 75,
  BGR: 110,
  PRK: 30,
};

/** Kuvvet yasası üssü: 1 = birebir gerçek oran, 0 = tamamen eşit. */
export const POWER_GDP_EXPONENT = 0.45;
/** Referans ülke: Türkiye. Ekonomisi kalibre edilmiş hâliyle sabit kalır. */
export const POWER_GDP_ANCHOR_REAL = 1400;
export const POWER_GDP_ANCHOR_GAME = 185;
export const POWER_GDP_MIN = 40;
export const POWER_GDP_MAX = 820;

/**
 * Gerçek GSYH'yı oyun içi GSYH'ya çevirir. Profil tablosunda olmayan ülkeler
 * için `null` döner; çağıran taraf mevcut değeri korur.
 */
export function gameGdpForRealGdp(realGdpBn: number | undefined): number | null {
  if (!Number.isFinite(realGdpBn) || !realGdpBn || realGdpBn <= 0) return null;
  const scaled =
    POWER_GDP_ANCHOR_GAME *
    Math.pow(realGdpBn / POWER_GDP_ANCHOR_REAL, POWER_GDP_EXPONENT);
  return Math.max(POWER_GDP_MIN, Math.min(POWER_GDP_MAX, Math.round(scaled)));
}

/** ISO3 etiketiyle oyun içi GSYH; profil yoksa null. */
export function gameGdpForTag(tag: string | undefined | null): number | null {
  if (!tag) return null;
  return gameGdpForRealGdp(REAL_GDP_2026[tag]);
}

export type PowerTier2026 = 'SUPER' | 'MAJOR' | 'REGIONAL' | 'MINOR';

/** Başlangıç seviyesi (bina, teknoloji, prestij) için güç kademesi. */
export function powerTierForGameGdp(gameGdp: number): PowerTier2026 {
  if (gameGdp >= 500) return 'SUPER';
  if (gameGdp >= 170) return 'MAJOR';
  if (gameGdp >= 70) return 'REGIONAL';
  return 'MINOR';
}

/** Test ve doküman için: profil tablosunun oyun içi karşılığı. */
export function preview2026PowerTable(): Array<{
  tag: string;
  realGdpBn: number;
  gameGdp: number;
  tier: PowerTier2026;
}> {
  return Object.entries(REAL_GDP_2026)
    .map(([tag, realGdpBn]) => {
      const gameGdp = gameGdpForRealGdp(realGdpBn) ?? 0;
      return { tag, realGdpBn, gameGdp, tier: powerTierForGameGdp(gameGdp) };
    })
    .sort((a, b) => b.gameGdp - a.gameGdp);
}
