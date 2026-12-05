import { COMMANDERS } from '../data/world2026Data';
import { ActiveWar, Nation, Territory } from '../types/game';
import type { EmpireSoundCue } from './actions/empireActionTypes';

export {
  TERRAIN_INFO,
  determineProvinceTerrain,
  getNationNotableLords,
  getNationRulerName,
  type TerrainMetadata,
} from './core/terrainAndHistoricalLords';

// ==========================================
// 3. PASHA ARCHETYPES, RETINUE & ADMIN STRAIN
// ==========================================

export function getLordRetinueTroops(
  lordId: string,
  territories: Record<string, Territory>
): number {
  const fiefCount = Object.values(territories).filter(
    (t) => t.fiefLordId === lordId
  ).length;
  const cmd = COMMANDERS.find((c) => c.id === lordId);
  const baseRetinue = cmd ? 4000 : 3000;
  return baseRetinue + fiefCount * 2500;
}

export type LordArchetype = 'IKTISATCI' | 'ALIM' | 'MARESAL';

export interface LordInvestmentEvent {
  lordId: string;
  lordName: string;
  nationId: string;
  territoryId: string;
  territoryName: string;
  buildingType: 'factory' | 'university' | 'barracks' | 'fortress' | 'tradeHub';
  buildingName: string;
  level: number;
  incomeBoostLabel: string;
}

export function getLordArchetype(lordId: string): {
  archetype: LordArchetype;
  label: string;
  badge: string;
  description: string;
} {
  const cmd = COMMANDERS.find((c) => c.id === lordId);
  const spec = (cmd?.specialty || '').toLowerCase();
  const name = (cmd?.name || '').toLowerCase();

  if (
    spec.includes('teknoloji') ||
    spec.includes('hava') ||
    spec.includes('ar-ge') ||
    name.includes('selçuk')
  ) {
    return {
      archetype: 'ALIM',
      label: 'Alim & Teknokrat',
      badge: 'Bilim & Ar-Ge',
      description:
        'Tımarında üniversite ve medrese/laboratuvar kurarak bilim üretir.',
    };
  }

  if (
    spec.includes('kuşatma') ||
    spec.includes('piyade') ||
    spec.includes('savunma') ||
    name.includes('osman') ||
    name.includes('fahrettin')
  ) {
    return {
      archetype: 'MARESAL',
      label: 'Gazi Mareşal',
      badge: 'Askeri & Sur',
      description:
        'Tımarında kışla ve kale surlarını tahkim eder, düzenli garnizon yetiştirir.',
    };
  }

  return {
    archetype: 'IKTISATCI',
    label: 'İktisatçı & Tüccar',
    badge: 'Sanayi & Ticaret',
    description:
      'Tımarında fabrika ve ticaret limanları inşa ederek devletin altın gelirini büyütür.',
  };
}

export const DIRECT_DOMAIN_LIMIT = 5;

export function calculateAdministrativeStrain(ownedTerritories: Territory[]): {
  directOwnedCount: number;
  fiefAssignedCount: number;
  capacityLimit: number;
  excessCount: number;
  penaltyPct: number;
} {
  const directOwnedCount = ownedTerritories.filter((t) => !t.fiefLordId).length;
  const fiefAssignedCount = ownedTerritories.filter((t) =>
    Boolean(t.fiefLordId)
  ).length;
  const excessCount = Math.max(0, directOwnedCount - DIRECT_DOMAIN_LIMIT);
  const penaltyPct = Math.min(40, excessCount * 4);

  return {
    directOwnedCount,
    fiefAssignedCount,
    capacityLimit: DIRECT_DOMAIN_LIMIT,
    excessCount,
    penaltyPct,
  };
}

export function processWeeklyBannerlordUpdates(
  nations: Record<string, Nation>,
  territories: Record<string, Territory>,
  _weekTick: number = 0
): {
  updatedNations: Record<string, Nation>;
  updatedTerritories: Record<string, Territory>;
  investmentEvents: LordInvestmentEvent[];
} {
  const nextNations: Record<string, Nation> = { ...nations };
  const nextTerritories: Record<string, Territory> = { ...territories };
  const investmentEvents: LordInvestmentEvent[] = [];

  // Fief Lords maintain castle walls and calm local unrest without spawning free buildings or free armies out of thin air!
  Object.values(nextTerritories).forEach((t) => {
    const curWall = t.castleWallHp ?? 100;
    const nextWall = Math.min(100, curWall + 8);

    if (t.fiefLordId && !t.isOccupied) {
      const calmedUnrest = Math.max(0, t.unrest - 4);
      if (nextWall !== curWall || calmedUnrest !== t.unrest) {
        nextTerritories[t.id] = {
          ...t,
          castleWallHp: nextWall,
          unrest: calmedUnrest,
        };
      }
    } else if (nextWall !== curWall) {
      nextTerritories[t.id] = {
        ...t,
        castleWallHp: nextWall,
      };
    }
  });

  Object.keys(nextNations).forEach((nId) => {
    const n = nextNations[nId];
    if (!n || n.isEliminated) return;

    const ownedProvs = Object.values(nextTerritories).filter(
      (t) => t.ownerId === nId
    );
    const fiefProvs = ownedProvs.filter((t) => Boolean(t.fiefLordId)).length;

    const influenceGain =
      6 + (n.recruitedGeneralIds?.length || 0) * 3 + fiefProvs * 4;

    nextNations[nId] = {
      ...n,
      clanInfluence: Math.min(999, (n.clanInfluence ?? 120) + influenceGain),
    };
  });

  return {
    updatedNations: nextNations,
    updatedTerritories: nextTerritories,
    investmentEvents,
  };
}

// ==========================================
// 4. PASHA LOYALTY (0-100), FAVORS & REBELLION
// ==========================================

export const DEFAULT_LORD_LOYALTY = 78;
export const BESTOW_FAVOR_GOLD_COST = 180;
export const BESTOW_FAVOR_LOYALTY_GAIN = 18;
export const REBELLION_LOYALTY_THRESHOLD = 25;

export interface LordLoyaltySummary {
  lordId: string;
  loyalty: number;
  fiefCount: number;
  weeklyDrift: number;
  statusLabel: string;
  tone: 'EMERALD' | 'SKY' | 'AMBER' | 'ROSE';
  warningReason: string | null;
}

export interface PashaRebellionEvent {
  nationId: string;
  lordId: string;
  lordName: string;
  rebelTerritoryNames: string[];
  joinedNationId: string;
  joinedNationName: string;
}

export function getLordLoyalty(nation: Nation, lordId: string): number {
  const raw = nation.lordLoyalties?.[lordId];
  if (typeof raw === 'number' && !Number.isNaN(raw)) {
    return Math.max(0, Math.min(100, Math.round(raw)));
  }
  return DEFAULT_LORD_LOYALTY;
}

export function getLordLoyaltySummary(
  nation: Nation,
  lordId: string,
  territories: Record<string, Territory>
): LordLoyaltySummary {
  const loyalty = getLordLoyalty(nation, lordId);
  const fiefCount = Object.values(territories).filter(
    (t) => t.ownerId === nation.id && t.fiefLordId === lordId
  ).length;

  let weeklyDrift = 0;
  let warningReason: string | null = null;

  if (fiefCount === 0) {
    weeklyDrift -= 1.5;
    warningReason = 'Tımarsız Paşa (-1.5/hf)';
  } else if (fiefCount <= 2) {
    weeklyDrift += 1.5;
  } else {
    const ambitionPenalty = (fiefCount - 2) * 3;
    weeklyDrift -= ambitionPenalty;
    warningReason = `Aşırı Tımar Gücü & Kibir (-${ambitionPenalty}/hf)`;
  }

  if (nation.taxRate > 42) {
    weeklyDrift -= 2;
    warningReason = warningReason || 'Ağır Vergi Yükü (-2/hf)';
  } else if (nation.taxRate <= 26) {
    weeklyDrift += 1;
  }

  if (nation.bannerCalledLordIds?.includes(lordId)) {
    weeklyDrift -= 1;
  }

  if (nation.stability >= 80) {
    weeklyDrift += 0.5;
  } else if (nation.stability < 45) {
    weeklyDrift -= 1.5;
    warningReason = warningReason || 'Düşük Devlet İstikrarı (-1.5/hf)';
  }

  let statusLabel = 'Sadık Sancakbeyi';
  let tone: LordLoyaltySummary['tone'] = 'EMERALD';

  if (loyalty < REBELLION_LOYALTY_THRESHOLD) {
    statusLabel = 'İsyan Eşiğinde!';
    tone = 'ROSE';
  } else if (loyalty < 50) {
    statusLabel = 'Huzursuz';
    tone = 'AMBER';
  } else if (loyalty < 75) {
    statusLabel = 'Dengeli';
    tone = 'SKY';
  }

  return {
    lordId,
    loyalty,
    fiefCount,
    weeklyDrift: Number(weeklyDrift.toFixed(1)),
    statusLabel,
    tone,
    warningReason,
  };
}

export function withUpdatedLordLoyalty(
  nation: Nation,
  lordId: string,
  delta: number
): Nation {
  const cur = getLordLoyalty(nation, lordId);
  const nextVal = Math.max(0, Math.min(100, Math.round(cur + delta)));
  return {
    ...nation,
    lordLoyalties: {
      ...(nation.lordLoyalties || {}),
      [lordId]: nextVal,
    },
  };
}

export function bestowFavorOnLordDomain(params: {
  lordId: string;
  nations: Record<string, Nation>;
  playerNationId: string;
}): {
  nations?: Record<string, Nation>;
  soundCue?: EmpireSoundCue;
  toastMessage?: string;
} {
  const { lordId, nations, playerNationId } = params;
  const p = nations[playerNationId];
  const cmd = COMMANDERS.find((c) => c.id === lordId);
  if (!p || !cmd) return {};

  if (p.treasury < BESTOW_FAVOR_GOLD_COST) {
    return {
      toastMessage: `Paşaya Hil'at & İhsan bağışı için ${BESTOW_FAVOR_GOLD_COST} Altın gerekli.`,
    };
  }

  const curLoyalty = getLordLoyalty(p, lordId);
  if (curLoyalty >= 100) {
    return {
      toastMessage: `${cmd.name} zaten sarsılmaz bir sadakatle (%100) bağlı!`,
    };
  }

  const boosted = withUpdatedLordLoyalty(p, lordId, BESTOW_FAVOR_LOYALTY_GAIN);
  return {
    soundCue: 'treaty',
    nations: {
      ...nations,
      [playerNationId]: {
        ...boosted,
        treasury: p.treasury - BESTOW_FAVOR_GOLD_COST,
        clanInfluence: Math.min(999, (p.clanInfluence ?? 120) + 5),
      },
    },
    toastMessage: `${cmd.name} adına Hil'at ve İhsan takdim edildi (+${BESTOW_FAVOR_LOYALTY_GAIN} Sadakat, +5 Nüfuz)!`,
  };
}

export function evaluateWeeklyLordLoyaltyAndRebellions(params: {
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  weekTick: number;
}): {
  updatedNations: Record<string, Nation>;
  updatedTerritories: Record<string, Territory>;
  updatedWars: ActiveWar[];
  rebellions: PashaRebellionEvent[];
} {
  const nextNations: Record<string, Nation> = { ...params.nations };
  const nextTerritories: Record<string, Territory> = { ...params.territories };
  const nextWars: ActiveWar[] = [...params.wars];
  const rebellions: PashaRebellionEvent[] = [];

  for (const nId of Object.keys(nextNations)) {
    const nation = nextNations[nId];
    if (!nation || nation.isEliminated) continue;
    const recruited = nation.recruitedGeneralIds || [];
    if (recruited.length === 0) continue;

    const nextLoyalties: Record<string, number> = {
      ...(nation.lordLoyalties || {}),
    };
    let nextRecruited = [...recruited];
    let nextCalled = [...(nation.bannerCalledLordIds || [])];
    let nextActiveGen = nation.activeGeneralId;

    for (const lordId of recruited) {
      const summary = getLordLoyaltySummary(nation, lordId, nextTerritories);
      const updatedScore = Math.max(
        0,
        Math.min(100, Math.round(summary.loyalty + summary.weeklyDrift))
      );
      nextLoyalties[lordId] = updatedScore;

      const weekIndex = Math.floor(params.weekTick / 7);
      if (
        updatedScore < REBELLION_LOYALTY_THRESHOLD &&
        summary.fiefCount > 0 &&
        (updatedScore <= 10 || (weekIndex + lordId.length) % 2 === 0)
      ) {
        const lordFiefs = Object.values(nextTerritories).filter(
          (t) => t.ownerId === nId && t.fiefLordId === lordId
        );
        if (lordFiefs.length === 0) continue;

        let defectorTargetNationId: string | null = null;
        for (const fief of lordFiefs) {
          if (
            fief.coreOwnerId &&
            fief.coreOwnerId !== nId &&
            nextNations[fief.coreOwnerId]
          ) {
            defectorTargetNationId = fief.coreOwnerId;
            break;
          }
          for (const nbId of fief.neighbors) {
            const nbOwner = nextTerritories[nbId]?.ownerId;
            if (
              nbOwner &&
              nbOwner !== nId &&
              nextNations[nbOwner] &&
              !nextNations[nbOwner].isEliminated
            ) {
              defectorTargetNationId = nbOwner;
              break;
            }
          }
          if (defectorTargetNationId) break;
        }

        if (!defectorTargetNationId) {
          const rival = Object.values(nextNations).find(
            (other) => other.id !== nId && !other.isEliminated
          );
          defectorTargetNationId = rival?.id || null;
        }
        if (!defectorTargetNationId) continue;

        const rebelProvinceNames: string[] = [];
        for (const fief of lordFiefs) {
          const totalOwnedNow = Object.values(nextTerritories).filter(
            (t) => t.ownerId === nId
          ).length;
          if (totalOwnedNow <= 1) break;

          rebelProvinceNames.push(fief.name);
          nextTerritories[fief.id] = {
            ...fief,
            ownerId: defectorTargetNationId,
            fiefLordId: undefined,
            isOccupied: false,
            occupiedById: undefined,
            occupiedFromId: undefined,
            constructionQueue: [],
            recruitmentQueue: [],
            missionary: null,
            siege: null,
            rebelledFromOwnerId: nId,
            unrest: 35,
            garrison: fief.garrison + 3500,
            units: {
              infantry: (fief.units?.infantry ?? fief.garrison) + 2800,
              armor: (fief.units?.armor || 0) + 700,
              airDrone: fief.units?.airDrone || 0,
            },
          };
        }

        if (rebelProvinceNames.length > 0) {
          const targetNation = nextNations[defectorTargetNationId];
          if (targetNation?.isEliminated) {
            nextNations[defectorTargetNationId] = {
              ...targetNation,
              isEliminated: false,
            };
          }
          const cmd = COMMANDERS.find((c) => c.id === lordId);
          const lordName = cmd ? cmd.name : 'Asi Sancakbeyi';

          nextRecruited = nextRecruited.filter((id) => id !== lordId);
          nextCalled = nextCalled.filter((id) => id !== lordId);
          if (nextActiveGen === lordId) {
            nextActiveGen = nextRecruited[0] || null;
          }
          delete nextLoyalties[lordId];

          const alreadyAtWar = nextWars.some(
            (w) =>
              (w.attackers.includes(nId) &&
                w.defenders.includes(defectorTargetNationId!)) ||
              (w.attackers.includes(defectorTargetNationId!) &&
                w.defenders.includes(nId))
          );
          if (!alreadyAtWar) {
            nextWars.push({
              id: `war_rebel_${params.weekTick}_${lordId}`,
              name: `${lordName} Paşa İsyanı (${nation.name})`,
              attackerId: defectorTargetNationId,
              defenderId: nId,
              attackers: [defectorTargetNationId],
              defenders: [nId],
              startedTick: params.weekTick,
              attackerWarScore: 10,
              casualtiesAttacker: 0,
              casualtiesDefender: 0,
            });
          }

          rebellions.push({
            nationId: nId,
            lordId,
            lordName,
            rebelTerritoryNames: rebelProvinceNames,
            joinedNationId: defectorTargetNationId,
            joinedNationName:
              nextNations[defectorTargetNationId]?.name || 'Asi Beylik',
          });
        }
      }
    }

    nextNations[nId] = {
      ...nation,
      lordLoyalties: nextLoyalties,
      recruitedGeneralIds: nextRecruited,
      bannerCalledLordIds: nextCalled,
      activeGeneralId: nextActiveGen,
    };
  }

  return {
    updatedNations: nextNations,
    updatedTerritories: nextTerritories,
    updatedWars: nextWars,
    rebellions,
  };
}
