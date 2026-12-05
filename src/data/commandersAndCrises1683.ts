import { Commander, CrisisEventDefinition } from '../types/game';

export const COMMANDERS_1683: Commander[] = [
  {
    id: 'cmd_1683_kara_mustafa',
    name: 'Merzifonlu Kara Mustafa Paşa',
    title: 'Vezîr-i Âzam & Serdâr-ı Ekrem',
    specialty: 'Büyük Kuşatma & Ordular Sevki',
    costGold: 720,
    attackBonus: 26,
    defenseBonus: 16,
    casualtyReduction: 12,
  },
  {
    id: 'cmd_1683_fazil_mustafa',
    name: 'Köprülü Fazıl Mustafa Paşa',
    title: 'Nizâm-ı Cedîd Öncüsü Sadrazam',
    specialty: 'Nizam Disiplini & Belgrad Kuşatması',
    costGold: 680,
    attackBonus: 22,
    defenseBonus: 22,
    casualtyReduction: 16,
  },
  {
    id: 'cmd_1683_karl_lorraine',
    name: 'V. Karl (Lorraine Dükü)',
    title: 'Habsburg İmparatorluk Mareşali',
    specialty: 'Tuna Cephesi & Kuşatma Yardımı',
    costGold: 700,
    attackBonus: 24,
    defenseBonus: 20,
    casualtyReduction: 14,
  },
  {
    id: 'cmd_1683_sobieski_marshal',
    name: 'Stanisław Jan Jabłonowski',
    title: 'Lehistan Büyük Hetmanı',
    specialty: 'Kanatlı Hüssar Hücumu & Yarma',
    costGold: 660,
    attackBonus: 27,
    defenseBonus: 13,
    casualtyReduction: 11,
  },
  {
    id: 'cmd_1683_vauban',
    name: 'Sébastien de Vauban',
    title: 'Fransa Krallığı İstihkâm Mareşali',
    specialty: 'Yıldız Tabya & Paralel Siper Kuşatması',
    costGold: 690,
    attackBonus: 18,
    defenseBonus: 28,
    casualtyReduction: 18,
  },
];

export const HISTORICAL_1683_COMMANDER_IDS = new Set(
  COMMANDERS_1683.map((c) => c.id)
);

export const CRISES_1683: CrisisEventDefinition[] = [
  {
    id: 'crisis_1683_vienna_siege',
    title: 'Viyana Kapılarında Karar Anı',
    category: 'ASKERI',
    description:
      'Ordu-yı Hümâyûn Kahlenberg eteklerine dayandı. Ağır muhasara toplarıyla surları döverek nihai hücuma mı geçilecek, yoksa ikmal ve kale istihkâmı mı sağlamlaştırılacak?',
    options: [
      {
        id: 'opt_1',
        label: 'Lağım ve Bal-Yemez Toplarıyla Sur Yarma Emri Ver',
        effectSummary: '-340 Altın · +25.000 Garnizon Gücü · +6 Agresif Genişleme',
        effects: { treasuryDelta: -340, garrisonBonus: 25000, aeDelta: 6 },
      },
      {
        id: 'opt_2',
        label: 'Kışlık İkmal ve Budin Hattını Tahkim Et',
        effectSummary: '+180 Altın · +6 İstikrar · +6.000 İnsan Gücü',
        effects: { treasuryDelta: 180, stabilityDelta: 6, manpowerDelta: 6000 },
      },
    ],
  },
  {
    id: 'crisis_1683_holy_league',
    title: 'Kutsal İttifak Diplomasisi',
    category: 'JEOPOLITIK',
    description:
      'Papalık öncülüğünde Avusturya, Lehistan ve Venedik arasında büyük bir cepheleşme doğuyor. Elçilerimiz Ren’de Fransa ile gizli denge kurmaya çalışıyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Sınır Serhat Garnizonlarını Savaş Nizamına Geçir',
        effectSummary: '+12.000 İnsan Gücü · -240 Altın · +4 İstikrar',
        effects: { manpowerDelta: 12000, treasuryDelta: -240, stabilityDelta: 4 },
      },
      {
        id: 'opt_2',
        label: 'Ticaret Kapitülasyonlarıyla Tarafsız Güçleri Kazan',
        effectSummary: '+360 Altın · -4 Agresif Genişleme',
        effects: { treasuryDelta: 360, aeDelta: -4 },
      },
    ],
  },
  {
    id: 'crisis_1683_koprulu_reforms',
    title: 'Köprülü Maliye ve Ocak Islahatı',
    category: 'EKONOMI',
    description:
      'Uzayan seferlerin ardından hazinede ulûfe baskısı arttı. İltizam ve tımar denetimlerini sıkılaştırmak merkez otoriteyi güçlendirebilir.',
    options: [
      {
        id: 'opt_1',
        label: 'Mîrî Arazi ve Gümrük Denetimlerini Sıkılaştır',
        effectSummary: '+420 Altın · -1.2% Enflasyon · -3 İstikrar',
        effects: { treasuryDelta: 420, inflationDelta: -1.2, stabilityDelta: -3 },
      },
      {
        id: 'opt_2',
        label: 'Mühimmat ve Topçu Dökümhanelerine Yatırım Yap',
        effectSummary: '-220 Altın · +60 Araştırma Puanı · +5 İstikrar',
        effects: { treasuryDelta: -220, researchDelta: 60, stabilityDelta: 5 },
      },
    ],
  },
  {
    id: 'crisis_1683_baroque_artillery',
    title: 'Tabyalı Kuşatma ve Tüfekli Talim',
    category: 'TEKNOLOJI',
    description:
      'Avrupa’nın yıldız tabyalı kaleleri ve çakmaklı tüfek salvoları klasik meydan muharebesi usullerini değiştiriyor.',
    options: [
      {
        id: 'opt_1',
        label: 'Humbaracı ve Tüfekçi Bölüklerini Modernize Et',
        effectSummary: '-280 Altın · +85 Araştırma Puanı · +4.000 İnsan Gücü',
        effects: { treasuryDelta: -280, researchDelta: 85, manpowerDelta: 4000 },
      },
      {
        id: 'opt_2',
        label: 'Eyalet Hazinelerinden Savunma Vergisi Topla',
        effectSummary: '+350 Altın · +4 İstikrar',
        effects: { treasuryDelta: 350, stabilityDelta: 4 },
      },
    ],
  },
];
