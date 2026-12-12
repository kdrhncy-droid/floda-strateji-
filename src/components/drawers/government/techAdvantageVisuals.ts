import type { TechAdvantageId } from '../../../types/game';

/**
 * Teknoloji avantajı kartlarının görsel dili (v1.7.12).
 *
 * Amaç: eski tasarımda her avantaj 5 küçük kare fotoğraftan oluşuyordu (12 × 5 = 60
 * pul boyutunda görsel). Yeni tasarım tek bir "aile" rengi, tek bir büyük amblem ve
 * 5 kademelik bir ray kullanıyor: kademe ilerlemesi ilk bakışta okunuyor, görsel
 * gürültü azalıyor.
 */

export type TechAdvantageFamily = 'ECONOMY' | 'MILITARY' | 'ADMINISTRATION' | 'SCIENCE';

export interface TechAdvantageAccent {
  /** Kenarlık / çerçeve rengi */
  border: string;
  /** Rozet ve pips dolgusu */
  fill: string;
  /** Kartın sol üstüne vuran çok hafif renk yıkaması */
  wash: string;
  /** Yükselt butonunun dolgusu */
  button: string;
  /** Metin vurgusu */
  text: string;
  /** Kısa aile etiketi */
  label: string;
}

export const TECH_FAMILY_ACCENTS: Record<TechAdvantageFamily, TechAdvantageAccent> = {
  ECONOMY: {
    border: 'rgba(202, 161, 90, 0.45)',
    fill: '#e0b86e',
    wash: 'rgba(202, 161, 90, 0.10)',
    button: '#b8860b',
    text: '#f0c775',
    label: 'İktisat',
  },
  MILITARY: {
    border: 'rgba(190, 96, 74, 0.45)',
    fill: '#d97757',
    wash: 'rgba(190, 96, 74, 0.12)',
    button: '#9c3f2b',
    text: '#f0a184',
    label: 'Ordu',
  },
  ADMINISTRATION: {
    border: 'rgba(120, 150, 196, 0.42)',
    fill: '#8fb0dc',
    wash: 'rgba(120, 150, 196, 0.10)',
    button: '#3f5f8f',
    text: '#a9c4e8',
    label: 'Divan',
  },
  SCIENCE: {
    border: 'rgba(126, 178, 152, 0.42)',
    fill: '#7fb89a',
    wash: 'rgba(126, 178, 152, 0.10)',
    button: '#3d6d59',
    text: '#a2d6bb',
    label: 'İlim',
  },
};

/** Kademe başına kazanç etiketi (motor değerleriyle bire bir). */
export function getTierEmeraldBonusLabel(id: TechAdvantageId, tier: number): string {
  switch (id) {
    case 'TAX_PRODUCTION':
      return `+%${tier * 4}`;
    case 'ARMY_DISCIPLINE': {
      const pct = tier * 3.5;
      return `+%${Number.isInteger(pct) ? pct : pct.toFixed(1)}`;
    }
    case 'SIEGE_SPEED':
      return `+%${tier * 8}`;
    case 'CONSTRUCTION_EFFICIENCY':
      return `-%${tier * 5}`;
    case 'MANPOWER_GROWTH':
      return `+%${tier * 6}`;
    case 'ASSIMILATION_SPEED':
      return `+%${tier * 12}`;
    case 'DIPLOMATIC_REPUTATION':
      return `+%${tier * 12}`;
    case 'RESEARCH_CAP':
      return `+${tier * 18}`;
    case 'DIPLOMATIC_CAPACITY':
      return `+${tier} İttifak`;
    case 'ENERGY_GRID_MASTERY':
      return `+%${tier * 8} Enerji`;
    case 'ARMY_LOGISTICS_UPKEEP':
      return `-%${tier * 5} Bakım`;
    case 'CONSTRUCTION_CAPACITY':
      return `+${tier} Şantiye`;
    case 'RESEARCH_ACCELERATION':
      return `+%${tier * 5} Bilim`;
    case 'MAX_CAPITAL_LEVEL':
    case 'MAX_MILITARY_ACADEMY_LEVEL':
    case 'MAX_LOGISTICS_LEVEL':
    case 'MAX_JUSTICE_PALACE_LEVEL':
    case 'MAX_CONSTRUCTION_OFFICE_LEVEL':
      return `+${tier * 2} Sv`;
    default:
      return `+${tier}`;
  }
}
