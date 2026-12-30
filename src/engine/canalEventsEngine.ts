import type { GameModeId, GreatCanalId, Nation, Territory } from '../types/game';
import { cleanNationName, cleanProvinceName } from '../utils/formatters';

export interface GreatCanalDefinition {
  id: GreatCanalId;
  name: string;
  openYear: number;
  coords: [number, number];
  dailyTollGold: number;
  strategicRoute: string;
  historicalSummary: string;
}

export interface GreatCanalStatus {
  canal: GreatCanalDefinition;
  isOpen: boolean;
  yearsUntilOpen: number;
  provinceId: string | null;
  provinceName: string;
  controllerNationId: string | null;
  controllerNationName: string;
  weeklyTollGold: number;
}

export const GREAT_CANALS: readonly GreatCanalDefinition[] = [
  {
    id: 'SUEZ',
    name: 'Süveyş Kanalı',
    openYear: 1869,
    coords: [32.35, 30.58],
    dailyTollGold: 165,
    strategicRoute: 'Akdeniz ↔ Kızıldeniz & Hint Okyanusu',
    historicalSummary:
      'Afrika kıtasını dolaşma zorunluluğunu ortadan kaldırarak Avrupa-Asya deniz ticaretini yarıya indirir.',
  },
  {
    id: 'KIEL',
    name: 'Kiel Kanalı',
    openYear: 1895,
    coords: [9.65, 54.15],
    dailyTollGold: 110,
    strategicRoute: 'Kuzey Denizi ↔ Baltık Denizi',
    historicalSummary:
      'Kuzey Avrupa ticaret gemileri ve savaş filoları için Danimarka boğazlarını baypas eden stratejik su yolu.',
  },
  {
    id: 'PANAMA',
    name: 'Panama Kanalı',
    openYear: 1914,
    coords: [-79.68, 9.08],
    dailyTollGold: 195,
    strategicRoute: 'Atlas Okyanusu ↔ Pasifik Okyanusu',
    historicalSummary:
      'İki büyük okyanusu birleştirerek kıtalararası donanma sevkiyatı ve küresel ticarette devrim yaratır.',
  },
];

export function getScenarioYearForTick(tick: number, gameMode: GameModeId): number {
  const startYear =
    gameMode === 'EMPIRES_1440'
      ? 1440
      : gameMode === 'EMPIRES_1512'
      ? 1512
      : gameMode === 'EMPIRES_1683'
      ? 1683
      : gameMode === 'SICK_MAN_1876'
      ? 1876
      : gameMode === 'WW2_1934'
      ? 1934
      : 2026;
  return startYear + Math.floor(Math.max(0, tick) / 365);
}

/**
 * Finds the province closest to a canal's geographic anchor.
 */
export function findCanalHostProvince(
  canal: GreatCanalDefinition,
  territories: Record<string, Territory>
): Territory | null {
  let best: Territory | null = null;
  let bestDist = Infinity;
  for (const terr of Object.values(territories)) {
    if (!terr || !terr.centroid) continue;
    const d = Math.hypot(
      terr.centroid[0] - canal.coords[0],
      terr.centroid[1] - canal.coords[1]
    );
    if (d < bestDist) {
      bestDist = d;
      best = terr;
    }
  }
  return bestDist <= 12 ? best : null;
}

export function resolveGreatCanalStatuses(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  tick: number;
  gameMode: GameModeId;
}): GreatCanalStatus[] {
  const { territories, nations, tick, gameMode } = params;
  const currentYear = getScenarioYearForTick(tick, gameMode);

  return GREAT_CANALS.map((canal) => {
    const host = findCanalHostProvince(canal, territories);
    const controller = host?.ownerId ? nations[host.ownerId] : undefined;
    const isOpen = currentYear >= canal.openYear;
    return {
      canal,
      isOpen,
      yearsUntilOpen: isOpen ? 0 : canal.openYear - currentYear,
      provinceId: host?.id ?? null,
      provinceName: host ? cleanProvinceName(host.name) : canal.name,
      controllerNationId: controller?.id ?? null,
      controllerNationName: controller ? cleanNationName(controller.name) : 'Tarafsız',
      weeklyTollGold: isOpen ? canal.dailyTollGold * 7 : 0,
    };
  });
}

export interface WeeklyGreatCanalTickResult {
  changedNations: Record<string, Nation>;
  newlyOpenedCanals: GreatCanalStatus[];
  newsItems: Array<{ title: string; description: string; type: 'ECONOMY' | 'REFORM' }>;
  playerToasts: string[];
}

/**
 * Weekly Great Canal simulation step:
 * - Credits weekly canal transit tolls to nations controlling open canals.
 * - Emits historical opening headline & bonus once a canal reaches its opening year during a campaign.
 */
export function evaluateWeeklyGreatCanalEvents(params: {
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  tick: number;
  gameMode: GameModeId;
  playerNationId: string;
}): WeeklyGreatCanalTickResult {
  const { territories, nations, tick, gameMode, playerNationId } = params;
  const statuses = resolveGreatCanalStatuses({ territories, nations, tick, gameMode });
  const prevYear = getScenarioYearForTick(Math.max(0, tick - 7), gameMode);
  const currYear = getScenarioYearForTick(tick, gameMode);

  const changedNations: Record<string, Nation> = {};
  const newlyOpenedCanals: GreatCanalStatus[] = [];
  const newsItems: Array<{ title: string; description: string; type: 'ECONOMY' | 'REFORM' }> = [];
  const playerToasts: string[] = [];

  for (const st of statuses) {
    if (!st.isOpen) continue;

    // Historical opening trigger when the campaign crosses the canal's opening year
    if (tick > 0 && prevYear < st.canal.openYear && currYear >= st.canal.openYear) {
      newlyOpenedCanals.push(st);
      newsItems.push({
        title: `${st.canal.name} Hizmete Açıldı (${st.canal.openYear})`,
        description: `${st.canal.strategicRoute} hattındaki ${st.canal.name}, ${st.controllerNationName} kontrolünde dünya deniz ticaretine açıldı (+${st.canal.dailyTollGold} Altın/gün geçiş geliri).`,
        type: 'ECONOMY',
      });
      if (st.controllerNationId === playerNationId) {
        playerToasts.push(
          `${st.canal.name} açıldı! ${st.provinceName} üzerinden haftalık +${st.weeklyTollGold} Altın geçiş geliri kazanıyorsunuz.`
        );
      } else {
        playerToasts.push(
          `Tarihî Olay: ${st.canal.name} (${st.controllerNationName}) deniz trafiğine açıldı!`
        );
      }
    }

    // Credit weekly transit toll to controlling nation
    if (st.controllerNationId && st.weeklyTollGold > 0) {
      const baseNation = changedNations[st.controllerNationId] || nations[st.controllerNationId];
      if (baseNation && !baseNation.isEliminated) {
        changedNations[st.controllerNationId] = {
          ...baseNation,
          treasury: Math.round(baseNation.treasury + st.weeklyTollGold),
        };
      }
    }
  }

  return {
    changedNations,
    newlyOpenedCanals,
    newsItems,
    playerToasts,
  };
}
