import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import type { StraitNationAccessRule, StraitPolicyMode } from '../types/economy';
import {
  evaluateActiveStraits,
  STRATEGIC_STRAITS,
  type StraitLiveStatus,
} from './straitsAndTradeEngine';
import {
  getOrCreateRelation,
  isAtWar,
  isNationEmbargoed,
  relationKey,
} from './core/diplomacyHelpers';
import { formatGameDate } from './core/combatAndNavalCalc';
import {
  formatStraitBlockMessage,
  normalizeStraitNationAccessRule,
  resolveNationStraitAccess,
} from './straitTransitToll';

export interface StraitPolicyMeta {
  id: StraitPolicyMode;
  label: string;
  shortLabel: string;
  description: string;
  /** Multiplier applied to controller's daily strait toll */
  tollMult: number;
  /** Blockade ratio inflicted on non-allied trade corridors using this strait */
  corridorBlockadeRatio: number;
  /** Diplomatic relation impact when newly enacted against non-allied neighbours */
  relationFriction: number;
}

export const STRAIT_POLICY_META: Record<StraitPolicyMode, StraitPolicyMeta> = {
  OPEN: {
    id: 'OPEN',
    label: 'Açık Geçiş',
    shortLabel: 'Açık',
    description:
      'Standart boğaz geçiş geliri (%100) ve sorunsuz uluslararası deniz trafiği. Yabancı donanmalar boğaz başına standart geçiş ücreti öder.',
    tollMult: 1.0,
    corridorBlockadeRatio: 0,
    relationFriction: 0,
  },
  HIGH_TOLL: {
    id: 'HIGH_TOLL',
    label: 'Yüksek Gümrük',
    shortLabel: 'Gümrük +%45',
    description:
      'Boğaz gelirini ve donanma geçiş ücretini +%45 artırır; geçiş yapan komşu ticaret hatlarını hafifçe daraltır.',
    tollMult: 1.45,
    corridorBlockadeRatio: 0.15,
    relationFriction: -4,
  },
  CLOSED: {
    id: 'CLOSED',
    label: 'Kapalı Kilit',
    shortLabel: 'Kapalı',
    description:
      'Özel izinli veya müttefik olmayan tüm yabancı ordu ve donanma geçişlerini kilitler; rakip ticarete -%55 darbe vurur ancak pasif geçiş gelirini -%40 düşürür.',
    tollMult: 0.6,
    corridorBlockadeRatio: 0.55,
    relationFriction: -10,
  },
};

export function normalizeStraitPolicy(raw: unknown): StraitPolicyMode {
  if (raw === 'OPEN' || raw === 'HIGH_TOLL' || raw === 'CLOSED') return raw;
  return 'OPEN';
}

/**
 * Resolves the effective active passage policy for a strategic strait based on its
 * dominant/monopoly controller nation.
 */
export function getActiveStraitPolicy(
  straitState: StraitLiveStatus,
  nations: Record<string, Nation>
): { policy: StraitPolicyMode; controllerId: string | null } {
  const controllerId = straitState.dominantOwnerId;
  if (!controllerId) {
    return { policy: 'OPEN', controllerId: null };
  }
  const controller = nations[controllerId];
  if (!controller || controller.isEliminated) {
    return { policy: 'OPEN', controllerId: null };
  }
  const policy = normalizeStraitPolicy(controller.straitPolicies?.[straitState.def.id]);
  return { policy, controllerId };
}

/**
 * Checks whether moving between `fromId` and `toId` crosses a strategic strait edge
 * currently blocked by per-nation denial (`DENY`) or `CLOSED` policy.
 */
export function checkStraitCrossingBlock(params: {
  fromId: string;
  toId: string;
  movingNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): { blocked: boolean; straitName?: string; controllerName?: string; reason?: string } {
  const { fromId, toId, movingNationId, territories, nations, relations, wars } = params;

  const matchingDef = STRATEGIC_STRAITS.find((s) =>
    s.crossingEdges.some(
      ([a, b]) => (a === fromId && b === toId) || (a === toId && b === fromId)
    )
  );
  if (!matchingDef) return { blocked: false };

  const activeStraits = evaluateActiveStraits(territories, wars);
  const st = activeStraits.find((x) => x.def.id === matchingDef.id);
  if (!st || !st.dominantOwnerId) return { blocked: false };

  const controllerId = st.dominantOwnerId;
  if (controllerId === movingNationId) return { blocked: false };

  const controller = nations[controllerId];
  if (!controller || controller.isEliminated) return { blocked: false };

  const access = resolveNationStraitAccess({
    straitId: matchingDef.id,
    moverNationId: movingNationId,
    controllerId,
    nations,
    relations,
    wars,
  });

  // For land assaults during active WAR, direct shore assault is handled by checkStraitMilitaryBlockade
  if (access.reasonCode === 'WAR') {
    return { blocked: false };
  }

  if (access.allowed) {
    return { blocked: false };
  }

  return {
    blocked: true,
    straitName: matchingDef.name,
    controllerName: controller.name,
    reason: formatStraitBlockMessage(matchingDef.name, controller.name, access.reasonCode),
  };
}

/**
 * Checks whether a nation is allowed to toggle policy for `straitId` (must be dominant/monopoly controller).
 */
export function canNationControlStraitPolicy(params: {
  nationId: string;
  straitId: string;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
}): { canControl: boolean; straitState: StraitLiveStatus | null } {
  const active = evaluateActiveStraits(params.territories, params.wars);
  const st = active.find((s) => s.def.id === params.straitId) ?? null;
  if (!st) return { canControl: false, straitState: null };
  return {
    canControl: st.dominantOwnerId === params.nationId,
    straitState: st,
  };
}

/**
 * Pure domain action: updates a nation's passage policy for a controlled strategic strait.
 */
export function setStraitPolicyDomain(params: {
  nationId: string;
  straitId: string;
  policy: StraitPolicyMode;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  newsEvents: WorldNewsEvent[];
  currentTick: number;
  gameMode: GameModeId;
}): {
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  newsEvents?: WorldNewsEvent[];
  toast: string;
  soundCue?: 'treaty' | 'warHorn' | 'error';
} {
  const {
    nationId,
    straitId,
    policy,
    nations,
    territories,
    relations,
    wars,
    newsEvents,
    currentTick,
    gameMode,
  } = params;
  const nation = nations[nationId];
  if (!nation) return { toast: 'Geçersiz devlet.', soundCue: 'error' };

  const { canControl, straitState } = canNationControlStraitPolicy({
    nationId,
    straitId,
    territories,
    wars,
  });
  if (!canControl || !straitState) {
    return {
      toast: 'Bu boğazın kontrolü sizde olmadığı için geçiş politikası değiştirilemez.',
      soundCue: 'error',
    };
  }

  const nextPolicy = normalizeStraitPolicy(policy);
  const prevPolicy = normalizeStraitPolicy(nation.straitPolicies?.[straitId]);
  if (prevPolicy === nextPolicy) {
    return {
      toast: `${straitState.def.name} zaten "${STRAIT_POLICY_META[nextPolicy].label}" durumunda.`,
    };
  }

  const meta = STRAIT_POLICY_META[nextPolicy];
  const nextNation: Nation = {
    ...nation,
    straitPolicies: {
      ...(nation.straitPolicies || {}),
      [straitId]: nextPolicy,
    },
  };

  let nextRelations = relations;
  if (meta.relationFriction < 0) {
    const affectedOwners = new Set<string>();
    for (const [a, b] of straitState.def.crossingEdges) {
      const ta = territories[a];
      const tb = territories[b];
      if (ta && ta.ownerId !== nationId) affectedOwners.add(ta.ownerId);
      if (tb && tb.ownerId !== nationId) affectedOwners.add(tb.ownerId);
    }
    if (affectedOwners.size > 0) {
      nextRelations = { ...relations };
      for (const peerId of affectedOwners) {
        const peer = nations[peerId];
        if (!peer || peer.isEliminated || peer.vassalOf === nationId) continue;
        const relKey = relationKey(nationId, peerId);
        const rel = getOrCreateRelation(nextRelations, nationId, peerId);
        if (rel.isAllied) continue;
        nextRelations[relKey] = {
          ...rel,
          score: Math.max(-100, rel.score + meta.relationFriction),
        };
      }
    }
  }

  const nextNews: WorldNewsEvent[] =
    nextPolicy === 'CLOSED' || prevPolicy === 'CLOSED'
      ? [
          {
            id: `strait_policy_${straitId}_${nextPolicy}_${currentTick}`,
            tick: currentTick,
            dateStr: formatGameDate(currentTick, gameMode),
            title:
              nextPolicy === 'CLOSED'
                ? `${nation.name}, ${straitState.def.name} Geçişini Kapattı!`
                : `${nation.name}, ${straitState.def.name} Geçişini Yeniden Açtı`,
            description:
              nextPolicy === 'CLOSED'
                ? `${nation.name} hükümeti özel izinli olmayan tüm yabancı ordu ve gemiler için ${straitState.def.name} geçişini kilitledi.`
                : `${nation.name}, ${straitState.def.name} üzerinde "${meta.label}" rejimine geçti.`,
            type: (nextPolicy === 'CLOSED' ? 'WAR' : 'PEACE') as WorldNewsEvent['type'],
          },
          ...newsEvents,
        ].slice(0, 80)
      : newsEvents;

  return {
    nations: {
      ...nations,
      [nationId]: nextNation,
    },
    relations: nextRelations,
    newsEvents: nextNews,
    soundCue: nextPolicy === 'CLOSED' ? 'warHorn' : 'treaty',
    toast: `${straitState.def.name}: ${meta.label} yürürlüğe girdi.`,
  };
}

/**
 * Pure domain action (v1.8.1): Grants (`'ALLOW'`), denies (`'DENY'`), or resets (`null`)
 * a specific foreign country's passage permission on a controlled strategic strait.
 */
export function setStraitNationAccessDomain(params: {
  nationId: string;
  straitId: string;
  targetNationId: string;
  decision: StraitNationAccessRule | null;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): {
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  toast: string;
  soundCue?: 'treaty' | 'warHorn' | 'error';
} {
  const { nationId, straitId, targetNationId, decision, nations, territories, relations, wars } = params;
  const nation = nations[nationId];
  const target = nations[targetNationId];
  if (!nation || !target || target.isEliminated || targetNationId === nationId) {
    return { toast: 'Geçersiz hedef devlet.', soundCue: 'error' };
  }

  const { canControl, straitState } = canNationControlStraitPolicy({ nationId, straitId, territories, wars });
  if (!canControl || !straitState) {
    return { toast: 'Bu boğazın kontrolü sizde olmadığı için ülke geçiş izni düzenlenemez.', soundCue: 'error' };
  }

  const prevAccessMap = nation.straitNationAccess || {};
  const prevStraitRules = prevAccessMap[straitId] || {};
  const prevRule = normalizeStraitNationAccessRule(prevStraitRules[targetNationId]) ?? null;
  if (prevRule === decision) {
    return { toast: `${target.name} için ${straitState.def.name} geçiş kuralı zaten güncel.` };
  }

  const nextStraitRules: Record<string, StraitNationAccessRule> = { ...prevStraitRules };
  if (decision === null) delete nextStraitRules[targetNationId];
  else nextStraitRules[targetNationId] = decision;

  const nextAccessMap: Record<string, Record<string, StraitNationAccessRule>> = { ...prevAccessMap };
  if (Object.keys(nextStraitRules).length === 0) delete nextAccessMap[straitId];
  else nextAccessMap[straitId] = nextStraitRules;

  const relDelta = decision === 'DENY' ? -6 : decision === 'ALLOW' ? 4 : 0;
  let nextRelations = relations;
  if (relDelta !== 0) {
    const rKey = relationKey(nationId, targetNationId);
    const rel = getOrCreateRelation(relations, nationId, targetNationId);
    nextRelations = { ...relations, [rKey]: { ...rel, score: Math.max(-100, Math.min(100, rel.score + relDelta)) } };
  }

  const toast =
    decision === 'ALLOW'
      ? `${straitState.def.name}: ${target.name} için özel geçiş izni verildi (+4 İlişki).`
      : decision === 'DENY'
      ? `${straitState.def.name}: ${target.name} donanma ve ticaret geçişi yasaklandı (-6 İlişki).`
      : `${straitState.def.name}: ${target.name} genel boğaz politikasına döndürüldü.`;

  return {
    nations: {
      ...nations,
      [nationId]: {
        ...nation,
        straitNationAccess: Object.keys(nextAccessMap).length > 0 ? nextAccessMap : undefined,
      },
    },
    relations: nextRelations,
    soundCue: decision === 'DENY' ? 'warHorn' : 'treaty',
    toast,
  };
}

export const STRAIT_PASSAGE_REQUEST_DP_COST = 10;

export function requestStraitPassageDomain(params: {
  requesterId: string;
  straitId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): {
  approved: boolean;
  nations?: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  toast: string;
  soundCue?: 'treaty' | 'warHorn' | 'error';
} {
  const { requesterId, straitId, nations, territories, relations, wars } = params;
  const requester = nations[requesterId];
  if (!requester || requester.isEliminated) {
    return { approved: false, toast: 'Geçersiz devlet.', soundCue: 'error' };
  }

  const activeStraits = evaluateActiveStraits(territories, wars);
  const st = activeStraits.find((x) => x.def.id === straitId);
  if (!st || !st.dominantOwnerId) {
    return { approved: false, toast: 'Bu boğazın tek bir hakim devleti bulunmuyor.', soundCue: 'error' };
  }

  const controllerId = st.dominantOwnerId;
  if (controllerId === requesterId) {
    return { approved: false, toast: `${st.def.name} zaten sizin kontrolünüzde.`, soundCue: 'error' };
  }

  const controller = nations[controllerId];
  if (!controller || controller.isEliminated) {
    return { approved: false, toast: 'Boğaz kontrol devleti bulunamadı.', soundCue: 'error' };
  }

  if (isAtWar(wars, requesterId, controllerId)) {
    return {
      approved: false,
      toast: `${controller.name} ile savaş halindeyken boğaz geçiş izni alınamaz!`,
      soundCue: 'error',
    };
  }

  const curAccess = resolveNationStraitAccess({
    straitId,
    moverNationId: requesterId,
    controllerId,
    nations,
    relations,
    wars,
  });

  if (curAccess.explicitRule === 'ALLOW') {
    return {
      approved: false,
      toast: `${controller.name} size ${st.def.name} için zaten özel boğaz geçiş izni vermiş durumda.`,
    };
  }

  if ((requester.diplomacyPoints || 0) < STRAIT_PASSAGE_REQUEST_DP_COST) {
    return {
      approved: false,
      toast: `Boğaz geçiş izni talebi için en az ${STRAIT_PASSAGE_REQUEST_DP_COST} Diplomasi Puanı gerekli.`,
      soundCue: 'error',
    };
  }

  const rel = getOrCreateRelation(relations, requesterId, controllerId);
  const embargoed = isNationEmbargoed(rel, requesterId);
  const permitFeeGold =
    curAccess.isAllied || curAccess.isVassalPair
      ? 0
      : Math.round(st.def.baseDailyToll * (curAccess.hasTradeAgreement ? 1.5 : 2.5));

  if (requester.treasury < permitFeeGold) {
    return {
      approved: false,
      toast: `${st.def.name} boğaz geçiş izni harcı için ${permitFeeGold} Altın gerekiyor.`,
      soundCue: 'error',
    };
  }

  const willingness =
    (curAccess.isAllied || curAccess.isVassalPair ? 100 : rel.score) +
    (curAccess.hasTradeAgreement ? 30 : 0) +
    (rel.hasNonAggression ? 15 : 0) +
    (controller.aiPersonality === 'MERCHANT' ? 15 : 0) -
    (embargoed ? 40 : 0) -
    (curAccess.policy === 'CLOSED' ? 15 : 0);

  if (willingness < 10) {
    return {
      approved: false,
      nations: {
        ...nations,
        [requesterId]: {
          ...requester,
          diplomacyPoints: Math.max(0, (requester.diplomacyPoints ?? 0) - 5),
        },
      },
      soundCue: 'error',
      toast: `${controller.name}, ${st.def.name} boğaz geçiş izni talebinizi reddetti! İlişkiyi geliştirin veya Ticaret Anlaşması imzalayın.`,
    };
  }

  const rKey = relationKey(requesterId, controllerId);
  const nextRelations: Record<string, DiplomaticRelation> = {
    ...relations,
    [rKey]: { ...rel, score: Math.min(100, rel.score + 4) },
  };
  const nextControllerAccess = {
    ...(controller.straitNationAccess || {}),
    [straitId]: {
      ...(controller.straitNationAccess?.[straitId] || {}),
      [requesterId]: 'ALLOW' as StraitNationAccessRule,
    },
  };

  return {
    approved: true,
    nations: {
      ...nations,
      [requesterId]: {
        ...requester,
        treasury: Math.max(0, requester.treasury - permitFeeGold),
        diplomacyPoints: Math.max(
          0,
          (requester.diplomacyPoints ?? 0) - STRAIT_PASSAGE_REQUEST_DP_COST
        ),
      },
      [controllerId]: {
        ...controller,
        treasury: controller.treasury + permitFeeGold,
        straitNationAccess: nextControllerAccess,
      },
    },
    relations: nextRelations,
    soundCue: 'treaty',
    toast:
      permitFeeGold > 0
        ? `${controller.name}, ${st.def.name} boğaz geçiş izninizi onayladı (-${permitFeeGold} Altın harç).`
        : `${controller.name}, müttefiklik gereği ${st.def.name} boğaz geçiş izninizi ücretsiz onayladı!`,
  };
}

/**
 * Weekly AI pass (v1.8.0 + v1.8.1): updates AI strait policies and per-nation ALLOW/DENY rules.
 */
export function evaluateWeeklyAiStraitPolicies(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations?: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerNationId: string;
}): { nations: Record<string, Nation>; changed: boolean } {
  const { nations, territories, relations, wars, playerNationId } = params;
  const activeStraits = evaluateActiveStraits(territories, wars);
  let nextNations: Record<string, Nation> = nations;
  let changed = false;

  const livingNationIds = Object.values(nations)
    .filter((n) => n && !n.isEliminated)
    .map((n) => n.id);

  for (const st of activeStraits) {
    const ownerId = st.dominantOwnerId;
    if (!ownerId || ownerId === playerNationId) continue;
    const owner: Nation | undefined = nextNations[ownerId];
    if (!owner || owner.isEliminated) continue;

    const inWar = wars.some(
      (w) => w.attackers.includes(ownerId) || w.defenders.includes(ownerId)
    );
    const desiredPolicy: StraitPolicyMode = inWar
      ? 'CLOSED'
      : owner.aiPersonality === 'MERCHANT' && (owner.treasury ?? 0) < 400
      ? 'HIGH_TOLL'
      : 'OPEN';
    const currentPolicy = normalizeStraitPolicy(owner.straitPolicies?.[st.def.id]);
    let ownerChanged = currentPolicy !== desiredPolicy;

    let nextAccessForStrait: Record<string, StraitNationAccessRule> | undefined =
      owner.straitNationAccess?.[st.def.id]
        ? { ...owner.straitNationAccess[st.def.id] }
        : undefined;

    if (relations) {
      const updatedRules: Record<string, StraitNationAccessRule> = {
        ...(nextAccessForStrait || {}),
      };
      let rulesChanged = false;

      for (const peerId of Object.keys(updatedRules)) {
        if (!nextNations[peerId] || nextNations[peerId].isEliminated) {
          delete updatedRules[peerId];
          rulesChanged = true;
        }
      }

      for (const peerId of livingNationIds) {
        if (peerId === ownerId) continue;
        const peer: Nation | undefined = nextNations[peerId];
        if (!peer || peer.isEliminated) continue;

        const atWar = isAtWar(wars, ownerId, peerId);
        const rel = getOrCreateRelation(relations, ownerId, peerId);
        const embargoed = isNationEmbargoed(rel, peerId);
        const isVassalPair = peer.vassalOf === ownerId || owner.vassalOf === peerId;
        const curRule = updatedRules[peerId];

        if (atWar || embargoed || rel.score <= -25) {
          if (curRule !== 'DENY') { updatedRules[peerId] = 'DENY'; rulesChanged = true; }
        } else if (rel.isAllied || rel.hasTradeAgreement || isVassalPair || rel.score >= 45) {
          if (curRule !== 'ALLOW') { updatedRules[peerId] = 'ALLOW'; rulesChanged = true; }
        } else if ((curRule === 'DENY' && rel.score > -10) || (curRule === 'ALLOW' && rel.score < -15)) {
          delete updatedRules[peerId];
          rulesChanged = true;
        }
      }

      if (rulesChanged) {
        nextAccessForStrait = Object.keys(updatedRules).length > 0 ? updatedRules : undefined;
        ownerChanged = true;
      }
    }

    if (ownerChanged) {
      const nextAccessMap = { ...(owner.straitNationAccess || {}) };
      if (nextAccessForStrait) nextAccessMap[st.def.id] = nextAccessForStrait;
      else delete nextAccessMap[st.def.id];

      nextNations = {
        ...nextNations,
        [ownerId]: {
          ...owner,
          straitPolicies: { ...(owner.straitPolicies || {}), [st.def.id]: desiredPolicy },
          straitNationAccess: Object.keys(nextAccessMap).length > 0 ? nextAccessMap : undefined,
        },
      };
      changed = true;
    }
  }

  return { nations: nextNations, changed };
}
