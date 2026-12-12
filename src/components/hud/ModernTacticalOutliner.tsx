import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Compass,
  Flag,
  Gift,
  Hammer,
  PanelRightOpen,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import type {
  ActiveWar,
  ArmyMovement,
  BottomDrawerTab,
  GameModeId,
  Nation,
  Territory,
} from '../../types/game';
import type { NationEconomyBreakdown } from '../../engine/simulationEngine';
import {
  evaluateEmpireMilestones,
  type EvaluatedEmpireMilestone,
} from '../../data/modernModFeatures';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName, cleanProvinceName, formatTroopsShort } from '../../utils/formatters';
import { useGameStore } from '../../store/useGameStore';
import { sound } from '../../utils/soundEngine';

type OutlinerTab = 'MISSIONS' | 'WARS' | 'OPS';

interface ModernTacticalOutlinerProps {
  visible: boolean;
  gameMode: GameModeId;
  playerNation: Nation;
  playerNationId: string;
  playerEconomy: NationEconomyBreakdown;
  playerWorldRank: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  onFocusTerritory: (territoryId: string, coords?: [number, number]) => void;
  onOpenWarModal: (warId: string) => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

const getClaimStorageKey = (gameMode: GameModeId, nationId: string) =>
  `floda_modern_milestones_${gameMode}_${nationId}`;

export const ModernTacticalOutliner: React.FC<ModernTacticalOutlinerProps> = ({
  visible,
  gameMode,
  playerNation,
  playerNationId,
  playerEconomy,
  playerWorldRank,
  nations,
  territories,
  wars,
  movements,
  onFocusTerritory,
  onOpenWarModal,
  onSetActiveTab,
}) => {
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1180 : false
  );
  const [tab, setTab] = useState<OutlinerTab>('MISSIONS');
  const startingProvincesRef = useRef<{ key: string; count: number }>({
    key: `${gameMode}:${playerNationId}`,
    count: Math.max(1, playerEconomy.territoryCount),
  });

  if (startingProvincesRef.current.key !== `${gameMode}:${playerNationId}`) {
    startingProvincesRef.current = {
      key: `${gameMode}:${playerNationId}`,
      count: Math.max(1, playerEconomy.territoryCount),
    };
  }

  const [claimedIds, setClaimedIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(getClaimStorageKey(gameMode, playerNationId));
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(getClaimStorageKey(gameMode, playerNationId));
      setClaimedIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setClaimedIds([]);
    }
  }, [gameMode, playerNationId]);

  const claimedSet = useMemo(() => new Set(claimedIds), [claimedIds]);

  const milestones = useMemo(
    () =>
      evaluateEmpireMilestones({
        playerNation,
        playerEconomy,
        playerWorldRank,
        startingProvinceCount: startingProvincesRef.current.count,
        wars,
        claimedIds: claimedSet,
      }),
    [playerNation, playerEconomy, playerWorldRank, wars, claimedSet]
  );

  const claimableCount = useMemo(
    () => milestones.filter((m) => m.canClaim).length,
    [milestones]
  );

  const playerWars = useMemo(
    () =>
      wars.filter(
        (w) =>
          w.attackerId === playerNationId ||
          w.defenderId === playerNationId ||
          w.attackers.includes(playerNationId) ||
          w.defenders.includes(playerNationId)
      ),
    [wars, playerNationId]
  );

  const activeOps = useMemo(() => {
    const playerMoves = movements
      .filter((m) => m.ownerId === playerNationId)
      .slice(0, 6);
    const activeBuilds: Array<{ territoryId: string; name: string; label: string; coords?: [number, number] }> = [];
    for (const t of Object.values(territories)) {
      if (!t || t.ownerId !== playerNationId) continue;
      if (t.constructionQueue && t.constructionQueue.length > 0) {
        activeBuilds.push({
          territoryId: t.id,
          name: cleanProvinceName(t.name),
          label: `${t.constructionQueue.length} inşaat`,
          coords: t.centroid,
        });
      }
      if (t.recruitmentQueue && t.recruitmentQueue.length > 0) {
        activeBuilds.push({
          territoryId: t.id,
          name: cleanProvinceName(t.name),
          label: `${t.recruitmentQueue.length} birlik eğitimde`,
          coords: t.centroid,
        });
      }
      if (activeBuilds.length >= 6) break;
    }
    return { playerMoves, activeBuilds };
  }, [movements, territories, playerNationId]);

  const handleClaimMilestone = (ms: EvaluatedEmpireMilestone) => {
    if (!ms.canClaim) return;
    sound.playClick();
    useGameStore.setState((s) => {
      const cur = s.nations[s.playerNationId];
      if (!cur) return {};
      return {
        nations: {
          ...s.nations,
          [s.playerNationId]: {
            ...cur,
            treasury: cur.treasury + (ms.reward.gold ?? 0),
            manpower: cur.manpower + (ms.reward.manpower ?? 0),
            legacyPoints: (cur.legacyPoints ?? 0) + (ms.reward.legacyPoints ?? 0),
          },
        },
        toastMessage: `Hedef tamamlandı: ${ms.title} (${ms.rewardLabel})`,
      };
    });
    const nextClaimed = [...claimedIds, ms.id];
    setClaimedIds(nextClaimed);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          getClaimStorageKey(gameMode, playerNationId),
          JSON.stringify(nextClaimed)
        );
      } catch {
        // Ignore storage errors.
      }
    }
  };

  if (!visible) return null;

  // Compact floating toggle button when collapsed
  if (!expanded) {
    return (
      <div
        data-testid="modern-outliner-collapsed"
        className="fixed right-2.5 top-[6.25rem] max-lg:top-[10.85rem] [@media(max-height:540px)_and_(orientation:landscape)]:top-[5.35rem] z-[34] pointer-events-auto"
      >
        <button
          type="button"
          data-testid="modern-outliner-open-btn"
          onClick={() => {
            sound.playClick();
            setExpanded(true);
          }}
          className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-white/15 bg-[#121317]/95 hover:bg-[#1a1c22] text-[#f3f4f6] shadow-[0_10px_24px_rgba(0,0,0,0.58)] flex items-center gap-2 text-[11px] font-bold cursor-pointer transition-colors touch-manipulation"
        >
          <PanelRightOpen className="w-3.5 h-3.5 text-[var(--floda-mod-accent,#d8b97a)]" />
          <span>Hedefler</span>
          {claimableCount > 0 && (
            <span
              data-testid="modern-outliner-claim-badge"
              className="px-1.5 py-0.5 rounded bg-[var(--floda-mod-accent,#d8b97a)] text-[#0c0d0f] font-mono-num text-[10px] font-extrabold leading-none"
            >
              {claimableCount}
            </span>
          )}
          {playerWars.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-mono-num text-[10px] font-extrabold leading-none">
              {playerWars.length} Savaş
            </span>
          )}
        </button>
      </div>
    );
  }

  const orderedMilestones = [...milestones].sort(
    (a, b) => Number(b.canClaim) - Number(a.canClaim) || Number(a.isClaimed) - Number(b.isClaimed) || a.tier - b.tier
  );

  return (
    <aside
      aria-label="İmparatorluk Takip Paneli"
      data-testid="modern-tactical-outliner"
      className="fixed right-2.5 top-[6.25rem] max-lg:top-[10.85rem] [@media(max-height:540px)_and_(orientation:landscape)]:top-[5.35rem] z-[34] w-[276px] max-w-[calc(100vw-1.25rem)] max-h-[calc(100dvh-17.5rem)] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-7.6rem)] pointer-events-auto flex flex-col rounded-xl border border-white/14 bg-[#121317]/96 shadow-[0_16px_38px_rgba(0,0,0,0.68)] overflow-hidden text-[#f3f4f6] touch-manipulation"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10 bg-[#17191e]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Target className="w-3.5 h-3.5 text-[var(--floda-mod-accent,#d8b97a)] shrink-0" />
          <span className="text-[11px] font-extrabold tracking-tight text-[#f5f6f8] truncate">
            Komuta Takibi
          </span>
        </div>
        <button
          type="button"
          data-testid="modern-outliner-collapse-btn"
          onClick={() => {
            sound.playClick();
            setExpanded(false);
          }}
          aria-label="Takip panelini gizle"
          className="w-6 h-6 rounded-md hover:bg-white/10 text-[#9ca1ac] hover:text-white flex items-center justify-center cursor-pointer transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* 3 Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Komuta takip sekmeleri"
        className="grid grid-cols-3 gap-1 p-1.5 border-b border-white/10 bg-[#0f1014]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'MISSIONS'}
          data-testid="modern-outliner-tab-missions"
          onClick={() => {
            sound.playClick();
            setTab('MISSIONS');
          }}
          className={`min-h-[30px] px-1.5 rounded-md text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            tab === 'MISSIONS'
              ? 'bg-[#f0eadc] text-[#0c0d0f]'
              : 'text-[#a4a9b4] hover:text-white hover:bg-white/6'
          }`}
        >
          <Trophy className="w-3 h-3 shrink-0" />
          <span>Hedefler</span>
          {claimableCount > 0 && (
            <span className="font-mono-num text-[9.5px] font-extrabold text-emerald-700">
              ({claimableCount})
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'WARS'}
          data-testid="modern-outliner-tab-wars"
          onClick={() => {
            sound.playClick();
            setTab('WARS');
          }}
          className={`min-h-[30px] px-1.5 rounded-md text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            tab === 'WARS'
              ? 'bg-[#f0eadc] text-[#0c0d0f]'
              : 'text-[#a4a9b4] hover:text-white hover:bg-white/6'
          }`}
        >
          <Swords className="w-3 h-3 shrink-0" />
          <span>Cephe ({playerWars.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'OPS'}
          data-testid="modern-outliner-tab-ops"
          onClick={() => {
            sound.playClick();
            setTab('OPS');
          }}
          className={`min-h-[30px] px-1.5 rounded-md text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            tab === 'OPS'
              ? 'bg-[#f0eadc] text-[#0c0d0f]'
              : 'text-[#a4a9b4] hover:text-white hover:bg-white/6'
          }`}
        >
          <Compass className="w-3 h-3 shrink-0" />
          <span>Harekat</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
        {tab === 'MISSIONS' && (
          <>
            <div className="flex items-center justify-between text-[10px] text-[#9ca1ac] px-0.5">
              <span>Tamamlanan</span>
              <span className="font-mono-num font-bold text-[#f3f4f6]">
                {claimedIds.length} / {milestones.length}
              </span>
            </div>
            {orderedMilestones.map((ms) => (
              <div
                key={ms.id}
                data-testid={`modern-milestone-${ms.id}`}
                className={`rounded-lg border p-2 space-y-1.5 transition-colors ${
                  ms.canClaim
                    ? 'border-[var(--floda-mod-accent,#d8b97a)]/65 bg-[#1b1c21]'
                    : ms.isClaimed
                    ? 'border-white/8 bg-[#101115] opacity-65'
                    : 'border-white/10 bg-[#15171c]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#f5f6f8] leading-snug">
                      {ms.title}
                    </div>
                    <div className="text-[10px] text-[#989da8] leading-tight mt-0.5">
                      {ms.description}
                    </div>
                  </div>
                  <span className="font-mono-num text-[10px] font-bold text-[#d4d7de] shrink-0">
                    %{ms.progressPct}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      ms.isClaimed
                        ? 'bg-emerald-500/70'
                        : ms.canClaim
                        ? 'bg-[var(--floda-mod-accent,#d8b97a)]'
                        : 'bg-[#d4d7de]/65'
                    }`}
                    style={{ width: `${ms.progressPct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[9.5px] font-semibold text-[var(--floda-mod-accent,#d8b97a)] truncate">
                    {ms.rewardLabel}
                  </span>
                  {ms.canClaim ? (
                    <button
                      type="button"
                      data-testid={`claim-milestone-${ms.id}`}
                      onClick={() => handleClaimMilestone(ms)}
                      className="shrink-0 px-2 py-1 rounded-md bg-[#f0eadc] hover:bg-white text-[#0c0d0f] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Gift className="w-3 h-3" />
                      Ödülü Al
                    </button>
                  ) : ms.isClaimed ? (
                    <span className="text-[9.5px] font-bold text-emerald-400 shrink-0">
                      Alındı
                    </span>
                  ) : (
                    <span className="font-mono-num text-[9.5px] text-[#8e94a0] shrink-0">
                      {ms.currentValue.toLocaleString('tr-TR')}/{ms.targetValue.toLocaleString('tr-TR')}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </>
        )}

        {tab === 'WARS' && (
          <>
            {playerWars.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-[#15171c] p-3 text-center space-y-2">
                <Flag className="w-5 h-5 text-[#9ca1ac] mx-auto" />
                <div className="text-xs font-bold text-[#f5f6f8]">Aktif Savaş Yok</div>
                <p className="text-[10.5px] text-[#989da8] leading-snug">
                  Barış döneminde ekonomini büyüt veya Diplomasi menüsünden yeni cephe planla.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    sound.playClick();
                    onSetActiveTab('DIPLOMACY');
                  }}
                  className="w-full py-1.5 rounded-md bg-[#22252d] hover:bg-[#2b2f38] border border-white/12 text-[11px] font-bold text-[#f3f4f6] cursor-pointer transition-colors"
                >
                  Diplomasiye Git
                </button>
              </div>
            ) : (
              playerWars.map((war) => {
                const isAttacker =
                  war.attackerId === playerNationId || war.attackers.includes(playerNationId);
                const enemyId = isAttacker ? war.defenderId : war.attackerId;
                const enemy = nations[enemyId];
                const rawScore = isAttacker ? war.attackerWarScore : -war.attackerWarScore;
                const clampedScore = Math.max(-100, Math.min(100, Math.round(rawScore)));
                const barWidth = Math.min(100, Math.abs(clampedScore));

                return (
                  <button
                    key={war.id}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onOpenWarModal(war.id);
                    }}
                    className="w-full text-left rounded-lg border border-rose-500/35 bg-[#18151a] hover:bg-[#211b22] p-2.5 space-y-2 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {enemy && (
                          <NationFlagCanvasBadge
                            nationId={enemy.id}
                            flagCode={enemy.flagCode}
                            color={enemy.color}
                            width={26}
                            height={17}
                          />
                        )}
                        <span className="text-[11px] font-extrabold text-[#f5f6f8] truncate">
                          {enemy ? cleanNationName(enemy.name) : enemyId}
                        </span>
                      </div>
                      <span
                        className={`font-mono-num text-[11px] font-extrabold shrink-0 ${
                          clampedScore >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {clampedScore >= 0 ? `+${clampedScore}%` : `${clampedScore}%`}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          clampedScore >= 0 ? 'bg-emerald-400' : 'bg-rose-500'
                        }`}
                        style={{ width: `${Math.max(6, barWidth)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-[#b4b9c4]">
                      <span>Savaş Odası & Barış Masası</span>
                      <span className="font-semibold text-[var(--floda-mod-accent,#d8b97a)]">
                        Aç →
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </>
        )}

        {tab === 'OPS' && (
          <div className="space-y-2.5">
            <div className="space-y-1">
              <div className="text-[10px] font-bold text-[#989da8] px-0.5">
                Yürüyüşteki Ordular ({activeOps.playerMoves.length})
              </div>
              {activeOps.playerMoves.length === 0 ? (
                <div className="rounded-lg border border-white/8 bg-[#15171c] px-2.5 py-2 text-[10.5px] text-[#8e94a0]">
                  Hareket halinde ordu yok.
                </div>
              ) : (
                activeOps.playerMoves.map((mv) => {
                  const dest = territories[mv.toTerritoryId];
                  return (
                    <button
                      key={mv.id}
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onFocusTerritory(mv.toTerritoryId, dest?.centroid);
                      }}
                      className="w-full text-left rounded-lg border border-white/10 bg-[#15171c] hover:bg-[#1e2128] px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="text-[10.5px] font-bold text-[#f3f4f6] truncate">
                        → {dest ? cleanProvinceName(dest.name) : mv.toTerritoryId}
                      </span>
                      <span className="font-mono-num text-[10px] font-bold text-[var(--floda-mod-accent,#d8b97a)] shrink-0">
                        {formatTroopsShort(mv.troops)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-bold text-[#989da8] px-0.5 flex items-center gap-1">
                <Hammer className="w-3 h-3" />
                <span>İnşaat & Eğitim ({activeOps.activeBuilds.length})</span>
              </div>
              {activeOps.activeBuilds.length === 0 ? (
                <div className="rounded-lg border border-white/8 bg-[#15171c] px-2.5 py-2 text-[10.5px] text-[#8e94a0]">
                  Aktif inşaat veya eğitim kuyruğu yok.
                </div>
              ) : (
                activeOps.activeBuilds.map((item, idx) => (
                  <button
                    key={`${item.territoryId}-${idx}`}
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onFocusTerritory(item.territoryId, item.coords);
                    }}
                    className="w-full text-left rounded-lg border border-white/10 bg-[#15171c] hover:bg-[#1e2128] px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="text-[10.5px] font-bold text-[#f3f4f6] truncate">
                      {item.name}
                    </span>
                    <span className="text-[10px] text-[#9ca1ac] shrink-0">
                      {item.label}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
