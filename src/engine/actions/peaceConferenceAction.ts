import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  CampaignDifficulty,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import { AiAggressivenessLevel } from '../gameSettings';
import { DomainActionPatch } from './diplomacyActionHelpers';
import {
  calculateWarPeaceBudget,
  type PeaceConferenceRequest,
} from './peaceBudgetCalculator';
import {
  resolveSeparatePeaceMode,
  resolveSurrenderMode,
  resolveWhitePeaceMode,
  type PeaceConferenceContext,
} from './peace/peaceConferenceSimpleModes';
import { resolvePeaceDemandsMode } from './peace/peaceConferenceDemandsMode';

export function resolvePeaceConferenceDomain(params: {
  request: PeaceConferenceRequest;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  movements?: ArmyMovement[];
  newsEvents: WorldNewsEvent[];
  campaignDifficulty?: CampaignDifficulty;
  aiAggressiveness?: AiAggressivenessLevel;
  allowEnemyAllianceLand?: boolean;
}): DomainActionPatch {
  const {
    request,
    playerNationId,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    battles,
    movements,
    newsEvents,
    campaignDifficulty,
    aiAggressiveness,
    allowEnemyAllianceLand,
  } = params;

  const war = wars.find((w) => w.id === request.warId);
  const playerNation = nations[playerNationId];
  if (!war || !playerNation) return {};
  if (
    !war.attackers.includes(playerNationId) &&
    !war.defenders.includes(playerNationId) &&
    war.attackerId !== playerNationId &&
    war.defenderId !== playerNationId
  ) {
    return { toast: 'Katılmadığınız bir savaş için barış imzalayamazsınız.' };
  }

  const budgetInfo = calculateWarPeaceBudget(
    war,
    playerNationId,
    territories,
    undefined,
    { nations, gameMode, allowEnemyAllianceLand }
  );
  const {
    signedWarScore,
    warBalanceScore,
    enemyNationId,
    isPlayerAttackerSide,
    isPlayerWarLeader,
  } = budgetInfo;

  const enemy = nations[enemyNationId];
  if (!enemy) return {};

  const playerSideIds = Array.from(
    new Set([
      playerNationId,
      ...(isPlayerAttackerSide ? war.attackers : war.defenders),
    ])
  );
  const enemySideIds = Array.from(
    new Set([
      enemyNationId,
      ...(isPlayerAttackerSide ? war.defenders : war.attackers),
    ])
  );

  const effectivePeaceScore = Math.max(warBalanceScore, signedWarScore);

  if (request.mode === 'SEPARATE_PEACE' && isPlayerWarLeader) {
    return {
      toast:
        'Savaş lideri ayrı ateşkesle savaştan çekilemez; genel barış yapmalıdır.',
    };
  }

  const ctx: PeaceConferenceContext = {
    request,
    war,
    playerNationId,
    playerNation,
    enemyNationId,
    enemy,
    tick,
    gameMode,
    nations,
    territories,
    relations,
    wars,
    battles,
    movements,
    newsEvents,
    budgetInfo,
    playerSideIds,
    enemySideIds,
    effectivePeaceScore,
    campaignDifficulty,
    aiAggressiveness,
  };

  if (
    request.mode === 'SEPARATE_PEACE' ||
    (!isPlayerWarLeader && request.mode === 'WHITE_PEACE')
  ) {
    return resolveSeparatePeaceMode(ctx);
  }

  if (request.mode === 'WHITE_PEACE') {
    return resolveWhitePeaceMode(ctx);
  }

  if (request.mode === 'SURRENDER') {
    return resolveSurrenderMode(ctx);
  }

  return resolvePeaceDemandsMode(ctx);
}
