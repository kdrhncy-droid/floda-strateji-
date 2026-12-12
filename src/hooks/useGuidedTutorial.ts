import { useSyncExternalStore } from 'react';
import type {
  ActiveWar,
  ArmyMovement,
  BottomDrawerTab,
  Nation,
  NavalFleet,
  SpeedLevel,
  Territory,
} from '../types/game';
import { sound } from '../utils/soundEngine';

export const GUIDED_TUTORIAL_STORAGE_KEY = 'FLODA_GUIDED_TUTORIAL_V1';

export type TutorialStatus = 'ACTIVE' | 'COMPLETED' | 'DISMISSED';

export type TutorialTargetId =
  | 'nav-CONSTRUCTION'
  | 'nav-ECONOMY'
  | 'nav-MILITARY'
  | 'nav-DIPLOMACY'
  | 'nav-GOVERNMENT'
  | 'hud-pause'
  | 'province-recruit'
  | 'province-march';

export type ContextualTipId =
  | 'FIRST_WAR'
  | 'FIRST_SUPPLY_OVERAGE'
  | 'FIRST_NAVAL_FLEET';

export interface TutorialStepDefinition {
  id: string;
  title: string;
  body: string;
  rewardGold: number;
  rewardManpower: number;
  rewardLabel: string;
  targets: TutorialTargetId[];
  actionLabel: string;
}

export interface ContextualTipDefinition {
  id: ContextualTipId;
  title: string;
  body: string;
}

export interface TutorialSnapshotMetrics {
  buildingPlusQueue: number;
  economyInvestments: number;
  activeResearchId: string | null;
  troopsPlusQueue: number;
  movementsCount: number;
  equipmentLight: number;
  equipmentHeavy: number;
  supplyActiveTroops: number;
  supplyCapacity: number;
  supplyOveragePct: number;
  supplyUpkeepSurchargePct: number;
}

export interface TutorialRecruitmentSummary {
  troopsBefore: number;
  troopsAfter: number;
  equipmentLightBefore: number;
  equipmentLightAfter: number;
  equipmentHeavyBefore: number;
  equipmentHeavyAfter: number;
  supplyActiveTroopsBefore: number;
  supplyActiveTroopsAfter: number;
  supplyCapacityBefore: number;
  supplyCapacityAfter: number;
  supplyOveragePctBefore: number;
  supplyOveragePctAfter: number;
  supplyUpkeepSurchargePctBefore: number;
  supplyUpkeepSurchargePctAfter: number;
}

export interface GuidedTutorialState {
  status: TutorialStatus;
  stepIndex: number;
  collapsed: boolean;
  completionBannerVisible: boolean;
  rewardedSteps: number[];
  seenContextualTips: ContextualTipId[];
  activeContextualTip: ContextualTipId | null;
  activeHighlights: TutorialTargetId[];
  baseline: TutorialSnapshotMetrics | null;
  lastRecruitmentSummary: TutorialRecruitmentSummary | null;
}

export const GUIDED_TUTORIAL_STEPS: readonly TutorialStepDefinition[] = [
  {
    id: 'SELECT_PROVINCE',
    title: 'Başkentine veya Eyaletine Bak',
    body: "Haritada kendi eyaletlerinden birine dokunarak alt Eyalet Çubuğu'nu aç. Şehir ekonomisi, garnizon ve hızlı komutlar buradan yönetilir.",
    rewardGold: 150,
    rewardManpower: 0,
    rewardLabel: '+150 Altın',
    targets: [],
    actionLabel: 'Başkenti Seç',
  },
  {
    id: 'ECONOMY_AND_TECH',
    title: 'Ekonomi, İnşaat ve Araştırma',
    body: 'Alt çubuktan İnşaat, Ekonomi veya Devlet sekmesini aç; bir bina sıraya koy, yatırım yap veya yeni teknoloji seç.',
    rewardGold: 250,
    rewardManpower: 0,
    rewardLabel: '+250 Altın',
    targets: ['nav-CONSTRUCTION', 'nav-ECONOMY', 'nav-GOVERNMENT'],
    actionLabel: 'İnşaatı Aç',
  },
  {
    id: 'RECRUIT_ARMY',
    title: 'Ordu Kur ve İkmali Gör',
    body: 'Seçili eyaletten "+Asker Bas" düğmesine bas veya Ordu sekmesinden birlik eğit. Üst çubuktaki asker simgesi Ulusal İkmal sınırını gösterir.',
    rewardGold: 250,
    rewardManpower: 0,
    rewardLabel: '+250 Altın',
    targets: ['province-recruit', 'nav-MILITARY'],
    actionLabel: 'Ordu Sekmesini Aç',
  },
  {
    id: 'MARCH_ARMY',
    title: 'Zamanı Başlat ve Ordu Yürüt',
    body: 'Oyun duraklatılmışsa üstten Oynat (▶) ile zamanı akıt, ardından kendi eyaletindeki "Hareket" düğmesiyle birliği hedef eyalete gönder.',
    rewardGold: 0,
    rewardManpower: 300,
    rewardLabel: '+300 İnsan Gücü',
    targets: ['hud-pause', 'province-march'],
    actionLabel: 'Zamanı Başlat (2x)',
  },
  {
    id: 'OPEN_DIPLOMACY',
    title: 'Diplomasi Kartını İncele',
    body: 'Alt çubuktan Diplomasi sekmesini aç ya da haritada başka bir ülkenin bayrağına dokunarak ilişki ve antlaşma seçeneklerini incele.',
    rewardGold: 400,
    rewardManpower: 0,
    rewardLabel: '+400 Altın',
    targets: ['nav-DIPLOMACY'],
    actionLabel: 'Diplomasiyi Aç',
  },
];

export const CONTEXTUAL_TIPS: Record<ContextualTipId, ContextualTipDefinition> = {
  FIRST_WAR: {
    id: 'FIRST_WAR',
    title: 'İlk Savaşın Başladı',
    body: 'Düşman eyaletlerini kuşatarak savaş skoru kazan; yeterli skora ulaşınca Diplomasi veya sağ alttaki savaş simgesinden Barış Masasını açabilirsin.',
  },
  FIRST_SUPPLY_OVERAGE: {
    id: 'FIRST_SUPPLY_OVERAGE',
    title: 'Ulusal İkmal Kapasitesi Aşıldı',
    body: 'Toplam ordun ikmal sınırını geçtiği için bakım giderin arttı. Tahıl Ambarı / İkmal Deposu kurarak veya fazla birlikleri terhis ederek dengeleyebilirsin.',
  },
  FIRST_NAVAL_FLEET: {
    id: 'FIRST_NAVAL_FLEET',
    title: 'Donanma Kontrolü',
    body: 'Savaş gemilerin düşman kıyılarını ve boğazları ablukaya alır, açık denizdeki düşman filolarını önler ve deniz aşırı çıkarmalarını korur.',
  },
};

const DEFAULT_STATE: GuidedTutorialState = {
  status: 'ACTIVE',
  stepIndex: 0,
  collapsed: false,
  completionBannerVisible: false,
  rewardedSteps: [],
  seenContextualTips: [],
  activeContextualTip: null,
  activeHighlights: [],
  baseline: null,
  lastRecruitmentSummary: null,
};

function readPersistedState(): GuidedTutorialState {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_STATE, status: 'DISMISSED' };
  }
  try {
    const raw = window.localStorage.getItem(GUIDED_TUTORIAL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<GuidedTutorialState>;
    const validStatus: TutorialStatus =
      parsed.status === 'ACTIVE' ||
      parsed.status === 'COMPLETED' ||
      parsed.status === 'DISMISSED'
        ? parsed.status
        : 'ACTIVE';
    const safeStepIndex = Math.max(
      0,
      Math.min(GUIDED_TUTORIAL_STEPS.length - 1, Number(parsed.stepIndex) || 0)
    );
    return {
      status: validStatus,
      stepIndex: safeStepIndex,
      collapsed: Boolean(parsed.collapsed),
      completionBannerVisible: Boolean(parsed.completionBannerVisible),
      rewardedSteps: Array.isArray(parsed.rewardedSteps)
        ? parsed.rewardedSteps.filter((n) => Number.isInteger(n))
        : [],
      seenContextualTips: Array.isArray(parsed.seenContextualTips)
        ? parsed.seenContextualTips.filter(
            (id): id is ContextualTipId =>
              id === 'FIRST_WAR' ||
              id === 'FIRST_SUPPLY_OVERAGE' ||
              id === 'FIRST_NAVAL_FLEET'
          )
        : [],
      activeContextualTip: null,
      activeHighlights: computeHighlightsForStep(validStatus, safeStepIndex, false),
      baseline: null,
      lastRecruitmentSummary: null,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function computeHighlightsForStep(
  status: TutorialStatus,
  stepIndex: number,
  completionBannerVisible: boolean
): TutorialTargetId[] {
  if (status !== 'ACTIVE' || completionBannerVisible) return [];
  return GUIDED_TUTORIAL_STEPS[stepIndex]?.targets ?? [];
}

let currentState: GuidedTutorialState = readPersistedState();
const listeners = new Set<() => void>();

function persistState(next: GuidedTutorialState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      GUIDED_TUTORIAL_STORAGE_KEY,
      JSON.stringify({
        status: next.status,
        stepIndex: next.stepIndex,
        collapsed: next.collapsed,
        completionBannerVisible: next.completionBannerVisible,
        rewardedSteps: next.rewardedSteps,
        seenContextualTips: next.seenContextualTips,
      })
    );
  } catch {
    // ignore storage failures in private browsing
  }
}

function setState(updater: (prev: GuidedTutorialState) => GuidedTutorialState) {
  const prev = currentState;
  const nextRaw = updater(prev);
  const next: GuidedTutorialState = {
    ...nextRaw,
    activeHighlights: computeHighlightsForStep(
      nextRaw.status,
      nextRaw.stepIndex,
      nextRaw.completionBannerVisible
    ),
  };
  currentState = next;
  persistState(next);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): GuidedTutorialState {
  return currentState;
}

export function useGuidedTutorialState(): GuidedTutorialState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function isTutorialHighlightTarget(
  state: GuidedTutorialState,
  targetId: TutorialTargetId,
  enabled = true
): boolean {
  if (!enabled || state.status !== 'ACTIVE' || state.completionBannerVisible) {
    return false;
  }
  return state.activeHighlights.includes(targetId);
}

export function startGuidedTutorial(): void {
  setState((prev) => ({
    ...prev,
    status: 'ACTIVE',
    stepIndex: 0,
    collapsed: false,
    completionBannerVisible: false,
    baseline: null,
    lastRecruitmentSummary: null,
  }));
}

export function resetAllTutorialProgress(): void {
  setState(() => ({
    ...DEFAULT_STATE,
    status: 'ACTIVE',
    stepIndex: 0,
    collapsed: false,
    completionBannerVisible: false,
    rewardedSteps: [],
    seenContextualTips: [],
    activeContextualTip: null,
    baseline: null,
    lastRecruitmentSummary: null,
  }));
}

export function skipGuidedTutorial(): void {
  setState((prev) => ({
    ...prev,
    status: 'DISMISSED',
    collapsed: false,
    completionBannerVisible: false,
    baseline: null,
  }));
}

export function dismissCompletionBanner(): void {
  setState((prev) => ({
    ...prev,
    status: 'COMPLETED',
    completionBannerVisible: false,
    baseline: null,
  }));
}

export function toggleTutorialCollapsed(): void {
  setState((prev) => ({
    ...prev,
    collapsed: !prev.collapsed,
  }));
}

export function dismissContextualTip(tipId: ContextualTipId): void {
  setState((prev) => ({
    ...prev,
    seenContextualTips: prev.seenContextualTips.includes(tipId)
      ? prev.seenContextualTips
      : [...prev.seenContextualTips, tipId],
    activeContextualTip:
      prev.activeContextualTip === tipId ? null : prev.activeContextualTip,
  }));
}

export function computePlayerSnapshotMetrics(params: {
  playerNation: Nation | undefined;
  playerNationId: string;
  territories: Record<string, Territory>;
  movements: ArmyMovement[];
  supplyActiveTroops?: number;
  supplyCapacity?: number;
  supplyOveragePct?: number;
  supplyUpkeepSurchargePct?: number;
}): TutorialSnapshotMetrics {
  const {
    playerNation,
    playerNationId,
    territories,
    movements,
    supplyActiveTroops = 0,
    supplyCapacity = 0,
    supplyOveragePct = 0,
    supplyUpkeepSurchargePct = 0,
  } = params;
  let buildingPlusQueue = 0;
  let troopsPlusQueue = 0;

  for (const tid in territories) {
    const t = territories[tid];
    if (!t || t.ownerId !== playerNationId) continue;
    const b = t.buildings;
    if (b) {
      buildingPlusQueue +=
        (b.factory || 0) +
        (b.barracks || 0) +
        (b.fortress || 0) +
        (b.university || 0) +
        (b.tradeHub || 0) +
        (b.supplyDepot || 0) +
        (b.shipyard || 0) +
        (b.mint || 0) +
        (b.granary || 0);
    }
    buildingPlusQueue += t.constructionQueue?.length || 0;
    troopsPlusQueue += t.garrison || 0;
    if (t.recruitmentQueue && t.recruitmentQueue.length > 0) {
      for (const q of t.recruitmentQueue) {
        troopsPlusQueue += q.troops || 1;
      }
    }
  }

  let movementsCount = 0;
  for (const m of movements) {
    if (m.ownerId === playerNationId) {
      movementsCount += 1;
      troopsPlusQueue += m.troops || 0;
    }
  }

  return {
    buildingPlusQueue,
    economyInvestments:
      (playerNation?.economyInvestmentTier || 0) +
      (playerNation?.researchInvestmentTier || 0) +
      (playerNation?.capitalInvestmentTier || 0),
    activeResearchId: playerNation?.activeResearch?.techId || null,
    troopsPlusQueue,
    movementsCount,
    equipmentLight: playerNation?.equipmentLight || 0,
    equipmentHeavy: playerNation?.equipmentHeavy || 0,
    supplyActiveTroops,
    supplyCapacity,
    supplyOveragePct,
    supplyUpkeepSurchargePct,
  };
}

export interface TutorialEvaluationContext {
  isPlaying: boolean;
  isInOnlineMatch: boolean;
  playerNation: Nation | undefined;
  playerNationId: string;
  territories: Record<string, Territory>;
  selectedTerritory: Territory | null;
  selectedNavalFleet: NavalFleet | null;
  activeTab: BottomDrawerTab;
  speed: SpeedLevel;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  inspectedNationId: string | null;
  showTechTreeModal: boolean;
  supplyOveragePct: number;
  supplyActiveTroops?: number;
  supplyCapacity?: number;
  supplyUpkeepSurchargePct?: number;
  onAwardBonus: (gold: number, manpower: number, label: string) => void;
}

export function advanceTutorialStepManually(
  onAwardBonus?: (gold: number, manpower: number, label: string) => void,
  isInOnlineMatch = false,
  recruitmentSummary?: TutorialRecruitmentSummary
): void {
  const prev = currentState;
  if (prev.status !== 'ACTIVE' || prev.completionBannerVisible) return;
  const step = GUIDED_TUTORIAL_STEPS[prev.stepIndex];
  if (!step) return;

  const alreadyRewarded = prev.rewardedSteps.includes(prev.stepIndex);
  if (!alreadyRewarded && !isInOnlineMatch && onAwardBonus) {
    onAwardBonus(step.rewardGold, step.rewardManpower, step.rewardLabel);
  }
  sound.playCoin();

  const nextRewarded = alreadyRewarded
    ? prev.rewardedSteps
    : [...prev.rewardedSteps, prev.stepIndex];
  const isFinal = prev.stepIndex >= GUIDED_TUTORIAL_STEPS.length - 1;

  setState((curr) => ({
    ...curr,
    status: isFinal ? 'COMPLETED' : 'ACTIVE',
    stepIndex: isFinal ? curr.stepIndex : curr.stepIndex + 1,
    completionBannerVisible: isFinal,
    collapsed: false,
    rewardedSteps: nextRewarded,
    baseline: null,
    lastRecruitmentSummary:
      prev.stepIndex === 2
        ? recruitmentSummary ?? null
        : prev.stepIndex === 3
        ? null
        : prev.lastRecruitmentSummary,
  }));
}

export function evaluateGuidedTutorialEffects(ctx: TutorialEvaluationContext): void {
  if (!ctx.isPlaying || !ctx.playerNation) return;

  const snap = currentState;

  if (snap.status === 'ACTIVE' && !snap.completionBannerVisible) {
    const needsMetrics =
      snap.stepIndex === 1 || snap.stepIndex === 2 || snap.stepIndex === 3;
    const metrics = needsMetrics
      ? computePlayerSnapshotMetrics({
          playerNation: ctx.playerNation,
          playerNationId: ctx.playerNationId,
          territories: ctx.territories,
          movements: ctx.movements,
          supplyActiveTroops: ctx.supplyActiveTroops,
          supplyCapacity: ctx.supplyCapacity,
          supplyOveragePct: ctx.supplyOveragePct,
          supplyUpkeepSurchargePct: ctx.supplyUpkeepSurchargePct,
        })
      : null;

    if (needsMetrics && !snap.baseline && metrics) {
      setState((prev) => ({ ...prev, baseline: metrics }));
      return;
    }

    let stepSatisfied = false;
    switch (snap.stepIndex) {
      case 0:
        stepSatisfied = Boolean(
          ctx.selectedTerritory && ctx.selectedTerritory.ownerId === ctx.playerNationId
        );
        break;
      case 1:
        stepSatisfied = Boolean(
          metrics &&
            snap.baseline &&
            (metrics.buildingPlusQueue > snap.baseline.buildingPlusQueue ||
              metrics.economyInvestments > snap.baseline.economyInvestments ||
              (Boolean(metrics.activeResearchId) &&
                metrics.activeResearchId !== snap.baseline.activeResearchId))
        ) || ctx.showTechTreeModal;
        break;
      case 2:
        stepSatisfied = Boolean(
          metrics && snap.baseline && metrics.troopsPlusQueue > snap.baseline.troopsPlusQueue
        );
        break;
      case 3:
        stepSatisfied = Boolean(
          metrics && snap.baseline && metrics.movementsCount > snap.baseline.movementsCount
        );
        break;
      case 4:
        stepSatisfied =
          ctx.activeTab === 'DIPLOMACY' || ctx.inspectedNationId !== null;
        break;
      default:
        break;
    }

    if (stepSatisfied) {
      const recruitmentSummary =
        snap.stepIndex === 2 && metrics && snap.baseline
          ? {
              troopsBefore: snap.baseline.troopsPlusQueue,
              troopsAfter: metrics.troopsPlusQueue,
              equipmentLightBefore: snap.baseline.equipmentLight,
              equipmentLightAfter: metrics.equipmentLight,
              equipmentHeavyBefore: snap.baseline.equipmentHeavy,
              equipmentHeavyAfter: metrics.equipmentHeavy,
              supplyActiveTroopsBefore: snap.baseline.supplyActiveTroops,
              supplyActiveTroopsAfter: metrics.supplyActiveTroops,
              supplyCapacityBefore: snap.baseline.supplyCapacity,
              supplyCapacityAfter: metrics.supplyCapacity,
              supplyOveragePctBefore: snap.baseline.supplyOveragePct,
              supplyOveragePctAfter: metrics.supplyOveragePct,
              supplyUpkeepSurchargePctBefore: snap.baseline.supplyUpkeepSurchargePct,
              supplyUpkeepSurchargePctAfter: metrics.supplyUpkeepSurchargePct,
            }
          : undefined;
      advanceTutorialStepManually(
        ctx.onAwardBonus,
        ctx.isInOnlineMatch,
        recruitmentSummary
      );
      return;
    }
  }

  // Evaluate one-time contextual tips outside modal clutter
  if (snap.status !== 'ACTIVE' && !snap.completionBannerVisible && !snap.activeContextualTip) {
    const inWar = ctx.wars.some(
      (w) =>
        w.attackers.includes(ctx.playerNationId) ||
        w.defenders.includes(ctx.playerNationId)
    );
    let candidateTip: ContextualTipId | null = null;
    if (inWar && !snap.seenContextualTips.includes('FIRST_WAR')) {
      candidateTip = 'FIRST_WAR';
    } else if (
      ctx.supplyOveragePct > 0 &&
      !snap.seenContextualTips.includes('FIRST_SUPPLY_OVERAGE')
    ) {
      candidateTip = 'FIRST_SUPPLY_OVERAGE';
    } else if (
      ctx.selectedNavalFleet &&
      ctx.selectedNavalFleet.ownerId === ctx.playerNationId &&
      !snap.seenContextualTips.includes('FIRST_NAVAL_FLEET')
    ) {
      candidateTip = 'FIRST_NAVAL_FLEET';
    }

    if (candidateTip) {
      setState((prev) => ({
        ...prev,
        activeContextualTip: candidateTip,
      }));
    }
  }
}
