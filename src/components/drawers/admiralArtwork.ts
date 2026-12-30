import type { NavalAdmiralPortraitKey } from '../../types/game';

const ADMIRAL_PORTRAIT_URLS: Record<NavalAdmiralPortraitKey, string> = {
  OTTOMAN_MED: new URL(
    '../../assets/images/admiral_ottoman_mediterranean_1798629811251.jpg',
    import.meta.url
  ).href,
  EUROPEAN_FLEET: new URL(
    '../../assets/images/admiral_european_fleet_1798629810326.jpg',
    import.meta.url
  ).href,
  PACIFIC_ASIAN: new URL(
    '../../assets/images/admiral_pacific_asian_1798629812547.jpg',
    import.meta.url
  ).href,
  MODERN_NAVY: new URL(
    '../../assets/images/admiral_modern_navy_1798629809615.jpg',
    import.meta.url
  ).href,
};

export function getAdmiralPortraitUrl(key: NavalAdmiralPortraitKey): string {
  return ADMIRAL_PORTRAIT_URLS[key] || ADMIRAL_PORTRAIT_URLS.EUROPEAN_FLEET;
}
