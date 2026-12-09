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
 * 3,700-band province expansion — Iran (+64 real cities across every province & plateau).
 * Inherited across all 6 scenarios (1440, 1512, 1683, 1876, 1934, 2026).
 */
export const DENSE_3700_IRAN_SEEDS: Record<string, ProvinceSubSeed[]> = {
  '364': [
    // Kuzeybatı & Azerbaycan
    s('KHY', 'Hoy', 44.95, 38.55, 0.008, 'Hoy'),
    s('MHD', 'Mahabad', 45.72, 36.76, 0.008, 'Savucbulak'),
    s('MRG', 'Meraga', 46.24, 37.39, 0.009, 'Meraga'),
    s('MYN', 'Miyane', 47.71, 37.42, 0.007, 'Miyane'),
    s('AHR', 'Eher', 47.07, 38.48, 0.006, 'Karadağ'),
    s('MKU', 'Maku', 44.51, 39.29, 0.006, 'Maku'),
    s('PRB', 'Parsabad', 47.91, 39.65, 0.006, 'Mugan'),
    s('BJR', 'Bicar', 47.60, 35.87, 0.006, 'Gerrus'),
    s('SQZ', 'Sakkız', 46.27, 36.25, 0.007, 'Sakkız'),

    // Hazar Kıyısı (Gilan, Mazenderan, Gülistan)
    s('ANZ', 'Bender Enzeli', 49.46, 37.47, 0.009, 'Enzeli'),
    s('AST', 'Astara', 48.87, 38.43, 0.006, 'Astara'),
    s('LHJ', 'Lahican', 50.00, 37.21, 0.007, 'Lahican'),
    s('RSR', 'Ramsar', 50.66, 36.90, 0.007, 'Sahtser'),
    s('AML', 'Amul', 52.35, 36.47, 0.009, 'Amul'),
    s('BBL', 'Babol', 52.68, 36.54, 0.009, 'Barfuruş'),
    s('GNB', 'Günbed-i Kavus', 55.17, 37.25, 0.008, 'Cürcan'),

    // Merkez, Elburz, Tahran, Simnan, İsfahan
    s('DMG', 'Damgan', 54.35, 36.17, 0.007, 'Damgan'),
    s('SHR', 'Şahrud', 54.97, 36.42, 0.008, 'Bistam'),
    s('DMV', 'Demavend', 52.06, 35.72, 0.007, 'Demavend'),
    s('SVR', 'Save', 50.36, 35.02, 0.008, 'Save'),
    s('KHM', 'Humeyn', 50.08, 33.64, 0.006, 'Kamare'),
    s('GLP', 'Gülpayegan', 50.29, 33.45, 0.006, 'Gülpayegan'),
    s('NJF', 'Necefabad', 51.37, 32.63, 0.009, 'Necefabad'),
    s('NEN', 'Nain', 53.09, 32.86, 0.006, 'Nain'),
    s('ARZ', 'Erdistan', 52.37, 33.38, 0.006, 'Erdistan'),
    s('SHZ', 'Şehriza', 51.87, 32.01, 0.007, 'Kumişe'),
    s('KHN', 'Hur ve Biyabanek', 55.08, 33.77, 0.005, 'Biyabanek'),

    // Batı (Kirmanşah, Hemedan, Luristan, Huzistan)
    s('MLY', 'Melayer', 48.82, 34.30, 0.008, 'Devletabad'),
    s('NHV', 'Nihavend', 48.38, 34.19, 0.007, 'Nihavend'),
    s('BRJ', 'Burucerd', 48.75, 33.90, 0.009, 'Burucerd'),
    s('ALG', 'Aliguderz', 49.69, 33.40, 0.006, 'Aliguderz'),
    s('QSR', 'Kasr-ı Şirin', 45.58, 34.51, 0.006, 'Kasr-ı Şirin'),
    s('DHN', 'Dehloran', 47.27, 32.69, 0.006, 'Dehloran'),
    s('DZF', 'Dizful', 48.40, 32.38, 0.011, 'Dizful'),
    s('SHS', 'Şuşter', 48.85, 32.05, 0.008, 'Tüster'),
    s('MSJ', 'Mescid-i Süleyman', 49.30, 31.94, 0.009, 'Mescid-i Süleyman'),
    s('BHN', 'Behbehan', 50.24, 30.60, 0.008, 'Ercan'),
    s('MHS', 'Bender Mahşehr', 49.20, 30.56, 0.010, 'Maşur'),
    s('IZH', 'İze', 49.87, 31.83, 0.007, 'Malemir'),

    // Güney & Fars, Buşehr, Hürmüzgan
    s('KZR', 'Kazerun', 51.65, 29.62, 0.008, 'Kazerun'),
    s('JHR', 'Cehrom', 53.56, 28.50, 0.008, 'Cehrom'),
    s('FSA', 'Fesa', 53.65, 28.94, 0.007, 'Fesa'),
    s('DRB', 'Darab', 54.54, 28.75, 0.007, 'Darabgerd'),
    s('ABD2', 'Abade', 52.65, 31.16, 0.007, 'Abade'),
    s('MRV', 'Mervdeşt', 52.80, 29.87, 0.009, 'İstahr'),
    s('FIR', 'Firuzabad', 52.57, 28.84, 0.007, 'Firuzabad'),
    s('KNG', 'Bender Kengan', 52.06, 27.83, 0.008, 'Siraf'),
    s('GNV', 'Bender Genave', 50.52, 29.58, 0.007, 'Genave'),
    s('LNG', 'Bender Lenge', 54.88, 26.56, 0.007, 'Lenge'),
    s('MNB', 'Minab', 57.08, 27.15, 0.007, 'Hürmüz'),
    s('JSK', 'Bender Cask', 57.77, 25.64, 0.006, 'Cask'),

    // Doğu & Horasan, Yezd, Kirman, Sistan-Belucistan
    s('SBZ', 'Sebzevar', 57.68, 36.21, 0.009, 'Beyhak'),
    s('QCH', 'Kuçan', 58.51, 37.11, 0.007, 'Habuşan'),
    s('TRB', 'Türbet-i Haydariye', 59.22, 35.27, 0.008, 'Zave'),
    s('TJM', 'Türbet-i Cam', 60.62, 35.24, 0.007, 'Cam'),
    s('KSH', 'Kaşmer', 58.47, 35.24, 0.007, 'Türşiz'),
    s('GNB2', 'Günabad', 58.69, 34.35, 0.007, 'Cünabed'),
    s('TBS', 'Tabes', 56.92, 33.60, 0.007, 'Tabes'),
    s('FRD', 'Firdevs', 58.17, 34.02, 0.006, 'Tun'),
    s('NHB', 'Nehbendan', 60.04, 31.54, 0.005, 'Nehbendan'),
    s('ARD2', 'Erdekan', 54.02, 32.31, 0.007, 'Erdekan'),
    s('BFC', 'Bafk', 55.40, 31.60, 0.006, 'Bafk'),
    s('SRJ', 'Sircan', 55.68, 29.45, 0.009, 'Sircan'),
    s('RFS', 'Refsencan', 55.99, 30.41, 0.008, 'Refsencan'),
    s('BAM2', 'Bem', 58.36, 29.11, 0.008, 'Bem'),
    s('JRF', 'Ciroft', 57.74, 28.68, 0.008, 'Ciroft'),
    s('KHS', 'Haş', 61.22, 28.22, 0.006, 'Vaşt'),
    s('IRN', 'İranşehr', 60.68, 27.20, 0.007, 'Pahra'),
    s('SRV', 'Seravan', 62.33, 27.37, 0.006, 'Dez'),
  ],
};
