import React from 'react';
import { TechDefinition } from '../../types/game';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import {
  BRANCH_EMBLEM_MAP,
  BranchConfig,
} from '../drawers/government/techTreeConfig';

export const TechTreeStatusLegend: React.FC = () => (
  <div
    data-testid="tech-tree-status-legend"
    aria-label="Teknoloji durumları"
    className="shrink-0 flex items-center gap-x-3 gap-y-1 overflow-x-auto border-b border-[#caa15a]/20 bg-[#100d09] px-3 py-1 text-[9.5px] sm:text-[10px]"
  >
    {[
      { label: 'Araştırıldı', color: 'bg-emerald-400' },
      { label: 'Araştırılabilir', color: 'bg-[#e0b86e]' },
      { label: 'Araştırılıyor', color: 'bg-sky-400' },
      { label: 'Sırada', color: 'bg-emerald-300' },
      { label: 'Rota önizlemesi', color: 'bg-amber-400' },
      { label: 'Kilitli', color: 'bg-slate-500' },
    ].map((item) => (
      <span key={item.label} className="flex items-center gap-1 whitespace-nowrap text-[#cfc3ae]">
        <span aria-hidden="true" className={`h-2 w-2 rounded-sm ${item.color}`} />
        {item.label}
      </span>
    ))}
  </div>
);

interface BranchTrackLayout {
  branch: BranchConfig;
  tracks: Array<{ subRow: 0 | 1; y: number }>;
}

interface TechTreeBranchRailProps {
  branchLayouts: BranchTrackLayout[];
  padX: number;
  railW: number;
  rowH: number;
  activeTechTree: TechDefinition[];
  unlockedTechs: string[];
}

export const TechTreeBranchRail: React.FC<TechTreeBranchRailProps> = ({
  branchLayouts,
  padX,
  railW,
  rowH,
  activeTechTree,
  unlockedTechs,
}) => (
  <div
    aria-label="Teknoloji dalları"
    className="pointer-events-none"
    style={{ position: 'sticky', left: 0, width: 0, height: 0, zIndex: 30 }}
  >
    {branchLayouts.map((bl) => {
      const branchTechs = activeTechTree.filter((tech) => tech.branch === bl.branch.id);
      const branchUnlocked = branchTechs.filter((tech) => unlockedTechs.includes(tech.id)).length;
      return (
        <React.Fragment key={`sticky-${bl.branch.id}`}>
          <div
            data-testid="tech-tree-branch-rail-label"
            className="absolute rounded-lg bg-[#19140e] border border-[#caa15a]/35 p-2 flex flex-col justify-between"
            style={{
              left: `${padX + 6}px`,
              top: `${bl.tracks[0].y}px`,
              width: `${railW - 6}px`,
              height: `${rowH}px`,
            }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <AoH3PaintedEmblem id={BRANCH_EMBLEM_MAP[bl.branch.id]} size="xs" />
              <span className="text-[11px] font-display font-bold text-[#f3ead7] truncate">
                {bl.branch.shortLabel}
              </span>
            </div>
            <div>
              <div className="text-[9.5px] text-[#c5b79e] truncate">{bl.branch.mainRowLabel}</div>
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#a9e7ce]">
                {branchUnlocked}/{branchTechs.length} tamamlandı
              </div>
            </div>
          </div>
          <div
            className="absolute rounded-lg bg-[#16110c] border border-[#caa15a]/30 p-2 flex flex-col justify-between"
            style={{
              left: `${padX + 6}px`,
              top: `${bl.tracks[1].y}px`,
              width: `${railW - 6}px`,
              height: `${rowH}px`,
            }}
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#caa15a]">Uzmanlık</span>
            <div className="text-[9.5px] text-[#c5b79e] leading-tight line-clamp-2">
              {bl.branch.specRowLabel}
            </div>
          </div>
        </React.Fragment>
      );
    })}
  </div>
);
