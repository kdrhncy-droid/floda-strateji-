import type { ProvinceSubSeed } from './core/provinceSeedTypes';

const cap = (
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
  isCapital: true,
});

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
 * Age of History 3 style global province density expansion.
 * Expands every sparse 1–2 province nation and deepens WW2 / 1440 / 2026
 * strategic theaters across all continents with authentic real-world cities.
 */
export const AOH3_DENSE_PROVINCE_SEEDS: Record<string, ProvinceSubSeed[]> = {
  // ── Türkiye / Anadolu (38 -> 46) ─────────────────────────────────────────
  '792': [
    s('ZNG', 'Zonguldak', 31.79, 41.45, 0.018, 'Ereğli'),
    s('TKD', 'Tekirdağ', 27.51, 40.98, 0.018, 'Tekfurdağı'),
    s('BOL', 'Bolu', 31.61, 40.73, 0.016, 'Bolu'),
    s('CNK', 'Çankırı', 33.62, 40.6, 0.014, 'Kengırı'),
    s('AMS', 'Amasya', 35.83, 40.65, 0.016, 'Amasya'),
    s('EZC', 'Erzincan', 39.49, 39.75, 0.014, 'Erzincan'),
    s('BTL', 'Bitlis', 42.11, 38.4, 0.013, 'Bitlis'),
    s('AGR', 'Ağrı', 43.05, 39.72, 0.012, 'Karaköse'),
  ],

  // ── Almanya / Orta Avrupa (20 -> 32) ─────────────────────────────────────
  '276': [
    s('ESS', 'Essen', 7.01, 51.45, 0.032, 'Essen'),
    s('DOR', 'Dortmund', 7.47, 51.51, 0.028, 'Dortmund'),
    s('DUS', 'Düsseldorf', 6.78, 51.23, 0.03, 'Berg'),
    s('KEL', 'Kiel', 10.13, 54.32, 0.024, 'Holstein'),
    s('RSK', 'Rostock', 12.13, 54.09, 0.022, 'Mecklenburg'),
    s('MGD', 'Magdeburg', 11.63, 52.13, 0.025, 'Magdeburg'),
    s('LEJ', 'Leipzig', 12.37, 51.34, 0.03, 'Meißen'),
    s('ERF', 'Erfurt', 11.03, 50.98, 0.022, 'Thüringen'),
    s('KSF', 'Kassel', 9.49, 51.31, 0.022, 'Hessen'),
    s('MHG', 'Mannheim', 8.47, 49.49, 0.025, 'Pfalz'),
    s('FRB', 'Freiburg', 7.85, 47.99, 0.022, 'Breisgau'),
    s('RBG', 'Regensburg', 12.1, 49.02, 0.023, 'Regensburg'),
  ],

  // ── Fransa (20 -> 30) ────────────────────────────────────────────────────
  '250': [
    s('DNK', 'Dunkerque', 2.38, 51.03, 0.024, 'Dunkerque'),
    s('CFR', 'Caen', -0.37, 49.18, 0.025, 'Normandiya'),
    s('BES', 'Brest', -4.49, 48.39, 0.024, 'Finistère'),
    s('ETZ', 'Metz', 6.18, 49.12, 0.026, 'Lorraine'),
    s('BSN', 'Besançon', 6.02, 47.24, 0.022, 'Franche-Comté'),
    s('CFE', 'Clermont-Ferrand', 3.08, 45.78, 0.024, 'Auvergne'),
    s('LIG', 'Limoges', 1.26, 45.83, 0.022, 'Limousin'),
    s('MPL', 'Montpellier', 3.88, 43.61, 0.025, 'Languedoc'),
    s('PGF', 'Perpignan', 2.89, 42.7, 0.02, 'Roussillon'),
    s('AJA', 'Ajaccio', 8.74, 41.92, 0.018, 'Korsika'),
  ],

  // ── Birleşik Krallık & İrlanda (15 -> 22, 3 -> 6) ────────────────────────
  '826': [
    s('BHX', 'Birmingham', -1.89, 52.48, 0.04, 'Warwick'),
    s('SHF', 'Sheffield', -1.47, 53.38, 0.032, 'York'),
    s('PME', 'Portsmouth', -1.09, 50.8, 0.03, 'Hampshire'),
    s('PLH', 'Plymouth', -4.14, 50.37, 0.028, 'Cornwall'),
    s('DVR', 'Dover', 1.31, 51.13, 0.026, 'Kent'),
    s('ABZ', 'Aberdeen', -2.09, 57.15, 0.026, 'Aberdeen'),
    s('LPL', 'Liverpool', -2.99, 53.41, 0.035, 'Lancaster'),
  ],
  '372': [
    s('LMR', 'Limerick', -8.63, 52.66, 0.14, 'Thomond'),
    s('WAT', 'Waterford', -7.11, 52.26, 0.12, 'Ormond'),
    s('SLG', 'Sligo', -8.47, 54.27, 0.11, 'Connacht'),
  ],

  // ── İtalya (18 -> 26) ────────────────────────────────────────────────────
  '380': [
    s('TAR', 'Taranto', 17.24, 40.47, 0.026, 'Taranto'),
    s('AOI', 'Ancona', 13.52, 43.62, 0.025, 'Ancona'),
    s('VRN', 'Verona', 10.99, 45.44, 0.028, 'Verona'),
    s('TTN', 'Trento', 11.12, 46.07, 0.024, 'Trentino'),
    s('PRG', 'Perugia', 12.39, 43.11, 0.024, 'Umbria'),
    s('REG', 'Reggio Calabria', 15.65, 38.11, 0.022, 'Calabria'),
    s('SUF', 'Catanzaro', 16.59, 38.91, 0.02, 'Catanzaro'),
    s('OLB', 'Sassari', 8.56, 40.73, 0.02, 'Arborea'),
  ],

  // ── İspanya & Portekiz (18 -> 25, 6 -> 9) ────────────────────────────────
  '724': [
    s('LCG', 'A Coruña', -8.41, 43.36, 0.028, 'Galiçya'),
    s('OVD', 'Oviedo', -5.85, 43.36, 0.026, 'Asturias'),
    s('SDR', 'Santander', -3.81, 43.46, 0.024, 'Cantabria'),
    s('SLM', 'Salamanca', -5.66, 40.97, 0.025, 'León'),
    s('BDJ', 'Badajoz', -6.97, 38.88, 0.024, 'Extremadura'),
    s('CDB', 'Córdoba', -4.78, 37.88, 0.026, 'Kurtuba'),
    s('PMI', 'Palma', 2.65, 39.57, 0.024, 'Mayorka'),
  ],
  '620': [
    s('CBR', 'Coimbra', -8.41, 40.2, 0.11, 'Coimbra'),
    s('EVR', 'Évora', -7.91, 38.57, 0.09, 'Alentejo'),
    s('BRG', 'Braga', -8.42, 41.55, 0.1, 'Braga'),
  ],

  // ── Benelüks & Alp Ülkeleri ──────────────────────────────────────────────
  '056': [
    s('LGG', 'Liège', 5.57, 50.63, 0.18, 'Liège'),
    s('GNE', 'Gent', 3.72, 51.05, 0.16, 'Gent'),
    s('NAM', 'Namur', 4.87, 50.47, 0.13, 'Namur'),
    s('BST', 'Bastogne', 5.72, 50.0, 0.11, 'Ardenler'),
  ],
  '528': [
    s('GRQ', 'Groningen', 6.57, 53.22, 0.12, 'Friesland'),
    s('ARN', 'Arnhem', 5.91, 51.98, 0.13, 'Gelre'),
    s('MST', 'Maastricht', 5.69, 50.85, 0.11, 'Limburg'),
  ],
  '756': [
    s('GVA', 'Cenevre', 6.14, 46.2, 0.2, 'Genève'),
    s('BSL', 'Basel', 7.59, 47.56, 0.18, 'Basel'),
    s('LUG', 'Lugano', 8.95, 46.0, 0.14, 'Ticino'),
  ],
  '040': [
    s('LNZ', 'Linz', 14.29, 48.3, 0.14, 'Yukarı Avusturya'),
    s('SZG', 'Salzburg', 13.05, 47.8, 0.12, 'Salzburg'),
    s('KLU', 'Klagenfurt', 14.31, 46.62, 0.11, 'Karintiya'),
  ],

  // ── Polonya, Çekoslovakya, Macaristan, Romanya ───────────────────────────
  '616': [
    s('BYD', 'Bydgoszcz', 18.0, 53.12, 0.03, 'Bromberg'),
    s('KLC', 'Kielce', 20.63, 50.87, 0.028, 'Sandomierz'),
    s('RZE', 'Rzeszów', 22.0, 50.04, 0.028, 'Przemyśl'),
    s('OLS', 'Olsztyn', 20.48, 53.78, 0.026, 'Ermland', 'Allenstein'),
    s('CZE', 'Częstochowa', 19.12, 50.81, 0.028, 'Częstochowa'),
    s('RDM', 'Radom', 21.15, 51.4, 0.028, 'Radom'),
    s('KLZ', 'Kalisz', 18.09, 51.76, 0.026, 'Kalisz'),
    s('SUW', 'Suwałki', 22.93, 54.1, 0.022, 'Podlasie'),
  ],
  '203': [
    s('PLZ', 'Plzeň', 13.38, 49.74, 0.14, 'Pilsen'),
    s('KLV', 'Karlovy Vary', 12.87, 50.23, 0.11, 'Eger', 'Karlsbad'),
    s('LBC', 'Liberec', 15.05, 50.77, 0.11, 'Reichenberg'),
    s('CEB', 'České Budějovice', 14.47, 48.97, 0.11, 'Budweis'),
  ],
  '703': [
    s('ZLN', 'Žilina', 18.74, 49.22, 0.16, 'Zsolna'),
    s('BBY', 'Banská Bystrica', 19.15, 48.74, 0.15, 'Besztercebánya'),
    s('NTR', 'Nitra', 18.09, 48.31, 0.15, 'Nyitra'),
  ],
  '348': [
    s('SZF', 'Székesfehérvár', 18.41, 47.19, 0.1, 'İstolni Belgrad'),
    s('KEC', 'Kecskemét', 19.69, 46.91, 0.09, 'Kecskemét'),
    s('NYI', 'Nyíregyháza', 21.72, 47.95, 0.09, 'Szabolcs'),
    s('SOP', 'Sopron', 16.59, 47.68, 0.08, 'Ödenburg'),
  ],
  '642': [
    s('BRV', 'Brașov', 25.6, 45.65, 0.046, 'Kronstadt'),
    s('GLT', 'Galați', 28.05, 45.43, 0.042, 'Kalas'),
    s('ARW', 'Arad', 21.32, 46.18, 0.04, 'Arad'),
    s('TGJ', 'Târgu Jiu', 23.27, 45.04, 0.036, 'Oltenya'),
    s('SUJ', 'Suceava', 26.26, 47.65, 0.038, 'Suçava'),
    s('BMR', 'Baia Mare', 23.58, 47.66, 0.036, 'Maramureş'),
  ],
  '498': [
    s('CAH', 'Cahul', 28.19, 45.9, 0.18, 'Bucak'),
    s('SOR', 'Soroca', 28.3, 48.16, 0.18, 'Soroka'),
  ],

  // ── Balkanlar & Yunanistan ───────────────────────────────────────────────
  '688': [
    s('SUB', 'Subotica', 19.67, 46.1, 0.12, 'Zenta'),
    s('KRG', 'Kragujevac', 20.91, 44.01, 0.12, 'Kragujevac'),
    s('UZC', 'Užice', 19.84, 43.86, 0.1, 'Uziçe'),
    s('NPZ', 'Novi Pazar', 20.51, 43.14, 0.09, 'Yeni Pazar'),
  ],
  '191': [
    s('RIJ', 'Rijeka', 14.44, 45.33, 0.14, 'Fiume'),
    s('ZAD', 'Zadar', 15.23, 44.12, 0.12, 'Zara'),
    s('DBV', 'Dubrovnik', 18.09, 42.65, 0.11, 'Ragusa'),
    s('VZN', 'Varaždin', 16.34, 46.31, 0.11, 'Varasd'),
  ],
  '070': [
    s('TZL', 'Tuzla', 18.67, 44.54, 0.15, 'İzvornik'),
    s('ZEI', 'Zenica', 17.91, 44.2, 0.14, 'Travnik'),
    s('BIH', 'Bihać', 15.87, 44.82, 0.12, 'Bihke'),
  ],
  '705': [
    s('CEJ', 'Celje', 15.27, 46.23, 0.2, 'Cilli'),
  ],
  '499': [
    cap('TGD', 'Podgorica', 19.26, 42.44, 0.46, 'İşkodra Gölü', 'Podgorica'),
    s('CET', 'Çetinye', 18.92, 42.39, 0.28, 'Karadağ'),
    s('PLJ', 'Taşlıca', 19.36, 43.36, 0.26, 'Taşlıca'),
  ],
  '807': [
    cap('SKP', 'Üsküp', 21.43, 42.0, 0.42, 'Üsküp'),
    s('BIT', 'Manastır', 21.33, 41.03, 0.24, 'Manastır'),
    s('OHD', 'Ohri', 20.8, 41.12, 0.17, 'Ohri'),
    s('STI', 'İştib', 22.2, 41.74, 0.17, 'İştib'),
  ],
  '90174': [
    cap('PRN', 'Priştine', 21.17, 42.66, 0.58, 'Priştine'),
    s('PRZ', 'Prizren', 20.74, 42.21, 0.42, 'Prizren'),
  ],
  '008': [
    s('VLO', 'Avlonya', 19.49, 40.47, 0.18, 'Berat'),
    s('KOR', 'Görice', 20.78, 40.62, 0.16, 'Görice'),
  ],
  '100': [
    s('RUS', 'Rusçuk', 25.95, 43.85, 0.11, 'Rusçuk'),
    s('PLV', 'Plevne', 24.62, 43.41, 0.1, 'Plevne'),
    s('SZR', 'Eski Zağra', 25.63, 42.43, 0.1, 'Zağra'),
    s('VID', 'Vidin', 22.87, 43.99, 0.09, 'Vidin'),
  ],
  '300': [
    s('KVA', 'Kavala', 24.41, 40.94, 0.07, 'Kavala'),
    s('AXD', 'Dedeağaç', 25.87, 40.85, 0.06, 'Gümülcine'),
    s('CFU', 'Korfu', 19.92, 39.62, 0.06, 'Korfu'),
    s('KLX', 'Kalamata', 22.11, 37.04, 0.07, 'Mora'),
    s('VOL', 'Volos', 22.94, 39.36, 0.07, 'Teselya'),
    s('RHO', 'Rodos', 28.22, 36.43, 0.06, 'Rodos'),
  ],

  // ── SSCB / Rusya, Ukrayna, Belarus, Baltık & İskandinavya ────────────────
  '643': [
    s('VBG', 'Vyborg', 28.75, 60.71, 0.014, 'Viipuri', 'Viipuri'),
    s('RZV', 'Rjev', 34.33, 56.26, 0.014, 'Rjev'),
    s('VLU', 'Velikiye Luki', 30.53, 56.34, 0.013, 'Velikiye Luki'),
    s('BRY', 'Bryansk', 34.37, 53.25, 0.015, 'Bryansk'),
    s('ORL', 'Oryol', 36.07, 52.97, 0.015, 'Oryol'),
    s('BLG', 'Belgorod', 36.59, 50.6, 0.015, 'Belgorod'),
    s('TUL', 'Tula', 37.62, 54.19, 0.017, 'Tula'),
    s('KLG', 'Kaluga', 36.26, 54.51, 0.015, 'Kaluga'),
    s('TMB', 'Tambov', 41.45, 52.72, 0.014, 'Tambov'),
    s('ULY', 'Ulyanovsk', 48.4, 54.32, 0.015, 'Simbirsk', 'Ulyanovsk'),
    s('ORB', 'Orenburg', 55.1, 51.77, 0.015, 'Yayık', 'Çkalov'),
    s('GRZ', 'Grozni', 45.7, 43.32, 0.013, 'Çeçenistan', 'Grozni'),
    s('MCX', 'Mahaçkale', 47.5, 42.98, 0.013, 'Derbent', 'Mahaçkale'),
    s('NVR', 'Novorossiysk', 37.77, 44.72, 0.015, 'Soğucak'),
    s('SYK', 'Sıktıvkar', 50.83, 61.67, 0.01, 'Komi'),
    s('CHT', 'Çita', 113.5, 52.03, 0.011, 'Dauria'),
    s('ULN', 'Ulan-Ude', 107.61, 51.83, 0.011, 'Buryatya'),
  ],
  '804': [
    s('LUH', 'Luhansk', 39.31, 48.57, 0.025, 'Voroşilovgrad', 'Voroşilovgrad'),
    s('SUM', 'Sumi', 34.8, 50.91, 0.022, 'Sumi'),
    s('VIN', 'Vinnıtsya', 28.47, 49.23, 0.024, 'Bratslav'),
    s('ZTR', 'Jitomir', 28.66, 50.25, 0.023, 'Jitomir'),
    s('RIV', 'Rivne', 26.25, 50.62, 0.021, 'Volhinya', 'Równe'),
    s('IVF', 'İvano-Frankivsk', 24.71, 48.92, 0.021, 'Galiçya', 'Stanisławów'),
    s('KHE', 'Herson', 32.62, 46.64, 0.024, 'Özi'),
    s('NLV', 'Mikolayiv', 31.99, 46.97, 0.024, 'Buğ'),
    s('SVP', 'Sivastopol', 33.52, 44.62, 0.026, 'Akyar', 'Sivastopol'),
    s('MRU', 'Mariupol', 37.55, 47.1, 0.022, ' Kalmius'),
  ],
  '112': [
    s('VTB', 'Vitebsk', 30.2, 55.19, 0.13, 'Vitebsk'),
    s('MVQ', 'Mogilev', 30.34, 53.9, 0.12, 'Mogilyov'),
    s('GRO', 'Grodno', 23.83, 53.68, 0.12, 'Grodno'),
    s('PIN', 'Pinsk', 26.1, 52.11, 0.1, 'Pinsk'),
    s('BOB', 'Bobruysk', 29.22, 53.14, 0.1, 'Bobruysk'),
  ],
  '440': [
    s('SIA', 'Šiauliai', 23.31, 55.93, 0.15, 'Samogitya'),
    s('PNV', 'Panevėžys', 24.36, 55.73, 0.14, 'Aukštaitija'),
  ],
  '428': [
    s('LPX', 'Liepāja', 21.01, 56.51, 0.16, 'Kurlandiya'),
    s('DGP', 'Daugavpils', 26.53, 55.87, 0.16, 'Dinaburg'),
    s('JLG', 'Jelgava', 23.72, 56.65, 0.14, 'Mitau'),
  ],
  '233': [
    s('TRT', 'Tartu', 26.73, 58.38, 0.2, 'Dorpat'),
    s('NRV', 'Narva', 28.19, 59.38, 0.16, 'Narva'),
  ],
  '246': [
    s('TMP', 'Tampere', 23.76, 61.5, 0.14, 'Tavastland'),
    s('TKU', 'Turku', 22.27, 60.45, 0.14, 'Åbo'),
    s('VAA', 'Vaasa', 21.62, 63.1, 0.1, 'Österbotten'),
    s('KUO', 'Kuopio', 27.68, 62.89, 0.1, 'Savonya'),
    s('RVN', 'Rovaniemi', 25.73, 66.5, 0.08, 'Laponya'),
    s('LPP', 'Lappeenranta', 28.19, 61.06, 0.09, 'Karelya'),
  ],
  '578': [
    s('TRD', 'Trondheim', 10.4, 63.43, 0.14, 'Nidaros'),
    s('SVG', 'Stavanger', 5.73, 58.97, 0.13, 'Rogaland'),
    s('NVK', 'Narvik', 17.43, 68.44, 0.09, 'Ofoten'),
    s('KRS', 'Kristiansand', 8.0, 58.15, 0.1, 'Agder'),
    s('BOO', 'Bodø', 14.4, 67.28, 0.08, 'Nordland'),
  ],
  '752': [
    s('MMX', 'Malmö', 13.0, 55.6, 0.13, 'Skåne'),
    s('UPP', 'Uppsala', 17.64, 59.86, 0.11, 'Uppland'),
    s('LPI', 'Linköping', 15.62, 58.41, 0.1, 'Östergötland'),
    s('SDL', 'Sundsvall', 17.31, 62.39, 0.08, 'Medelpad'),
    s('LLA', 'Luleå', 22.15, 65.58, 0.07, 'Norrbotten'),
    s('KSD', 'Karlstad', 13.5, 59.38, 0.08, 'Värmland'),
  ],
  '208': [
    s('AAL', 'Aalborg', 9.92, 57.05, 0.16, 'Kuzey Jütland'),
    s('EBJ', 'Esbjerg', 8.45, 55.47, 0.14, 'Ribe'),
  ],
  '352': [
    cap('REK', 'Reykjavik', -21.94, 64.15, 0.56, 'Reykjavík'),
    s('AEY', 'Akureyri', -18.09, 65.68, 0.26, 'Kuzey İzlanda'),
    s('EGS', 'Egilsstaðir', -14.4, 65.26, 0.18, 'Doğu İzlanda'),
  ],
  '304': [
    cap('GOH', 'Nuuk', -51.72, 64.18, 0.5, 'Godthåb', 'Godthåb'),
    s('JAV', 'Ilulissat', -51.1, 69.22, 0.28, 'Jakobshavn'),
    s('KUS', 'Tasiilaq', -37.64, 65.61, 0.22, 'Ammassalik'),
  ],

  // ── Kıbrıs, Ortadoğu & Kafkasya ──────────────────────────────────────────
  '196': [
    cap('NIC', 'Lefkoşa', 33.38, 35.18, 0.58, 'Lefkoşa'),
    s('LMS', 'Limasol', 33.04, 34.68, 0.42, 'Leymosun'),
  ],
  '760': [
    s('HOM', 'Humus', 36.71, 34.73, 0.12, 'Humus'),
    s('HAM', 'Hama', 36.75, 35.13, 0.1, 'Hama'),
    s('KME', 'Kamışlı', 41.23, 37.05, 0.09, 'Nusaybin Ovası'),
  ],
  '422': [
    cap('BEY', 'Beyrut', 35.5, 33.89, 0.52, 'Beyrut'),
    s('TRI', 'Trablusşam', 35.84, 34.44, 0.28, 'Trablusşam'),
    s('SDN', 'Sayda', 35.37, 33.56, 0.2, 'Sayda'),
  ],
  '376': [
    s('EIL', 'Eilat', 34.95, 29.56, 0.16, 'Akabe Körfezi'),
  ],
  '400': [
    s('AQJ', 'Akabe', 35.01, 29.53, 0.22, 'Eyle'),
    s('IRB', 'İrbid', 35.85, 32.56, 0.2, 'Aclun'),
  ],
  '368': [
    s('NJF', 'Necef', 44.34, 32.0, 0.1, 'Necef'),
    s('RMD', 'Ramadi', 43.3, 33.43, 0.09, 'Enbar'),
    s('SUL', 'Süleymaniye', 45.44, 35.56, 0.1, 'Şehrizor'),
    s('NAS', 'Nasıriye', 46.26, 31.04, 0.09, 'Müntefik'),
  ],
  '364': [
    s('QOM', 'Kum', 50.88, 34.64, 0.045, 'Kum'),
    s('HDM', 'Hemedan', 48.51, 34.8, 0.045, 'Hemedan'),
    s('RAS', 'Reşt', 49.59, 37.28, 0.045, 'Gilan'),
    s('BND', 'Bender Abbas', 56.27, 27.19, 0.045, 'Hürmüz'),
    s('ZAH', 'Zahidan', 60.86, 29.5, 0.035, 'Belucistan'),
    s('YZD', 'Yezd', 54.36, 31.9, 0.04, 'Yezd'),
  ],
  '682': [
    s('DMM', 'Dammam', 50.1, 26.42, 0.06, 'Ahsa'),
    s('NJN', 'Necran', 44.13, 17.49, 0.04, 'Necran'),
    s('SKK', 'Sakaka', 40.2, 29.97, 0.04, 'Cevf'),
    s('YNB', 'Yenbu', 38.06, 24.09, 0.045, 'Yenbu'),
    s('HFR', 'Hafar el-Batin', 45.96, 28.43, 0.04, 'Batin'),
  ],
  '887': [
    s('TAZ', 'Taiz', 44.02, 13.58, 0.16, 'Taiz'),
    s('HOD', 'Hudeyde', 42.95, 14.8, 0.15, 'Zebid'),
    s('MKL', 'Mukalla', 49.12, 14.54, 0.14, 'Hadramut'),
  ],
  '512': [
    s('SLL', 'Salalah', 54.09, 17.02, 0.2, 'Zufar'),
    s('NZW', 'Nizva', 57.53, 22.93, 0.18, 'Umman İmamlığı'),
    s('SUR', 'Sur', 59.53, 22.57, 0.16, 'Sur'),
  ],
  '784': [
    s('SHJ', 'Şarika', 55.4, 25.35, 0.22, 'Umman Sahili'),
    s('AAN', 'El-Ayn', 55.76, 24.21, 0.18, 'Bureymi'),
  ],
  '414': [
    s('JHR', 'Cehra', 47.66, 29.34, 0.28, 'Cehra'),
  ],
  '268': [
    s('KUT', 'Kutaisi', 42.7, 42.27, 0.16, 'İmereti'),
    s('SKH', 'Sohum', 41.02, 43.0, 0.14, 'Abhazya'),
  ],
  '031': [
    s('LNK', 'Lenkeran', 48.85, 38.75, 0.12, 'Talış'),
    s('NKH', 'Nahçıvan', 45.41, 39.21, 0.12, 'Nahçıvan'),
  ],
  '051': [
    s('GYU', 'Gümrü', 43.85, 40.79, 0.24, 'Şirak', 'Leninakan'),
  ],

  // ── Kuzey & Doğu Afrika (WW2 Çöl ve Habeşistan Cephesi!) ──────────────────
  '818': [
    s('ALM', 'El-Alameyn', 28.95, 30.83, 0.03, 'Batı Çölü'),
    s('MUH', 'Marsa Matruh', 27.24, 31.35, 0.028, 'Berka Sınırı'),
    s('ASY', 'Asyut', 31.18, 27.18, 0.032, 'Yukarı Mısır'),
    s('SZS', 'Süveyş', 32.55, 29.97, 0.036, 'Kulzum'),
    s('ARS', 'El-Ariş', 33.8, 31.13, 0.026, 'Sina'),
  ],
  '434': [
    s('TOB', 'Tobruk', 23.96, 32.08, 0.1, 'Tobruk'),
    s('DRN', 'Derne', 22.64, 32.76, 0.09, 'Derne'),
    s('SRT', 'Sirte', 16.59, 31.21, 0.09, 'Sirte'),
    s('MRA', 'Misrata', 15.09, 32.38, 0.11, 'Misrata'),
    s('AJD', 'Ecdebiye', 20.23, 30.76, 0.08, 'Ecdebiye'),
    s('KFR', 'Kufra', 23.29, 24.2, 0.06, 'Kufra Vahası'),
  ],
  '788': [
    s('BZR', 'Bizerte', 9.87, 37.27, 0.18, 'Benzert'),
    s('KAI', 'Kayrevan', 10.1, 35.68, 0.16, 'Kayrevan'),
    s('GAE', 'Gabes', 10.1, 33.88, 0.15, 'Kabes'),
  ],
  '012': [
    s('AAE', 'Annaba', 7.77, 36.9, 0.09, 'Bûne', 'Bône'),
    s('BSK', 'Biskra', 5.73, 34.85, 0.08, 'Biskra'),
    s('TLM', 'Tilimsan', -1.31, 34.88, 0.09, 'Magniye'),
    s('BJA', 'Bicaye', 5.08, 36.75, 0.08, 'Bicaye'),
    s('GHA', 'Gardaya', 3.67, 32.49, 0.06, 'Mzab'),
    s('CBH', 'Beşar', -2.22, 31.62, 0.06, 'Saoura'),
    s('TMR', 'Tamanrasset', 5.52, 22.79, 0.05, 'Ahaggar'),
  ],
  '504': [
    s('TNG', 'Tanca', -5.81, 35.76, 0.11, 'Tanca'),
    s('FEZ', 'Fes', -5.0, 34.03, 0.12, 'Fes'),
    s('AGA', 'Agadir', -9.6, 30.42, 0.09, 'Sus'),
    s('OUD', 'Ucda', -1.91, 34.68, 0.08, 'Ucda'),
    s('MEK', 'Meknes', -5.55, 33.89, 0.09, 'Meknes'),
  ],
  '732': [
    cap('EUN', 'El-Uyun', -13.2, 27.15, 0.46, 'Sakiyetülhamra', 'Villa Cisneros'),
    s('VIL', 'Dahla', -15.94, 23.68, 0.32, 'Vadi ez-Zeheb', 'Villa Cisneros'),
    s('SMR', 'Semara', -11.67, 26.74, 0.22, 'Semara'),
  ],
  '231': [
    s('HRR', 'Harar', 42.13, 9.31, 0.07, 'Adal'),
    s('DIR', 'Dire Dawa', 41.86, 9.6, 0.07, 'Dire Dawa'),
    s('GMB', 'Gambela', 34.59, 8.25, 0.05, 'Kaffa'),
    s('GDE', 'Gode', 43.56, 5.95, 0.05, 'Ogaden'),
    s('AWS', 'Awasa', 38.48, 7.06, 0.06, 'Sidamo'),
  ],
  '232': [
    cap('ASM', 'Asmara', 38.93, 15.33, 0.42, 'Medri Bahri', 'Asmara'),
    s('MSW', 'Massava', 39.45, 15.61, 0.24, 'Musavva'),
    s('ASA', 'Assab', 42.74, 13.01, 0.18, 'Assab'),
    s('KRN', 'Keren', 38.45, 15.78, 0.16, 'Keren'),
  ],
  '706': [
    s('KMU', 'Kismayo', 42.55, -0.36, 0.18, 'Cubaland'),
    s('BDO', 'Baidoa', 43.65, 3.12, 0.16, 'Yukarı Cuba'),
    s('GLK', 'Galkayo', 47.43, 6.77, 0.15, 'Mudug'),
    s('BSA', 'Bosaso', 49.18, 11.28, 0.15, 'Majeerteen'),
  ],
  '90167': [
    cap('HGA', 'Hargeysa', 44.06, 9.56, 0.44, 'Zeyla', 'Hargeysa'),
    s('BBO', 'Berbera', 45.01, 10.44, 0.32, 'Berbera'),
    s('BUO', 'Burao', 45.53, 9.52, 0.24, 'Togdheer'),
  ],
  '262': [
    cap('JIB', 'Cibuti', 43.15, 11.59, 0.62, 'Tacura', 'Cibuti'),
    s('OBK', 'Obock', 43.29, 11.96, 0.38, 'Obock'),
  ],
  '729': [
    s('PZU', 'Port Sudan', 37.22, 19.62, 0.14, 'Sevakin'),
    s('ELF', 'El-Faşir', 25.35, 13.63, 0.12, 'Darfur'),
    s('EBD', 'El-Ubeyd', 30.22, 13.18, 0.13, 'Kordofan'),
    s('ATB', 'Atbara', 33.99, 17.7, 0.11, 'Nubye'),
    s('KSL', 'Kassala', 36.4, 15.45, 0.11, 'Kassala'),
  ],
  '728': [
    s('WUU', 'Wau', 28.0, 7.7, 0.22, 'Bahrülgazal'),
    s('RBK', 'Bor', 31.56, 6.21, 0.2, 'Yukarı Nil'),
  ],

  // ── Sahra Altı Afrika (1-3 eyaletli tüm ülkeler genişletildi!) ────────────
  '478': [
    cap('NKC', 'Nuakşot', -15.96, 18.07, 0.34, 'Şinkit', 'Port-Étienne'),
    s('NDB', 'Nuadibu', -17.03, 20.93, 0.22, 'Arguim'),
    s('ATR', 'Atar', -13.05, 20.52, 0.16, 'Adrar'),
    s('KFA', 'Kiffa', -11.4, 16.62, 0.15, 'Assaba'),
    s('NMA', 'Néma', -7.26, 16.62, 0.13, 'Hodh'),
  ],
  '466': [
    s('GAQ', 'Gao', -0.04, 16.27, 0.12, 'Songhay'),
    s('KYS', 'Kayes', -11.44, 14.45, 0.12, 'Kaarta'),
    s('MOP', 'Mopti', -4.19, 14.49, 0.12, 'Masina'),
    s('TUD', 'Taoudenni', -3.98, 22.68, 0.08, 'Tuz Kervanı'),
  ],
  '562': [
    s('ZND', 'Zinder', 8.99, 13.8, 0.18, 'Damagaram'),
    s('MFQ', 'Maradi', 7.1, 13.5, 0.16, 'Katsina Kuzeyi'),
    s('THZ', 'Tahoua', 5.27, 14.89, 0.14, 'Ader'),
    s('BLR', 'Bilma', 12.92, 18.69, 0.1, 'Kavar'),
  ],
  '148': [
    s('MDQ', 'Moundou', 16.08, 8.57, 0.18, 'Logone'),
    s('AEH', 'Abéché', 20.83, 13.83, 0.16, 'Vaday'),
    s('SRH', 'Sarh', 18.39, 9.14, 0.15, 'Şari', 'Fort-Archambault'),
    s('FYT', 'Faya-Largeau', 19.1, 17.92, 0.1, 'Borku'),
  ],
  '140': [
    cap('BGF', 'Bangui', 18.56, 4.36, 0.36, 'Ubangi', 'Bangui'),
    s('BBT', 'Berbérati', 15.79, 4.26, 0.2, 'Sangha'),
    s('BGU', 'Bambari', 20.67, 5.76, 0.18, 'Ouaka'),
    s('NDL', 'N\'Délé', 20.65, 8.41, 0.14, 'Dar el-Kuti'),
    s('BRI', 'Bria', 21.99, 6.54, 0.12, 'Kotto'),
  ],
  '686': [
    s('ZIG', 'Ziguinchor', -16.27, 12.58, 0.18, 'Casamance'),
    s('TBA', 'Tambacounda', -13.67, 13.77, 0.16, 'Boundou'),
  ],
  '270': [
    cap('BJL', 'Banjul', -16.58, 13.45, 0.58, 'Gambiya', 'Bathurst'),
    s('BSU', 'Basse Santa Su', -14.21, 13.31, 0.42, 'Yukarı Gambiya'),
  ],
  '624': [
    cap('OXB', 'Bissau', -15.6, 11.86, 0.58, 'Kaabu', 'Bissau'),
    s('GAB', 'Gabú', -14.22, 12.28, 0.42, 'Gabú'),
  ],
  '324': [
    cap('CKY', 'Konakri', -13.68, 9.54, 0.38, 'Susu', 'Konakri'),
    s('KNN', 'Kankan', -9.3, 10.38, 0.24, 'Mandinka'),
    s('LAB', 'Labé', -12.29, 11.32, 0.2, 'Futa Calon'),
    s('NZE', 'Nzérékoré', -8.82, 7.76, 0.18, 'Orman Ginesi'),
  ],
  '694': [
    cap('FNA', 'Freetown', -13.23, 8.48, 0.46, 'Temne', 'Freetown'),
    s('BOO', 'Bo', -11.74, 7.96, 0.3, 'Mende'),
    s('MKN', 'Makeni', -12.04, 8.89, 0.24, 'Bombali'),
  ],
  '430': [
    cap('MLW', 'Monrovia', -10.8, 6.3, 0.48, 'Biber Sahili', 'Monrovia'),
    s('GBG', 'Gbarnga', -9.47, 7.0, 0.28, 'Bong'),
    s('GRE', 'Harper', -7.72, 4.38, 0.24, 'Maryland'),
  ],
  '384': [
    s('BYK', 'Bouaké', -5.03, 7.69, 0.18, 'Baoulé'),
    s('SPY', 'San-Pédro', -6.64, 4.75, 0.16, 'Kroo'),
    s('KGO', 'Korhogo', -5.63, 9.46, 0.15, 'Kong'),
  ],
  '854': [
    cap('OUA', 'Ouagadougou', -1.52, 12.37, 0.38, 'Mossi', 'Ouagadougou'),
    s('BOY', 'Bobo-Dioulasso', -4.3, 11.18, 0.26, 'Bobo'),
    s('FNG', 'Fada N\'gourma', 0.36, 12.06, 0.2, 'Gurma'),
    s('DOR', 'Dori', -0.03, 14.03, 0.16, 'Liptako'),
  ],
  '288': [
    s('TKD', 'Takoradi', -1.76, 4.89, 0.16, 'Altın Sahili', 'Sekondi'),
    s('HOE', 'Ho', 0.47, 6.6, 0.14, 'Volta'),
  ],
  '768': [
    cap('LFW', 'Lomé', 1.22, 6.13, 0.48, 'Ewe', 'Lomé'),
    s('KRA', 'Kara', 1.19, 9.55, 0.28, 'Kabye'),
    s('SOK', 'Sokodé', 1.13, 8.98, 0.24, 'Kotokoli'),
  ],
  '204': [
    cap('COO', 'Porto-Novo', 2.63, 6.5, 0.38, 'Dahomey', 'Porto-Novo'),
    s('PKO', 'Parakou', 2.63, 9.34, 0.24, 'Borgu'),
    s('ABM', 'Abomey', 1.99, 7.18, 0.2, 'Abomey'),
    s('KND', 'Kandi', 2.94, 11.13, 0.18, 'Alibori'),
  ],
  '566': [
    s('SKO', 'Sokoto', 5.24, 13.06, 0.05, 'Sokoto'),
    s('JOS', 'Jos', 8.89, 9.9, 0.05, 'Bauçi'),
    s('ENU', 'Enugu', 7.51, 6.45, 0.05, 'İgbo'),
    s('ILR', 'Ilorin', 4.55, 8.5, 0.05, 'Yoruba'),
    s('CBQ', 'Calabar', 8.34, 4.98, 0.045, 'Eski Kalabar'),
  ],
  '120': [
    s('BFM', 'Bafoussam', 10.42, 5.48, 0.14, 'Bamileke'),
    s('NGE', 'Ngaoundéré', 13.58, 7.32, 0.13, 'Adamava'),
    s('BMN', 'Bamenda', 10.15, 5.96, 0.13, 'Güney Kamerun'),
  ],
  '226': [
    cap('BSG', 'Bata', 9.77, 1.86, 0.62, 'Rio Muni', 'Bata'),
    s('EBB', 'Ebebiyín', 11.34, 2.15, 0.38, 'Kie-Ntem'),
  ],
  '266': [
    cap('LBV', 'Libreville', 9.45, 0.39, 0.4, 'Estuaire', 'Libreville'),
    s('POG', 'Port-Gentil', 8.78, -0.72, 0.24, 'Ogooué'),
    s('MVB', 'Franceville', 13.58, -1.63, 0.2, 'Yukarı Ogooué'),
    s('OYE', 'Oyem', 11.58, 1.6, 0.16, 'Woleu-Ntem'),
  ],
  '178': [
    s('OUE', 'Ouesso', 16.05, 1.61, 0.18, 'Sangha'),
    s('DJM', 'Dolisie', 12.67, -4.2, 0.18, 'Niari'),
  ],
  '180': [
    s('MJM', 'Mbuji-Mayi', 23.6, -6.15, 0.09, 'Luba', 'Bakwanga'),
    s('KGA', 'Kananga', 22.42, -5.89, 0.09, 'Kasai', 'Luluabourg'),
    s('MDK', 'Mbandaka', 18.26, 0.05, 0.08, 'Ekvator', 'Coquilhatville'),
    s('BUK', 'Bukavu', 28.86, -2.51, 0.08, 'Kivu', 'Costermansville'),
    s('KND', 'Kindu', 25.92, -2.95, 0.07, 'Maniema'),
    s('KOL', 'Kolwezi', 25.47, -10.72, 0.08, 'Katanga Bakırı'),
  ],
  '024': [
    s('CAB', 'Cabinda', 12.2, -5.55, 0.1, 'Kongo Kıyısı'),
    s('MAL', 'Malanje', 16.34, -9.54, 0.1, 'Ndongo'),
    s('MSZ', 'Moçâmedes', 12.15, -15.2, 0.09, 'Namibe'),
    s('UIG', 'Uíge', 15.06, -7.61, 0.09, 'Kongo Krallığı'),
  ],
  '800': [
    s('GUL', 'Gulu', 32.3, 2.77, 0.2, 'Acholi'),
    s('MBR', 'Mbarara', 30.65, -0.61, 0.2, 'Ankole'),
  ],
  '646': [
    s('BTY', 'Butare', 29.74, -2.6, 0.3, 'Astrida', 'Astrida'),
  ],
  '108': [
    s('NGO', 'Ngozi', 29.83, -2.91, 0.3, 'Kuzey Burundi'),
  ],
  '404': [
    s('ELD', 'Eldoret', 35.27, 0.52, 0.14, 'Rift Vadisi'),
    s('GAS', 'Garissa', 39.65, -0.45, 0.11, 'Tana'),
    s('MLD', 'Malindi', 40.12, -3.22, 0.12, 'Malindi'),
  ],
  '834': [
    s('TBO', 'Tabora', 32.8, -5.02, 0.11, 'Unyamwezi'),
    s('MBY', 'Mbeya', 33.46, -8.91, 0.11, 'Güney Yaylası'),
    s('MTW', 'Mtwara', 40.18, -10.27, 0.1, 'Lindi'),
    s('KGM', 'Kigoma', 29.63, -4.88, 0.1, 'Ujiji'),
  ],
  '508': [
    s('APL', 'Nampula', 39.27, -15.12, 0.14, 'Mozambik Adası'),
    s('TET', 'Tete', 33.59, -16.16, 0.13, 'Zambezi'),
    s('UEL', 'Quelimane', 36.89, -17.88, 0.13, 'Quelimane'),
    s('INH', 'Inhambane', 35.38, -23.86, 0.12, 'Inhambane'),
  ],
  '454': [
    cap('LLW', 'Lilongwe', 33.79, -13.96, 0.36, 'Maravi', 'Zomba'),
    s('BLZ', 'Blantyre', 35.0, -15.79, 0.32, 'Şire'),
    s('ZZU', 'Mzuzu', 34.02, -11.46, 0.18, 'Nyasa Kuzeyi'),
    s('MNG', 'Mangochi', 35.26, -14.48, 0.14, 'Göl Kıyısı'),
  ],
  '894': [
    s('LVI', 'Livingstone', 25.85, -17.84, 0.16, 'Victoria Şelalesi'),
    s('KAS', 'Kasama', 31.18, -10.21, 0.14, 'Bemba'),
    s('MNG', 'Mongu', 23.13, -15.25, 0.13, 'Barotseland'),
  ],
  '716': [
    s('UTA', 'Mutare', 32.67, -18.97, 0.16, 'Manicaland', 'Umtali'),
    s('GWE', 'Gweru', 29.82, -19.45, 0.15, 'Midlands', 'Gwelo'),
    s('MVG', 'Masvingo', 30.83, -20.07, 0.14, 'Büyük Zimbabve', 'Fort Victoria'),
  ],
  '072': [
    cap('GBE', 'Gaborone', 25.92, -24.63, 0.34, 'Tswana', 'Mafeking'),
    s('FRW', 'Francistown', 27.51, -21.17, 0.24, 'Kalanga'),
    s('MUB', 'Maun', 23.42, -19.98, 0.18, 'Okavango'),
    s('GHZ', 'Ghanzi', 21.64, -21.7, 0.12, 'Kalahari'),
    s('TSB', 'Tshabong', 22.4, -26.02, 0.12, 'Güney Kalahari'),
  ],
  '516': [
    s('KMP', 'Keetmanshoop', 18.13, -26.58, 0.16, 'Namaqualand'),
    s('OSH', 'Oshakati', 15.7, -17.79, 0.16, 'Ovamboland'),
    s('TSM', 'Tsumeb', 17.72, -19.25, 0.15, 'Otavi'),
  ],
  '710': [
    s('PTG', 'Polokwane', 29.45, -23.9, 0.05, 'Transvaal Kuzeyi', 'Pietersburg'),
    s('NLP', 'Nelspruit', 30.97, -25.47, 0.05, 'Doğu Transvaal'),
    s('UPN', 'Upington', 21.24, -28.45, 0.04, 'Kuzey Kap'),
    s('GRJ', 'George', 22.46, -33.96, 0.045, 'Güney Kap'),
    s('MHK', 'Mahikeng', 25.64, -25.86, 0.045, 'Beçuanaland', 'Mafeking'),
  ],
  '426': [
    cap('MSU', 'Maseru', 27.48, -29.32, 0.58, 'Basutoland', 'Maseru'),
    s('MKH', 'Mokhotlong', 29.07, -29.29, 0.42, 'Drakensberg'),
  ],
  '748': [
    cap('MBN', 'Mbabane', 31.13, -26.32, 0.56, 'Svaziland', 'Mbabane'),
    s('MTS', 'Manzini', 31.37, -26.5, 0.44, 'Bremersdorp', 'Bremersdorp'),
  ],
  '450': [
    s('MJN', 'Mahajanga', 46.32, -15.72, 0.14, 'Boina', 'Majunga'),
    s('FTU', 'Tôlanaro', 46.99, -25.03, 0.12, 'Fort-Dauphin', 'Fort-Dauphin'),
    s('DIE', 'Antsiranana', 49.29, -12.28, 0.13, 'Diego-Suarez', 'Diego-Suarez'),
  ],

  // ── Doğu, Güney, Güneydoğu & Orta Asya (WW2 Asya-Pasifik Cephesi!) ───────
  '156': [
    s('HSK', 'Çangçun', 125.32, 43.88, 0.024, 'Cilin', 'Hsinking'),
    s('QQH', 'Çiçihar', 123.95, 47.34, 0.018, 'Heilongjiang', 'Tsitsihar'),
    s('JIL', 'Jilin', 126.55, 43.84, 0.018, 'Ninguta', 'Kirin'),
    s('DLC', 'Dalian', 121.61, 38.91, 0.024, 'Liaodong', 'Dairen'),
    s('CDE', 'Chengde', 117.93, 40.97, 0.018, 'Rehe', 'Jehol'),
    s('ENY', 'Yan\'an', 109.49, 36.59, 0.018, 'Şaanşi'),
    s('LYA', 'Luoyang', 112.45, 34.62, 0.022, 'Luoyang'),
    s('XUZ', 'Xuzhou', 117.18, 34.26, 0.022, 'Xuzhou'),
    s('FOC', 'Fuzhou', 119.3, 26.08, 0.024, 'Fuzhou'),
    s('WNZ', 'Wenzhou', 120.7, 28.0, 0.022, 'Wenzhou'),
    s('KWL', 'Guilin', 110.29, 25.27, 0.02, 'Guangşi'),
    s('ZYI', 'Zunyi', 106.93, 27.73, 0.018, 'Guizhou'),
    s('YNT', 'Yantai', 121.45, 37.46, 0.022, 'Dengzhou', 'Çifu'),
    s('GUM', 'Golmud', 94.9, 36.4, 0.012, 'Çinghay'),
  ],
  '408': [
    s('WOS', 'Wonsan', 127.44, 39.15, 0.14, 'Kangwon', 'Gensan'),
    s('CHJ', 'Chongjin', 129.78, 41.8, 0.14, 'Hamgyong', 'Seishin'),
    s('SII', 'Sinuiju', 124.4, 40.1, 0.14, 'Pyongan', 'Shingishū'),
    s('KSG', 'Kaesong', 126.56, 37.97, 0.13, 'Koryo', 'Kaijō'),
    s('HAE', 'Haeju', 125.71, 38.04, 0.12, 'Hwanghae', 'Kaishū'),
    s('KGY', 'Kanggye', 126.59, 40.97, 0.1, 'Chagang'),
  ],
  '392': [
    s('KMQ', 'Kanazawa', 136.66, 36.56, 0.036, 'Kaga'),
    s('KIJ', 'Niigata', 139.04, 37.92, 0.036, 'Echigo'),
    s('MYJ', 'Matsuyama', 132.77, 33.84, 0.034, 'İyo'),
    s('KMJ', 'Kumamoto', 130.71, 32.8, 0.035, 'Higo'),
    s('KOJ', 'Kagoshima', 130.56, 31.6, 0.034, 'Satsuma'),
    s('HKD', 'Hakodate', 140.73, 41.77, 0.028, 'Matsumae'),
    s('AOJ', 'Aomori', 140.74, 40.82, 0.028, 'Mutsu'),
    s('NGN', 'Nagano', 138.19, 36.65, 0.034, 'Shinano'),
  ],
  '158': [
    s('HUN', 'Hualien', 121.6, 23.98, 0.16, 'Doğu Formoza', 'Karenkō'),
    s('TNN', 'Tainan', 120.21, 22.99, 0.22, 'Zeelandia', 'Tainan'),
  ],
  '496': [
    s('COI', 'Çoybalsan', 114.53, 48.07, 0.14, 'Halhin Gol', 'Bayan Tümen'),
    s('HVD', 'Hovd', 91.64, 48.01, 0.12, 'Kobdo'),
    s('DLZ', 'Dalanzadgad', 104.42, 43.57, 0.11, 'Gobi'),
    s('MRN', 'Mörön', 100.16, 49.63, 0.12, 'Hövsgöl'),
  ],
  '356': [
    s('IXC', 'Amritsar', 74.87, 31.63, 0.025, 'Pencap'),
    s('BHO', 'Bhopal', 77.41, 23.26, 0.024, 'Malva'),
    s('VNS', 'Varanasi', 83.0, 25.32, 0.026, 'Benares', 'Benares'),
    s('BBI', 'Bhubaneswar', 85.82, 20.3, 0.024, 'Orissa', 'Cuttack'),
    s('IXR', 'Ranchi', 85.31, 23.34, 0.022, 'Chota Nagpur'),
    s('JDH', 'Jodhpur', 73.03, 26.24, 0.022, 'Marwar'),
    s('TRV', 'Trivandrum', 76.94, 8.52, 0.022, 'Travancore'),
    s('IMP', 'İmphal', 93.94, 24.82, 0.018, 'Manipur'),
  ],
  '586': [
    s('MUX', 'Multan', 71.47, 30.2, 0.11, 'Multan'),
    s('LYP', 'Faysalabad', 73.08, 31.42, 0.11, 'Sandal Bar', 'Lyallpur'),
    s('GWD', 'Gwadar', 62.33, 25.13, 0.07, 'Mekran'),
    s('GIL', 'Gilgit', 74.31, 35.92, 0.07, 'Keşmir Kuzeyi'),
    s('HDD', 'Haydarabad (Sind)', 68.37, 25.4, 0.1, 'Sind'),
  ],
  '050': [
    s('KHL', 'Khulna', 89.55, 22.82, 0.16, 'Sundarbans'),
    s('RJH', 'Rajshahi', 88.6, 24.37, 0.15, 'Varendra'),
    s('ZYL', 'Sylhet', 91.87, 24.9, 0.14, 'Silhet'),
  ],
  '104': [
    s('LSH', 'Lashio', 97.75, 22.94, 0.12, 'Şan Yaylası'),
    s('AKY', 'Sittwe', 92.9, 20.15, 0.12, 'Arakan', 'Akyab'),
    s('MLM', 'Mawlamyine', 97.63, 16.49, 0.12, 'Tenasserim', 'Moulmein'),
    s('TGG', 'Taunggyi', 97.04, 20.78, 0.11, 'Şan'),
  ],
  '764': [
    s('KKC', 'Khon Kaen', 102.84, 16.44, 0.11, 'İsan'),
    s('UBP', 'Ubon Ratchathani', 104.85, 15.24, 0.1, 'Çampasak Sınırı'),
    s('NAK', 'Nakhon Ratchasima', 102.1, 14.97, 0.12, 'Korat'),
    s('SUR', 'Surat Thani', 99.33, 9.14, 0.1, 'Çaiya'),
  ],
  '704': [
    s('HPH', 'Haiphong', 106.68, 20.84, 0.12, 'Tonkin Limanı'),
    s('HUI', 'Huế', 107.59, 16.46, 0.11, 'Annam'),
    s('VCA', 'Cần Thơ', 105.78, 10.04, 0.11, 'Mekong Deltası'),
    s('DLI', 'Đà Lạt', 108.44, 11.94, 0.09, 'Orta Yayla'),
  ],
  '418': [
    s('PKZ', 'Pakse', 105.8, 15.12, 0.2, 'Çampasak'),
    s('XKH', 'Phonsavan', 103.19, 19.45, 0.18, 'Xiangkhoang'),
  ],
  '116': [
    s('BBM', 'Battambang', 103.2, 13.1, 0.18, 'Battambang'),
    s('KOS', 'Sihanoukville', 103.52, 10.63, 0.16, 'Kampot'),
  ],
  '458': [
    s('JHB', 'Johor Bahru', 103.74, 1.49, 0.14, 'Singapur Boğazı', 'Singapur & Johor'),
    s('KBR', 'Kota Bharu', 102.24, 6.13, 0.11, 'Kelantan'),
    s('IPH', 'Ipoh', 101.09, 4.6, 0.12, 'Perak'),
    s('SDK', 'Sandakan', 118.12, 5.84, 0.1, 'Kuzey Borneo'),
  ],
  '096': [
    cap('BWN', 'Bandar Seri Begawan', 114.94, 4.9, 0.62, 'Brunei', 'Brunei Town'),
    s('KBJ', 'Kuala Belait', 114.18, 4.58, 0.38, 'Seria Petrolü'),
  ],
  '360': [
    s('MDN', 'Medan', 98.67, 3.59, 0.04, 'Açe & Deli'),
    s('PDG', 'Padang', 100.35, -0.95, 0.032, 'Minangkabau'),
    s('BPN', 'Balikpapan', 116.83, -1.27, 0.036, 'Kutai Petrolü'),
    s('MDC', 'Manado', 124.84, 1.48, 0.03, 'Minahasa'),
    s('AMQ', 'Ambon', 128.18, -3.7, 0.028, 'Baharat Adaları'),
    s('KOE', 'Kupang', 123.58, -10.17, 0.026, 'Batı Timor'),
    s('DJJ', 'Jayapura', 140.72, -2.53, 0.025, 'Batı Papua', 'Hollandia'),
    s('PKU', 'Pekanbaru', 101.45, 0.51, 0.032, 'Siak'),
  ],
  '626': [
    cap('DIL', 'Dili', 125.57, -8.56, 0.6, 'Doğu Timor', 'Dili'),
    s('BCH', 'Baucau', 126.46, -8.47, 0.4, 'Baucau'),
  ],
  '608': [
    s('BAG', 'Baguio', 120.6, 16.4, 0.1, 'Kuzey Luzon'),
    s('LGP', 'Legazpi', 123.73, 13.14, 0.09, 'Bicol'),
    s('TAC', 'Tacloban', 125.0, 11.24, 0.09, 'Leyte'),
    s('ZAM', 'Zamboanga', 122.07, 6.92, 0.09, 'Sulu'),
    s('PPS', 'Puerto Princesa', 118.74, 9.74, 0.08, 'Palawan'),
  ],
  '144': [
    s('JAF', 'Jaffna', 80.01, 9.66, 0.16, 'Jaffna'),
    s('TRR', 'Trincomalee', 81.23, 8.57, 0.16, 'Trincomalee'),
  ],
  '524': [
    s('PKR', 'Pokhara', 83.99, 28.21, 0.2, 'Gorkha'),
    s('BRT', 'Biratnagar', 87.27, 26.45, 0.18, 'Morang'),
  ],
  '064': [
    cap('PBH', 'Thimphu', 89.64, 27.47, 0.58, 'Butan'),
    s('TGP', 'Trashigang', 91.55, 27.33, 0.42, 'Doğu Butan'),
  ],
  '004': [
    s('MZR', 'Mezar-ı Şerif', 67.11, 36.71, 0.14, 'Belh'),
    s('KDH', 'Kandehar', 65.71, 31.62, 0.14, 'Kandehar'),
    s('JAA', 'Celalabad', 70.45, 34.43, 0.12, 'Nangarhar'),
    s('KDZ', 'Kunduz', 68.86, 36.73, 0.11, 'Toharistan'),
  ],
  '398': [
    s('AKX', 'Aktöbe', 57.17, 50.28, 0.05, 'Küçük Cüz'),
    s('TRZ', 'Taraz', 71.37, 42.9, 0.05, 'Talas', 'Evliya-Ata'),
    s('UKK', 'Öskemen', 82.61, 49.95, 0.045, 'Altay'),
    s('PET', 'Petropavl', 69.15, 54.87, 0.045, 'Kızılyar'),
  ],
  '860': [
    s('NAM', 'Namangan', 71.67, 41.0, 0.12, 'Fergana'),
    s('TMZ', 'Tirmiz', 67.28, 37.22, 0.1, 'Tirmiz'),
    s('NAV', 'Navoiy', 65.38, 40.08, 0.1, 'Kızılkum'),
  ],
  '795': [
    s('KRW', 'Türkmenbaşı', 52.96, 40.02, 0.18, 'Hazar Kıyısı', 'Krasnovodsk'),
    s('BKN', 'Balkanabat', 54.37, 39.51, 0.16, 'Nebitdağ'),
  ],
  '417': [
    s('KAK', 'Karakol', 78.39, 42.49, 0.18, 'Issık Göl'),
    s('NRN', 'Narın', 76.0, 41.43, 0.16, 'Tanrı Dağları'),
  ],
  '762': [
    s('KQT', 'Bohtar', 68.78, 37.84, 0.18, 'Hatlon', 'Kurgan-Tübe'),
    s('KRG', 'Horog', 71.55, 37.49, 0.14, 'Pamir'),
  ],

  // ── Kuzey, Orta & Güney Amerika + Karayipler ─────────────────────────────
  '840': [
    s('ABQ', 'Albuquerque', -106.65, 35.08, 0.018, 'Nuevo México'),
    s('OKC', 'Oklahoma City', -97.52, 35.47, 0.02, 'Oklahoma'),
    s('MEM', 'Memphis', -90.05, 35.15, 0.022, 'Chickasaw'),
    s('JAX', 'Jacksonville', -81.66, 30.33, 0.022, 'St. Augustine'),
    s('RDU', 'Raleigh', -78.64, 35.78, 0.022, 'Carolina'),
    s('BUF', 'Buffalo', -78.88, 42.89, 0.022, 'Niagara'),
    s('MKE', 'Milwaukee', -87.91, 43.04, 0.022, 'Wisconsin'),
    s('BIL', 'Billings', -108.5, 45.78, 0.014, 'Montana'),
  ],
  '124': [
    s('REG', 'Regina', -104.62, 50.45, 0.03, 'Saskatchewan'),
    s('YXE', 'Saskatoon', -106.67, 52.13, 0.028, 'Saskatoon'),
    s('TBH', 'Thunder Bay', -89.25, 48.38, 0.026, 'Fort William'),
    s('YFC', 'Fredericton', -66.64, 45.96, 0.026, 'New Brunswick'),
    s('YYT', 'St. John\'s', -52.71, 47.56, 0.026, 'Newfoundland'),
    s('YXY', 'Whitehorse', -135.06, 60.72, 0.015, 'Yukon'),
  ],
  '484': [
    s('VER', 'Veracruz', -96.13, 19.17, 0.05, 'Villa Rica'),
    s('ACA', 'Acapulco', -99.89, 16.85, 0.045, 'Acapulco'),
    s('SLP', 'San Luis Potosí', -100.98, 22.15, 0.045, 'Potosí'),
    s('CUL', 'Culiacán', -107.39, 24.8, 0.045, 'Sinaloa'),
    s('TAM', 'Tampico', -97.86, 22.23, 0.045, 'Tampico Petrolü'),
  ],
  '320': [
    s('XEL', 'Quetzaltenango', -91.52, 14.83, 0.24, 'K\'iche\''),
    s('PBR', 'Puerto Barrios', -88.6, 15.73, 0.2, 'İzabal'),
  ],
  '084': [
    cap('BZE', 'Belize City', -88.2, 17.5, 0.58, 'Britanya Hondurası', 'Belize'),
    s('PLG', 'Punta Gorda', -88.81, 16.1, 0.42, 'Toledo'),
  ],
  '340': [
    s('LCE', 'La Ceiba', -86.79, 15.78, 0.24, 'Atlántida'),
    s('CHO', 'Choluteca', -87.19, 13.3, 0.2, 'Fonseca'),
  ],
  '558': [
    s('BEF', 'Bluefields', -83.76, 12.01, 0.24, 'Moskito Sahili'),
    s('MTP', 'Matagalpa', -85.92, 12.93, 0.22, 'Matagalpa'),
  ],
  '188': [
    s('LIR', 'Liberia', -85.44, 10.63, 0.24, 'Guanacaste'),
  ],
  '591': [
    s('DAV', 'David', -82.43, 8.43, 0.26, 'Chiriquí'),
  ],
  '192': [
    s('SCU', 'Santiago de Cuba', -75.82, 20.02, 0.22, 'Oriente'),
    s('SNU', 'Santa Clara', -79.96, 22.41, 0.18, 'Las Villas'),
    s('PRR', 'Pinar del Río', -83.7, 22.42, 0.15, 'Vuelta Abajo'),
  ],
  '388': [
    cap('KIN', 'Kingston', -76.79, 18.0, 0.58, 'Jamaika'),
    s('MBJ', 'Montego Bay', -77.92, 18.47, 0.42, 'St. James'),
  ],
  '332': [
    s('CYA', 'Les Cayes', -73.75, 18.2, 0.24, 'Güney Haiti'),
  ],
  '214': [
    s('LRM', 'La Romana', -68.97, 18.43, 0.24, 'Doğu Hispanyola'),
  ],
  '630': [
    cap('SJU', 'San Juan', -66.11, 18.47, 0.6, 'Borikén', 'San Juan'),
    s('PSE', 'Ponce', -66.61, 18.01, 0.4, 'Ponce'),
  ],
  '044': [
    cap('NAS', 'Nassau', -77.35, 25.06, 0.62, 'Bahamalar', 'Nassau'),
    s('FPO', 'Freeport', -78.7, 26.53, 0.38, 'Büyük Bahama'),
  ],
  '780': [
    cap('POS', 'Port of Spain', -61.52, 10.66, 0.62, 'Trinidad'),
    s('SFO', 'San Fernando', -61.46, 10.28, 0.38, 'Güney Trinidad'),
  ],
  '076': [
    s('BEL', 'Belém', -48.5, -1.46, 0.036, 'Grão-Pará'),
    s('SLZ', 'São Luís', -44.3, -2.53, 0.03, 'Maranhão'),
    s('NAT', 'Natal', -35.21, -5.79, 0.032, 'Rio Grande do Norte'),
    s('CGB', 'Cuiabá', -56.1, -15.6, 0.03, 'Mato Grosso'),
    s('FLN', 'Florianópolis', -48.55, -27.6, 0.034, 'Santa Catarina'),
    s('VIX', 'Vitória', -40.34, -20.32, 0.032, 'Espírito Santo'),
    s('RBR', 'Rio Branco', -67.81, -9.97, 0.022, 'Acre'),
  ],
  '032': [
    s('ROS', 'Rosario', -60.64, -32.95, 0.1, 'Santa Fe'),
    s('MDZ', 'Mendoza', -68.84, -32.89, 0.09, 'Cuyo'),
    s('TUC', 'Tucumán', -65.22, -26.82, 0.08, 'Tucumán'),
    s('SLA', 'Salta', -65.41, -24.79, 0.07, 'Salta'),
    s('BHI', 'Bahía Blanca', -62.27, -38.72, 0.08, 'Güney Pampa'),
    s('CRD', 'Comodoro Rivadavia', -67.5, -45.87, 0.06, 'Patagonya Petrolü'),
    s('RES', 'Resistencia', -58.99, -27.45, 0.06, 'Chaco'),
  ],
  '152': [
    s('IQQ', 'Iquique', -70.14, -20.21, 0.12, 'Tarapacá'),
    s('CCP', 'Concepción', -73.05, -36.82, 0.14, 'Biobío'),
    s('PMC', 'Puerto Montt', -72.94, -41.47, 0.11, 'Araukanya'),
    s('PNT', 'Punta Arenas', -70.92, -53.16, 0.09, 'Macellan Boğazı'),
  ],
  '604': [
    s('AQP', 'Arequipa', -71.54, -16.4, 0.12, 'Arequipa'),
    s('TRU', 'Trujillo', -79.03, -8.11, 0.12, 'Chan Chan'),
    s('PIU', 'Piura', -80.63, -5.2, 0.1, 'Piura'),
    s('PCL', 'Pucallpa', -74.55, -8.38, 0.08, 'Ucayali'),
  ],
  '170': [
    s('CLO', 'Cali', -76.53, 3.45, 0.12, 'Cauca'),
    s('BAQ', 'Barranquilla', -74.8, 10.96, 0.11, 'Magdalena'),
    s('BGA', 'Bucaramanga', -73.12, 7.12, 0.1, 'Santander'),
    s('LET', 'Leticia', -69.94, -4.22, 0.06, 'Amazonas'),
  ],
  '862': [
    s('BLA', 'Barcelona', -64.69, 10.13, 0.12, 'Cumaná'),
    s('BRM', 'Barquisimeto', -69.36, 10.07, 0.12, 'Lara'),
    s('MRD', 'Mérida', -71.15, 8.6, 0.1, 'Andlar'),
    s('SFD', 'San Fernando de Apure', -67.47, 7.89, 0.09, 'Llanos'),
  ],
  '068': [
    s('CBB', 'Cochabamba', -66.16, -17.39, 0.16, 'Cochabamba'),
    s('POI', 'Potosí', -65.75, -19.58, 0.14, 'Potosí Gümüşü'),
    s('TJA', 'Tarija', -64.73, -21.54, 0.12, 'Tarija'),
    s('TDD', 'Trinidad', -64.9, -14.83, 0.1, 'Beni'),
  ],
  '600': [
    s('CDE', 'Ciudad del Este', -54.61, -25.51, 0.2, 'Paraná', 'Puerto Presidente'),
    s('ENC', 'Encarnación', -55.87, -27.33, 0.18, 'Itapúa'),
    s('MCR', 'Mariscal Estigarribia', -60.61, -22.03, 0.14, 'Gran Chaco'),
  ],
  '858': [
    s('SLT', 'Salto', -57.97, -31.38, 0.18, 'Uruguay Nehri'),
    s('MLO', 'Melo', -54.18, -32.37, 0.16, 'Cerro Largo'),
  ],
  '218': [
    s('CUE', 'Cuenca', -79.0, -2.9, 0.18, 'Tomebamba'),
    s('MEC', 'Manta', -80.73, -0.95, 0.16, 'Manabí'),
  ],
  '328': [
    cap('GEO', 'Georgetown', -58.16, 6.8, 0.48, 'Demerara', 'Georgetown'),
    s('LND', 'Linden', -58.3, 6.0, 0.28, 'Essequibo'),
    s('LTM', 'Lethem', -59.8, 3.38, 0.24, 'Rupununi'),
  ],
  '740': [
    cap('PBM', 'Paramaribo', -55.17, 5.85, 0.52, 'Surinam', 'Paramaribo'),
    s('NIC', 'Nieuw Nickerie', -56.97, 5.93, 0.26, 'Nickerie'),
    s('ALB', 'Albina', -54.05, 5.5, 0.22, 'Maroni'),
  ],

  // ── Okyanusya & Pasifik Cephesi (WW2 Mercan Denizi & Guadalcanal!) ───────
  '036': [
    s('DRW', 'Darwin', 130.84, -12.46, 0.04, 'Kuzey Toprakları'),
    s('TSV', 'Townsville', 146.82, -19.26, 0.045, 'Kuzey Queensland'),
    s('ASP', 'Alice Springs', 133.88, -23.7, 0.03, 'Orta Çöl'),
    s('HBA', 'Hobart', 147.33, -42.88, 0.04, 'Tazmanya'),
  ],
  '554': [
    s('CHC', 'Christchurch', 172.64, -43.53, 0.2, 'Canterbury'),
    s('DUD', 'Dunedin', 170.5, -45.87, 0.16, 'Otago'),
  ],
  '598': [
    s('RAB', 'Rabaul', 152.18, -4.2, 0.18, 'Yeni Britanya', 'Rabaul'),
    s('MDG', 'Madang', 145.8, -5.22, 0.16, 'Kayzer Wilhelm Toprağı', 'Madang'),
    s('GUR', 'Alotau', 150.46, -10.32, 0.15, 'Milne Körfezi'),
  ],
  '090': [
    cap('HIR', 'Guadalcanal', 159.95, -9.43, 0.46, 'Solomon', 'Tulagi & Guadalcanal'),
    s('MUA', 'Munda', 157.27, -8.33, 0.3, 'Yeni Georgia'),
    s('AUI', 'Auki', 160.7, -8.77, 0.24, 'Malaita'),
  ],
  '540': [
    cap('NOU', 'Nouméa', 166.46, -22.28, 0.6, 'Yeni Kaledonya', 'Nouméa'),
    s('KOU', 'Koumac', 164.28, -20.56, 0.4, 'Kuzey Kaledonya'),
  ],
  '242': [
    cap('SUV', 'Suva', 178.44, -18.14, 0.58, 'Viti Levu', 'Suva'),
    s('LBS', 'Labasa', 179.37, -16.43, 0.42, 'Vanua Levu'),
  ],
};
