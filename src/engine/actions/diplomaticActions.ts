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
} from '../../types/game';
import { getOrCreateRelation, relationKey } from '../core/diplomacyHelpers';
import type { DomainActionPatch } from './diplomacyActionHelpers';
import type { DiplomaticActionContext } from './diplomacy/diplomacyActionContext';
import {
  calculateMilitaryAccessOfferCost,
  evaluateMilitaryAccessUltimatumStrength,
  handleRelationsAndAccessAction,
} from './diplomacy/relationsAndAccessActions';
import { handlePactsAndTradeAction } from './diplomacy/pactsAndTradeActions';
import {
  calculateVassalAnnexCost,
  handleVassalAndWarDeclarationAction,
} from './diplomacy/vassalAndWarDeclarationActions';
import { handleEspionageAction } from './diplomacy/espionageActions';
import { handleMilitaryBaseAction } from './diplomacy/militaryBaseActions';

export {
  calculateMilitaryAccessOfferCost,
  calculateVassalAnnexCost,
  evaluateMilitaryAccessUltimatumStrength,
};

export function executeDiplomaticActionDomain(params: {
  targetNationId: string;
  action: DiplomaticActionType;
  playerNationId: string;
  totalPlayerGarrison: number;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements?: ArmyMovement[];
  newsEvents: WorldNewsEvent[];
  calledAllyIds?: string[];
  casusBelli?: CasusBelliOption;
  campaignDifficulty?: import('../../types/game').CampaignDifficulty;
  aiAggressiveness?: import('../gameSettings').AiAggressivenessLevel;
}): DomainActionPatch {
  const {
    targetNationId,
    action,
    playerNationId,
    totalPlayerGarrison,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    movements = [],
    newsEvents,
    calledAllyIds,
    casusBelli,
    campaignDifficulty,
    aiAggressiveness,
  } = params;

  const playerNation = nations[playerNationId];
  const target = nations[targetNationId];
  if (!playerNation || !target) return {};

  const ctx: DiplomaticActionContext = {
    targetNationId,
    action,
    playerNationId,
    playerNation,
    target,
    key: relationKey(playerNationId, targetNationId),
    currentRel: getOrCreateRelation(relations, playerNationId, targetNationId),
    totalPlayerGarrison,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    movements,
    newsEvents,
    calledAllyIds,
    casusBelli,
    campaignDifficulty,
    aiAggressiveness,
  };

  return (
    handleRelationsAndAccessAction(ctx) ??
    handleMilitaryBaseAction(ctx) ??
    handlePactsAndTradeAction(ctx) ??
    handleVassalAndWarDeclarationAction(ctx) ??
    handleEspionageAction(ctx) ??
    {}
  );
}
