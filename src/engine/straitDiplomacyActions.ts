import type {
  ActiveWar,
  CasusBelliOption,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WarJustification,
  WorldNewsEvent,
} from '../types/game';
import type {
  PendingStraitTransitGate,
  StraitNationAccessRule,
} from '../types/economy';
import {
  checkNavalStraitPassage,
  evaluateActiveStraits,
} from './straitsAndTradeEngine';
import {
  computeNavalStraitTransitFee,
  resolveNationStraitAccess,
} from './straitTransitToll';
import {
  getEmbargoingNationIds,
  getOrCreateRelation,
  isAtWar,
  relationKey,
} from './core/diplomacyHelpers';
import { formatGameDate } from './core/combatAndNavalCalc';
import { cleanNationName } from '../utils/formatters';

/**
 * Evaluates all foreign-controlled strategic straits crossed by a plotted naval route
 * and computes exact per-strait transit tolls for HUD confirmation or route preview.
 */
export function buildNavalRouteTransitSummary(params: {
  startCoords: [number, number];
  route: [number, number][];
  shipCount: number;
  moverNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): { totalTollGold: number; straits: PendingStraitTransitGate[] } {
  const {
    startCoords,
    route,
    shipCount,
    moverNationId,
    territories,
    nations,
    relations,
    wars,
  } = params;

  const straits: PendingStraitTransitGate[] = [];
  const seenStraitIds = new Set<string>();
  let totalTollGold = 0;
  let legFrom = startCoords;

  for (const legTo of route) {
    const check = checkNavalStraitPassage({
      fromCoords: legFrom,
      toCoords: legTo,
      moverNationId,
      territories,
      nations,
      relations,
      wars,
    });
    for (const gate of check.crossedGates || []) {
      if (gate.controllerId === moverNationId || seenStraitIds.has(gate.straitId)) {
        continue;
      }
      seenStraitIds.add(gate.straitId);
      const controller = nations[gate.controllerId];
      if (!controller || controller.isEliminated) continue;

      const access = resolveNationStraitAccess({
        straitId: gate.straitId,
        moverNationId,
        controllerId: gate.controllerId,
        nations,
        relations,
        wars,
      });
      const fee = computeNavalStraitTransitFee({
        baseDailyToll: gate.baseDailyToll,
        shipCount,
        controllerPolicy: access.policy,
        isAllied: access.isAllied,
        isVassalPair: access.isVassalPair,
        hasTradeAgreement: access.hasTradeAgreement,
      });
      if (fee.tollGold > 0) {
        totalTollGold += fee.tollGold;
        straits.push({
          straitId: gate.straitId,
          straitName: gate.straitName,
          controllerId: gate.controllerId,
          controllerName: cleanNationName(controller.name),
          controllerFlagCode: controller.flagCode,
          controllerColor: controller.color,
          policy: access.policy,
          tollGold: fee.tollGold,
          discountLabel: fee.discountLabel,
          hasTradeAgreement: access.hasTradeAgreement,
        });
      }
    }
    legFrom = legTo;
  }

  return { totalTollGold, straits };
}

/**
 * Pure domain action (v1.8.2): Retaliates against a foreign nation that is blocking
 * `nationId` on `straitId` (via explicit DENY, CLOSED policy, or embargo):
 * 1. Reciprocally sets `'DENY'` on all straits controlled by `nationId` against the blocker.
 * 2. Enacts a reciprocal Trade Embargo against the blocker.
 * 3. Grants an instant ready-to-use "Serbest Geçiş Hakkı" (`READY`) War Justification
 *    so the player can immediately declare a low-AE war to force open the strait.
 */
export function retaliateStraitBlockDomain(params: {
  nationId: string;
  straitId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  warJustifications: WarJustification[];
  newsEvents: WorldNewsEvent[];
  currentTick: number;
  gameMode: GameModeId;
}): {
  ok: boolean;
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  warJustifications?: WarJustification[];
  activeCasusBelliJustificationId?: string;
  newsEvents?: WorldNewsEvent[];
  toast: string;
  soundCue?: 'warHorn' | 'error';
} {
  const {
    nationId,
    straitId,
    nations,
    territories,
    relations,
    wars,
    warJustifications,
    newsEvents,
    currentTick,
    gameMode,
  } = params;

  const nation = nations[nationId];
  if (!nation || nation.isEliminated) {
    return { ok: false, toast: 'Geçersiz devlet.', soundCue: 'error' };
  }

  const activeStraits = evaluateActiveStraits(territories, wars);
  const blockedStrait = activeStraits.find((s) => s.def.id === straitId);
  const controllerId = blockedStrait?.dominantOwnerId;
  if (!blockedStrait || !controllerId || controllerId === nationId) {
    return {
      ok: false,
      toast: 'Misilleme yapılabilecek yabancı kontrolünde bir boğaz bulunamadı.',
      soundCue: 'error',
    };
  }

  const controller = nations[controllerId];
  if (!controller || controller.isEliminated) {
    return { ok: false, toast: 'Hedef devlet bulunamadı.', soundCue: 'error' };
  }

  if (isAtWar(wars, nationId, controllerId)) {
    return {
      ok: false,
      toast: `${cleanNationName(controller.name)} ile zaten savaş halindesiniz.`,
      soundCue: 'error',
    };
  }

  const access = resolveNationStraitAccess({
    straitId,
    moverNationId: nationId,
    controllerId,
    nations,
    relations,
    wars,
  });
  if (access.allowed) {
    return {
      ok: false,
      toast: `${blockedStrait.def.name} geçişiniz engelli değil; misilleme gerekmiyor.`,
      soundCue: 'error',
    };
  }

  // 1. Reciprocally deny target on every strait controlled by `nationId`
  const myControlledStraits = activeStraits.filter(
    (s) => s.dominantOwnerId === nationId
  );
  const nextAccessMap: Record<string, Record<string, StraitNationAccessRule>> = {
    ...(nation.straitNationAccess || {}),
  };
  for (const mySt of myControlledStraits) {
    nextAccessMap[mySt.def.id] = {
      ...(nextAccessMap[mySt.def.id] || {}),
      [controllerId]: 'DENY',
    };
  }

  const nextNations: Record<string, Nation> = {
    ...nations,
    [nationId]: {
      ...nation,
      straitNationAccess:
        Object.keys(nextAccessMap).length > 0 ? nextAccessMap : undefined,
    },
  };

  // 2. Reciprocal Trade Embargo & relation drop (-12)
  const rKey = relationKey(nationId, controllerId);
  const curRel = getOrCreateRelation(relations, nationId, controllerId);
  const embargoers = Array.from(
    new Set([...getEmbargoingNationIds(curRel), nationId])
  );
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [rKey]: {
      ...curRel,
      hasEmbargo: true,
      embargoingNationIds: embargoers,
      hasTradeAgreement: false,
      score: Math.max(-100, curRel.score - 12),
    },
  };

  // 3. Grant or refresh an instant READY "Serbest Geçiş Hakkı" War Justification
  const targetClean = cleanNationName(controller.name);
  const playerClean = cleanNationName(nation.name);
  const straitName = blockedStrait.def.name;

  const cbOptions: [CasusBelliOption, CasusBelliOption] = [
    {
      id: `strait_free_passage_${straitId}_${currentTick}`,
      title: `Serbest Geçiş Hakkı (${straitName})`,
      description: `${targetClean}, ${straitName} üzerinde donanma ve ticaret gemilerimize geçişi kapattı. Uluslararası seyrüsefer özgürlüğünü zorla açmak için meşru müdahale ilan ediliyor.`,
      kind: 'LEGITIMATE',
      thirdPartyRelationPenalty: 0,
      aeDelta: -4,
      dpCostOverride: 0,
      tagLabel: 'Boğaz Hakkı',
    },
    {
      id: `strait_trade_reprisal_${straitId}_${currentTick}`,
      title: `Boğaz Ablukası ve Ticaret Misillemesi`,
      description: `${targetClean} tarafından uygulanan ${straitName} engeline karşı misilleme ambargosu ve deniz güvenliği harekâtı başlatılıyor.`,
      kind: 'LEGITIMATE',
      thirdPartyRelationPenalty: 0,
      aeDelta: -2,
      dpCostOverride: 0,
      tagLabel: 'Ticari Misilleme',
    },
  ];

  const existingIdx = warJustifications.findIndex(
    (j) => j.attackerId === nationId && j.targetNationId === controllerId
  );
  const justificationId =
    existingIdx >= 0
      ? warJustifications[existingIdx].id
      : `wj_strait_${nationId}_${controllerId}_${currentTick}`;

  const readyJustification: WarJustification = {
    id: justificationId,
    attackerId: nationId,
    targetNationId: controllerId,
    startedTick: currentTick,
    durationDays: 0,
    readyTick: currentTick,
    calledAllyIds: [],
    status: 'READY',
    options: cbOptions,
  };

  const nextJustifications =
    existingIdx >= 0
      ? warJustifications.map((j, idx) =>
          idx === existingIdx ? readyJustification : j
        )
      : [...warJustifications, readyJustification];

  const newsEntry: WorldNewsEvent = {
    id: `strait_retaliate_${straitId}_${nationId}_${currentTick}`,
    tick: currentTick,
    dateStr: formatGameDate(currentTick, gameMode),
    title: `${playerClean}, ${straitName} Yasağına Misilleme İlan Etti!`,
    description: `${playerClean}, ${targetClean} devletinin ${straitName} geçiş engelini protesto ederek karşılıklı ambargo başlattı ve "Serbest Geçiş Hakkı" savaş sebebi ilan etti.`,
    type: 'WAR',
  };
  const nextNews: WorldNewsEvent[] = [newsEntry, ...newsEvents].slice(0, 80);

  const deniedOwnNote =
    myControlledStraits.length > 0
      ? ` · ${myControlledStraits.length} boğazınız kapatıldı`
      : '';

  return {
    ok: true,
    nations: nextNations,
    relations: nextRelations,
    warJustifications: nextJustifications,
    activeCasusBelliJustificationId: justificationId,
    newsEvents: nextNews,
    soundCue: 'warHorn',
    toast: `${targetClean} için misilleme ambargosu${deniedOwnNote} ve "Serbest Geçiş Hakkı" savaş sebebi hazırlandı!`,
  };
}
