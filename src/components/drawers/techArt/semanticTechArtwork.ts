import { GameModeId, TechArtKey, TechBranch } from '../../../types/game';
import { TechArtAssetId } from './techArtAssets';

export type TechArtworkProfile =
  | 'HISTORICAL_1440'
  | 'INDUSTRIAL_1876'
  | 'WW2_1934'
  | 'MODERN_2026';

export function resolveTechArtworkProfile(
  gameMode?: GameModeId | string
): TechArtworkProfile {
  if (gameMode === 'STANDARD_2026') return 'MODERN_2026';
  if (gameMode === 'WW2_1934') return 'WW2_1934';
  if (gameMode === 'SICK_MAN_1876') return 'INDUSTRIAL_1876';
  return 'HISTORICAL_1440';
}

export interface SemanticTechDescriptor {
  id?: string;
  name?: string;
  shortTitle?: string;
  description?: string;
  effectLabel?: string;
  artKey?: TechArtKey;
  branch?: TechBranch;
  tier?: number;
}

/**
 * Mode-aware semantic fallback resolver for any tech without an explicit curated entry.
 * Mirrors keyword semantics while strictly respecting scenario era bands (never returns
 * medieval halberdiers/cannons/galleys for modern or WW2 scenarios, and never returns
 * military combat units for SCIENCE technologies).
 */
export function resolveSemanticTechAssetId(
  tech: SemanticTechDescriptor,
  profile: TechArtworkProfile
): TechArtAssetId {
  const text = `${tech.name ?? ''} ${tech.shortTitle ?? ''} ${tech.description ?? ''} ${tech.effectLabel ?? ''}`.toLocaleLowerCase('tr-TR');
  const branch = tech.branch ?? 'SCIENCE';
  const tier = tech.tier ?? 1;
  const isModern =
    profile === 'MODERN_2026' ||
    (profile === 'HISTORICAL_1440' && tier >= 9) ||
    (profile === 'WW2_1934' && tier >= 9);
  const isIndustrialOrLater =
    profile !== 'HISTORICAL_1440' || tier >= 7;

  // SCIENCE: strictly non-military academic/lab/energy/space visuals
  if (branch === 'SCIENCE') {
    if (/(kuantum|yapay zek|süperbilgisayar|bilgisayar|çip|yarı iletken|elektronik|veri|kript)/.test(text)) {
      return isModern || profile === 'WW2_1934' ? 'techModernQuantumLab' : 'investScienceAcademy';
    }
    if (/(füzyon|nükleer|atom|reaktör|elektrik|enerji|türbin|hidroelektrik|süper iletken)/.test(text)) {
      return isIndustrialOrLater ? 'techModernFusionGrid' : 'techEngineeringPress';
    }
    if (/(uydu|yörünge|uzay|stratosfer|roket)/.test(text)) {
      return isIndustrialOrLater ? 'techOrbitalComms' : 'techObservatoryScience';
    }
    if (/(tıp|sağlık|biyo|genom|aşı|penisilin|cerrahi|hıfzıssıhha|şifahane)/.test(text)) {
      return isIndustrialOrLater ? 'techModernBiotechLab' : 'techAlchemyChemistry';
    }
    if (/(harita|usturlab|hidrografi|keşif|radar)/.test(text)) {
      return 'techCartographyAtlas';
    }
    if (/(otomasyon|robot|nano|malzeme|metalurji|çelik|alaşım|mühendislik)/.test(text)) {
      return isModern ? 'techModernMegaIndustry' : 'bldFoundry';
    }
    if (/(medrese|sahn|külliye)/.test(text) && !isIndustrialOrLater) {
      return 'bldMadrasa';
    }
    return isModern ? 'techModernQuantumLab' : 'investScienceAcademy';
  }

  // MILITARY: strictly era-matched land, naval, air, and missile paintings
  if (branch === 'MILITARY') {
    if (/(siha|iha|otonom sürü|drone)/.test(text)) {
      return 'unitEra4Ucav';
    }
    if (/(nükleer|atom bomba|balistik|icbm|kıtalararası|hipersonik|v-2)/.test(text)) {
      return 'techModernIcbmMissile';
    }
    if (/(gök kubbe|füze savunma|hava savunma|hayalet|jet|uçaksavar|radar|tayyare|bombardıman|hava kuvvet)/.test(text)) {
      return 'techModernAirDefense';
    }
    if (/(roket|katyuşa|seyir füze|füze)/.test(text)) {
      return 'unitRocketMlrs';
    }
    if (/(uçak gemisi|okyanus donanma|nükleer tahrik)/.test(text)) {
      return 'shipEra4Heavy';
    }
    if (/(donanma|deniz|filo|kadırga|kalyon|dretnot|drednot|muhrip|fırkateyn|kruvazör|denizaltı|amfibi|hücumbot)/.test(text)) {
      if (isModern) return 'shipEra4Heavy';
      if (isIndustrialOrLater) return 'shipEra3Heavy';
      return tier <= 2 ? 'shipEra1Fast' : 'shipEra1Ranged';
    }
    if (/(tank|zırhlı|mekanize|yıldırım)/.test(text)) {
      return isModern ? 'unitEra4Mbt' : 'unitEra3Tank';
    }
    if (/(lojistik|ikmal|sıhhiye|hava köprüsü|kamyon)/.test(text)) {
      return 'unitMedicLogistics';
    }
    if (/(uydu|yörünge|uzay)/.test(text)) {
      return 'techOrbitalComms';
    }
    if (/(kale|hisar|tabya|tahkimat|korunak|savunma|kalkan)/.test(text)) {
      if (isModern) return 'techModernAirDefense';
      if (profile === 'WW2_1934') return 'unitAntitank';
      return profile === 'INDUSTRIAL_1876' || tier >= 4 ? 'flodaSiegeBastion' : 'techCitadelFortress';
    }
    if (/(topçu|obüs|kuşatma|şahi|humbara|havan)/.test(text)) {
      if (isModern) return 'unitRocketMlrs';
      if (isIndustrialOrLater) return 'unitEra3Artillery';
      return tier <= 3 ? 'unitSahiCannon' : 'techSiegeArtillery';
    }
    if (isModern) return 'unitEra4Commando';
    if (profile === 'WW2_1934') return 'unitEra3Tank';
    if (isIndustrialOrLater) return 'unitEra3Infantry';
    return tier <= 2 ? 'unitEra1Infantry' : 'techInfantryRanks';
  }

  // ECONOMY
  if (branch === 'ECONOMY') {
    if (/(robot|otomasyon|endüstri 5|mega fabrika|seri montaj|havacılık)/.test(text)) {
      return 'techModernMegaIndustry';
    }
    if (/(füzyon|elektrik|enerji şebeke|hidroelektrik)/.test(text)) {
      return 'techModernFusionGrid';
    }
    if (/(demiryolu|şimendifer|hızlı tren|otoyol)/.test(text)) {
      return 'techSteamRailway';
    }
    if (/(petrol|petrokimya|rafineri|boru hat)/.test(text)) {
      return 'resOil';
    }
    if (/(kömür|maden|cevher|nadir toprak|krom)/.test(text)) {
      return 'resCoal';
    }
    if (/(tarım|ziraat|hububat|gıda|traktör|sulama)/.test(text)) {
      return 'techAgricultureHarvest';
    }
    if (/(liman|tersane|deniz ticaret|vapur|okyanus)/.test(text)) {
      return 'bldShipyard';
    }
    if (/(fabrika|sanayi|döküm|çelik|imalat)/.test(text)) {
      return isModern ? 'techModernMegaIndustry' : 'bldFoundry';
    }
    if (/(banka|hazine|vergi|finans|borsa|rezerv|tahvil|enflasyon|sikke|akçe)/.test(text)) {
      return isIndustrialOrLater ? 'investTaxTreasury' : 'techTreasuryMint';
    }
    if (/(ipek|baharat|kervan|bedesten|lonca)/.test(text) && !isIndustrialOrLater) {
      return 'techSilkTrade';
    }
    return isModern ? 'legacyEconomy' : 'investLogistics';
  }

  // ADMINISTRATION
  if (/(yapay zek|dijital|e-devlet|istatistik)/.test(text) && isModern) {
    return 'techModernQuantumLab';
  }
  if (/(diplomasi|elçilik|hariciye|pakt|konsey|kongre|ahidnâme|sefaret|barış)/.test(text)) {
    return 'legacyDiplomacy';
  }
  if (/(seferberlik|müdafaa|kura|redif|tımar|güvenlik|kriz)/.test(text)) {
    return 'flodaWarRoom';
  }
  if (/(imar|şehircilik|kentsel|mimar|altyapı|belediye)/.test(text)) {
    return 'investCapitalCity';
  }
  if (/(hukuk|kanun|anayasa|kadı|adalet|meşrutiyet)/.test(text)) {
    return 'investJusticePalace';
  }
  if (/(arşiv|tahrir|kadastro|tapu)/.test(text)) {
    return 'techRoyalArchives';
  }
  return isIndustrialOrLater ? 'legacyAdmin' : 'techImperialCourt';
}
