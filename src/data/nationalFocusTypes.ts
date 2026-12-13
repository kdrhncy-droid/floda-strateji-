import type { AiPersonality, BuildingType, IdeologyId } from '../types/game';

export type NationalFocusBranch =
  | 'INDUSTRIAL'
  | 'DOCTRINE'
  | 'NAVAL_AIR'
  | 'STATECRAFT'
  | 'HISTORICAL';

export interface NationalFocusReward {
  treasuryGold?: number;
  equipmentLight?: number;
  equipmentHeavy?: number;
  manpower?: number;
  stability?: number;
  inflationDelta?: number;
  legacyPoints?: number;
  diplomaticPoints?: number;
  techAdvantagePoints?: number;
  aggressiveExpansionDelta?: number;
  warExhaustionDelta?: number;
  militaryAcademyTierDelta?: number;
  grantBuilding?: {
    building: BuildingType;
    levels: number;
  };
}

export interface NationalFocusPassiveBonuses {
  productionPct?: number;
  taxPct?: number;
  tradePct?: number;
  militaryProdPct?: number;
  constructionSpeedPct?: number;
  supplyCapPct?: number;
  combatPowerPct?: number;
  manpowerCapPct?: number;
  researchPct?: number;
  armyUpkeepReductionPct?: number;
}

export interface NationalFocusTerritorialDemand {
  provinceIds?: string[];
  annexNationId?: string;
  targetNationId?: string;
  peacefulYieldChanceBias?: number;
  warOnRefusal?: boolean;
  grantCore?: boolean;
  regionLabel: string;
}

export interface NationalFocusGeopoliticalEffect {
  shiftIdeology?: IdeologyId;
  setAiPersonality?: AiPersonality;
  joinAllianceWithNationIds?: string[];
  signNonAggressionWithNationIds?: string[];
  breakAlliancesWithNationIds?: string[];
  relationAdjustments?: Array<{ nationId: string; delta: number }>;
  territorialDemands?: NationalFocusTerritorialDemand[];
  declareWarOnNationIds?: string[];
  warTitle?: string;
  headline?: string;
}

export interface NationalFocusRiskWarning {
  label: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  chancePct: number;
  title: string;
  penaltySummary: string;
  penalty: Partial<NationalFocusReward>;
}

export interface NationalFocusDef {
  id: string;
  branch: NationalFocusBranch;
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  gridCol: number;
  gridRow: number;
  title: string;
  subtitle: string;
  durationDays: number;
  prerequisites: string[];
  prerequisiteGroups?: string[][];
  crossBranchSources?: NationalFocusBranch[];
  mutuallyExclusiveGroup?: string;
  anyPrerequisite?: boolean;
  upfrontTreasuryCost?: number;
  riskWarning?: NationalFocusRiskWarning;
  effectSummary: string;
  instantReward: NationalFocusReward;
  passiveBonus: NationalFocusPassiveBonuses;
  geopolitics?: NationalFocusGeopoliticalEffect;
  aiPreferredMinTick?: number;
  aiAvoidWhileAtWar?: boolean;
  aiWeightBoost?: number;
}

export const FOCUS_BRANCH_META: Record<
  NationalFocusBranch,
  {
    label: string;
    subtitle: string;
    accentText: string;
    accentBorder: string;
    badgeBg: string;
  }
> = {
  HISTORICAL: {
    label: 'Tarihsel Yol',
    subtitle: 'Devlete ve döneme özgü millî strateji hamleleri',
    accentText: 'text-[#f0c975]',
    accentBorder: 'border-[#caa15a]/50',
    badgeBg: 'bg-[#2a2013]',
  },
  INDUSTRIAL: {
    label: 'Sanayi & Teçhizat',
    subtitle: 'Fabrika, Tophâne ve cephe teçhizat üretimi',
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-500/45',
    badgeBg: 'bg-amber-950/35',
  },
  DOCTRINE: {
    label: 'Askerî Doktrin',
    subtitle: 'İkmal, insan gücü ve muharebe gücü',
    accentText: 'text-rose-300',
    accentBorder: 'border-rose-500/45',
    badgeBg: 'bg-rose-950/35',
  },
  NAVAL_AIR: {
    label: 'Donanma & Hava',
    subtitle: 'Tersane, konvoy koruması ve deniz-hava hâkimiyeti',
    accentText: 'text-cyan-300',
    accentBorder: 'border-cyan-500/45',
    badgeBg: 'bg-cyan-950/35',
  },
  STATECRAFT: {
    label: 'Devlet & Diplomasi',
    subtitle: 'Hazine, ticaret, istikrar ve araştırma',
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-500/45',
    badgeBg: 'bg-sky-950/35',
  },
};
