import type { EquipmentDoctrineId } from '../../../types/game';
import equipBalancedImg from '../../../assets/images/equip_balanced_1798485920970.jpg';
import equipArmorImg from '../../../assets/images/equip_armor_1798485921260.jpg';
import equipInfantryImg from '../../../assets/images/equip_infantry_1798485924334.jpg';
import equipAirArtilleryImg from '../../../assets/images/equip_air_artillery_1798485925257.jpg';
import equipAntiArmorImg from '../../../assets/images/equip_anti_armor_1798485924486.jpg';

export const EQUIPMENT_ARTWORK = {
  light: equipInfantryImg,
  heavy: equipArmorImg,
  balanced: equipBalancedImg,
  airArtillery: equipAirArtilleryImg,
  antiArmor: equipAntiArmorImg,
} as const;

export const DOCTRINE_ARTWORK: Record<EquipmentDoctrineId, string> = {
  BALANCED: equipBalancedImg,
  ARMOR_SPEARHEAD: equipArmorImg,
  INFANTRY_FIREPOWER: equipInfantryImg,
  AIR_ARTILLERY_DOMINANCE: equipAirArtilleryImg,
  ANTI_ARMOR_DEFENSE: equipAntiArmorImg,
};

export interface DoctrinePlainGuide {
  effectLine: string;
  whenToPick: string;
}

export const DOCTRINE_PLAIN_GUIDE: Record<EquipmentDoctrineId, DoctrinePlainGuide> = {
  BALANCED: {
    effectLine: 'Hafif ve ağır silah dengeli üretilir; karma orduya bonus verir.',
    whenToPick: 'Kararsızsan veya her cephede dengeli oynamak istiyorsan.',
  },
  ARMOR_SPEARHEAD: {
    effectLine: 'Ağır silah üretimi +%25 artar; tankların/ağır süvarin hattı yarar.',
    whenToPick: 'Ovada hızlı saldırı ve yarma harekâtı yaparken.',
  },
  INFANTRY_FIREPOWER: {
    effectLine: 'Hafif silah üretimi +%25 artar; piyaden dağ ve şehirde çok sert vurur.',
    whenToPick: 'Kalabalık piyade ordusuyla dağlık/şehirli bölgelere girerken.',
  },
  AIR_ARTILLERY_DOMINANCE: {
    effectLine: 'Ağır silah üretimi +%25 artar; hava ve topçu düşman moralini kırar.',
    whenToPick: 'SİHA, uçak veya topçuyla uzaktan düşmanı yıpratırken.',
  },
  ANTI_ARMOR_DEFENSE: {
    effectLine: 'Zırh delme ve hava savunma zirveye çıkar; dev orduları durdurur.',
    whenToPick: 'Az askerle güçlü tank/hava ordularına karşı savunmadayken.',
  },
};
