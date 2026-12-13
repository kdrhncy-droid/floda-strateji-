import {
  DiplomaticRelation,
  GameModeId,
  IdeologyId,
  Nation,
  TechAdvantageId,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import {
  FORMABLE_EMPIRES,
  IDEOLOGIES,
  getReformsForMode,
  getTechTreeForMode,
} from '../../data/world2026Data';
import { formatGameDate } from '../simulationEngine';
import {
  getOrCreateRelation,
  relationKey,
} from '../core/diplomacyHelpers';
import {
  computeTechResearchCost,
  isTechTooFarAheadForAi,
  computeTechPrerequisiteChain,
  spendTechAdvantagePoint,
  TECH_ADVANTAGES,
} from '../researchAndAdvantagesEngine';
import { EmpireActionPatch } from './empireActionTypes';

export function formEmpireDomain(params: {
  empireId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  playerNationId: string;
  tick: number;
  gameMode: GameModeId;
  newsEvents: WorldNewsEvent[];
}): EmpireActionPatch {
  const {
    empireId,
    nations,
    territories,
    playerNationId,
    tick,
    gameMode,
    newsEvents,
  } = params;
  const p = nations[playerNationId];
  const emp = FORMABLE_EMPIRES.find((e) => e.id === empireId);
  if (!p || !emp) return {};

  const completedEras = p.completedRiseEraIds || [];
  if (p.formedEmpireId === emp.id || completedEras.includes(emp.id)) {
    return {
      toastMessage: `${emp.name} dönemi zaten tamamlandı!`,
    };
  }

  if (
    emp.prerequisiteEmpireId &&
    !completedEras.includes(emp.prerequisiteEmpireId) &&
    p.formedEmpireId !== emp.prerequisiteEmpireId
  ) {
    const prevEra = FORMABLE_EMPIRES.find(
      (e) => e.id === emp.prerequisiteEmpireId
    );
    return {
      toastMessage: `Önce bir önceki yükseliş dönemini tamamlamalısınız: ${prevEra?.name || emp.prerequisiteEmpireId}`,
    };
  }

  // Only permanently owned (!t.isOccupied) territories count toward Empire / Rise Era requirements!
  const territoryCount = Object.values(territories).filter(
    (t) => t && t.ownerId === playerNationId && !t.isOccupied
  ).length;
  if (territoryCount < emp.requiredProvinces) {
    return {
      toastMessage: `${emp.name} ilanı için en az ${emp.requiredProvinces} kalıcı eyalet gerekli! (Mevcut: ${territoryCount})`,
    };
  }

  if (emp.requiredTerritoryIds && emp.requiredTerritoryIds.length > 0) {
    const missingNames: string[] = [];
    emp.requiredTerritoryIds.forEach((reqId, idx) => {
      const reqTerr = territories[reqId];
      if (reqTerr && (reqTerr.ownerId !== playerNationId || reqTerr.isOccupied)) {
        missingNames.push(emp.requiredTerritoryNames?.[idx] || reqTerr.name);
      }
    });
    if (missingNames.length > 0) {
      return {
        toastMessage: `${emp.name} için şu kilit bölgeleri kalıcı olarak kontrol etmelisiniz: ${missingNames.join(', ')}`,
      };
    }
  }

  if (
    emp.requiredTechCount &&
    (p.unlockedTechs?.length || 0) < emp.requiredTechCount
  ) {
    return {
      toastMessage: `${emp.name} için en az ${emp.requiredTechCount} teknoloji araştırmış olmalısınız! (Mevcut: ${p.unlockedTechs?.length || 0})`,
    };
  }

  if (emp.requiredStability && p.stability < emp.requiredStability) {
    return {
      toastMessage: `${emp.name} için devlet istikrarı en az %${emp.requiredStability} olmalıdır! (Mevcut: %${Math.round(p.stability)})`,
    };
  }

  const goldCost = emp.goldCost || 0;
  if (goldCost > 0 && p.treasury < goldCost) {
    return {
      toastMessage: `${emp.name} için hazinede en az ${goldCost.toLocaleString('tr-TR')} Altın bulunmalıdır!`,
    };
  }

  const nextCompleted = Array.from(new Set([...completedEras, emp.id]));
  const shouldAdoptImperialIdentity = !emp.keepIdentity;
  const isConquestDecision = emp.category === 'CONQUEST_DECISION';

  let nextCapitalId = p.capitalTerritoryId;
  let updatedTerritories: Record<string, Territory> | undefined;
  const targetCap = emp.capitalTerritoryId
    ? territories[emp.capitalTerritoryId]
    : undefined;
  if (
    targetCap &&
    targetCap.ownerId === playerNationId &&
    !targetCap.isOccupied &&
    targetCap.id !== p.capitalTerritoryId
  ) {
    nextCapitalId = targetCap.id;
    updatedTerritories = { ...territories };
    if (p.capitalTerritoryId && updatedTerritories[p.capitalTerritoryId]) {
      updatedTerritories[p.capitalTerritoryId] = {
        ...updatedTerritories[p.capitalTerritoryId],
        isCapital: false,
      };
    }
    updatedTerritories[targetCap.id] = {
      ...targetCap,
      isCapital: true,
    };
  }

  const prestigeBonus = emp.prestigeReward ?? (emp.stage ?? 1) * 35;

  return {
    soundCue: 'warHorn',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        name: shouldAdoptImperialIdentity ? emp.name : p.name,
        flagCode: shouldAdoptImperialIdentity ? emp.newFlagCode : p.flagCode,
        color: shouldAdoptImperialIdentity ? emp.newColor : p.color,
        defaultMapColor: shouldAdoptImperialIdentity ? undefined : p.defaultMapColor,
        capitalTerritoryId: nextCapitalId,
        formedEmpireId: isConquestDecision ? p.formedEmpireId : emp.id,
        completedRiseEraIds: nextCompleted,
        ...(emp.imperialTitleReward
          ? { imperialTitle: emp.imperialTitleReward }
          : {}),
        prestige: (p.prestige ?? 0) + prestigeBonus,
        treasury: Math.max(0, p.treasury - goldCost) + emp.treasuryReward,
        manpower: p.manpower + emp.manpowerReward,
        stability: Math.min(100, p.stability + emp.stabilityReward),
      },
    },
    ...(updatedTerritories ? { territories: updatedTerritories } : {}),
    newsEvents: [
      {
        id: `news_${Date.now()}_empire`,
        tick,
        dateStr: formatGameDate(tick, gameMode),
        title: isConquestDecision
          ? `TARİHÎ FETİH FERMANI: ${emp.name}!`
          : `YÜKSELİŞ DÖNEMİ: ${emp.name}!`,
        description: `${p.name}, "${emp.name}" fermanını ilan etti (${emp.bonusSummary}).`,
        type: 'REFORM',
      },
      ...newsEvents.slice(0, 39),
    ],
    toastMessage: isConquestDecision
      ? `Tarihî Fetih Fermanı İlan Edildi: ${emp.name}!`
      : `${emp.name} yükseliş dönemi resmen başlatıldı!`,
  };
}

export function startResearchDomain(params: {
  techId: string;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  const { techId, nations, playerNationId, gameMode, tick = 0 } = params;
  const p = nations[playerNationId];
  const tech = getTechTreeForMode(gameMode).find((t) => t.id === techId);
  if (!p || !tech) return {};

  if (p.unlockedTechs.includes(techId)) {
    return { toastMessage: `${tech.name} zaten araştırıldı.` };
  }
  if (tech.prerequisite && !p.unlockedTechs.includes(tech.prerequisite)) {
    return { toastMessage: 'Önce önceki kademe araştırmayı tamamlamalısınız!' };
  }
  if (p.activeResearch?.techId === techId) {
    return { toastMessage: `${tech.name} zaten aktif olarak araştırılıyor!` };
  }

  const aot = computeTechResearchCost({
    tech,
    tick,
    gameMode,
    unlockedTechs: p.unlockedTechs,
    techTree: getTechTreeForMode(gameMode),
  });
  const effectiveTotalCost = aot.effectiveCost;

  const researchProgressByTech = { ...(p.researchProgressByTech ?? {}) };
  if (p.activeResearch) {
    researchProgressByTech[p.activeResearch.techId] = Math.max(
      0,
      p.activeResearch.progress
    );
  }
  const savedProgress = researchProgressByTech[techId];
  const resumedProgress = Number.isFinite(savedProgress)
    ? Math.min(effectiveTotalCost, Math.max(0, savedProgress))
    : 0;
  researchProgressByTech[techId] = resumedProgress;

  const existingQueue = (p.researchQueue ?? []).filter(
    (id) => !p.unlockedTechs.includes(id)
  );
  const nextResearchQueue =
    existingQueue[0] === techId ? existingQueue.slice(1) : [];

  const penaltyNote =
    aot.penaltyPct > 0 || aot.singleBranchMultiplier > 1
      ? ` (${[
          aot.penaltyPct > 0 ? `Çağ Ötesi +%${aot.penaltyPct}` : null,
          aot.singleBranchMultiplier > 1
            ? `Tek-Dal Yükü +%${Math.round((aot.singleBranchMultiplier - 1) * 100)}`
            : null,
        ]
          .filter(Boolean)
          .join(' + ')} maliyet: ${effectiveTotalCost} araştırma puanı)`
      : '';
  return {
    soundCue: 'click',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        researchProgressByTech,
        researchQueue: nextResearchQueue,
        activeResearch: {
          techId,
          progress: resumedProgress,
          totalCost: effectiveTotalCost,
          startedTick: tick,
        },
      },
    },
    toastMessage:
      resumedProgress > 0
        ? `${tech.name} araştırması kaldığı yerden devam ediyor.${penaltyNote}`
        : `${tech.name} araştırması başladı! Aylık bilim üretimine göre ilerleyecek.${penaltyNote}`,
  };
}

export function startResearchRouteDomain(params: {
  techId: string;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  const { techId, nations, playerNationId, gameMode, tick = 0 } = params;
  const p = nations[playerNationId];
  const techTree = getTechTreeForMode(gameMode);
  const targetTech = techTree.find((t) => t.id === techId);
  if (!p || !targetTech) return {};

  if (p.unlockedTechs.includes(techId)) {
    return { toastMessage: `${targetTech.name} zaten araştırıldı.` };
  }

  const chain = computeTechPrerequisiteChain(
    techId,
    techTree,
    p.unlockedTechs
  );
  if (chain.length === 0) {
    return { toastMessage: `${targetTech.name} zaten araştırıldı.` };
  }

  if (chain.length === 1) {
    return startResearchDomain({
      techId: chain[0].id,
      nations,
      playerNationId,
      gameMode,
      tick,
    });
  }

  const firstTech = chain[0];
  const queuedIds = chain.slice(1).map((t) => t.id);

  if (p.activeResearch?.techId === firstTech.id) {
    return {
      soundCue: 'click',
      nations: {
        ...nations,
        [playerNationId]: {
          ...p,
          researchQueue: queuedIds,
        },
      },
      toastMessage: `Araştırma Rotası Kuruldu (${chain.length} Adım): ${
        firstTech.shortTitle ?? firstTech.name
      } → ${targetTech.shortTitle ?? targetTech.name}`,
    };
  }

  const aot = computeTechResearchCost({
    tech: firstTech,
    tick,
    gameMode,
    unlockedTechs: p.unlockedTechs,
    techTree,
  });
  const effectiveTotalCost = aot.effectiveCost;
  const researchProgressByTech = { ...(p.researchProgressByTech ?? {}) };
  if (p.activeResearch) {
    researchProgressByTech[p.activeResearch.techId] = Math.max(
      0,
      p.activeResearch.progress
    );
  }
  const savedProgress = researchProgressByTech[firstTech.id];
  const resumedProgress = Number.isFinite(savedProgress)
    ? Math.min(effectiveTotalCost, Math.max(0, savedProgress))
    : 0;
  researchProgressByTech[firstTech.id] = resumedProgress;

  return {
    soundCue: 'click',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        researchProgressByTech,
        researchQueue: queuedIds,
        activeResearch: {
          techId: firstTech.id,
          progress: resumedProgress,
          totalCost: effectiveTotalCost,
          startedTick: tick,
        },
      },
    },
    toastMessage: `Araştırma Rotası Kuruldu (${chain.length} Adım): ${
      firstTech.shortTitle ?? firstTech.name
    } → ${targetTech.shortTitle ?? targetTech.name}`,
  };
}

export function clearResearchQueueDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p || !(p.researchQueue && p.researchQueue.length > 0)) return {};
  return {
    soundCue: 'click',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        researchQueue: [],
      },
    },
    toastMessage:
      'Planlanan araştırma rotası temizlendi; aktif proje devam ediyor.',
  };
}

export function pickNextAutoResearchTech(
  nation: Pick<Nation, 'unlockedTechs' | 'researchProgressByTech'>,
  gameMode: GameModeId
) {
  const tree = getTechTreeForMode(gameMode);
  const unlocked = nation.unlockedTechs || [];
  const saved = nation.researchProgressByTech || {};
  const allAvailable = tree.filter(
    (tech) =>
      !unlocked.includes(tech.id) &&
      (!tech.prerequisite || unlocked.includes(tech.prerequisite))
  );
  if (allAvailable.length === 0) return null;

  // v1.7.0 Tek-Dal Önlemi: auto-research keeps the branches balanced — it skips technologies that would
  // push one branch more than AI_SINGLE_BRANCH_MAX_LEAD_TIERS ahead of the others, unless nothing else
  // is available (then the player simply pays the single-branch surcharge).
  const balanced = allAvailable.filter(
    (tech) => !isTechTooFarAheadForAi({ tech, unlockedTechs: unlocked, techTree: tree })
  );
  const available = balanced.length > 0 ? balanced : allAvailable;

  // Prefer any partially researched available tech first, then lowest tier, then cheapest RP cost
  return [...available].sort((a, b) => {
    const progA = Number.isFinite(saved[a.id]) ? Math.max(0, saved[a.id]) : 0;
    const progB = Number.isFinite(saved[b.id]) ? Math.max(0, saved[b.id]) : 0;
    if (progA > 0 && progB <= 0) return -1;
    if (progB > 0 && progA <= 0) return 1;
    if (a.tier !== b.tier) return a.tier - b.tier;
    return a.cost - b.cost;
  })[0];
}

export function toggleAutoResearchDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  const { nations, playerNationId, gameMode, tick = 0 } = params;
  const p = nations[playerNationId];
  if (!p) return {};

  const nextEnabled = !(p.autoResearch ?? false);
  let nextActive = p.activeResearch ?? null;
  const researchProgressByTech = { ...(p.researchProgressByTech ?? {}) };
  let startedName: string | null = null;

  if (nextEnabled && !nextActive) {
    const nextTech = pickNextAutoResearchTech(p, gameMode);
    if (nextTech) {
      const aot = computeTechResearchCost({
        tech: nextTech,
        tick,
        gameMode,
        unlockedTechs: p.unlockedTechs,
        techTree: getTechTreeForMode(gameMode),
      });
      const savedProg = Number.isFinite(researchProgressByTech[nextTech.id])
        ? Math.min(aot.effectiveCost, Math.max(0, researchProgressByTech[nextTech.id]))
        : 0;
      researchProgressByTech[nextTech.id] = savedProg;
      nextActive = {
        techId: nextTech.id,
        progress: savedProg,
        totalCost: aot.effectiveCost,
        startedTick: tick,
      };
      startedName = nextTech.name;
    }
  }

  return {
    soundCue: 'click',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        autoResearch: nextEnabled,
        activeResearch: nextActive,
        researchProgressByTech,
      },
    },
    toastMessage: nextEnabled
      ? startedName
        ? `Otomatik araştırma açıldı: ${startedName} başlatıldı.`
        : 'Otomatik araştırma açıldı; biten teknolojiden sonra yenisi otomatik başlayacak.'
      : 'Otomatik araştırma kapatıldı.',
  };
}

export function cancelResearchDomain(params: {
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p || !p.activeResearch) return {};
  const researchProgressByTech = {
    ...(p.researchProgressByTech ?? {}),
    [p.activeResearch.techId]: Math.max(0, p.activeResearch.progress),
  };
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        researchProgressByTech,
        researchQueue: [],
        activeResearch: null,
        autoResearch: false,
      },
    },
    toastMessage: 'Araştırma duraklatıldı; ilerlemesi kaydedildi.',
  };
}

export function unlockTechDomain(params: {
  techId: string;
  nations: Record<string, Nation>;
  playerNationId: string;
  gameMode: GameModeId;
  tick?: number;
}): EmpireActionPatch {
  // Direct entry point from UI button or hotkey: starts timed research
  return startResearchDomain(params);
}

export function enactReformDomain(params: {
  reformId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  playerNationId: string;
  gameMode: GameModeId;
}): EmpireActionPatch {
  const { reformId, nations, relations, playerNationId, gameMode } = params;
  const p = nations[playerNationId];
  const ref = getReformsForMode(gameMode).find((r) => r.id === reformId);
  if (!p || !ref || p.enactedReforms.includes(reformId)) return {};
  if (p.treasury < ref.costGold || p.researchPoints < ref.costResearch) {
    return {
      toastMessage: 'Reform için yeterli altın veya araştırma puanı yok.',
    };
  }

  let nextRelations: Record<string, DiplomaticRelation> | undefined;
  if (reformId === 'ref_imperial_diplomacy') {
    nextRelations = { ...relations };
    for (const other of Object.values(nations)) {
      if (!other || other.id === playerNationId || other.isEliminated) continue;
      const key = relationKey(playerNationId, other.id);
      const currentRelation = getOrCreateRelation(
        nextRelations,
        playerNationId,
        other.id
      );
      nextRelations[key] = {
        ...currentRelation,
        score: Math.min(100, currentRelation.score + 15),
      };
    }
  }

  return {
    soundCue: 'treaty',
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - ref.costGold,
        researchPoints: p.researchPoints - ref.costResearch,
        enactedReforms: [...p.enactedReforms, reformId],
        stability:
          reformId === 'ref_welfare_state'
            ? Math.min(100, p.stability + 12)
            : p.stability,
        aggressiveExpansion:
          reformId === 'ref_imperial_diplomacy'
            ? Math.max(0, (p.aggressiveExpansion || 0) - 15)
            : p.aggressiveExpansion,
      },
    },
    ...(nextRelations ? { relations: nextRelations } : {}),
    toastMessage: `Ulusal Reform Yürürlüğe Girdi: ${ref.name}`,
  };
}

export function upgradeTechAdvantageDomain(params: {
  advantageId: TechAdvantageId;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { advantageId, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p) return {};
  const def = TECH_ADVANTAGES.find((a) => a.id === advantageId);
  if (!def) return {};

  const spent = spendTechAdvantagePoint(p, advantageId);
  if (!spent.ok) {
    return { toastMessage: spent.error };
  }

  return {
    soundCue: 'treaty',
    nations: {
      ...nations,
      [playerNationId]: spent.nation,
    },
    activeUnlockBanner: {
      id: `adv_${advantageId}_${spent.nextTier}_${Date.now()}`,
      category: 'Medeniyet Avantajı',
      title: `${def.name} - Kilidi Açıldı`,
      subtitle: `${def.name.toLocaleUpperCase('tr-TR')}: ${def.perTierSummary} (${spent.nextTier}/${def.maxTier})`,
      kind: 'TECH_ADVANTAGE',
      createdAtMs: Date.now(),
    },
    toastMessage: `Teknoloji Avantajı Yükseltildi: ${def.name} (Kademe ${spent.nextTier}/${def.maxTier})`,
  };
}

export function changeIdeologyDomain(params: {
  newIdeology: IdeologyId;
  nations: Record<string, Nation>;
  playerNationId: string;
}): EmpireActionPatch {
  const { newIdeology, nations, playerNationId } = params;
  const p = nations[playerNationId];
  if (!p || p.ideology === newIdeology) return {};
  return {
    soundCue: 'treaty',
    nations: {
      ...nations,
      [playerNationId]: { ...p, ideology: newIdeology },
    },
    toastMessage: `Devlet ideolojisi ${IDEOLOGIES[newIdeology].name} olarak güncellendi.`,
  };
}
