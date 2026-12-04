import type { BuildingType, Nation, Territory } from '../types/game';
import { calculateProvinceDevelopment } from './core/provinceDevelopmentCalc';

/** Immediate hypothetical local development after completion, with all other inputs unchanged.
 * This is not national income: assimilation, taxes, maintenance, blockades and other effects
 * are applied elsewhere. Queued construction or future changes may alter the result.
 */
export function previewLocalBuildingImpact(
  territory: Territory,
  nation: Pick<Nation, 'unlockedTechs' | 'enactedReforms' | 'budget'>,
  building: BuildingType,
  extraBaseGdp = 0,
) {
  const before = calculateProvinceDevelopment(territory, nation);
  const after = calculateProvinceDevelopment({
    ...territory,
    baseGdp: extraBaseGdp > 0 ? Math.round((territory.baseGdp || 40) + extraBaseGdp) : territory.baseGdp,
    buildings: { ...territory.buildings, [building]: (territory.buildings[building] || 0) + 1 },
  }, nation);
  return { before, after };
}

/** Qualitative purpose only; exact effects depend on other game systems and context. */
export const BUILDING_PURPOSE: Record<BuildingType, string> = {
  factory: 'Üretim ve eyalet kalkınması',
  barracks: 'İnsan gücü ve asker yetiştirme',
  fortress: 'Eyalet savunması ve kuşatma direnci',
  university: 'Araştırma ve eyalet kalkınması',
  tradeHub: 'Ticaret ve eyalet kalkınması',
  supplyDepot: 'Ordu ikmali ve eyalet kalkınması',
  shipyard: 'Denizcilik ve ticaret',
  mint: 'Vergi ve eyalet kalkınması',
  granary: 'İnsan gücü ve eyalet kalkınması',
  school: 'Araştırma ve eyalet kalkınması',
  highSchool: 'Araştırma ve eyalet kalkınması',
  observatory: 'Araştırma ve eyalet kalkınması',
  armyHearth: 'Yerel ordu bakımı ve asker yetiştirme',
  artilleryFoundry: 'Topçu ve eyalet kalkınması',
  courthouse: 'İdare ve eyalet kalkınması',
  roadNetwork: 'Ulaşım, ticaret ve kalkınma',
  monument: 'Medeniyet mirası ve eyalet kalkınması',
  nationalMuseum: 'Medeniyet mirası ve araştırma',
  capitalPalace: 'Başkent idaresi ve medeniyet mirası',
};

/** Player-facing descriptions based on active simulation effects, not legacy catalog effectSummary strings. */
export const BUILDING_DETAILS: Record<BuildingType, string> = {
  factory: 'Eyaletin üretim hesabını ve kaynak yatırım çarpanını yükseltir. Elde edilen değer doğrudan net hazine geliri değildir.',
  barracks: 'Ülkenin insan gücü havuzu ve insan gücü kazanımına katkı sağlar. Katkı eyaletin asimilasyon durumundan ve ülke çarpanlarından etkilenir.',
  armyHearth: 'Bu şehirdeki ordunun bakım indirimini ve asker eğitimi hızını artırır. Eğitim süresi ve bakım indirimleri ayrı üst sınırlara tabidir.',
  fortress: 'Şehir savunmasına ve kuşatma direncine katkı sağlar. Savunma etkisi surların mevcut durumuna da bağlıdır.',
  artilleryFoundry: 'Yerel üretime ve topçu gücüne katkı sağlar; ülkedeki dökümhaneler kuşatma hızını da artırır. Muharebe ve kuşatma bonuslarında üst sınırlar vardır.',
  courthouse: 'İşgal altında olmayan eyalette huzursuzluğu azaltmaya ve asimilasyonu hızlandırmaya yardımcı olur. Ülkenin bina ve idare gideri hesabını da etkiler.',
  roadNetwork: 'Eyaletin üretimine ve kaynak yatırımına katkı sağlar; ticaret koridoru ağırlığını ve orduların yürüyüşünü etkiler.',
  school: 'Araştırma üretimine ve kaynak yatırımına katkı sağlar; şehirdeki asimilasyonu hızlandırır.',
  highSchool: 'Araştırma üretimine, yerel üretime ve kaynak yatırımına katkı sağlar.',
  university: 'Araştırma üretimine, kaynak yatırımına ve aylık medeniyet mirasına katkı sağlar.',
  observatory: 'Araştırma üretimine, kaynak yatırımına ve aylık medeniyet mirasına katkı sağlar.',
  capitalPalace: 'Başkentte medeniyet mirası üretir; araştırma, yerel kalkınma ve ülkenin idare gideri hesabına katkı sağlar.',
  monument: 'Aylık medeniyet mirası ve araştırmaya katkı sağlar; işgal altında olmayan şehirde huzursuzluğun azalmasına yardımcı olur.',
  nationalMuseum: 'Aylık medeniyet mirası, araştırma ve yerel üretime katkı sağlar.',
  tradeHub: 'Kaynak yatırımına katkı sağlar ve ticaret koridorlarındaki pay hesabını etkiler.',
  supplyDepot: 'İkmal kapasitesine katkı sağlar; seviyesi başına ikmal kesintisine dayanma süresini 2 gün uzatır. Huzursuzluk ve yerel kalkınmaya da katkısı vardır.',
  shipyard: 'Kıyıda donanma gemisi üretimi için gereklidir; ticaret koridoruna, kaynak yatırımına ve kıyı savunmasına katkı sağlar.',
  mint: 'Kaynak yatırımına ve ülkenin mali hesaplarına katkı sağlar; inşa sonrası net gelir diğer gider ve çarpanlara bağlıdır.',
  granary: 'İnsan gücü havuzu, nüfus artışı ve kaynak yatırımına katkı sağlar. Gerçek katkı eyalet ve ülke koşullarına bağlıdır.',
};
