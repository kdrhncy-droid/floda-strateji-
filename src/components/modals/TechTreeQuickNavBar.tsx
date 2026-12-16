import React from 'react';
import { RotateCw, Smartphone } from 'lucide-react';
import type { TechBranch } from '../../types/game';
import { BRANCH_EMBLEM_MAP } from '../drawers/government/techTreeConfig';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import { sound } from '../../utils/soundEngine';

export interface TechTreeQuickNavBranch {
  id: TechBranch;
  shortLabel: string;
}

export interface TechTreeQuickNavBarProps {
  visibleBranches: TechTreeQuickNavBranch[];
  quickEraStops: number[];
  isCompactViewport: boolean;
  effectiveMonthly: number;
  monthlyCap: number;
  onJumpBranch: (branchId: string) => void;
  onJumpEra: (tier: number) => void;
  onFocusActive: () => void;
}

export const TechTreeQuickNavBar: React.FC<TechTreeQuickNavBarProps> = ({
  visibleBranches,
  quickEraStops,
  isCompactViewport,
  effectiveMonthly,
  monthlyCap,
  onJumpBranch,
  onJumpEra,
  onFocusActive,
}) => (
  <div
    data-testid="fullscreen-tech-quick-nav"
    className="shrink-0 bg-[#100d09]/95 border-b border-[#caa15a]/25 px-2 sm:px-4 pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] py-1 flex items-center justify-between gap-2 overflow-x-auto"
  >
    <div className="flex items-center gap-1 shrink-0">
      {visibleBranches.map((branch) => (
        <button
          key={branch.id}
          type="button"
          data-testid={`fs-tech-jump-branch-${branch.id}`}
          onClick={() => {
            sound.playClick();
            onJumpBranch(branch.id);
          }}
          className="min-h-[26px] px-2 py-0.5 rounded bg-[#1a140e] hover:bg-[#271e15] border border-[#caa15a]/30 text-[10px] font-bold text-[#e6dac4] inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
        >
          <AoH3PaintedEmblem id={BRANCH_EMBLEM_MAP[branch.id]} size="2xs" />
          <span>{branch.shortLabel}</span>
        </button>
      ))}
    </div>

    <div className="flex items-center gap-1 shrink-0">
      {quickEraStops.map((tier) => (
        <button
          key={tier}
          type="button"
          data-testid={`fs-tech-jump-era-${tier}`}
          onClick={() => {
            sound.playClick();
            onJumpEra(tier);
          }}
          className="min-h-[26px] px-1.5 py-0.5 rounded bg-[#16110c] hover:bg-[#251d14] border border-[#caa15a]/25 font-mono-num text-[9.5px] font-bold text-[#d8cbb5] hover:text-[#f3d285] shrink-0 cursor-pointer transition-colors"
        >
          Ç.{tier}
        </button>
      ))}

      <button
        type="button"
        data-testid="fs-tech-jump-active"
        onClick={() => {
          sound.playClick();
          onFocusActive();
        }}
        className="min-h-[26px] px-2 py-0.5 rounded bg-[#251d13] hover:bg-[#332718] border border-[#e0b86e]/55 text-[10px] font-extrabold text-[#f3d285] shrink-0 cursor-pointer transition-colors"
      >
        Aktif
      </button>

      {isCompactViewport && (
        <span className="pl-1 font-mono-num text-[9.5px] font-bold text-emerald-400 shrink-0">
          +{effectiveMonthly.toFixed(0)}/{monthlyCap.toFixed(0)}
        </span>
      )}
    </div>
  </div>
);

export const TechTreePortraitGate: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div
    data-testid="fullscreen-tech-tree-portrait-gate"
    className="fixed inset-0 z-[65] flex items-center justify-center bg-[#080d1a] px-6 text-[#f3ead7]"
  >
    <div className="max-w-sm text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#caa15a]/50 bg-[#17120d] text-[#e0b86e]">
        <div className="relative">
          <Smartphone className="h-8 w-8" />
          <RotateCw className="absolute -right-4 -top-2 h-4 w-4" />
        </div>
      </div>
      <h2 className="font-display text-xl font-extrabold">Yatay Görünüm Gerekli</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#c5b79e]">
        Teknoloji ağacı geniş bir harita olarak tasarlandı. Devam etmek için cihazınızı yatay çevirin.
      </p>
      <button
        type="button"
        onClick={onClose}
        className="mt-5 min-h-11 rounded-lg border border-[#caa15a]/40 bg-[#1d1610] px-5 text-sm font-bold text-[#f3ead7]"
      >
        Geri dön
      </button>
    </div>
  </div>
);

export function computeQuickEraStops(totalTierCount: number): number[] {
  const raw = [1, 4, 7, 10, totalTierCount].filter(
    (tier) => tier >= 1 && tier <= totalTierCount
  );
  return Array.from(new Set(raw)).sort((a, b) => a - b);
}
