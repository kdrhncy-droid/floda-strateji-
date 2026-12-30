import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticActionType,
  DiplomaticEnvoy,
  DiplomaticRelation,
  GameModeId,
  Nation,
  PostPeaceAssimilationPrompt,
  Territory,
  WarAnnouncement,
  WorldNewsEvent,
} from '../../types/game';
import { formatGameDate } from '../simulationEngine';

export type DomainSoundCue = 'treaty' | 'click' | 'warHorn' | 'warDrum' | 'coin' | 'defeat' | 'victory';

export interface DomainActionPatch {
  nations?: Record<string, Nation>;
  territories?: Record<string, Territory>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  movements?: ArmyMovement[];
  battles?: ActiveBattle[];
  newsEvents?: WorldNewsEvent[];
  diplomaticEnvoys?: DiplomaticEnvoy[];
  startEnvoy?: Omit<DiplomaticEnvoy, 'id' | 'startedTick'>;
  warAnnouncement?: WarAnnouncement;
  postPeaceAssimilationPrompt?: PostPeaceAssimilationPrompt;
  soundCue?: DomainSoundCue;
  toast?: string;
  diplomacyWarning?: string;
}

export const DIPLOMACY_POINT_COSTS: Partial<Record<DiplomaticActionType, number>> = {
  IMPROVE: 5,
  DAMAGE: 5,
  INSULT: 10,
  NON_AGGRESSION: 20,
  MILITARY_ACCESS: 10,
  OFFER_MILITARY_ACCESS: 10,
  ULTIMATUM_MILITARY_ACCESS: 15,
  MILITARY_BASE: 25,
  TRADE: 10,
  DEFENSIVE_PACT: 30,
  OFFENSIVE_PACT: 50,
  RENEW_ALLIANCE: 15,
  KICK_ALLY: 0,
  EMBARGO: 15,
  DECLARE_WAR: 10,
  SEND_SPY: 15,
  RECALL_SPY: 0,
  INCITE_REBELLION: 20,
};

export function spendDiplomacyPoints(
  nation: Nation,
  cost: number
): { nation: Nation } | { error: string } {
  const current = nation.diplomacyPoints ?? 100;
  if (current < cost) {
    return {
      error: `Yetersiz diplomasi puanı: ${cost} gerekli, mevcut ${current.toFixed(0)}.`,
    };
  }
  return { nation: { ...nation, diplomacyPoints: current - cost } };
}

export function prependNews(
  newsEvents: WorldNewsEvent[],
  tick: number,
  gameMode: GameModeId,
  title: string,
  description: string,
  type: WorldNewsEvent['type'],
  diplomaticIncident?: WorldNewsEvent['diplomaticIncident']
): WorldNewsEvent[] {
  return [
    {
      id: `news_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tick,
      dateStr: formatGameDate(tick, gameMode),
      title,
      description,
      type,
      ...(diplomaticIncident ? { diplomaticIncident } : {}),
    },
    ...newsEvents.slice(0, 39),
  ];
}
