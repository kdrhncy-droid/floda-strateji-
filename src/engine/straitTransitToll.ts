import type { ActiveWar, DiplomaticRelation, Nation } from '../types/game';
import type { StraitNationAccessRule, StraitPolicyMode } from '../types/economy';
import {
  getOrCreateRelation,
  isAtWar,
  isNationEmbargoed,
} from './core/diplomacyHelpers';

export type StraitAccessReasonCode =
  | 'SELF'
  | 'WAR'
  | 'EXPLICIT_DENY'
  | 'EXPLICIT_ALLOW'
  | 'CLOSED_FRIENDLY'
  | 'CLOSED_BLOCKED'
  | 'EMBARGO'
  | 'POLICY_OPEN';

export interface NationStraitAccessResolution {
  allowed: boolean;
  reasonCode: StraitAccessReasonCode;
  explicitRule?: StraitNationAccessRule;
  policy: StraitPolicyMode;
  isAllied: boolean;
  isVassalPair: boolean;
  hasTradeAgreement: boolean;
  hasMilitaryAccess: boolean;
}

export interface CrossedNavalStraitGate {
  straitId: string;
  straitName: string;
  controllerId: string;
  baseDailyToll: number;
}

export function normalizeStraitNationAccessRule(
  raw: unknown
): StraitNationAccessRule | undefined {
  if (raw === 'ALLOW' || raw === 'DENY') return raw;
  return undefined;
}

function normalizePolicyLeaf(raw: unknown): StraitPolicyMode {
  if (raw === 'OPEN' || raw === 'HIGH_TOLL' || raw === 'CLOSED') return raw;
  return 'OPEN';
}

/**
 * Resolves whether `moverNationId` is permitted to cross a strait controlled by `controllerId`.
 * Precedence:
 * 1. Own strait (`controllerId === moverNationId`) -> always ALLOWED (free).
 * 2. Active war -> always BLOCKED.
 * 3. Explicit per-nation rule on controller (`'DENY'` / `'ALLOW'`) -> overrides general strait policy.
 * 4. `CLOSED` policy -> allowed only for allies, vassals/overlords, or military-access partners.
 * 5. Active trade embargo against mover -> BLOCKED.
 * 6. Otherwise (`OPEN` / `HIGH_TOLL`) -> ALLOWED (subject to per-strait transit toll).
 */
export function resolveNationStraitAccess(params: {
  straitId: string;
  moverNationId: string;
  controllerId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): NationStraitAccessResolution {
  const { straitId, moverNationId, controllerId, nations, relations, wars } = params;
  const controller = nations[controllerId];
  const mover = nations[moverNationId];
  const policy = normalizePolicyLeaf(controller?.straitPolicies?.[straitId]);

  if (!controllerId || controllerId === moverNationId || !controller || controller.isEliminated) {
    return {
      allowed: true,
      reasonCode: 'SELF',
      policy,
      isAllied: false,
      isVassalPair: false,
      hasTradeAgreement: false,
      hasMilitaryAccess: false,
    };
  }

  const rel = getOrCreateRelation(relations, moverNationId, controllerId);
  const isAllied = Boolean(rel.isAllied || rel.allianceType);
  const isVassalPair = Boolean(
    mover?.vassalOf === controllerId || controller.vassalOf === moverNationId
  );
  const hasTradeAgreement = Boolean(rel.hasTradeAgreement);
  const hasMilitaryAccess = Boolean(rel.hasMilitaryAccess);
  const explicitRule = normalizeStraitNationAccessRule(
    controller.straitNationAccess?.[straitId]?.[moverNationId]
  );

  if (isAtWar(wars, moverNationId, controllerId)) {
    return {
      allowed: false,
      reasonCode: 'WAR',
      explicitRule,
      policy,
      isAllied,
      isVassalPair,
      hasTradeAgreement,
      hasMilitaryAccess,
    };
  }

  if (explicitRule === 'DENY') {
    return {
      allowed: false,
      reasonCode: 'EXPLICIT_DENY',
      explicitRule,
      policy,
      isAllied,
      isVassalPair,
      hasTradeAgreement,
      hasMilitaryAccess,
    };
  }

  if (explicitRule === 'ALLOW') {
    return {
      allowed: true,
      reasonCode: 'EXPLICIT_ALLOW',
      explicitRule,
      policy,
      isAllied,
      isVassalPair,
      hasTradeAgreement,
      hasMilitaryAccess,
    };
  }

  if (policy === 'CLOSED') {
    if (isAllied || isVassalPair || hasMilitaryAccess) {
      return {
        allowed: true,
        reasonCode: 'CLOSED_FRIENDLY',
        policy,
        isAllied,
        isVassalPair,
        hasTradeAgreement,
        hasMilitaryAccess,
      };
    }
    return {
      allowed: false,
      reasonCode: 'CLOSED_BLOCKED',
      policy,
      isAllied,
      isVassalPair,
      hasTradeAgreement,
      hasMilitaryAccess,
    };
  }

  if (isNationEmbargoed(rel, moverNationId)) {
    return {
      allowed: false,
      reasonCode: 'EMBARGO',
      policy,
      isAllied,
      isVassalPair,
      hasTradeAgreement,
      hasMilitaryAccess,
    };
  }

  return {
    allowed: true,
    reasonCode: 'POLICY_OPEN',
    policy,
    isAllied,
    isVassalPair,
    hasTradeAgreement,
    hasMilitaryAccess,
  };
}

export function formatStraitBlockMessage(
  straitName: string,
  controllerName: string,
  reasonCode: StraitAccessReasonCode
): string {
  switch (reasonCode) {
    case 'EXPLICIT_DENY':
      return `Boğaz Yasağı (${straitName}): ${controllerName} ülkenize bu boğazdan geçiş izni vermiyor!`;
    case 'CLOSED_BLOCKED':
      return `Boğaz Kapalı (${straitName}): ${controllerName} boğazı geçişe kilitledi. Diplomasiyle geçiş izni isteyebilirsiniz.`;
    case 'EMBARGO':
      return `Boğaz Ambargosu (${straitName}): ${controllerName} ticaret ambargosu uyguladığı için geçiş kapalı!`;
    case 'WAR':
    default:
      return `Boğaz Kontrolü (${straitName}): ${controllerName} kıyı kalelerini tuttuğu için donanma geçişi kapalı!`;
  }
}

export interface NavalStraitTransitFeeResult {
  tollGold: number;
  discountLabel?: string;
}

/**
 * Computes the Gold toll charged per strategic strait traversed by a NavalFleet or embarked SeaArmy.
 * - Own strait or Vassal/Overlord pair -> 0 Gold (free).
 * - Policy multiplier: OPEN (1.0x), HIGH_TOLL (1.45x), CLOSED with permit/ally (1.25x).
 * - Diplomatic discounts: Ally (-50%), Trade Agreement (-35%), Both (-65%).
 */
export function computeNavalStraitTransitFee(params: {
  baseDailyToll: number;
  shipCount?: number;
  troopCount?: number;
  controllerPolicy: StraitPolicyMode;
  isAllied: boolean;
  isVassalPair: boolean;
  hasTradeAgreement: boolean;
}): NavalStraitTransitFeeResult {
  const {
    baseDailyToll,
    shipCount = 0,
    troopCount = 0,
    controllerPolicy,
    isAllied,
    isVassalPair,
    hasTradeAgreement,
  } = params;

  if (isVassalPair) {
    return { tollGold: 0, discountLabel: 'Vasal Muafiyeti' };
  }

  const rawBase =
    shipCount > 0
      ? baseDailyToll * 0.45 + Math.max(1, shipCount) * 10
      : baseDailyToll * 0.4 + Math.max(1, Math.ceil(troopCount / 4000)) * 9;

  const policyMult =
    controllerPolicy === 'HIGH_TOLL'
      ? 1.45
      : controllerPolicy === 'CLOSED'
      ? 1.25
      : 1.0;

  let discountMult = 1.0;
  let discountLabel: string | undefined;
  if (isAllied && hasTradeAgreement) {
    discountMult = 0.35;
    discountLabel = 'Müttefik + Ticaret -%65';
  } else if (isAllied) {
    discountMult = 0.5;
    discountLabel = 'Müttefik -%50';
  } else if (hasTradeAgreement) {
    discountMult = 0.65;
    discountLabel = 'Ticaret -%35';
  }

  const tollGold = Math.min(
    450,
    Math.max(15, Math.round(rawBase * policyMult * discountMult))
  );
  return { tollGold, discountLabel };
}

/**
 * Applies per-strait transit fees to `nations` (deducting from mover, crediting controller)
 * for every foreign-controlled gate crossed on an approved naval leg.
 */
export function applyNavalStraitTransitTolls(params: {
  crossedGates?: CrossedNavalStraitGate[];
  moverNationId: string;
  unitLabel: string;
  shipCount?: number;
  troopCount?: number;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  playerNationId: string;
  writeNation: (id: string, nation: Nation) => void;
}): { totalPaidGold: number; toasts: string[] } {
  const {
    crossedGates,
    moverNationId,
    unitLabel,
    shipCount,
    troopCount,
    nations,
    relations,
    wars,
    playerNationId,
    writeNation,
  } = params;

  if (!crossedGates || crossedGates.length === 0) {
    return { totalPaidGold: 0, toasts: [] };
  }

  let totalPaidGold = 0;
  const toasts: string[] = [];
  const seenStraitIds = new Set<string>();

  for (const gate of crossedGates) {
    if (!gate.controllerId || gate.controllerId === moverNationId) continue;
    if (seenStraitIds.has(gate.straitId)) continue;
    seenStraitIds.add(gate.straitId);

    const mover = nations[moverNationId];
    const controller = nations[gate.controllerId];
    if (!mover || mover.isEliminated || !controller || controller.isEliminated) {
      continue;
    }

    const access = resolveNationStraitAccess({
      straitId: gate.straitId,
      moverNationId,
      controllerId: gate.controllerId,
      nations,
      relations,
      wars,
    });
    if (!access.allowed) continue;

    const fee = computeNavalStraitTransitFee({
      baseDailyToll: gate.baseDailyToll,
      shipCount,
      troopCount,
      controllerPolicy: access.policy,
      isAllied: access.isAllied,
      isVassalPair: access.isVassalPair,
      hasTradeAgreement: access.hasTradeAgreement,
    });

    if (fee.tollGold <= 0) continue;

    const actualPaid = Math.min(Math.max(0, Math.floor(mover.treasury)), fee.tollGold);
    if (actualPaid <= 0) continue;

    writeNation(moverNationId, {
      ...mover,
      treasury: Math.max(0, mover.treasury - actualPaid),
    });
    const latestController = nations[gate.controllerId] || controller;
    writeNation(gate.controllerId, {
      ...latestController,
      treasury: latestController.treasury + actualPaid,
    });
    totalPaidGold += actualPaid;

    if (moverNationId === playerNationId) {
      const discountSuffix = fee.discountLabel ? ` (${fee.discountLabel})` : '';
      toasts.push(
        `Boğaz Geçiş Ücreti (${gate.straitName}): ${unitLabel} için ${controller.name} hazinesine -${actualPaid} Altın ödendi${discountSuffix}.`
      );
    } else if (gate.controllerId === playerNationId) {
      toasts.push(
        `Boğaz Geçiş Geliri (${gate.straitName}): ${mover.name} donanması geçiş ücreti ödedi (+${actualPaid} Altın).`
      );
    }
  }

  return { totalPaidGold, toasts };
}
