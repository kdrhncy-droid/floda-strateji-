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
} from '../../../types/game';
import { AiAggressivenessLevel } from '../../gameSettings';
import { getRealisticGeopoliticsModifiers } from '../../realisticGeopolitics';
import { PEACE_TRUCE_TICKS } from '../../core/diplomacyHelpers';
import { ensureNationValidCapital } from '../../capitalRelocationEngine';
import { evacuateInvalidStationedArmies } from '../../core/stationedArmyHelpers';
import {
  DomainActionPatch,
  prependNews,
} from '../diplomacyActionHelpers';
import {
  applyCoalitionTruces,
  cancelPostPeaceHostileOperations,
  settleRemainingWarOccupationsAndSieges,
} from '../peaceSettlementHelpers';
import {
  calculateWarPeaceBudget,
  type PeaceConferenceRequest,
} from '../peaceBudgetCalculator';

export interface PeaceConferenceContext {
  request: PeaceConferenceRequest;
  war: ActiveWar;
  playerNationId: string;
  playerNation: Nation;
  enemyNationId: string;
  enemy: Nation;
  tick: number;
  gameMode: GameModeId;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  battles?: ActiveBattle[];
  movements?: ArmyMovement[];
  newsEvents: WorldNewsEvent[];
  budgetInfo: ReturnType<typeof calculateWarPeaceBudget>;
  playerSideIds: string[];
  enemySideIds: string[];
  effectivePeaceScore: number;
  campaignDifficulty?: CampaignDifficulty;
  aiAggressiveness?: AiAggressivenessLevel;
}

export function resolveSeparatePeaceMode(
  ctx: PeaceConferenceContext
): DomainActionPatch {
  const {
    war,
    playerNationId,
    playerNation,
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
    enemySideIds,
  } = ctx;

  const nextNations = { ...nations };
  const nextTerritories = { ...territories };
  const workingRelations = { ...relations };

  // Restore only occupations between `playerNationId` and `enemySideIds`
  settleRemainingWarOccupationsAndSieges(
    nextTerritories,
    nextNations,
    [playerNationId],
    enemySideIds,
    new Set<string>(),
    wars.filter((w) => w.id !== war.id)
  );
  applyCoalitionTruces(
    workingRelations,
    [playerNationId],
    enemySideIds,
    tick + PEACE_TRUCE_TICKS
  );

  const updatedWarList = wars
    .map((w) => {
      if (w.id !== war.id) return w;
      const nextAtt = w.attackers.filter((id) => id !== playerNationId);
      const nextDef = w.defenders.filter((id) => id !== playerNationId);
      return {
        ...w,
        attackers: nextAtt,
        defenders: nextDef,
      };
    })
    .filter((w) => w.attackers.length > 0 && w.defenders.length > 0);

  const { nextMovements, nextBattles } = cancelPostPeaceHostileOperations(
    nextTerritories,
    [playerNationId],
    enemySideIds,
    updatedWarList,
    movements,
    battles
  );

  const leaderName =
    (budgetInfo.allyWarLeaderId && nations[budgetInfo.allyWarLeaderId]?.name) ||
    'Müttefik';
  const nextNews = prependNews(
    newsEvents,
    tick,
    gameMode,
    `Ayrı Ateşkes: ${playerNation.name} Savaştan Çekildi`,
    `${playerNation.name}, ${leaderName} liderliğindeki savaştan ayrı ateşkes imzalayarak çekildi.`,
    'PEACE'
  );

  evacuateInvalidStationedArmies({
    territories: nextTerritories,
    nations: nextNations,
    relations: workingRelations,
    wars: updatedWarList,
  });

  return {
    soundCue: 'treaty',
    nations: nextNations,
    territories: nextTerritories,
    relations: workingRelations,
    wars: updatedWarList,
    ...(nextMovements ? { movements: nextMovements } : {}),
    ...(nextBattles ? { battles: nextBattles } : {}),
    newsEvents: nextNews,
    toast: `${enemy.name} ile ayrı ateşkes imzalandı ve savaştan çekildiniz (${leaderName} savaşa devam ediyor).`,
  };
}

export function resolveWhitePeaceMode(
  ctx: PeaceConferenceContext
): DomainActionPatch {
  const {
    war,
    playerNation,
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
  } = ctx;

  const mods = getRealisticGeopoliticsModifiers(campaignDifficulty, aiAggressiveness);
  const requiredWhitePeaceScore = Math.max(25, 25 + mods.peaceResistanceBonus);

  if (effectivePeaceScore < requiredWhitePeaceScore) {
    return {
      soundCue: 'click',
      toast: `Savaş ilan edildikten hemen sonra barış yapılamaz! Barış anlaşması için Savaş Skorunda en az +${requiredWhitePeaceScore} önde olmalısınız (Mevcut: %${budgetInfo.warBalanceScore}).`,
    };
  }

  const nextNations = { ...nations };
  const nextTerritories = { ...territories };
  const workingRelations = { ...relations };

  settleRemainingWarOccupationsAndSieges(
    nextTerritories,
    nextNations,
    playerSideIds,
    enemySideIds,
    new Set<string>(),
    wars.filter((w) => w.id !== war.id)
  );
  applyCoalitionTruces(
    workingRelations,
    playerSideIds,
    enemySideIds,
    tick + PEACE_TRUCE_TICKS
  );

  const remainingWars = wars.filter((w) => w.id !== war.id);
  const { nextMovements, nextBattles } = cancelPostPeaceHostileOperations(
    nextTerritories,
    playerSideIds,
    enemySideIds,
    remainingWars,
    movements,
    battles
  );

  const nextNews = prependNews(
    newsEvents,
    tick,
    gameMode,
    `${war.name} — Galipsiz Barış`,
    `${playerNation.name} ile ${enemy.name} arasında sınırların korunması şartıyla Galipsiz Barış imzalandı.`,
    'PEACE'
  );

  evacuateInvalidStationedArmies({
    territories: nextTerritories,
    nations: nextNations,
    relations: workingRelations,
    wars: remainingWars,
  });

  return {
    soundCue: 'treaty',
    nations: nextNations,
    territories: nextTerritories,
    relations: workingRelations,
    wars: remainingWars,
    ...(nextMovements ? { movements: nextMovements } : {}),
    ...(nextBattles ? { battles: nextBattles } : {}),
    newsEvents: nextNews,
    toast: `${enemy.name} ile Galipsiz Barış imzalandı (90 gün ateşkes).`,
  };
}

export function resolveSurrenderMode(
  ctx: PeaceConferenceContext
): DomainActionPatch {
  const {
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
    playerSideIds,
    enemySideIds,
  } = ctx;

  const nextNations = { ...nations };
  const nextTerritories = { ...territories };
  const workingRelations = { ...relations };

  // Primary enemy (`enemyNationId`) keeps any player provinces occupied; secondary allies do NOT annex land,
  // and player returns all occupied enemy & secondary-ally provinces safely.
  let lostCount = 0;
  const surrenderedKeptIds = new Set<string>();
  Object.values(nextTerritories).forEach((t) => {
    if (!t || !t.isOccupied) return;
    const preOccOwner = t.occupiedFromId ?? t.coreOwnerId;
    if (t.ownerId === enemyNationId && preOccOwner === playerNationId) {
      lostCount++;
      surrenderedKeptIds.add(t.id);
      nextTerritories[t.id] = {
        ...t,
        isOccupied: false,
        occupiedById: undefined,
        occupiedFromId: undefined,
        siege: null,
        assimilation: t.coreOwnerId === enemyNationId ? 100 : 25,
      };
    }
  });

  settleRemainingWarOccupationsAndSieges(
    nextTerritories,
    nextNations,
    playerSideIds,
    enemySideIds,
    surrenderedKeptIds,
    wars.filter((w) => w.id !== war.id)
  );

  const indemnity = Math.round(Math.max(150, playerNation.treasury * 0.3));
  const remainingPlayerProvs = Object.values(nextTerritories).filter(
    (t) => t && t.ownerId === playerNationId
  );
  const stillOccupiedByOthers = Object.values(nextTerritories).some(
    (t) => t && t.isOccupied && (t.occupiedFromId ?? t.coreOwnerId) === playerNationId
  );
  const playerEliminated = remainingPlayerProvs.length === 0 && !stillOccupiedByOthers;

  let nextPlayerNation: Nation = {
    ...nextNations[playerNationId],
    treasury: Math.max(0, nextNations[playerNationId].treasury - indemnity),
    stability: Math.max(15, nextNations[playerNationId].stability - 10),
    isEliminated: playerEliminated,
  };
  if (!playerEliminated) {
    const capCheck = ensureNationValidCapital(nextPlayerNation, nextTerritories);
    nextPlayerNation = capCheck.nation;
    if (capCheck.territoriesChanged) {
      Object.assign(nextTerritories, capCheck.territoriesChanged);
    }
  }
  nextNations[playerNationId] = nextPlayerNation;
  nextNations[enemyNationId] = {
    ...nextNations[enemyNationId],
    treasury: nextNations[enemyNationId].treasury + indemnity,
  };

  applyCoalitionTruces(
    workingRelations,
    playerSideIds,
    enemySideIds,
    tick + PEACE_TRUCE_TICKS
  );

  const remainingWars = wars.filter((w) => w.id !== war.id);
  const { nextMovements, nextBattles } = cancelPostPeaceHostileOperations(
    nextTerritories,
    playerSideIds,
    enemySideIds,
    remainingWars,
    movements,
    battles
  );

  const nextNews = prependNews(
    newsEvents,
    tick,
    gameMode,
    `${playerNation.name} Ateşkes Şartlarını Kabul Etti`,
    `${playerNation.name}, ${enemy.name} karşısında teslim şartlarını kabul etti (${indemnity} Altın tazminat${lostCount > 0 ? `, ${lostCount} eyalet kaybı` : ''}).`,
    'PEACE'
  );

  evacuateInvalidStationedArmies({
    territories: nextTerritories,
    nations: nextNations,
    relations: workingRelations,
    wars: remainingWars,
  });

  return {
    soundCue: 'defeat',
    nations: nextNations,
    territories: nextTerritories,
    relations: workingRelations,
    wars: remainingWars,
    ...(nextMovements ? { movements: nextMovements } : {}),
    ...(nextBattles ? { battles: nextBattles } : {}),
    newsEvents: nextNews,
    toast: `${enemy.name} ile teslim antlaşması imzalandı (-${indemnity} Altın).`,
  };
}
