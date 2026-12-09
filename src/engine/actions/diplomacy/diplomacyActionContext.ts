import type {
  ActiveWar,
  ArmyMovement,
  CasusBelliOption,
  DiplomaticActionType,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../../types/game';

export interface DiplomaticActionContext {
  targetNationId: string;
  action: DiplomaticActionType;
  playerNationId: string;
  playerNation: Nation;
  target: Nation;
  key: string;
  currentRel: DiplomaticRelation;
  totalPlayerGarrison: number;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  newsEvents: WorldNewsEvent[];
  calledAllyIds?: string[];
  casusBelli?: CasusBelliOption;
  campaignDifficulty?: import('../../../types/game').CampaignDifficulty;
  aiAggressiveness?: import('../../gameSettings').AiAggressivenessLevel;
}
