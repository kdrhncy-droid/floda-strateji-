import type { ProvinceSubSeed } from '../core/provinceSeedTypes';

const s = (
  suffixId: string,
  name: string,
  lon: number,
  lat: number,
  gdpShare: number,
  historicName: string,
  name1934?: string
): ProvinceSubSeed => ({
  suffixId,
  name,
  lon,
  lat,
  gdpShare,
  historicName,
  ...(name1934 ? { name1934 } : {}),
  isDistrict: true,
  isDenseSubDistrict: true,
});

/**
 * Rebalanced Iran province layer (P1-MAP, 2026-12-28).
 * Pruned 41 minor sub-districts while keeping 28 strategic regional hubs, ports,
 * and border corridors so Iran lands at ~65 provinces (balanced between Turkey's
 * 81 and India's 101).
 */
export const DENSE_3700_IRAN_SEEDS: Record<string, ProvinceSubSeed[]> = {
  '364': [
    // Kuzeybatı & Azerbaycan
    s('KHY', 'Hoy', 44.95, 38.55, 0.008, 'Hoy'),
    s('MRG', 'Meraga', 46.24, 37.39, 0.009, 'Meraga'),
    s('MYN', 'Miyane', 47.71, 37.42, 0.007, 'Miyane'),
    s('MKU', 'Maku', 44.51, 39.29, 0.006, 'Maku'),
    s('SQZ', 'Sakkız', 46.27, 36.25, 0.007, 'Sakkız'),

    // Hazar Kıyısı
    s('ANZ', 'Bender Enzeli', 49.46, 37.47, 0.009, 'Enzeli'),
    s('AST', 'Astara', 48.87, 38.43, 0.006, 'Astara'),
    s('AML', 'Amul', 52.35, 36.47, 0.009, 'Amul'),
    s('GNB', 'Günbed-i Kavus', 55.17, 37.25, 0.008, 'Cürcan'),

    // Merkez & Plato
    s('SHR', 'Şahrud', 54.97, 36.42, 0.008, 'Bistam'),
    s('SVR', 'Save', 50.36, 35.02, 0.008, 'Save'),
    s('NEN', 'Nain', 53.09, 32.86, 0.006, 'Nain'),

    // Batı & Huzistan
    s('BRJ', 'Burucerd', 48.75, 33.90, 0.009, 'Burucerd'),
    s('QSR', 'Kasr-ı Şirin', 45.58, 34.51, 0.006, 'Kasr-ı Şirin'),
    s('DZF', 'Dizful', 48.40, 32.38, 0.011, 'Dizful'),
    s('MHS', 'Bender Mahşehr', 49.20, 30.56, 0.010, 'Maşur'),

    // Güney & Körfez Limanları
    s('KZR', 'Kazerun', 51.65, 29.62, 0.008, 'Kazerun'),
    s('JHR', 'Cehrom', 53.56, 28.50, 0.008, 'Cehrom'),
    s('LNG', 'Bender Lenge', 54.88, 26.56, 0.007, 'Lenge'),
    s('JSK', 'Bender Cask', 57.77, 25.64, 0.006, 'Cask'),

    // Doğu & Horasan / Kirman / Belucistan
    s('SBZ', 'Sebzevar', 57.68, 36.21, 0.009, 'Beyhak'),
    s('TRB', 'Türbet-i Haydariye', 59.22, 35.27, 0.008, 'Zave'),
    s('TBS', 'Tabes', 56.92, 33.60, 0.007, 'Tabes'),
    s('NHB', 'Nehbendan', 60.04, 31.54, 0.005, 'Nehbendan'),
    s('SRJ', 'Sircan', 55.68, 29.45, 0.009, 'Sircan'),
    s('BAM2', 'Bem', 58.36, 29.11, 0.008, 'Bem'),
    s('IRN', 'İranşehr', 60.68, 27.20, 0.007, 'Pahra'),
    s('SRV', 'Seravan', 62.33, 27.37, 0.006, 'Dez'),
  ],
};
