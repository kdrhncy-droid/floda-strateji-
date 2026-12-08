import {
  ActiveWar,
  ArmyMovement,
  CrisisEventDefinition,
  DiplomaticRelation,
  Nation,
  PendingWarMoveRequest,
  RecruitFeedbackEvent,
  SeaArmy,
  SpeedLevel,
  Territory,
  WarAnnouncement,
  WorldNewsEvent,
} from '../../types/game';

export type EmpireSoundCue =
  | 'build'
  | 'treaty'
  | 'recruit'
  | 'warHorn'
  | 'warDrum'
  | 'march'
  | 'click'
  | 'coin'
  | 'victory'
  | 'defeat';

export interface EmpireActionPatch {
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  territories?: Record<string, Territory>;
  wars?: ActiveWar[];
  movements?: ArmyMovement[];
  seaArmies?: SeaArmy[];
  newsEvents?: WorldNewsEvent[];
  activeCrisis?: CrisisEventDefinition | null;
  armyOrderSourceId?: string | null;
  selectedSeaArmyId?: string | null;
  seaArmyOrderSourceId?: string | null;
  pendingWarMove?: PendingWarMoveRequest | null;
  speed?: SpeedLevel;
  recruitFeedback?: RecruitFeedbackEvent;
  warAnnouncement?: WarAnnouncement;
  soundCue?: EmpireSoundCue;
  toastMessage?: string;
}

export const MIN_MARCH_TROOPS = 1;

export function computeSendableTroops(garrison: number): number {
  const g = Math.max(0, Math.floor(garrison || 0));
  if (g < MIN_MARCH_TROOPS) return 0;
  return g;
}
