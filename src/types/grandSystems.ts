export type NavalAdmiralPortraitKey =
  | 'OTTOMAN_MED'
  | 'EUROPEAN_FLEET'
  | 'PACIFIC_ASIAN'
  | 'MODERN_NAVY';

export interface NavalAdmiral {
  id: string;
  name: string;
  title: string;
  portraitKey: NavalAdmiralPortraitKey;
  traitLabel: string;
  attackBonusPct: number;
  defenseBonusPct: number;
  speedBonusPct: number;
  moraleBonus: number;
  hireCost: number;
  hiredTick?: number;
}

export type GreatCanalId = 'SUEZ' | 'KIEL' | 'PANAMA';
export type RefugeePolicy = 'OPEN_DOORS' | 'BORDER_CONTROL';
