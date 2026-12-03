import type { ProvinceSubSeed } from '../core/provinceSeedTypes';

const s = (
  suffixId: string,
  name: string,
  lon: number,
  lat: number,
  gdpShare: number,
  historicName?: string,
  name1934?: string
): ProvinceSubSeed => ({
  suffixId,
  name,
  lon,
  lat,
  gdpShare,
  ...(historicName ? { historicName } : {}),
  ...(name1934 ? { name1934 } : {}),
  isDistrict: true,
  isDenseSubDistrict: true,
});

/**
 * 3,000-band global province expansion — Europe & Mediterranean (~455 seeds).
 * Completes Türkiye's full 81 provinces and deepens every European theater.
 */
export const DENSE_3000_EUROPE_SEEDS: Record<string, ProvinceSubSeed[]> = {
  // Türkiye (+35 → 81 İl Tam!)
  '792': [
    s('KRK', 'Kırklareli', 27.22, 41.73, 0.008, 'Kırkkilise'),
    s('SAK', 'Sakarya', 30.40, 40.76, 0.012, 'Adapazarı'),
    s('YLV', 'Yalova', 29.27, 40.65, 0.006, 'Yalakabad'),
    s('BLC', 'Bilecik', 29.98, 40.14, 0.006, 'Bilecik'),
    s('DUZ', 'Düzce', 31.16, 40.84, 0.006, 'Konuralp'),
    s('BRT', 'Bartın', 32.34, 41.63, 0.005, 'Bartın'),
    s('KRB', 'Karabük', 32.62, 41.20, 0.007, 'Safranbolu'),
    s('USK', 'Uşak', 29.40, 38.68, 0.007, 'Uşak'),
    s('BRD', 'Burdur', 30.29, 37.72, 0.006, 'Hamideli'),
    s('KRK2', 'Kırıkkale', 33.51, 39.84, 0.007, 'Kalecik'),
    s('KRS', 'Kırşehir', 34.16, 39.14, 0.006, 'Kırşehir'),
    s('NEV', 'Nevşehir', 34.71, 38.62, 0.006, 'Muşkara'),
    s('AKS', 'Aksaray', 34.03, 38.37, 0.007, 'Aksaray'),
    s('NGD', 'Niğde', 34.68, 37.97, 0.006, 'Niğde'),
    s('KRM', 'Karaman', 33.22, 37.18, 0.007, 'Larende'),
    s('YOZ', 'Yozgat', 34.81, 39.82, 0.007, 'Bozok'),
    s('TOK', 'Tokat', 36.55, 40.31, 0.008, 'Tokat'),
    s('GIR', 'Giresun', 38.39, 40.91, 0.007, 'Kerasus'),
    s('GMS', 'Gümüşhane', 39.48, 40.46, 0.005, 'Torul'),
    s('BYB', 'Bayburt', 40.23, 40.26, 0.004, 'Bayburt'),
    s('RIZ', 'Rize', 40.52, 41.02, 0.007, 'Rize'),
    s('ART', 'Artvin', 41.82, 41.18, 0.005, 'Livana'),
    s('ARD', 'Ardahan', 42.70, 41.11, 0.004, 'Ardahan'),
    s('IGD', 'Iğdır', 44.04, 39.92, 0.005, 'Sürmeli'),
    s('TNC', 'Tunceli', 39.55, 39.11, 0.004, 'Dersim'),
    s('BNG', 'Bingöl', 40.50, 38.88, 0.005, 'Çapakçur'),
    s('MUS', 'Muş', 41.49, 38.73, 0.005, 'Muş'),
    s('HKR', 'Hakkâri', 43.74, 37.57, 0.005, 'Çölemerik'),
    s('ADY', 'Adıyaman', 38.28, 37.76, 0.007, 'Hısn-ı Mansur'),
    s('KMR', 'Kahramanmaraş', 36.93, 37.58, 0.010, 'Maraş', 'Maraş'),
    s('OSM', 'Osmaniye', 36.25, 37.07, 0.007, 'Cebelibereket'),
    s('KLS', 'Kilis', 37.11, 36.72, 0.005, 'Kilis'),
    s('BTM', 'Batman', 41.13, 37.88, 0.008, 'Hasankeyf'),
    s('SRT', 'Siirt', 41.94, 37.93, 0.006, 'Siirt'),
    s('SRN', 'Şırnak', 42.46, 37.52, 0.006, 'Cizre'),
  ],

  // Almanya (+26 → 51)
  '276': [
    s('WUR', 'Würzburg', 9.95, 49.79, 0.012, 'Würzburg'),
    s('ULM', 'Ulm', 9.99, 48.40, 0.012, 'Ulm'),
    s('PAS', 'Passau', 13.43, 48.57, 0.009, 'Passau'),
    s('ING', 'Ingolstadt', 11.42, 48.76, 0.013, 'Ingolstadt'),
    s('BAM', 'Bamberg', 10.90, 49.90, 0.010, 'Bamberg'),
    s('KAR', 'Karlsruhe', 8.40, 49.01, 0.015, 'Durlach'),
    s('KON', 'Konstanz', 9.17, 47.66, 0.010, 'Konstanz'),
    s('KOB', 'Koblenz', 7.59, 50.36, 0.012, 'Koblenz'),
    s('AAC', 'Aachen', 6.08, 50.78, 0.013, 'Aachen'),
    s('MUN', 'Münster', 7.63, 51.96, 0.014, 'Münster'),
    s('BIE', 'Bielefeld', 8.53, 52.03, 0.013, 'Ravensberg'),
    s('PAD', 'Paderborn', 8.75, 51.72, 0.010, 'Paderborn'),
    s('OLD', 'Oldenburg', 8.21, 53.14, 0.012, 'Oldenburg'),
    s('OSN', 'Osnabrück', 8.05, 52.28, 0.012, 'Osnabrück'),
    s('BRA', 'Braunschweig', 10.53, 52.26, 0.014, 'Braunschweig'),
    s('GOT', 'Göttingen', 9.93, 51.54, 0.011, 'Göttingen'),
    s('FUL', 'Fulda', 9.68, 50.55, 0.010, 'Fulda'),
    s('FLN', 'Flensburg', 9.45, 54.78, 0.009, 'Flensburg'),
    s('ROS', 'Rostock', 12.14, 54.09, 0.013, 'Rostock'),
    s('SCH', 'Schwerin', 11.40, 53.63, 0.010, 'Schwerin'),
    s('STR2', 'Stralsund', 13.09, 54.31, 0.009, 'Stralsund'),
    s('COT', 'Cottbus', 14.33, 51.76, 0.010, 'Cottbus'),
    s('FOD', 'Frankfurt (Oder)', 14.55, 52.35, 0.010, 'Frankfurt an der Oder'),
    s('HAL', 'Halle', 11.97, 51.48, 0.013, 'Halle'),
    s('CHE', 'Chemnitz', 12.92, 50.83, 0.013, 'Chemnitz'),
    s('JNA', 'Jena', 11.59, 50.93, 0.011, 'Jena'),
  ],

  // Fransa (+26 → 52)
  '250': [
    s('AMI', 'Amiens', 2.30, 49.89, 0.012, 'Amiens'),
    s('CHR', 'Chartres', 1.49, 48.45, 0.011, 'Chartres'),
    s('TRO', 'Troyes', 4.07, 48.30, 0.011, 'Troyes'),
    s('CHA', 'Châlons', 4.36, 48.96, 0.010, 'Châlons-sur-Marne'),
    s('NCY', 'Nancy', 6.18, 48.69, 0.014, 'Nancy'),
    s('COL', 'Colmar', 7.36, 48.08, 0.011, 'Colmar'),
    s('MUL', 'Mulhouse', 7.34, 47.75, 0.012, 'Mülhausen'),
    s('AUX', 'Auxerre', 3.57, 47.80, 0.010, 'Auxerre'),
    s('BOU', 'Bourges', 2.40, 47.08, 0.010, 'Bourges'),
    s('TOU', 'Tours', 0.68, 47.39, 0.014, 'Tours'),
    s('ANG', 'Angers', -0.55, 47.47, 0.014, 'Angers'),
    s('MAN', 'Le Mans', 0.20, 48.01, 0.012, 'Le Mans'),
    s('CHE2', 'Cherbourg', -1.62, 49.64, 0.010, 'Cherbourg'),
    s('QUI', 'Quimper', -4.10, 48.00, 0.010, 'Quimper'),
    s('VAN', 'Vannes', -2.76, 47.66, 0.011, 'Vannes'),
    s('LAR', 'La Rochelle', -1.15, 46.16, 0.012, 'La Rochelle'),
    s('PAU', 'Pau', -0.37, 43.30, 0.012, 'Pau'),
    s('BAY', 'Bayonne', -1.47, 43.49, 0.011, 'Bayonne'),
    s('CAH', 'Cahors', 1.44, 44.45, 0.009, 'Cahors'),
    s('ROD', 'Rodez', 2.57, 44.35, 0.009, 'Rodez'),
    s('STE', 'Saint-Étienne', 4.39, 45.44, 0.014, 'Saint-Étienne'),
    s('GRE', 'Grenoble', 5.72, 45.19, 0.016, 'Grenoble'),
    s('ANN', 'Annecy', 6.13, 45.90, 0.012, 'Annecy'),
    s('VAL', 'Valence', 4.89, 44.93, 0.011, 'Valence'),
    s('NIC', 'Nice', 7.26, 43.71, 0.018, 'Nizza'),
    s('NIM', 'Nîmes', 4.36, 43.84, 0.013, 'Nîmes'),
  ],

  // İtalya (+24 → 48)
  '380': [
    s('AOS', 'Aosta', 7.32, 45.74, 0.008, 'Aosta'),
    s('CUN', 'Cuneo', 7.55, 44.39, 0.010, 'Cuneo'),
    s('ALE', 'Alessandria', 8.61, 44.91, 0.011, 'Alessandria'),
    s('BGX', 'Bergamo', 9.67, 45.70, 0.015, 'Bergamo'),
    s('BRS', 'Brescia', 10.21, 45.54, 0.015, 'Brescia'),
    s('MNT', 'Mantova', 10.79, 45.16, 0.011, 'Mantova'),
    s('UDN', 'Udine', 13.23, 46.07, 0.012, 'Udine'),
    s('BLZ', 'Bolzano', 11.35, 46.50, 0.011, 'Bozen'),
    s('PRG', 'Parma', 10.33, 44.80, 0.014, 'Parma'),
    s('MOD', 'Modena', 10.92, 44.65, 0.014, 'Modena'),
    s('FER', 'Ferrara', 11.62, 44.84, 0.012, 'Ferrara'),
    s('RAV', 'Ravenna', 12.20, 44.42, 0.012, 'Ravenna'),
    s('RIM', 'Rimini', 12.57, 44.06, 0.011, 'Rimini'),
    s('LUCC', 'Lucca', 10.50, 43.84, 0.011, 'Lucca'),
    s('ARE', 'Arezzo', 11.88, 43.46, 0.010, 'Arezzo'),
    s('URB', 'Urbino', 12.64, 43.73, 0.009, 'Urbino'),
    s('LAQ', 'L’Aquila', 13.40, 42.35, 0.010, 'Aquila'),
    s('PES', 'Pescara', 14.21, 42.46, 0.011, 'Pescara'),
    s('CBX', 'Campobasso', 14.66, 41.56, 0.008, 'Campobasso'),
    s('FOG', 'Foggia', 15.55, 41.46, 0.011, 'Foggia'),
    s('LEC', 'Lecce', 18.17, 40.35, 0.011, 'Lecce'),
    s('PTZ', 'Potenza', 15.80, 40.64, 0.009, 'Potenza'),
    s('COS', 'Cosenza', 16.25, 39.30, 0.010, 'Cosenza'),
    s('SYR', 'Siracusa', 15.29, 37.07, 0.011, 'Siracusa'),
  ],

  // İspanya (+24 → 45)
  '724': [
    s('VGO', 'Vigo', -8.72, 42.24, 0.013, 'Vigo'),
    s('OUR', 'Ourense', -7.86, 42.34, 0.009, 'Ourense'),
    s('LEO', 'León', -5.57, 42.60, 0.012, 'León'),
    s('BUR', 'Burgos', -3.70, 42.34, 0.012, 'Burgos'),
    s('LOG', 'Logroño', -2.44, 42.47, 0.010, 'Logroño'),
    s('SSE', 'San Sebastián', -1.98, 43.32, 0.014, 'Donostia'),
    s('VIT', 'Vitoria', -2.67, 42.85, 0.013, 'Gasteiz'),
    s('HUE', 'Huesca', -0.41, 42.14, 0.009, 'Huesca'),
    s('LLE', 'Lleida', 0.62, 41.62, 0.011, 'Lérida'),
    s('GIR', 'Girona', 2.82, 41.98, 0.013, 'Gerona'),
    s('TAR', 'Tarragona', 1.24, 41.12, 0.013, 'Tarragona'),
    s('TER', 'Teruel', -1.11, 40.35, 0.008, 'Teruel'),
    s('SGO', 'Segovia', -4.12, 40.95, 0.010, 'Segovia'),
    s('AVI', 'Ávila', -4.70, 40.66, 0.009, 'Ávila'),
    s('CAC', 'Cáceres', -6.37, 39.48, 0.010, 'Cáceres'),
    s('CUE', 'Cuenca', -2.13, 40.07, 0.009, 'Cuenca'),
    s('ALB', 'Albacete', -1.86, 38.99, 0.011, 'Albacete'),
    s('CRU', 'Ciudad Real', -3.93, 38.98, 0.010, 'Ciudad Real'),
    s('JAE', 'Jaén', -3.79, 37.78, 0.011, 'Jaén'),
    s('ALM', 'Almería', -2.46, 36.84, 0.012, 'Almería'),
    s('CAD', 'Cádiz', -6.29, 36.53, 0.014, 'Cádiz'),
    s('HUV', 'Huelva', -6.94, 37.26, 0.011, 'Huelva'),
    s('CAS', 'Castellón', -0.05, 39.99, 0.012, 'Castellón'),
    s('LUG', 'Lugo', -7.56, 43.01, 0.010, 'Lucus Augusti'),
  ],

  // Birleşik Krallık (+18 → 37)
  '826': [
    s('EXE', 'Exeter', -3.53, 50.72, 0.014, 'Exeter'),
    s('SOU', 'Southampton', -1.40, 50.91, 0.016, 'Southampton'),
    s('BGH', 'Brighton', -0.14, 50.82, 0.015, 'Brighton'),
    s('OXF', 'Oxford', -1.26, 51.75, 0.016, 'Oxford'),
    s('CBG', 'Cambridge', 0.12, 52.21, 0.016, 'Cambridge'),
    s('NOT', 'Nottingham', -1.15, 52.95, 0.016, 'Sherwood'),
    s('LEI', 'Leicester', -1.13, 52.64, 0.015, 'Leicester'),
    s('SHW', 'Shrewsbury', -2.75, 52.71, 0.011, 'Shrewsbury'),
    s('SWA', 'Swansea', -3.94, 51.62, 0.013, 'Swansea'),
    s('ABN', 'Aberystwyth', -4.08, 52.42, 0.009, 'Aberystwyth'),
    s('YOR', 'York', -1.08, 53.96, 0.015, 'York'),
    s('HUL', 'Hull', -0.33, 53.74, 0.013, 'Kingston upon Hull'),
    s('CRL', 'Carlisle', -2.94, 54.89, 0.011, 'Carlisle'),
    s('DUM', 'Dumfries', -3.61, 55.07, 0.010, 'Dumfries'),
    s('DND', 'Dundee', -2.97, 56.46, 0.013, 'Dundee'),
    s('PER', 'Perth', -3.43, 56.40, 0.011, 'Perth'),
    s('FWL', 'Fort William', -5.11, 56.82, 0.009, 'Lochaber'),
    s('LDY', 'Derry', -7.31, 55.00, 0.011, 'Londonderry'),
  ],

  // Polonya (+22 → 42)
  '616': [
    s('KOS', 'Koszalin', 16.17, 54.19, 0.014, 'Köslin', 'Köslin'),
    s('SLP', 'Słupsk', 17.03, 54.46, 0.013, 'Stolp', 'Stolp'),
    s('ELB', 'Elbląg', 19.40, 54.15, 0.014, 'Elbing', 'Elbing'),
    s('LOM', 'Łomża', 22.07, 53.18, 0.012, 'Łomża'),
    s('SED', 'Siedlce', 22.28, 52.17, 0.012, 'Siedlce'),
    s('CHP', 'Chełm', 23.47, 51.14, 0.012, 'Chełm'),
    s('ZAM', 'Zamość', 23.25, 50.72, 0.012, 'Zamość'),
    s('PRZ', 'Przemyśl', 22.77, 49.78, 0.013, 'Sanok'),
    s('TAR2', 'Tarnów', 20.99, 50.01, 0.014, 'Tarnów'),
    s('NSZ', 'Nowy Sącz', 20.70, 49.62, 0.012, 'Nowy Sącz'),
    s('OPO', 'Opole', 17.93, 50.67, 0.016, 'Oppeln', 'Oppeln'),
    s('WLB', 'Wałbrzych', 16.28, 50.77, 0.014, 'Waldenburg', 'Waldenburg'),
    s('LEG', 'Legnica', 16.16, 51.21, 0.015, 'Liegnitz', 'Liegnitz'),
    s('ZGO', 'Zielona Góra', 15.51, 51.94, 0.015, 'Grünberg', 'Grünberg'),
    s('GOR', 'Gorzów', 15.23, 52.73, 0.014, 'Landsberg', 'Landsberg'),
    s('PIL', 'Piła', 16.74, 53.15, 0.012, 'Schneidemühl', 'Schneidemühl'),
    s('WLO', 'Włocławek', 19.07, 52.65, 0.013, 'Włocławek'),
    s('KON2', 'Konin', 18.25, 52.22, 0.013, 'Konin'),
    s('LSZ', 'Leszno', 16.57, 51.84, 0.012, 'Lissa'),
    s('PTK', 'Piotrków', 19.70, 51.41, 0.013, 'Piotrków'),
    s('OST', 'Ostrołęka', 21.58, 53.08, 0.011, 'Ostrołęka'),
    s('EKT', 'Ełk', 22.36, 53.83, 0.011, 'Lyck', 'Lyck'),
  ],

  // Ukrayna (+24 → 44)
  '804': [
    s('LUT', 'Lutsk', 25.33, 50.75, 0.015, 'Lutsk'),
    s('KHM', 'Hmelnitski', 26.99, 49.42, 0.016, 'Proskuriv'),
    s('TRN', 'Ternopil', 25.59, 49.55, 0.015, 'Tarnopol'),
    s('CHV', 'Çernivtsi', 25.93, 48.29, 0.015, 'Cernăuți'),
    s('KRO', 'Kropivnitski', 32.26, 48.51, 0.016, 'Yelisavetgrad'),
    s('CKS', 'Çerkası', 32.06, 49.44, 0.016, 'Çerkası'),
    s('KRM2', 'Kremenchuk', 33.42, 49.07, 0.016, 'Kremenchuk'),
    s('KRV', 'Kryvyi Rih', 33.39, 47.91, 0.020, 'Kryvyi Rih'),
    s('MLT2', 'Melitopol', 35.37, 46.85, 0.015, 'Melitopol'),
    s('BRD2', 'Berdyansk', 36.79, 46.76, 0.014, 'Berdyansk'),
    s('KRM3', 'Kramatorsk', 37.58, 48.74, 0.017, 'Kramatorsk'),
    s('IZM2', 'İzmail', 28.84, 45.35, 0.014, 'İsmail'),
    s('BLT2', 'Balta', 29.62, 47.94, 0.012, 'Balta'),
    s('UMN', 'Uman', 30.22, 48.75, 0.013, 'Uman'),
    s('BLC2', 'Bila Tserkva', 30.12, 49.80, 0.015, 'Bila Tserkva'),
    s('KON3', 'Konotop', 33.20, 51.24, 0.012, 'Konotop'),
    s('NIZ', 'Nizhyn', 31.89, 51.05, 0.012, 'Nizhyn'),
    s('KRS2', 'Korosten', 28.64, 50.95, 0.012, 'Korosten'),
    s('KMN', 'Kamianets-Podilskyi', 26.58, 48.68, 0.014, 'Kamaniçe'),
    s('MUK', 'Mukachevo', 22.72, 48.44, 0.012, 'Munkács'),
    s('IZY', 'İzyum', 37.26, 49.21, 0.013, 'İzyum'),
    s('SVR', 'Sievierodonetsk', 38.49, 48.95, 0.015, 'Sievierodonetsk'),
    s('SIM', 'Simferopol', 34.10, 44.95, 0.018, 'Akmescit'),
    s('KRC', 'Kerç', 36.47, 45.36, 0.014, 'Kerç'),
  ],

  // Romanya (+16 → 32)
  '642': [
    s('SAT', 'Satu Mare', 22.88, 47.79, 0.018, 'Szatmár'),
    s('BIS', 'Bistrița', 24.50, 47.13, 0.016, 'Beszterce'),
    s('TAR3', 'Târgu Mureș', 24.56, 46.54, 0.022, 'Marosvásárhely'),
    s('ALB2', 'Alba Iulia', 23.57, 46.07, 0.018, 'Gyulafehérvár'),
    s('DEV', 'Deva', 22.90, 45.88, 0.018, 'Déva'),
    s('RES', 'Reșița', 21.89, 45.30, 0.016, 'Resicabánya'),
    s('DRB', 'Drobeta', 22.66, 44.63, 0.017, 'Turnu Severin'),
    s('PIT', 'Pitești', 24.87, 44.86, 0.024, 'Pitești'),
    s('RMV', 'Râmnicu Vâlcea', 24.37, 45.10, 0.017, 'Râmnic'),
    s('BUZ', 'Buzău', 26.82, 45.15, 0.018, 'Buzău'),
    s('FOC', 'Focșani', 27.18, 45.70, 0.017, 'Focșani'),
    s('BOT', 'Botoșani', 26.67, 47.75, 0.016, 'Botoșani'),
    s('PIA', 'Piatra Neamț', 26.37, 46.93, 0.016, 'Neamț'),
    s('BRU2', 'Brăila', 27.96, 45.27, 0.019, 'İbrail'),
    s('TUL', 'Tulcea', 28.80, 45.18, 0.017, 'Tulça'),
    s('GIR2', 'Giurgiu', 25.97, 43.90, 0.017, 'Yergöğü'),
  ],

  // Yunanistan (+15 → 26+)
  '300': [
    s('FLR', 'Florina', 21.41, 40.78, 0.022, 'Florina'),
    s('KOZ', 'Kozani', 21.79, 40.30, 0.025, 'Kozana'),
    s('SER', 'Serez', 23.55, 41.09, 0.026, 'Serez'),
    s('DRM', 'Drama', 24.15, 41.15, 0.022, 'Drama'),
    s('KOM', 'Gümülcine', 25.40, 41.12, 0.024, 'İskeçe'),
    s('TRK', 'Tırhala', 21.77, 39.56, 0.023, 'Tırhala'),
    s('LAM', 'Lamia', 22.43, 38.90, 0.025, 'İzdin'),
    s('AGR', 'Agrinion', 21.41, 38.62, 0.024, 'Vrachori'),
    s('CHL', 'Halkis', 23.60, 38.46, 0.027, 'Eğriboz'),
    s('TRP', 'Tripoliçe', 22.37, 37.51, 0.024, 'Tripoliçe'),
    s('SPR', 'Sparta', 22.43, 37.07, 0.022, 'Mistra'),
    s('PYR', 'Pirgos', 21.44, 37.67, 0.022, 'Pirgos'),
    s('CNI', 'Hanya', 24.02, 35.51, 0.026, 'Hanya'),
    s('RET', 'Resmo', 24.47, 35.37, 0.022, 'Resmo'),
    s('SYR2', 'Naxos', 25.38, 37.10, 0.020, 'Nakşa'),
  ],

  // İsveç (+16 → 25)
  '752': [
    s('KLS2', 'Karlskrona', 15.59, 56.16, 0.025, 'Karlskrona'),
    s('KAL', 'Kalmar', 16.36, 56.66, 0.025, 'Kalmar'),
    s('HAL2', 'Halmstad', 12.86, 56.67, 0.025, 'Halmstad'),
    s('JNK', 'Jönköping', 14.16, 57.78, 0.032, 'Jönköping'),
    s('BOR', 'Borås', 12.94, 57.72, 0.028, 'Borås'),
    s('ORB', 'Örebro', 15.21, 59.27, 0.032, 'Örebro'),
    s('VST', 'Västerås', 16.54, 59.61, 0.033, 'Västerås'),
    s('GAV', 'Gävle', 17.14, 60.67, 0.028, 'Gävle'),
    s('FAL', 'Falun', 15.63, 60.61, 0.026, 'Falun'),
    s('OSD', 'Östersund', 14.64, 63.18, 0.025, 'Östersund'),
    s('UME', 'Umeå', 20.26, 63.83, 0.032, 'Umeå'),
    s('SKE', 'Skellefteå', 20.95, 64.75, 0.025, 'Skellefteå'),
    s('GAL', 'Gällivare', 20.66, 67.13, 0.022, 'Gällivare'),
    s('HRN', 'Härnösand', 17.94, 62.63, 0.022, 'Härnösand'),
    s('VIS', 'Visby', 18.29, 57.64, 0.022, 'Visby'),
    s('HUD', 'Hudiksvall', 17.10, 61.73, 0.022, 'Hudiksvall'),
  ],

  // Norveç (+15 → 23)
  '578': [
    s('FRE', 'Fredrikstad', 10.93, 59.22, 0.032, 'Fredrikstad'),
    s('SKN', 'Skien', 9.61, 59.21, 0.028, 'Skien'),
    s('DRM2', 'Drammen', 10.20, 59.74, 0.034, 'Drammen'),
    s('LIL2', 'Lillehammer', 10.47, 61.12, 0.025, 'Lillehammer'),
    s('HAM', 'Hamar', 11.07, 60.79, 0.026, 'Hamar'),
    s('ARE2', 'Arendal', 8.77, 58.46, 0.025, 'Arendal'),
    s('HAU', 'Haugesund', 5.27, 59.41, 0.028, 'Haugesund'),
    s('ALS', 'Ålesund', 6.15, 62.47, 0.028, 'Ålesund'),
    s('MOL', 'Molde', 7.16, 62.74, 0.024, 'Molde'),
    s('STJ', 'Steinkjer', 11.50, 64.01, 0.022, 'Steinkjer'),
    s('MOI', 'Mo i Rana', 14.14, 66.31, 0.022, 'Mo i Rana'),
    s('HRD', 'Harstad', 16.54, 68.80, 0.022, 'Harstad'),
    s('ALT', 'Alta', 23.27, 69.97, 0.022, 'Alta'),
    s('KIR', 'Kirkenes', 30.05, 69.73, 0.022, 'Kirkenes'),
    s('ROR', 'Røros', 11.38, 62.57, 0.020, 'Røros'),
  ],

  // Finlandiya (+14 → 22)
  '246': [
    s('POR', 'Pori', 21.79, 61.48, 0.028, 'Björneborg'),
    s('HML', 'Hämeenlinna', 24.46, 61.00, 0.028, 'Tavastehus'),
    s('LAH', 'Lahti', 25.66, 60.98, 0.032, 'Lahti'),
    s('KOU', 'Kouvola', 26.70, 60.87, 0.026, 'Kouvola'),
    s('MIK', 'Mikkeli', 27.27, 61.69, 0.025, 'Sankt Michel'),
    s('JVS', 'Jyväskylä', 25.75, 62.24, 0.032, 'Jyväskylä'),
    s('SEI', 'Seinäjoki', 22.84, 62.79, 0.027, 'Seinäjoki'),
    s('KOK', 'Kokkola', 23.13, 63.84, 0.025, 'Karleby'),
    s('JOE', 'Joensuu', 29.76, 62.60, 0.028, 'Joensuu'),
    s('KAJ', 'Kajaani', 27.73, 64.23, 0.023, 'Kajana'),
    s('KEM', 'Kemi', 24.56, 65.74, 0.024, 'Kemi'),
    s('SOD', 'Sodankylä', 26.59, 67.42, 0.020, 'Sodankylä'),
    s('INA', 'Inari', 27.03, 68.91, 0.018, 'Inari'),
    s('SAV', 'Savonlinna', 28.88, 61.87, 0.023, 'Nyslott'),
  ],

  // Bulgaristan (+12 → 20)
  '100': [
    s('SHU', 'Şumnu', 26.92, 43.27, 0.032, 'Şumnu'),
    s('DOB', 'Dobriç', 27.83, 43.57, 0.028, 'Hacıoğlu Pazarcık'),
    s('SIL', 'Silistre', 27.26, 44.12, 0.025, 'Drastar'),
    s('RAZ', 'Razgrad', 26.52, 43.53, 0.024, 'Hezargrad'),
    s('VEL', 'Veliko Tırnovo', 25.62, 43.08, 0.034, 'Tırnova'),
    s('GAB', 'Gabrovo', 25.32, 42.87, 0.026, 'Gabrovo'),
    s('VRA', 'Vratsa', 23.55, 43.21, 0.025, 'İvraca'),
    s('BLG', 'Blagoevgrad', 23.10, 42.02, 0.028, 'Yukarı Cuma'),
    s('PAZ', 'Pazarcık', 24.33, 42.19, 0.028, 'Tatarpazarcık'),
    s('HSK', 'Hasköy', 25.55, 41.93, 0.027, 'Hasköy'),
    s('KRD', 'Kırcaali', 25.37, 41.65, 0.024, 'Kırcaali'),
    s('SLV', 'Sliven', 26.32, 42.68, 0.028, 'İslimiye'),
  ],

  // Belarus (+12 → 20)
  '112': [
    s('POL', 'Polotsk', 28.78, 55.49, 0.028, 'Polotsk'),
    s('ORS', 'Orsha', 30.42, 54.51, 0.028, 'Orsha'),
    s('BRS2', 'Borisov', 28.50, 54.23, 0.032, 'Borisov'),
    s('MOL2', 'Molodechno', 26.85, 54.31, 0.026, 'Molodechno'),
    s('LID', 'Lida', 25.30, 53.89, 0.026, 'Lida'),
    s('SLN', 'Slonim', 25.32, 53.09, 0.024, 'Slonim'),
    s('BAR', 'Baranavichy', 26.01, 53.13, 0.030, 'Baranavichy'),
    s('SLU', 'Slutsk', 27.56, 53.03, 0.026, 'Slutsk'),
    s('MOZ', 'Mozyr', 29.25, 52.05, 0.027, 'Mozyr'),
    s('ZHL', 'Zhlobin', 30.04, 52.89, 0.026, 'Zhlobin'),
    s('KOB2', 'Kobrin', 24.36, 52.21, 0.024, 'Kobrin'),
    s('REC', 'Rechytsa', 30.39, 52.36, 0.024, 'Rechytsa'),
  ],

  // Macaristan (+10 → 20)
  '348': [
    s('TAT', 'Tatabánya', 18.40, 47.57, 0.030, 'Tatabánya'),
    s('VES', 'Veszprém', 17.91, 47.09, 0.028, 'Veszprém'),
    s('ZAL', 'Zalaegerszeg', 16.84, 46.84, 0.026, 'Zalaegerszeg'),
    s('KAP', 'Kaposvár', 17.79, 46.36, 0.026, 'Kaposvár'),
    s('SZE2', 'Szekszárd', 18.70, 46.35, 0.024, 'Szekszárd'),
    s('SZL', 'Szolnok', 20.18, 47.17, 0.028, 'Szolnok'),
    s('EGE', 'Eger', 20.38, 47.90, 0.028, 'Eğri'),
    s('SLG', 'Salgótarján', 19.80, 48.10, 0.024, 'Salgótarján'),
    s('BEK', 'Békéscsaba', 21.09, 46.68, 0.026, 'Békéscsaba'),
    s('BAJ', 'Baja', 18.95, 46.18, 0.024, 'Baja'),
  ],

  // Çekya (+11 → 18)
  '203': [
    s('UST', 'Ústí nad Labem', 14.03, 50.66, 0.032, 'Aussig'),
    s('HRK2', 'Hradec Králové', 15.83, 50.21, 0.034, 'Königgrätz'),
    s('PRD', 'Pardubice', 15.78, 50.03, 0.032, 'Pardubice'),
    s('OLO', 'Olomouc', 17.25, 49.59, 0.034, 'Olmütz'),
    s('ZLN', 'Zlín', 17.67, 49.22, 0.030, 'Zlín'),
    s('JIH', 'Jihlava', 15.59, 49.40, 0.026, 'Iglau'),
    s('TAB', 'Tábor', 14.66, 49.41, 0.024, 'Tábor'),
    s('KLA', 'Kladno', 14.10, 50.15, 0.028, 'Kladno'),
    s('ZNO', 'Znojmo', 16.05, 48.86, 0.024, 'Znaim'),
    s('SUM2', 'Šumperk', 16.97, 49.97, 0.022, 'Mährisch Schönberg'),
    s('MST', 'Most', 13.64, 50.50, 0.026, 'Brüx'),
  ],

  // Portekiz (+10 → 16)
  '620': [
    s('VCA', 'Viana do Castelo', -8.83, 41.69, 0.028, 'Viana'),
    s('VRL', 'Vila Real', -7.74, 41.30, 0.026, 'Vila Real'),
    s('BRG', 'Bragança', -6.76, 41.81, 0.024, 'Bragança'),
    s('AVR', 'Aveiro', -8.65, 40.64, 0.036, 'Aveiro'),
    s('VIS2', 'Viseu', -7.91, 40.66, 0.030, 'Viseu'),
    s('GUA', 'Guarda', -7.27, 40.54, 0.026, 'Guarda'),
    s('CBR', 'Castelo Branco', -7.49, 39.82, 0.026, 'Castelo Branco'),
    s('SAN', 'Santarém', -8.69, 39.24, 0.032, 'Santarém'),
    s('SET', 'Setúbal', -8.89, 38.52, 0.038, 'Setúbal'),
    s('BEJ', 'Beja', -7.86, 38.02, 0.028, 'Beja'),
  ],

  // Sırbistan (+10 → 17)
  '688': [
    s('ZRN', 'Zrenjanin', 20.39, 45.38, 0.032, 'Büyük Beçkerek'),
    s('SOM', 'Sombor', 19.11, 45.77, 0.028, 'Zombor'),
    s('VRS', 'Vršac', 21.30, 45.12, 0.025, 'Vršac'),
    s('SAB', 'Šabac', 19.69, 44.75, 0.028, 'Böğürdelen'),
    s('VAL2', 'Valjevo', 19.89, 44.27, 0.026, 'Valjevo'),
    s('SMR', 'Semendire', 20.93, 44.66, 0.030, 'Güvercinlik'),
    s('KRU', 'Alacahisar', 21.33, 43.58, 0.028, 'Alacahisar'),
    s('CAC2', 'Čačak', 20.35, 43.89, 0.027, 'Čačak'),
    s('LES', 'Leskofça', 21.95, 43.00, 0.026, 'Leskofça'),
    s('VRN', 'Vranye', 21.90, 42.55, 0.024, 'Vranye'),
  ],

  // Avusturya (+9 → 15)
  '040': [
    s('STP', 'Sankt Pölten', 15.63, 48.20, 0.038, 'Sankt Pölten'),
    s('WNS', 'Wiener Neustadt', 16.24, 47.81, 0.034, 'Wiener Neustadt'),
    s('EIS', 'Eisenstadt', 16.52, 47.85, 0.028, 'Kismarton'),
    s('WEL', 'Wels', 14.03, 48.16, 0.034, 'Wels'),
    s('LEO2', 'Leoben', 15.09, 47.38, 0.030, 'Leoben'),
    s('VIL', 'Villach', 13.85, 46.61, 0.032, 'Villach'),
    s('LIE', 'Lienz', 12.77, 46.83, 0.025, 'Lienz'),
    s('KUF', 'Kufstein', 12.17, 47.58, 0.028, 'Kufstein'),
    s('BRG2', 'Bregenz', 9.75, 47.50, 0.034, 'Bregenz'),
  ],

  // Hırvatistan (+9 → 16)
  '191': [
    s('PUL', 'Pula', 13.85, 44.87, 0.034, 'Pola', 'Pola'),
    s('KRL', 'Karlovac', 15.55, 45.49, 0.030, 'Karlstadt'),
    s('SIS', 'Sisak', 16.37, 45.48, 0.028, 'Sisak'),
    s('BJE', 'Bjelovar', 16.85, 45.90, 0.026, 'Bjelovar'),
    s('SLB', 'Slavonski Brod', 18.01, 45.16, 0.028, 'Brod'),
    s('VUK', 'Vukovar', 19.00, 45.35, 0.026, 'Vukovar'),
    s('GOS', 'Gospić', 15.37, 44.55, 0.022, 'Gospić'),
    s('SIB', 'Šibenik', 15.89, 43.74, 0.028, 'Šibenik'),
    s('KNM', 'Knin', 16.20, 44.04, 0.022, 'Knin'),
  ],

  // İrlanda (+8 → 14)
  '372': [
    s('WEX', 'Wexford', -6.46, 52.34, 0.032, 'Wexford'),
    s('KLK', 'Kilkenny', -7.25, 52.65, 0.030, 'Kilkenny'),
    s('TRL', 'Tralee', -9.70, 52.27, 0.026, 'Tralee'),
    s('ATH', 'Athlone', -7.94, 53.42, 0.028, 'Athlone'),
    s('DUN', 'Dundalk', -6.40, 54.00, 0.032, 'Dundalk'),
    s('LET', 'Letterkenny', -7.73, 54.95, 0.026, 'Letterkenny'),
    s('WSP', 'Westport', -9.52, 53.80, 0.024, 'Westport'),
    s('ENN', 'Ennis', -8.98, 52.84, 0.026, 'Ennis'),
  ],

  // Hollanda (+8 → 14)
  '528': [
    s('HAG', 'Lahey', 4.30, 52.07, 0.065, 'Den Haag'),
    s('UTR', 'Utrecht', 5.12, 52.09, 0.060, 'Utrecht'),
    s('HRL', 'Haarlem', 4.64, 52.38, 0.042, 'Haarlem'),
    s('TIL', 'Tilburg', 5.09, 51.56, 0.045, 'Tilburg'),
    s('BRD3', 'Breda', 4.78, 51.59, 0.042, 'Breda'),
    s('ZWO', 'Zwolle', 6.09, 52.51, 0.038, 'Zwolle'),
    s('ENS', 'Enschede', 6.89, 52.22, 0.038, 'Enschede'),
    s('LWU', 'Leeuwarden', 5.80, 53.20, 0.034, 'Leeuwarden'),
  ],

  // İsviçre (+8 → 13)
  '756': [
    s('LAU', 'Lozan', 6.63, 46.52, 0.055, 'Lausanne'),
    s('LUC', 'Luzern', 8.31, 47.05, 0.045, 'Luzern'),
    s('STG', 'St. Gallen', 9.38, 47.42, 0.044, 'Sankt Gallen'),
    s('CHU', 'Chur', 9.53, 46.85, 0.032, 'Chur'),
    s('SIO', 'Sion', 7.36, 46.23, 0.032, 'Sitten'),
    s('FRI', 'Fribourg', 7.16, 46.81, 0.034, 'Freiburg'),
    s('NEU', 'Neuchâtel', 6.93, 46.99, 0.034, 'Neuenburg'),
    s('BEL', 'Bellinzona', 9.02, 46.19, 0.030, 'Bellinzona'),
  ],

  // Belçika (+7 → 13)
  '056': [
    s('BRG3', 'Brugge', 3.22, 51.21, 0.045, 'Bruges'),
    s('CHR2', 'Charleroi', 4.44, 50.41, 0.045, 'Charleroi'),
    s('MON', 'Mons', 3.95, 50.45, 0.038, 'Bergen'),
    s('HAS', 'Hasselt', 5.34, 50.93, 0.040, 'Hasselt'),
    s('LEU', 'Leuven', 4.70, 50.88, 0.045, 'Löwen'),
    s('ARL', 'Arlon', 5.82, 49.68, 0.028, 'Arel'),
    s('KOR2', 'Kortrijk', 3.26, 50.83, 0.038, 'Courtrai'),
  ],

  // Danimarka (+7 → 12)
  '208': [
    s('ROS2', 'Roskilde', 12.08, 55.64, 0.042, 'Roskilde'),
    s('NAE', 'Næstved', 11.76, 55.23, 0.032, 'Næstved'),
    s('VEJ', 'Vejle', 9.53, 55.71, 0.038, 'Vejle'),
    s('HER', 'Herning', 8.97, 56.14, 0.034, 'Herning'),
    s('VIB', 'Viborg', 9.40, 56.45, 0.032, 'Viborg'),
    s('RNK', 'Randers', 10.04, 56.46, 0.032, 'Randers'),
    s('HJO', 'Hjørring', 9.99, 57.46, 0.028, 'Hjørring'),
  ],

  // Slovakya (+7 → 12)
  '703': [
    s('TRN2', 'Trnava', 17.59, 48.38, 0.042, 'Nagyszombat'),
    s('TRC', 'Trenčín', 18.04, 48.89, 0.038, 'Trencsén'),
    s('PRE', 'Prešov', 21.23, 49.00, 0.040, 'Eperjes'),
    s('POP', 'Poprad', 20.30, 49.05, 0.034, 'Poprád'),
    s('LUC2', 'Lučenec', 19.67, 48.33, 0.028, 'Losonc'),
    s('MIC', 'Michalovce', 21.92, 48.75, 0.030, 'Nagymihály'),
    s('KOM2', 'Komárno', 18.13, 47.76, 0.030, 'Komárom'),
  ],

  // Bosna-Hersek (+8 → 14)
  '070': [
    s('BRK', 'Brčko', 18.81, 44.87, 0.038, 'Brčko'),
    s('BIJ', 'Bijeljina', 19.21, 44.76, 0.036, 'Belina'),
    s('DOB2', 'Doboj', 18.09, 44.73, 0.034, 'Doboj'),
    s('TRV', 'Travnik', 17.67, 44.23, 0.034, 'Lašva'),
    s('LIV', 'Livno', 17.01, 43.83, 0.028, 'İhlivne'),
    s('TRE', 'Trebinje', 18.34, 42.71, 0.028, 'Trebin'),
    s('FOC2', 'Foča', 18.78, 43.51, 0.026, 'Foça'),
    s('PRJ', 'Prijedor', 16.71, 44.98, 0.032, 'Prijedor'),
  ],

  // Litvanya (+6 → 11)
  '440': [
    s('ALY', 'Alytus', 24.04, 54.40, 0.040, 'Olita'),
    s('MAR', 'Marijampolė', 23.35, 54.56, 0.036, 'Marijampolė'),
    s('TAU', 'Tauragė', 22.29, 55.25, 0.032, 'Tauroggen'),
    s('TEL', 'Telšiai', 22.25, 55.98, 0.032, 'Telšiai'),
    s('UTE', 'Utena', 25.60, 55.50, 0.032, 'Utena'),
    s('MAJ', 'Mažeikiai', 22.34, 56.31, 0.034, 'Mažeikiai'),
  ],

  // Letonya (+5 → 9)
  '428': [
    s('VEN', 'Ventspils', 21.56, 57.39, 0.045, 'Windau'),
    s('VAL3', 'Valmiera', 25.43, 57.54, 0.040, 'Wolmar'),
    s('REZ', 'Rēzekne', 27.33, 56.51, 0.038, 'Rositten'),
    s('JEK', 'Jēkabpils', 25.86, 56.50, 0.035, 'Jakobstadt'),
    s('KUL', 'Kuldīga', 21.96, 56.97, 0.032, 'Goldingen'),
  ],

  // Estonya (+4 → 7)
  '233': [
    s('PRN', 'Pärnu', 24.50, 58.39, 0.055, 'Pernau'),
    s('VLG', 'Valga', 26.05, 57.78, 0.040, 'Walk'),
    s('RAK', 'Rakvere', 26.35, 59.35, 0.045, 'Wesenberg'),
    s('KRS3', 'Kuressaare', 22.49, 58.25, 0.038, 'Arensburg'),
  ],

  // Moldova (+5 → 10)
  '498': [
    s('UNG', 'Ungheni', 27.80, 47.21, 0.045, 'Ungheni'),
    s('ORH', 'Orhei', 28.82, 47.38, 0.045, 'Orhei'),
    s('COM', 'Komrat', 28.66, 46.30, 0.042, 'Komrat'),
    s('EDN', 'Edineț', 27.30, 48.17, 0.038, 'Edineț'),
    s('BEN', 'Bender', 29.48, 46.83, 0.048, 'Bender'),
  ],

  // Arnavutluk (+5 → 10)
  '008': [
    s('ELB2', 'Elbasan', 20.08, 41.11, 0.045, 'İlbasan'),
    s('BER', 'Berat', 19.95, 40.71, 0.040, 'Belgrad-ı Arnavut'),
    s('GJI', 'Ergiri', 20.14, 40.08, 0.036, 'Ergiri'),
    s('SAR', 'Saranda', 20.01, 39.87, 0.034, 'Aya Saranda'),
    s('KUK', 'Kukës', 20.42, 42.08, 0.034, 'Kukës'),
  ],

  // Kuzey Makedonya (+4 → 8)
  '807': [
    s('TET', 'Kalkandelen', 20.97, 42.01, 0.055, 'Kalkandelen'),
    s('KUM', 'Kumanova', 21.71, 42.13, 0.055, 'Kumanova'),
    s('PRI', 'Pirlepe', 21.55, 41.35, 0.048, 'Pirlepe'),
    s('STR3', 'Ustrumca', 22.64, 41.44, 0.048, 'Ustrumca'),
  ],

  // Slovenya (+4 → 7)
  '705': [
    s('KOP', 'Koper', 13.73, 45.55, 0.065, 'Capodistria'),
    s('KRA', 'Kranj', 14.36, 46.24, 0.060, 'Krainburg'),
    s('NOV', 'Novo Mesto', 15.17, 45.80, 0.052, 'Rudolfswert'),
    s('MUS2', 'Murska Sobota', 16.17, 46.66, 0.048, 'Muraszombat'),
  ],

  // Karadağ (+3 → 6)
  '499': [
    s('NIK', 'Nikšić', 18.94, 42.77, 0.080, 'Onogoşt'),
    s('BAR2', 'Bar', 19.10, 42.09, 0.070, 'Antivari'),
    s('BIJ2', 'Akova', 19.75, 43.04, 0.065, 'Akova'),
  ],

  // İzlanda (+4 → 7)
  '352': [
    s('ISA', 'Ísafjörður', -23.13, 66.07, 0.055, 'Ísafjörður'),
    s('HFN', 'Höfn', -15.21, 64.25, 0.050, 'Höfn'),
    s('VIK', 'Vík', -19.01, 63.42, 0.045, 'Vík'),
    s('SAU', 'Sauðárkrókur', -19.64, 65.75, 0.050, 'Skagafjörður'),
  ],

  // Grönland (+6 → 9)
  '304': [
    s('SIS2', 'Sisimiut', -53.67, 66.94, 0.065, 'Holsteinsborg'),
    s('QAQ', 'Qaqortoq', -46.03, 60.72, 0.060, 'Julianehåb'),
    s('UPV', 'Upernavik', -56.15, 72.79, 0.045, 'Upernavik'),
    s('QAA', 'Qaanaaq', -69.23, 77.47, 0.035, 'Thule'),
    s('ITQ', 'Ittoqqortoormiit', -21.97, 70.48, 0.035, 'Scoresbysund'),
    s('DNN', 'Danmarkshavn', -18.67, 76.77, 0.030, 'Nordøstgrønland'),
  ],

  // Kosova (+2 → 4)
  '90174': [
    s('PEJ', 'İpek', 20.29, 42.66, 0.140, 'İpek'),
    s('GJL', 'Gilan', 21.47, 42.46, 0.130, 'Gilan'),
  ],
};
