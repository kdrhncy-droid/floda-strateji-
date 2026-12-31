import type { Nation } from '../types/game';
import type {
  NationStrategyFields,
  SpyNetworkState,
  StraitNationAccessRule,
  StraitPolicyMode,
} from '../types/economy';
import { sanitizeStoredUnitTemplates } from './unitTemplates';

/**
 * Sanitizes v1.8.0 / v1.8.1 optional strategy fields when hydrating a saved nation payload.
 */
export function hydrateNationStrategyFields(
  merged: Partial<Nation>,
  gameMode?: string
): NationStrategyFields {
  let straitPolicies: Record<string, StraitPolicyMode> | undefined;
  if (merged.straitPolicies && typeof merged.straitPolicies === 'object') {
    const cleanPolicies = Object.entries(merged.straitPolicies).filter(
      ([, v]) => v === 'OPEN' || v === 'HIGH_TOLL' || v === 'CLOSED'
    );
    if (cleanPolicies.length > 0) {
      straitPolicies = Object.fromEntries(cleanPolicies) as Record<
        string,
        StraitPolicyMode
      >;
    }
  }

  let straitNationAccess:
    | Record<string, Record<string, StraitNationAccessRule>>
    | undefined;
  if (merged.straitNationAccess && typeof merged.straitNationAccess === 'object') {
    const cleanAccess: Record<string, Record<string, StraitNationAccessRule>> = {};
    for (const [straitId, perNation] of Object.entries(merged.straitNationAccess)) {
      if (!perNation || typeof perNation !== 'object') continue;
      const entries = Object.entries(perNation).filter(
        ([, rule]) => rule === 'ALLOW' || rule === 'DENY'
      );
      if (entries.length > 0) {
        cleanAccess[straitId] = Object.fromEntries(entries) as Record<
          string,
          StraitNationAccessRule
        >;
      }
    }
    if (Object.keys(cleanAccess).length > 0) {
      straitNationAccess = cleanAccess;
    }
  }

  return {
    capitalRelocatedTick:
      typeof merged.capitalRelocatedTick === 'number' &&
      Number.isFinite(merged.capitalRelocatedTick)
        ? Math.max(0, Math.floor(merged.capitalRelocatedTick))
        : undefined,
    vassalTributeRate:
      merged.vassalTributeRate === 0 ||
      merged.vassalTributeRate === 10 ||
      merged.vassalTributeRate === 20 ||
      merged.vassalTributeRate === 35
        ? merged.vassalTributeRate
        : undefined,
    vassalAutonomy:
      merged.vassalAutonomy === 'AUTONOMOUS' ||
      merged.vassalAutonomy === 'STANDARD' ||
      merged.vassalAutonomy === 'STRICT'
        ? merged.vassalAutonomy
        : undefined,
    libertyDesire:
      typeof merged.libertyDesire === 'number' &&
      Number.isFinite(merged.libertyDesire)
        ? Math.max(0, Math.min(100, Math.round(merged.libertyDesire)))
        : undefined,
    vassalPacifyBonus:
      typeof merged.vassalPacifyBonus === 'number' &&
      Number.isFinite(merged.vassalPacifyBonus)
        ? Math.max(0, Math.min(25, Number(merged.vassalPacifyBonus.toFixed(2))))
        : undefined,
    vassalLastPacifiedTick:
      typeof merged.vassalLastPacifiedTick === 'number' &&
      Number.isFinite(merged.vassalLastPacifiedTick)
        ? Math.max(0, Math.floor(merged.vassalLastPacifiedTick))
        : undefined,
    straitPolicies,
    straitNationAccess,
    militaryFactoryShare:
      typeof merged.militaryFactoryShare === 'number' &&
      Number.isFinite(merged.militaryFactoryShare)
        ? Math.max(0, Math.min(100, Math.round(merged.militaryFactoryShare)))
        : undefined,
    equipmentLight:
      typeof merged.equipmentLight === 'number' &&
      Number.isFinite(merged.equipmentLight)
        ? Math.max(0, Math.round(merged.equipmentLight))
        : undefined,
    equipmentHeavy:
      typeof merged.equipmentHeavy === 'number' &&
      Number.isFinite(merged.equipmentHeavy)
        ? Math.max(0, Math.round(merged.equipmentHeavy))
        : undefined,
    oilStockpile:
      typeof merged.oilStockpile === 'number' &&
      Number.isFinite(merged.oilStockpile)
        ? Math.max(0, Math.round(merged.oilStockpile))
        : undefined,
    tankPartsStockpile:
      typeof merged.tankPartsStockpile === 'number' &&
      Number.isFinite(merged.tankPartsStockpile)
        ? Math.max(0, Math.round(merged.tankPartsStockpile))
        : undefined,
    navalPartsStockpile:
      typeof merged.navalPartsStockpile === 'number' &&
      Number.isFinite(merged.navalPartsStockpile)
        ? Math.max(0, Math.round(merged.navalPartsStockpile))
        : undefined,
    unitTemplates: (() => {
      const cleaned = sanitizeStoredUnitTemplates(merged.unitTemplates, gameMode);
      return cleaned.length > 0 ? cleaned : undefined;
    })(),
    activeNationalFocus:
      merged.activeNationalFocus &&
      typeof merged.activeNationalFocus === 'object' &&
      typeof merged.activeNationalFocus.focusId === 'string' &&
      merged.activeNationalFocus.focusId.length > 0 &&
      typeof merged.activeNationalFocus.durationDays === 'number' &&
      Number.isFinite(merged.activeNationalFocus.durationDays)
        ? {
            focusId: merged.activeNationalFocus.focusId,
            startedTick: Math.max(
              0,
              Math.floor(merged.activeNationalFocus.startedTick || 0)
            ),
            durationDays: Math.max(
              1,
              Math.round(merged.activeNationalFocus.durationDays)
            ),
            progressDays: Math.max(
              0,
              Math.min(
                Math.round(merged.activeNationalFocus.durationDays),
                Math.floor(merged.activeNationalFocus.progressDays || 0)
              )
            ),
          }
        : undefined,
    completedFocusIds: Array.isArray(merged.completedFocusIds)
      ? Array.from(
          new Set(
            merged.completedFocusIds.filter(
              (id): id is string => typeof id === 'string' && id.length > 0
            )
          )
        )
      : undefined,
    spyNetworks: (() => {
      if (!merged.spyNetworks || typeof merged.spyNetworks !== 'object') return undefined;
      const clean: Record<string, SpyNetworkState> = {};
      for (const [targetId, net] of Object.entries(merged.spyNetworks)) {
        if (!net || typeof net !== 'object' || typeof targetId !== 'string' || !targetId) continue;
        const intel =
          typeof net.intelLevel === 'number' && Number.isFinite(net.intelLevel)
            ? Math.max(0, Math.min(100, Math.round(net.intelLevel)))
            : 0;
        const deployedTick =
          typeof net.deployedTick === 'number' && Number.isFinite(net.deployedTick)
            ? Math.max(0, Math.floor(net.deployedTick))
            : 0;
        const startedTick =
          typeof net.startedTick === 'number' && Number.isFinite(net.startedTick)
            ? Math.max(0, Math.floor(net.startedTick))
            : deployedTick;
        const progress =
          typeof net.progress === 'number' && Number.isFinite(net.progress)
            ? Math.max(0, Math.min(100, Math.round(net.progress)))
            : Math.round(intel * 0.8);
        const dailyUpkeepGold =
          typeof net.dailyUpkeepGold === 'number' && Number.isFinite(net.dailyUpkeepGold)
            ? Math.max(0.1, Number(net.dailyUpkeepGold.toFixed(2)))
            : 1.5;
        clean[targetId] = {
          targetNationId: targetId,
          startedTick,
          progress,
          dailyUpkeepGold,
          deployedTick,
          intelLevel: intel,
          ...(typeof net.compromisedUntilTick === 'number' && Number.isFinite(net.compromisedUntilTick)
            ? { compromisedUntilTick: Math.max(0, Math.floor(net.compromisedUntilTick)) }
            : {}),
          ...(typeof net.lastIntelTick === 'number' && Number.isFinite(net.lastIntelTick)
            ? { lastIntelTick: Math.max(0, Math.floor(net.lastIntelTick)) }
            : {}),
        };
      }
      return Object.keys(clean).length > 0 ? clean : undefined;
    })(),
  };
}
