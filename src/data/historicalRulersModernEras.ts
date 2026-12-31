import type { HistoricalRulerTemplate } from './historicalDynasties';

/**
 * Expanded Historical Leader & Dynasty Archive for the 5 Adım 8 scenarios:
 * 1836 (Victorian / Tanzimat), 1914 (Great War), 1939 (WW2 Dawn),
 * 1950 (Cold War), and 1991 (Post-Soviet New World Order).
 */

export const HISTORICAL_RULERS_1836: Record<string, HistoricalRulerTemplate[]> = {
  '792': [
    { name: 'II. Mahmud', title: 'Sultan', dynastyName: 'Osmanoğulları', startAge: 51, admin: 6, diplomacy: 5, military: 5, traitId: 'REFORMER' },
    { name: 'Abdülmecid', title: 'Sultan', dynastyName: 'Osmanoğulları', startAge: 16, admin: 5, diplomacy: 5, military: 4, traitId: 'JUST_LAWGIVER' },
    { name: 'Abdülaziz', title: 'Sultan', dynastyName: 'Osmanoğulları', startAge: 31, admin: 4, diplomacy: 4, military: 5, traitId: 'IRON_WILL' },
  ],
  '826': [
    { name: 'IV. William', title: 'Kral', dynastyName: 'Hanover Hanedanı', startAge: 70, admin: 4, diplomacy: 5, military: 4, traitId: 'CAUTIOUS' },
    { name: 'Kraliçe Victoria', title: 'Kraliçe', dynastyName: 'Hanover Hanedanı', startAge: 18, admin: 6, diplomacy: 6, military: 5, traitId: 'MERCHANT_PRINCE' },
    { name: 'VII. Edward', title: 'Kral', dynastyName: 'Saxe-Coburg-Gotha', startAge: 59, admin: 5, diplomacy: 6, military: 4, traitId: 'MASTER_DIPLOMAT' },
  ],
  '250': [
    { name: 'Louis-Philippe', title: 'Kral', dynastyName: 'Orléans Hanedanı', startAge: 62, admin: 5, diplomacy: 5, military: 4, traitId: 'MERCHANT_PRINCE' },
    { name: 'III. Napolyon', title: 'İmparator', dynastyName: 'Bonapart Hanedanı', startAge: 40, admin: 5, diplomacy: 5, military: 5, traitId: 'CONQUEROR' },
  ],
  '276': [
    { name: 'III. Friedrich Wilhelm', title: 'Kral', dynastyName: 'Hohenzollern', startAge: 65, admin: 5, diplomacy: 5, military: 5, traitId: 'CAUTIOUS' },
    { name: 'IV. Friedrich Wilhelm', title: 'Kral', dynastyName: 'Hohenzollern', startAge: 44, admin: 4, diplomacy: 4, military: 4, traitId: 'SCHOLAR' },
    { name: 'I. Wilhelm', title: 'Kral', dynastyName: 'Hohenzollern', startAge: 63, admin: 6, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
  ],
  '040': [
    { name: 'I. Ferdinand', title: 'İmparator', dynastyName: 'Habsburg-Lorraine', startAge: 42, admin: 4, diplomacy: 5, military: 4, traitId: 'MASTER_DIPLOMAT' },
    { name: 'I. Franz Joseph', title: 'İmparator', dynastyName: 'Habsburg-Lorraine', startAge: 18, admin: 5, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
  ],
  '643': [
    { name: 'I. Nikolay', title: 'Çar', dynastyName: 'Romanov Hanedanı', startAge: 39, admin: 5, diplomacy: 4, military: 6, traitId: 'IRON_WILL' },
    { name: 'II. Aleksandr', title: 'Çar', dynastyName: 'Romanov Hanedanı', startAge: 36, admin: 6, diplomacy: 5, military: 5, traitId: 'REFORMER' },
  ],
  '840': [
    { name: 'Andrew Jackson', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 68, admin: 5, diplomacy: 4, military: 6, traitId: 'IRON_WILL' },
    { name: 'Martin Van Buren', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 54, admin: 5, diplomacy: 5, military: 3, traitId: 'MASTER_DIPLOMAT' },
    { name: 'James K. Polk', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 49, admin: 5, diplomacy: 5, military: 5, traitId: 'CONQUEROR' },
  ],
  '818': [
    { name: 'Kavalalı Mehmed Ali Paşa', title: 'Hidiv', dynastyName: 'Kavalalı Hanedanı', startAge: 66, admin: 6, diplomacy: 5, military: 6, traitId: 'REFORMER' },
    { name: 'İbrahim Paşa', title: 'Hidiv', dynastyName: 'Kavalalı Hanedanı', startAge: 58, admin: 5, diplomacy: 4, military: 6, traitId: 'CONQUEROR' },
  ],
  '156': [
    { name: 'İmparator Daoguang', title: 'İmparator', dynastyName: 'Çing Hanedanı', startAge: 53, admin: 4, diplomacy: 4, military: 4, traitId: 'CAUTIOUS' },
    { name: 'İmparator Xianfeng', title: 'İmparator', dynastyName: 'Çing Hanedanı', startAge: 19, admin: 3, diplomacy: 4, military: 3, traitId: 'CAUTIOUS' },
  ],
  '392': [
    { name: 'Tokugawa Ienari', title: 'Şogun', dynastyName: 'Tokugawa Şogunluğu', startAge: 62, admin: 5, diplomacy: 4, military: 4, traitId: 'JUST_LAWGIVER' },
    { name: 'Tokugawa Ieyoshi', title: 'Şogun', dynastyName: 'Tokugawa Şogunluğu', startAge: 44, admin: 4, diplomacy: 4, military: 4, traitId: 'CAUTIOUS' },
  ],
  '364': [
    { name: 'Muhammed Şah Kaçar', title: 'Şah', dynastyName: 'Kaçar Hanedanı', startAge: 28, admin: 4, diplomacy: 4, military: 4, traitId: 'IRON_WILL' },
    { name: 'Nasıreddin Şah Kaçar', title: 'Şah', dynastyName: 'Kaçar Hanedanı', startAge: 17, admin: 5, diplomacy: 5, military: 4, traitId: 'REFORMER' },
  ],
  '724': [
    { name: 'II. Isabel', title: 'Kraliçe', dynastyName: 'Bourbon Hanedanı', startAge: 18, admin: 4, diplomacy: 4, military: 4, traitId: 'CAUTIOUS' },
  ],
  '380': [
    { name: 'Carlo Alberto', title: 'Kral', dynastyName: 'Savoya Hanedanı', startAge: 37, admin: 5, diplomacy: 5, military: 5, traitId: 'REFORMER' },
    { name: 'II. Vittorio Emanuele', title: 'Kral', dynastyName: 'Savoya Hanedanı', startAge: 29, admin: 5, diplomacy: 6, military: 5, traitId: 'CONQUEROR' },
  ],
  '076': [
    { name: 'II. Pedro', title: 'İmparator', dynastyName: 'Braganza Hanedanı', startAge: 18, admin: 6, diplomacy: 6, military: 4, traitId: 'SCHOLAR' },
  ],
  '484': [
    { name: 'Antonio López de Santa Anna', title: 'Başkan', dynastyName: 'Meksika Cumhuriyeti', startAge: 41, admin: 4, diplomacy: 4, military: 5, traitId: 'CONQUEROR' },
  ],
  '528': [
    { name: 'I. Willem', title: 'Kral', dynastyName: 'Oranje-Nassau', startAge: 63, admin: 5, diplomacy: 5, military: 4, traitId: 'MERCHANT_PRINCE' },
  ],
  '752': [
    { name: 'XIV. Karl Johan', title: 'Kral', dynastyName: 'Bernadotte Hanedanı', startAge: 72, admin: 5, diplomacy: 6, military: 6, traitId: 'IRON_WILL' },
  ],
  '300': [
    { name: 'Kral Otto', title: 'Kral', dynastyName: 'Wittelsbach Hanedanı', startAge: 21, admin: 4, diplomacy: 4, military: 4, traitId: 'JUST_LAWGIVER' },
  ],
  '620': [
    { name: 'II. Maria', title: 'Kraliçe', dynastyName: 'Braganza Hanedanı', startAge: 17, admin: 4, diplomacy: 5, military: 4, traitId: 'JUST_LAWGIVER' },
  ],
  '056': [
    { name: 'I. Leopold', title: 'Kral', dynastyName: 'Saxe-Coburg', startAge: 45, admin: 5, diplomacy: 6, military: 4, traitId: 'MASTER_DIPLOMAT' },
  ],
};

export const HISTORICAL_RULERS_1914: Record<string, HistoricalRulerTemplate[]> = {
  '792': [
    { name: 'V. Mehmed Reşad', title: 'Sultan', dynastyName: 'Osmanoğulları', startAge: 69, admin: 4, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
    { name: 'VI. Mehmed Vahdeddin', title: 'Sultan', dynastyName: 'Osmanoğulları', startAge: 57, admin: 3, diplomacy: 4, military: 3, traitId: 'CAUTIOUS' },
    { name: 'Mustafa Kemal Atatürk', title: 'Cumhurbaşkanı', dynastyName: 'Türkiye Cumhuriyeti', startAge: 42, admin: 6, diplomacy: 6, military: 6, traitId: 'REFORMER' },
  ],
  '276': [
    { name: 'II. Wilhelm', title: 'Kaiser', dynastyName: 'Hohenzollern', startAge: 55, admin: 5, diplomacy: 4, military: 6, traitId: 'CONQUEROR' },
    { name: 'Paul von Hindenburg', title: 'Mareşal', dynastyName: 'Alman Cumhuriyeti', startAge: 68, admin: 5, diplomacy: 4, military: 6, traitId: 'IRON_WILL' },
  ],
  '040': [
    { name: 'I. Franz Joseph', title: 'İmparator', dynastyName: 'Habsburg-Lorraine', startAge: 83, admin: 5, diplomacy: 5, military: 4, traitId: 'IRON_WILL' },
    { name: 'I. Karl', title: 'İmparator', dynastyName: 'Habsburg-Lorraine', startAge: 29, admin: 4, diplomacy: 5, military: 4, traitId: 'MASTER_DIPLOMAT' },
  ],
  '826': [
    { name: 'V. George', title: 'Kral', dynastyName: 'Windsor Hanedanı', startAge: 49, admin: 6, diplomacy: 6, military: 5, traitId: 'IRON_WILL' },
    { name: 'VI. George', title: 'Kral', dynastyName: 'Windsor Hanedanı', startAge: 40, admin: 5, diplomacy: 5, military: 5, traitId: 'JUST_LAWGIVER' },
  ],
  '250': [
    { name: 'Raymond Poincaré', title: 'Cumhurbaşkanı', dynastyName: 'Üçüncü Cumhuriyet', startAge: 53, admin: 5, diplomacy: 6, military: 5, traitId: 'IRON_WILL' },
    { name: 'Georges Clemenceau', title: 'Başbakan', dynastyName: 'Üçüncü Cumhuriyet', startAge: 72, admin: 5, diplomacy: 5, military: 6, traitId: 'CONQUEROR' },
  ],
  '643': [
    { name: 'II. Nikolay', title: 'Çar', dynastyName: 'Romanov Hanedanı', startAge: 46, admin: 4, diplomacy: 4, military: 5, traitId: 'CAUTIOUS' },
    { name: 'Vladimir Lenin', title: 'Lider', dynastyName: 'Sovyetler Birliği', startAge: 47, admin: 6, diplomacy: 5, military: 5, traitId: 'REFORMER' },
  ],
  '840': [
    { name: 'Woodrow Wilson', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 57, admin: 6, diplomacy: 6, military: 4, traitId: 'SCHOLAR' },
    { name: 'Warren G. Harding', title: 'Başkan', dynastyName: 'Cumhuriyetçi Parti', startAge: 55, admin: 4, diplomacy: 4, military: 3, traitId: 'MERCHANT_PRINCE' },
  ],
  '380': [
    { name: 'III. Vittorio Emanuele', title: 'Kral', dynastyName: 'Savoya Hanedanı', startAge: 44, admin: 5, diplomacy: 5, military: 5, traitId: 'CAUTIOUS' },
  ],
  '392': [
    { name: 'İmparator Taişo', title: 'İmparator', dynastyName: 'Yamato Hanedanı', startAge: 34, admin: 5, diplomacy: 5, military: 6, traitId: 'JUST_LAWGIVER' },
    { name: 'İmparator Hirohito', title: 'İmparator', dynastyName: 'Yamato Hanedanı', startAge: 25, admin: 5, diplomacy: 4, military: 5, traitId: 'IRON_WILL' },
  ],
  '156': [
    { name: 'Yuan Shikai', title: 'Başkan', dynastyName: 'Çin Cumhuriyeti', startAge: 54, admin: 4, diplomacy: 4, military: 5, traitId: 'IRON_WILL' },
    { name: 'Sun Yat-sen', title: 'Lider', dynastyName: 'Kuomintang', startAge: 48, admin: 5, diplomacy: 6, military: 4, traitId: 'REFORMER' },
  ],
  '688': [
    { name: 'I. Petar', title: 'Kral', dynastyName: 'Karađorđević', startAge: 70, admin: 5, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
  ],
  '100': [
    { name: 'I. Ferdinand', title: 'Çar', dynastyName: 'Saxe-Coburg-Gotha', startAge: 53, admin: 5, diplomacy: 5, military: 5, traitId: 'CONQUEROR' },
  ],
  '300': [
    { name: 'I. Konstantinos', title: 'Kral', dynastyName: 'Glücksburg', startAge: 45, admin: 4, diplomacy: 4, military: 5, traitId: 'CONQUEROR' },
  ],
  '642': [
    { name: 'I. Carol', title: 'Kral', dynastyName: 'Hohenzollern-Sigmaringen', startAge: 75, admin: 5, diplomacy: 5, military: 5, traitId: 'JUST_LAWGIVER' },
  ],
  '724': [
    { name: 'XIII. Alfonso', title: 'Kral', dynastyName: 'Bourbon Hanedanı', startAge: 28, admin: 4, diplomacy: 5, military: 4, traitId: 'MASTER_DIPLOMAT' },
  ],
  '056': [
    { name: 'I. Albert', title: 'Kral', dynastyName: 'Saxe-Coburg', startAge: 39, admin: 5, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
  ],
  '528': [
    { name: 'Kraliçe Wilhelmina', title: 'Kraliçe', dynastyName: 'Oranje-Nassau', startAge: 33, admin: 5, diplomacy: 6, military: 4, traitId: 'MERCHANT_PRINCE' },
  ],
  '364': [
    { name: 'Ahmed Şah Kaçar', title: 'Şah', dynastyName: 'Kaçar Hanedanı', startAge: 18, admin: 3, diplomacy: 4, military: 3, traitId: 'CAUTIOUS' },
    { name: 'Rıza Şah Pehlevi', title: 'Şah', dynastyName: 'Pehlevi Hanedanı', startAge: 47, admin: 5, diplomacy: 5, military: 5, traitId: 'REFORMER' },
  ],
  '076': [
    { name: 'Hermes da Fonseca', title: 'Başkan', dynastyName: 'Brezilya Cumhuriyeti', startAge: 59, admin: 4, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
  ],
  '752': [
    { name: 'V. Gustaf', title: 'Kral', dynastyName: 'Bernadotte Hanedanı', startAge: 56, admin: 5, diplomacy: 6, military: 4, traitId: 'CAUTIOUS' },
  ],
};

export const HISTORICAL_RULERS_1939: Record<string, HistoricalRulerTemplate[]> = {
  '792': [
    { name: 'İsmet İnönü', title: 'Cumhurbaşkanı', dynastyName: 'Türkiye Cumhuriyeti', startAge: 55, admin: 6, diplomacy: 6, military: 6, traitId: 'MASTER_DIPLOMAT' },
    { name: 'Celal Bayar', title: 'Cumhurbaşkanı', dynastyName: 'Demokrat Parti', startAge: 67, admin: 5, diplomacy: 5, military: 4, traitId: 'MERCHANT_PRINCE' },
  ],
  '276': [
    { name: 'Adolf Hitler', title: 'Führer', dynastyName: 'III. Reich', startAge: 50, admin: 5, diplomacy: 3, military: 6, traitId: 'CONQUEROR' },
    { name: 'Karl Dönitz', title: 'Büyük Amiral', dynastyName: 'Alman Komutanlığı', startAge: 53, admin: 4, diplomacy: 4, military: 5, traitId: 'IRON_WILL' },
  ],
  '643': [
    { name: 'Josef Stalin', title: 'Genel Sekreter', dynastyName: 'Sovyetler Birliği', startAge: 60, admin: 6, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
    { name: 'Nikita Kruşçev', title: 'Birinci Sekreter', dynastyName: 'Sovyetler Birliği', startAge: 58, admin: 5, diplomacy: 5, military: 5, traitId: 'REFORMER' },
  ],
  '826': [
    { name: 'Neville Chamberlain', title: 'Başbakan', dynastyName: 'Birleşik Krallık', startAge: 70, admin: 5, diplomacy: 5, military: 4, traitId: 'CAUTIOUS' },
    { name: 'Winston Churchill', title: 'Başbakan', dynastyName: 'Birleşik Krallık', startAge: 65, admin: 6, diplomacy: 6, military: 6, traitId: 'IRON_WILL' },
    { name: 'Clement Attlee', title: 'Başbakan', dynastyName: 'İşçi Partisi', startAge: 62, admin: 6, diplomacy: 5, military: 4, traitId: 'REFORMER' },
  ],
  '250': [
    { name: 'Albert Lebrun', title: 'Cumhurbaşkanı', dynastyName: 'Fransa Cumhuriyeti', startAge: 68, admin: 4, diplomacy: 5, military: 4, traitId: 'CAUTIOUS' },
    { name: 'Charles de Gaulle', title: 'General', dynastyName: 'Özgür Fransa', startAge: 49, admin: 6, diplomacy: 6, military: 6, traitId: 'IRON_WILL' },
  ],
  '840': [
    { name: 'Franklin D. Roosevelt', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 57, admin: 6, diplomacy: 6, military: 6, traitId: 'REFORMER' },
    { name: 'Harry S. Truman', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 60, admin: 5, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
  ],
  '380': [
    { name: 'Benito Mussolini', title: 'Duce', dynastyName: 'İtalya Krallığı', startAge: 56, admin: 4, diplomacy: 4, military: 5, traitId: 'CONQUEROR' },
    { name: 'Pietro Badoglio', title: 'Mareşal', dynastyName: 'İtalya Krallığı', startAge: 68, admin: 4, diplomacy: 5, military: 5, traitId: 'CAUTIOUS' },
  ],
  '392': [
    { name: 'İmparator Hirohito', title: 'İmparator', dynastyName: 'Yamato Hanedanı', startAge: 38, admin: 5, diplomacy: 4, military: 6, traitId: 'IRON_WILL' },
  ],
  '616': [
    { name: 'Ignacy Mościcki', title: 'Cumhurbaşkanı', dynastyName: 'İkinci Polonya Cumhuriyeti', startAge: 71, admin: 5, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
    { name: 'Władysław Sikorski', title: 'Başbakan', dynastyName: 'Polonya', startAge: 58, admin: 5, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
  ],
  '156': [
    { name: 'Çan Kay-şek', title: 'Generalissimo', dynastyName: 'Milliyetçi Çin', startAge: 51, admin: 5, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
    { name: 'Mao Zedong', title: 'Başkan', dynastyName: 'Çin Halk Cumhuriyeti', startAge: 55, admin: 5, diplomacy: 5, military: 6, traitId: 'CONQUEROR' },
  ],
  '724': [
    { name: 'Francisco Franco', title: 'Caudillo', dynastyName: 'İspanya Devleti', startAge: 46, admin: 5, diplomacy: 4, military: 5, traitId: 'CAUTIOUS' },
  ],
  '348': [
    { name: 'Miklós Horthy', title: 'Naip Amiral', dynastyName: 'Macaristan Krallığı', startAge: 71, admin: 5, diplomacy: 5, military: 5, traitId: 'CAUTIOUS' },
  ],
  '642': [
    { name: 'II. Carol', title: 'Kral', dynastyName: 'Hohenzollern-Sigmaringen', startAge: 45, admin: 4, diplomacy: 4, military: 4, traitId: 'MERCHANT_PRINCE' },
  ],
  '688': [
    { name: 'Prens Pavle', title: 'Naip', dynastyName: 'Karađorđević', startAge: 46, admin: 4, diplomacy: 5, military: 4, traitId: 'MASTER_DIPLOMAT' },
  ],
  '300': [
    { name: 'Ioannis Metaksas', title: 'Başbakan', dynastyName: 'Yunanistan Krallığı', startAge: 68, admin: 5, diplomacy: 4, military: 6, traitId: 'IRON_WILL' },
  ],
  '246': [
    { name: 'Kyösti Kallio', title: 'Cumhurbaşkanı', dynastyName: 'Finlandiya', startAge: 66, admin: 5, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
    { name: 'Carl Gustaf Mannerheim', title: 'Mareşal', dynastyName: 'Finlandiya', startAge: 72, admin: 5, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
  ],
  '364': [
    { name: 'Rıza Şah Pehlevi', title: 'Şah', dynastyName: 'Pehlevi Hanedanı', startAge: 61, admin: 5, diplomacy: 4, military: 5, traitId: 'REFORMER' },
  ],
  '076': [
    { name: 'Getúlio Vargas', title: 'Başkan', dynastyName: 'Estado Novo', startAge: 57, admin: 5, diplomacy: 5, military: 4, traitId: 'REFORMER' },
  ],
  '124': [
    { name: 'William Lyon Mackenzie King', title: 'Başbakan', dynastyName: 'Kanada', startAge: 64, admin: 6, diplomacy: 6, military: 5, traitId: 'MASTER_DIPLOMAT' },
  ],
  '036': [
    { name: 'Robert Menzies', title: 'Başbakan', dynastyName: 'Avustralya', startAge: 44, admin: 5, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
  ],
};

export const HISTORICAL_RULERS_1950: Record<string, HistoricalRulerTemplate[]> = {
  '792': [
    { name: 'Celal Bayar', title: 'Cumhurbaşkanı', dynastyName: 'Demokrat Parti', startAge: 67, admin: 5, diplomacy: 6, military: 5, traitId: 'MERCHANT_PRINCE' },
    { name: 'Adnan Menderes', title: 'Başbakan', dynastyName: 'Demokrat Parti', startAge: 51, admin: 5, diplomacy: 5, military: 4, traitId: 'JUST_LAWGIVER' },
    { name: 'Cemal Gürsel', title: 'Cumhurbaşkanı', dynastyName: 'Türkiye Cumhuriyeti', startAge: 64, admin: 5, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
  ],
  '840': [
    { name: 'Harry S. Truman', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 66, admin: 6, diplomacy: 6, military: 6, traitId: 'IRON_WILL' },
    { name: 'Dwight D. Eisenhower', title: 'Başkan', dynastyName: 'Cumhuriyetçi Parti', startAge: 62, admin: 6, diplomacy: 6, military: 6, traitId: 'JUST_LAWGIVER' },
    { name: 'John F. Kennedy', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 43, admin: 6, diplomacy: 6, military: 5, traitId: 'REFORMER' },
  ],
  '643': [
    { name: 'Josef Stalin', title: 'Genel Sekreter', dynastyName: 'Sovyetler Birliği', startAge: 71, admin: 6, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
    { name: 'Nikita Kruşçev', title: 'Birinci Sekreter', dynastyName: 'Sovyetler Birliği', startAge: 59, admin: 5, diplomacy: 5, military: 6, traitId: 'REFORMER' },
    { name: 'Leonid Brejnev', title: 'Genel Sekreter', dynastyName: 'Sovyetler Birliği', startAge: 57, admin: 5, diplomacy: 5, military: 6, traitId: 'CAUTIOUS' },
  ],
  '156': [
    { name: 'Mao Zedong', title: 'Başkan', dynastyName: 'Çin Halk Cumhuriyeti', startAge: 56, admin: 5, diplomacy: 5, military: 6, traitId: 'CONQUEROR' },
    { name: 'Zhou Enlai', title: 'Başbakan', dynastyName: 'Çin Halk Cumhuriyeti', startAge: 52, admin: 6, diplomacy: 6, military: 5, traitId: 'MASTER_DIPLOMAT' },
  ],
  '826': [
    { name: 'Clement Attlee', title: 'Başbakan', dynastyName: 'İşçi Partisi', startAge: 67, admin: 6, diplomacy: 5, military: 5, traitId: 'REFORMER' },
    { name: 'Winston Churchill', title: 'Başbakan', dynastyName: 'Muhafazakâr Parti', startAge: 76, admin: 6, diplomacy: 6, military: 6, traitId: 'IRON_WILL' },
  ],
  '250': [
    { name: 'Vincent Auriol', title: 'Cumhurbaşkanı', dynastyName: 'Dördüncü Cumhuriyet', startAge: 65, admin: 5, diplomacy: 5, military: 4, traitId: 'MASTER_DIPLOMAT' },
    { name: 'Charles de Gaulle', title: 'Cumhurbaşkanı', dynastyName: 'Beşinci Cumhuriyet', startAge: 67, admin: 6, diplomacy: 6, military: 6, traitId: 'IRON_WILL' },
  ],
  '276': [
    { name: 'Konrad Adenauer', title: 'Şansölye', dynastyName: 'Federal Almanya', startAge: 74, admin: 6, diplomacy: 6, military: 4, traitId: 'JUST_LAWGIVER' },
    { name: 'Ludwig Erhard', title: 'Şansölye', dynastyName: 'Federal Almanya', startAge: 66, admin: 6, diplomacy: 5, military: 4, traitId: 'MERCHANT_PRINCE' },
  ],
  '380': [
    { name: 'Alcide De Gasperi', title: 'Başbakan', dynastyName: 'İtalya Cumhuriyeti', startAge: 68, admin: 6, diplomacy: 6, military: 4, traitId: 'REFORMER' },
  ],
  '688': [
    { name: 'Josip Broz Tito', title: 'Mareşal', dynastyName: 'Yugoslavya', startAge: 58, admin: 6, diplomacy: 6, military: 6, traitId: 'MASTER_DIPLOMAT' },
  ],
  '356': [
    { name: 'Jawaharlal Nehru', title: 'Başbakan', dynastyName: 'Hindistan Cumhuriyeti', startAge: 60, admin: 6, diplomacy: 6, military: 4, traitId: 'SCHOLAR' },
  ],
  '392': [
    { name: 'Shigeru Yoshida', title: 'Başbakan', dynastyName: 'Japonya', startAge: 71, admin: 6, diplomacy: 6, military: 4, traitId: 'MERCHANT_PRINCE' },
  ],
  '818': [
    { name: 'Kral Faruk', title: 'Kral', dynastyName: 'Kavalalı Hanedanı', startAge: 30, admin: 4, diplomacy: 4, military: 4, traitId: 'CAUTIOUS' },
    { name: 'Cemal Abdülnasır', title: 'Başkan', dynastyName: 'Mısır Cumhuriyeti', startAge: 36, admin: 5, diplomacy: 6, military: 5, traitId: 'REFORMER' },
  ],
  '364': [
    { name: 'Muhammed Rıza Pehlevi', title: 'Şah', dynastyName: 'Pehlevi Hanedanı', startAge: 30, admin: 5, diplomacy: 5, military: 5, traitId: 'JUST_LAWGIVER' },
  ],
  '616': [
    { name: 'Bolesław Bierut', title: 'Başkan', dynastyName: 'Polonya Halk Cumhuriyeti', startAge: 58, admin: 5, diplomacy: 4, military: 5, traitId: 'IRON_WILL' },
  ],
  '410': [
    { name: 'Syngman Rhee', title: 'Başkan', dynastyName: 'Kore Cumhuriyeti', startAge: 75, admin: 4, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
  ],
  '408': [
    { name: 'Kim Il-sung', title: 'Başbakan', dynastyName: 'Kuzey Kore', startAge: 38, admin: 4, diplomacy: 4, military: 6, traitId: 'CONQUEROR' },
  ],
  '682': [
    { name: 'Abdülaziz İbn Suud', title: 'Kral', dynastyName: 'Suud Hanedanı', startAge: 74, admin: 5, diplomacy: 6, military: 5, traitId: 'MERCHANT_PRINCE' },
  ],
  '076': [
    { name: 'Eurico Gaspar Dutra', title: 'Başkan', dynastyName: 'Brezilya', startAge: 66, admin: 5, diplomacy: 5, military: 5, traitId: 'CAUTIOUS' },
  ],
  '032': [
    { name: 'Juan Perón', title: 'Başkan', dynastyName: 'Arjantin', startAge: 54, admin: 5, diplomacy: 5, military: 5, traitId: 'REFORMER' },
  ],
  '724': [
    { name: 'Francisco Franco', title: 'Devlet Başkanı', dynastyName: 'İspanya', startAge: 57, admin: 5, diplomacy: 4, military: 5, traitId: 'CAUTIOUS' },
  ],
};

export const HISTORICAL_RULERS_1991: Record<string, HistoricalRulerTemplate[]> = {
  '792': [
    { name: 'Turgut Özal', title: 'Cumhurbaşkanı', dynastyName: 'Türkiye Cumhuriyeti', startAge: 64, admin: 6, diplomacy: 6, military: 5, traitId: 'MERCHANT_PRINCE' },
    { name: 'Süleyman Demirel', title: 'Cumhurbaşkanı', dynastyName: 'Türkiye Cumhuriyeti', startAge: 68, admin: 5, diplomacy: 6, military: 4, traitId: 'JUST_LAWGIVER' },
    { name: 'Bülent Ecevit', title: 'Başbakan', dynastyName: 'Türkiye Cumhuriyeti', startAge: 73, admin: 5, diplomacy: 5, military: 5, traitId: 'JUST_LAWGIVER' },
  ],
  '840': [
    { name: 'George H. W. Bush', title: 'Başkan', dynastyName: 'Cumhuriyetçi Parti', startAge: 67, admin: 6, diplomacy: 6, military: 6, traitId: 'MASTER_DIPLOMAT' },
    { name: 'Bill Clinton', title: 'Başkan', dynastyName: 'Demokrat Parti', startAge: 46, admin: 6, diplomacy: 6, military: 5, traitId: 'MERCHANT_PRINCE' },
  ],
  '643': [
    { name: 'Boris Yeltsin', title: 'Devlet Başkanı', dynastyName: 'Rusya Federasyonu', startAge: 60, admin: 4, diplomacy: 5, military: 5, traitId: 'REFORMER' },
    { name: 'Vladimir Putin', title: 'Devlet Başkanı', dynastyName: 'Rusya Federasyonu', startAge: 47, admin: 5, diplomacy: 5, military: 6, traitId: 'IRON_WILL' },
  ],
  '276': [
    { name: 'Helmut Kohl', title: 'Şansölye', dynastyName: 'Birleşik Almanya', startAge: 61, admin: 6, diplomacy: 6, military: 5, traitId: 'JUST_LAWGIVER' },
    { name: 'Gerhard Schröder', title: 'Şansölye', dynastyName: 'Almanya', startAge: 54, admin: 5, diplomacy: 5, military: 4, traitId: 'REFORMER' },
  ],
  '250': [
    { name: 'François Mitterrand', title: 'Cumhurbaşkanı', dynastyName: 'Fransa', startAge: 75, admin: 6, diplomacy: 6, military: 5, traitId: 'MASTER_DIPLOMAT' },
    { name: 'Jacques Chirac', title: 'Cumhurbaşkanı', dynastyName: 'Fransa', startAge: 62, admin: 5, diplomacy: 6, military: 5, traitId: 'IRON_WILL' },
  ],
  '826': [
    { name: 'John Major', title: 'Başbakan', dynastyName: 'Birleşik Krallık', startAge: 48, admin: 5, diplomacy: 5, military: 5, traitId: 'CAUTIOUS' },
    { name: 'Tony Blair', title: 'Başbakan', dynastyName: 'İşçi Partisi', startAge: 44, admin: 6, diplomacy: 6, military: 5, traitId: 'REFORMER' },
  ],
  '156': [
    { name: 'Deng Xiaoping', title: 'Başkan', dynastyName: 'Çin Halk Cumhuriyeti', startAge: 87, admin: 6, diplomacy: 6, military: 5, traitId: 'MERCHANT_PRINCE' },
    { name: 'Jiang Zemin', title: 'Devlet Başkanı', dynastyName: 'Çin Halk Cumhuriyeti', startAge: 65, admin: 6, diplomacy: 5, military: 5, traitId: 'JUST_LAWGIVER' },
  ],
  '392': [
    { name: 'Kiichi Miyazawa', title: 'Başbakan', dynastyName: 'Japonya', startAge: 72, admin: 6, diplomacy: 5, military: 4, traitId: 'MERCHANT_PRINCE' },
  ],
  '804': [
    { name: 'Leonid Kravçuk', title: 'Devlet Başkanı', dynastyName: 'Ukrayna', startAge: 57, admin: 5, diplomacy: 5, military: 4, traitId: 'MASTER_DIPLOMAT' },
    { name: 'Leonid Kuçma', title: 'Devlet Başkanı', dynastyName: 'Ukrayna', startAge: 56, admin: 5, diplomacy: 5, military: 4, traitId: 'JUST_LAWGIVER' },
  ],
  '031': [
    { name: 'Ayaz Mütellibov', title: 'Cumhurbaşkanı', dynastyName: 'Azerbaycan', startAge: 53, admin: 4, diplomacy: 4, military: 4, traitId: 'CAUTIOUS' },
    { name: 'Haydar Aliyev', title: 'Cumhurbaşkanı', dynastyName: 'Azerbaycan', startAge: 70, admin: 6, diplomacy: 6, military: 5, traitId: 'IRON_WILL' },
  ],
  '398': [
    { name: 'Nursultan Nazarbayev', title: 'Cumhurbaşkanı', dynastyName: 'Kazakistan', startAge: 51, admin: 6, diplomacy: 6, military: 5, traitId: 'JUST_LAWGIVER' },
  ],
  '860': [
    { name: 'İslam Kerimov', title: 'Cumhurbaşkanı', dynastyName: 'Özbekistan', startAge: 53, admin: 5, diplomacy: 5, military: 5, traitId: 'IRON_WILL' },
  ],
  '795': [
    { name: 'Saparmurat Niyazov', title: 'Devlet Başkanı', dynastyName: 'Türkmenistan', startAge: 51, admin: 5, diplomacy: 4, military: 4, traitId: 'IRON_WILL' },
  ],
  '616': [
    { name: 'Lech Wałęsa', title: 'Cumhurbaşkanı', dynastyName: 'Polonya', startAge: 48, admin: 5, diplomacy: 6, military: 4, traitId: 'REFORMER' },
  ],
  '380': [
    { name: 'Giulio Andreotti', title: 'Başbakan', dynastyName: 'İtalya', startAge: 72, admin: 5, diplomacy: 6, military: 4, traitId: 'MASTER_DIPLOMAT' },
  ],
  '356': [
    { name: 'P. V. Narasimha Rao', title: 'Başbakan', dynastyName: 'Hindistan', startAge: 70, admin: 6, diplomacy: 5, military: 5, traitId: 'REFORMER' },
  ],
  '364': [
    { name: 'Haşimi Rafsancani', title: 'Cumhurbaşkanı', dynastyName: 'İran', startAge: 57, admin: 5, diplomacy: 5, military: 5, traitId: 'JUST_LAWGIVER' },
  ],
  '368': [
    { name: 'Saddam Hüseyin', title: 'Devlet Başkanı', dynastyName: 'Irak', startAge: 54, admin: 4, diplomacy: 3, military: 5, traitId: 'CONQUEROR' },
  ],
  '688': [
    { name: 'Slobodan Milošević', title: 'Başkan', dynastyName: 'Yugoslavya', startAge: 50, admin: 4, diplomacy: 3, military: 5, traitId: 'IRON_WILL' },
  ],
  '818': [
    { name: 'Hüsnü Mübarek', title: 'Cumhurbaşkanı', dynastyName: 'Mısır', startAge: 63, admin: 5, diplomacy: 5, military: 5, traitId: 'CAUTIOUS' },
  ],
  '682': [
    { name: 'Kral Fehd', title: 'Kral', dynastyName: 'Suud Hanedanı', startAge: 70, admin: 5, diplomacy: 6, military: 5, traitId: 'MERCHANT_PRINCE' },
  ],
  '410': [
    { name: 'Roh Tae-woo', title: 'Başkan', dynastyName: 'Güney Kore', startAge: 59, admin: 6, diplomacy: 5, military: 5, traitId: 'MERCHANT_PRINCE' },
  ],
  '076': [
    { name: 'Fernando Collor', title: 'Başkan', dynastyName: 'Brezilya', startAge: 42, admin: 4, diplomacy: 5, military: 4, traitId: 'REFORMER' },
  ],
  '710': [
    { name: 'F. W. de Klerk', title: 'Devlet Başkanı', dynastyName: 'Güney Afrika', startAge: 55, admin: 5, diplomacy: 6, military: 4, traitId: 'REFORMER' },
    { name: 'Nelson Mandela', title: 'Devlet Başkanı', dynastyName: 'Güney Afrika', startAge: 75, admin: 6, diplomacy: 6, military: 4, traitId: 'JUST_LAWGIVER' },
  ],
};
