import React from 'react';
import { Lock, Shield } from 'lucide-react';
import type { GameModeId } from '../../../types/game';
import type { EnemyUnitTemplateIntelEntry } from '../../../engine/unitDesignVisibility';
import { UnitVisualPaintingThumb } from '../unitDesigner/UnitVisualPaintingThumb';

export interface EnemyUnitTemplatesIntelCardProps {
  entries: EnemyUnitTemplateIntelEntry[];
  spyTier: 0 | 1 | 2 | 3;
  hasSpy: boolean;
  gameMode: GameModeId;
}

/**
 * Displays decoded enemy AI custom unit blueprints (oil-painting portrait, custom nickname,
 * tactical role, and Tier 2+ Attack/Defense/Armor/Speed/Oil specs) inside Diplomacy Spy Intel.
 */
export const EnemyUnitTemplatesIntelCard: React.FC<EnemyUnitTemplatesIntelCardProps> = ({
  entries,
  spyTier,
  hasSpy,
  gameMode,
}) => {
  if (!hasSpy || spyTier < 1) {
    return (
      <div
        data-testid="enemy-unit-intel-locked"
        className="rounded-lg bg-[#18130e] border border-[#caa15a]/20 p-2 flex items-center gap-2 text-[10px] text-[#b4a489]"
      >
        <Lock className="w-3.5 h-3.5 text-[#caa15a]/75 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <span className="font-bold text-[#e5d9c3]">Düşman Birim Tasarımları (Gizli):</span>{' '}
          {hasSpy
            ? 'Sızma %25 olunca düşman özel birlik adları ve görselleri, %60 olunca tam savaş değerleri açılır.'
            : 'Bu devletin özel piyade, tank ve donanma tasarımlarını görmek için casus gönderin.'}
        </div>
      </div>
    );
  }

  if (entries.length === 0) return null;

  return (
    <div
      data-testid="enemy-unit-intel-card"
      className="rounded-lg bg-[#1c1610] border border-[#caa15a]/25 p-2 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#e8c67a]">
          <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Düşman Birim Tasarımları ({entries.length})</span>
        </div>
        <span className="text-[9px] font-mono-num text-[#a89a82]">
          {spyTier >= 2 ? 'Tam Teknik Veri' : 'Görsel & Rol (%60 tam stat)'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {entries.map((item) => {
          const roleColor =
            item.roleTone === 'emerald'
              ? 'text-emerald-300'
              : item.roleTone === 'rose'
              ? 'text-rose-300'
              : item.roleTone === 'sky'
              ? 'text-sky-300'
              : 'text-[#e8c67a]';

          return (
            <div
              key={`${item.category}_${item.templateId}`}
              data-testid={`enemy-unit-intel-${item.category}`}
              className="flex items-center gap-2 rounded-lg bg-[#130f0b] border border-[#3a2f22] p-1.5 min-w-0"
            >
              <UnitVisualPaintingThumb
                visualId={item.iconKey}
                category={item.category}
                gameMode={gameMode}
                alt={item.name}
                className="w-11 h-11 rounded-lg"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-1 min-w-0">
                  <span
                    className="text-[11px] font-display font-bold text-[#faf3e3] truncate"
                    title={item.name}
                  >
                    {item.name}
                  </span>
                  <span className="text-[9px] font-mono-num text-[#a89a82] shrink-0">
                    {item.categoryLabelTr} · v{item.version}
                  </span>
                </div>
                <div className={`text-[9.5px] font-semibold truncate ${roleColor}`}>
                  {item.roleLabelTr}
                </div>
                {item.details ? (
                  <div className="text-[9px] font-mono-num text-[#cbbca1] truncate">
                    S:{Math.round(item.details.attack)} · Sv:{Math.round(item.details.defense)}
                    {item.details.armor > 0 ? ` · Z:${Math.round(item.details.armor)}` : ''} · H:
                    {item.details.speed.toFixed(1)}
                    {item.details.oilCost > 0 ? ` · Petrol ${item.details.oilCost}` : ''}
                  </div>
                ) : (
                  <div className="text-[9px] text-[#9d8f76] italic">
                    Savaş değerleri %60 sızmada açılır
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
