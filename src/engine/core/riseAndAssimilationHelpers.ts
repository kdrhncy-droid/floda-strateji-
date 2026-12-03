import { FORMABLE_CIVILIZATIONS, FORMABLE_EMPIRES } from "../../data/world2026Data";
import { Nation, Territory } from "../../types/game";
import { computeCivilizationLegacyModifiers } from "../civilizationLegacyEngine";

type NationTechState =
  | Pick<Nation, 'unlockedTechs' | 'civilizationLegacies'>
  | null
  | undefined;

export function computeCompletedRiseEraBonuses(
  nation?: Pick<
    Nation,
    'completedRiseEraIds' | 'formedEmpireId' | 'completedCivilizationIds' | 'formedCivilizationId'
  > | null
): {
  taxPct: number;
  militaryPct: number;
  researchPct: number;
  assimilationPct: number;
} {
  const ids = new Set<string>([
    ...(nation?.completedRiseEraIds || []),
    ...(nation?.completedCivilizationIds || []),
  ]);
  if (nation?.formedEmpireId) {
    ids.add(nation.formedEmpireId);
  }
  if (nation?.formedCivilizationId) {
    ids.add(nation.formedCivilizationId);
  }
  let taxPct = 0;
  let militaryPct = 0;
  let researchPct = 0;
  let assimilationPct = 0;
  if (ids.size === 0) {
    return { taxPct, militaryPct, researchPct, assimilationPct };
  }
  for (const emp of [...FORMABLE_EMPIRES, ...FORMABLE_CIVILIZATIONS]) {
    if (!ids.has(emp.id)) continue;
    taxPct += emp.permanentTaxBonusPct || 0;
    militaryPct += emp.permanentMilitaryBonusPct || 0;
    researchPct += emp.permanentResearchBonusPct || 0;
    assimilationPct += emp.permanentAssimilationBonusPct || 0;
  }
  return { taxPct, militaryPct, researchPct, assimilationPct };
}

/**
 * Returns provincial economic/manpower efficiency (0.35 .. 1.0) based on Core / Assimilation status.
 * Core provinces (or 100% assimilated) operate at 100%; newly annexed unassimilated provinces operate at reduced yield.
 */
export function getTerritoryAssimilationEfficiency(
  territory: Pick<Territory, 'coreOwnerId' | 'ownerId' | 'assimilation'>,
  ownerId?: string
): number {
  const effectiveOwner = ownerId ?? territory.ownerId;
  const assim = territory.assimilation ?? (territory.coreOwnerId === effectiveOwner ? 100 : 25);
  if (territory.coreOwnerId === effectiveOwner || assim >= 100) {
    return 1.0;
  }
  const clamped = Math.max(0, Math.min(100, assim));
  return Number((0.35 + 0.65 * (clamped / 100)).toFixed(3));
}

/** ADM_1 (-30%) and UNIFIED_BUREAUCRACY Legacy reduce positive unrest drift in non-core provinces. */
export function adjustOccupiedUnrestDrift(
  nation: NationTechState,
  baseDrift: number
): number {
  if (baseDrift <= 0) return baseDrift;
  let factor = nation?.unlockedTechs?.includes('adm_1') ? 0.7 : 1.0;
  if (nation?.civilizationLegacies) {
    factor *= computeCivilizationLegacyModifiers(nation).unrestDriftMult;
  }
  if (factor === 1.0) return baseDrift;
  return Number((baseDrift * factor).toFixed(2));
}

/** ADM_2 (-25%), ADM_2B (-10%), ADM_6B (-15%), ADM_8 (-15%), and CONQUEST_CLAIMS Legacy reduce positive aggressive-expansion gains; losses are unchanged. */
export function adjustAggressiveExpansionGain(
  nation: NationTechState,
  baseGain: number
): number {
  if (baseGain <= 0) return baseGain;
  let factor = 1.0;
  if (nation?.unlockedTechs?.includes('adm_2')) factor *= 0.75;
  if (nation?.unlockedTechs?.includes('adm_2b')) factor *= 0.9;
  if (nation?.unlockedTechs?.includes('adm_6b')) factor *= 0.85;
  if (nation?.unlockedTechs?.includes('adm_8')) factor *= 0.85;
  if (nation?.civilizationLegacies) {
    factor *= computeCivilizationLegacyModifiers(nation).aeGainMult;
  }
  if (factor === 1.0) return baseGain;
  return Number((baseGain * factor).toFixed(2));
}

