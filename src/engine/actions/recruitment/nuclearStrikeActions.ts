import {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../../../types/game';
import {
  adjustAggressiveExpansionGain,
  evaluateWorldCoalitionAt100AE,
  formatGameDate,
  isAtWar,
} from '../../simulationEngine';
import { EmpireActionPatch } from '../empireActionTypes';

export const NUCLEAR_STRIKE_GOLD_COST = 1500;
export const NUCLEAR_STRIKE_COOLDOWN_DAYS = 15;

export function launchNuclearStrikeDomain(params: {
  territoryId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerNationId: string;
  tick?: number;
  gameMode?: GameModeId;
  newsEvents?: WorldNewsEvent[];
}): EmpireActionPatch {
  const {
    territoryId,
    territories,
    nations,
    relations,
    wars,
    playerNationId,
    tick = 0,
    gameMode = 'EMPIRES_1440',
    newsEvents = [],
  } = params;

  const player = nations[playerNationId];
  const target = territories[territoryId];
  if (!player || !target) return {};

  if (!player.unlockedTechs?.includes('mil_10')) {
    return {
      toastMessage:
        'Nükleer Füze fırlatmak için Çağ X "2026 Nükleer Füze Doktrini" teknolojisini açmalısınız!',
    };
  }
  if (target.ownerId === playerNationId) {
    return { toastMessage: 'Kendi şehrinize nükleer füze fırlatamazsınız.' };
  }
  if (!isAtWar(wars, playerNationId, target.ownerId)) {
    return {
      toastMessage: 'Nükleer füze yalnızca aktif savaş halindeki düşman şehirlerine fırlatılabilir.',
    };
  }

  const lastStrike = player.lastNuclearStrikeTick;
  if (
    typeof lastStrike === 'number' &&
    tick - lastStrike < NUCLEAR_STRIKE_COOLDOWN_DAYS
  ) {
    const rem = Math.max(1, NUCLEAR_STRIKE_COOLDOWN_DAYS - (tick - lastStrike));
    return {
      toastMessage: `Stratejik füze siloları yeniden yükleniyor (${rem} gün kaldı).`,
    };
  }

  if (player.treasury < NUCLEAR_STRIKE_GOLD_COST) {
    return {
      toastMessage: `Nükleer füze ateşlemek için ${NUCLEAR_STRIKE_GOLD_COST.toLocaleString('tr-TR')} Altın gerekli.`,
    };
  }

  const enemy = nations[target.ownerId];
  const prevGarrison = target.garrison || 0;
  const remainingGarrison = Math.max(0, Math.round(prevGarrison * 0.22));
  const casualties = Math.max(0, prevGarrison - remainingGarrison);
  const curUnits = target.units || { infantry: prevGarrison, armor: 0, airDrone: 0 };

  const curBld = target.buildings;
  const damagedBuildings = {
    ...curBld,
    factory: Math.max(0, (curBld.factory || 0) - 1),
    barracks: Math.max(0, (curBld.barracks || 0) - 1),
    fortress: Math.max(0, (curBld.fortress || 0) - 1),
    tradeHub: Math.max(0, (curBld.tradeHub || 0) - 1),
    armyHearth: Math.max(0, (curBld.armyHearth || 0) - 1),
  };

  const nextTerritories: Record<string, Territory> = {
    ...territories,
    [territoryId]: {
      ...target,
      garrison: remainingGarrison,
      units: {
        infantry: Math.round((curUnits.infantry || 0) * 0.22),
        armor: Math.round((curUnits.armor || 0) * 0.22),
        airDrone: Math.round((curUnits.airDrone || 0) * 0.22),
      },
      castleWallHp: 0,
      buildings: damagedBuildings,
      unrest: Math.min(100, (target.unrest || 0) + 40),
    },
  };

  const aeGain = adjustAggressiveExpansionGain(player, 18);
  const updatedPlayer: Nation = {
    ...player,
    treasury: player.treasury - NUCLEAR_STRIKE_GOLD_COST,
    lastNuclearStrikeTick: tick,
    aggressiveExpansion: Math.min(
      100,
      Number(((player.aggressiveExpansion || 0) + aeGain).toFixed(1))
    ),
  };

  const nextNations: Record<string, Nation> = {
    ...nations,
    [playerNationId]: updatedPlayer,
  };

  const nextNews: WorldNewsEvent[] = [
    {
      id: `news_nuke_${Date.now()}`,
      tick,
      dateStr: formatGameDate(tick, gameMode),
      title: `NÜKLEER FÜZE SALDIRISI: ${target.name} Vuruldu!`,
      description: `${player.name}, ${enemy?.name || 'düşman'} şehri ${target.name} üzerine stratejik nükleer füze fırlattı! ${casualties.toLocaleString('tr-TR')} asker yok edildi, surlar çöktü (+${aeGain} Agresiflik).`,
      type: 'WAR',
    },
    ...newsEvents.slice(0, 39),
  ];

  const coalitionRes = evaluateWorldCoalitionAt100AE({
    targetNationId: playerNationId,
    nations: nextNations,
    territories: nextTerritories,
    relations,
    wars,
    tick,
    gameMode,
    newsEvents: nextNews,
    playerNationId,
  });

  return {
    nations: nextNations,
    territories: nextTerritories,
    wars: coalitionRes.wars,
    relations: coalitionRes.relations,
    newsEvents: coalitionRes.newsEvents,
    ...(coalitionRes.warAnnouncement
      ? { warAnnouncement: coalitionRes.warAnnouncement }
      : {}),
    soundCue: 'warHorn',
    toastMessage: coalitionRes.triggered
      ? `${target.name} nükleer füzeyle vuruldu (-${casualties.toLocaleString('tr-TR')} düşman)! ${coalitionRes.toast}`
      : `${target.name} stratejik nükleer füzeyle vuruldu! -${casualties.toLocaleString('tr-TR')} düşman askeri, surlar sıfırlandı (+${aeGain} Agresiflik).`,
  };
}
