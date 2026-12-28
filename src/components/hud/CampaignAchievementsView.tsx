import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Lock } from 'lucide-react';
import type {
  AchievementCategory,
  AchievementEvaluationResult,
} from '../../engine/campaignAchievements';
import { sound } from '../../utils/soundEngine';

interface CampaignAchievementsViewProps {
  result: AchievementEvaluationResult | null;
}

type CategoryFilter = 'ALL' | AchievementCategory;

const CATEGORY_TABS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: 'ALL', label: 'Tümü' },
  { id: 'CONQUEST', label: 'Fetih' },
  { id: 'ECONOMY', label: 'Ekonomi' },
  { id: 'MILITARY', label: 'Askerî' },
  { id: 'DIPLOMACY', label: 'Diplomasi' },
  { id: 'SCIENCE_LEGACY', label: 'Bilim & Miras' },
];

const CATEGORY_LABEL: Record<AchievementCategory, string> = {
  CONQUEST: 'Fetih',
  ECONOMY: 'Ekonomi',
  MILITARY: 'Askerî',
  DIPLOMACY: 'Diplomasi',
  SCIENCE_LEGACY: 'Bilim & Miras',
};

export const CampaignAchievementsView: React.FC<CampaignAchievementsViewProps> = ({
  result,
}) => {
  const [category, setCategory] = useState<CategoryFilter>('ALL');

  const filtered = useMemo(() => {
    if (!result) return [];
    const list =
      category === 'ALL'
        ? result.achievements
        : result.achievements.filter((a) => a.category === category);
    // Unlocked achievements first, then highest progress
    return [...list].sort(
      (a, b) =>
        Number(b.isUnlocked) - Number(a.isUnlocked) ||
        b.progressPct - a.progressPct
    );
  }, [result, category]);

  if (!result) {
    return (
      <div className="py-10 text-center text-xs text-[#9b8d75]">
        Başarım kayıtları yükleniyor...
      </div>
    );
  }

  const completionPct = Math.round(
    (result.unlockedCount / Math.max(1, result.totalCount)) * 100
  );

  return (
    <div data-testid="campaign-achievements-view" className="space-y-3">
      {/* Overall Completion Summary */}
      <div className="rounded-lg border border-[#caa15a]/30 bg-[#14100b] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-md bg-[#261e12] border border-[#e0b86e]/45 flex items-center justify-center text-[#e8c67a] shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-[#faf1de]">
              İmparatorluk Başarımları
            </div>
            <div className="text-[11px] text-[#a69880]">
              Tarayıcınızda kalıcı olarak saklanır ·{' '}
              <span className="font-mono-num text-[#e8c67a] font-bold">
                {result.unlockedCount} / {result.totalCount}
              </span>{' '}
              açıldı
            </div>
          </div>
        </div>
        <div className="w-full sm:w-48">
          <div className="flex items-center justify-between text-[10px] font-mono-num text-[#c5b496] mb-1">
            <span>İlerleme</span>
            <span className="font-bold text-[#e8c67a]">%{completionPct}</span>
          </div>
          <div className="h-2 rounded-sm bg-[#211b13] overflow-hidden border border-[#caa15a]/20">
            <div
              className="h-full bg-[#d4a853] transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex flex-wrap items-center gap-1">
        {CATEGORY_TABS.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`achievement-cat-${tab.id}`}
              onClick={() => {
                sound.playTabSwitch();
                setCategory(tab.id);
              }}
              className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#2a2114] border-[#e0b86e]/65 text-[#faf1de]'
                  : 'bg-[#17130e] border-white/8 text-[#a69880] hover:text-[#eadcc2] hover:border-[#caa15a]/35'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Achievement Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {filtered.map((ach) => (
          <div
            key={ach.id}
            data-testid={`achievement-card-${ach.id}`}
            className={`rounded-lg border p-3 transition-colors ${
              ach.isUnlocked
                ? 'bg-[#1d170f] border-[#e0b86e]/50'
                : 'bg-[#13100c] border-white/8'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {ach.isUnlocked ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#807360] shrink-0" />
                  )}
                  <h4
                    className={`text-xs font-extrabold truncate ${
                      ach.isUnlocked ? 'text-[#faf1de]' : 'text-[#c9bda6]'
                    }`}
                  >
                    {ach.title}
                  </h4>
                </div>
                <p className="text-[11px] text-[#9c8f78] mt-1 leading-snug">
                  {ach.description}
                </p>
              </div>
              <span
                className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                  ach.isUnlocked
                    ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#1c1711] border-white/10 text-[#9c8f78]'
                }`}
              >
                {ach.isUnlocked ? 'Açıldı' : CATEGORY_LABEL[ach.category]}
              </span>
            </div>

            <div className="mt-2.5">
              <div className="flex items-center justify-between text-[10px] font-mono-num text-[#a69880] mb-1">
                <span>
                  {ach.currentValue.toLocaleString('tr-TR')} /{' '}
                  {ach.targetValue.toLocaleString('tr-TR')} {ach.unitLabel}
                </span>
                <span
                  className={
                    ach.isUnlocked
                      ? 'text-emerald-300 font-bold'
                      : 'text-[#c5b496]'
                  }
                >
                  %{ach.progressPct}
                </span>
              </div>
              <div className="h-1.5 rounded-sm bg-[#211b13] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    ach.isUnlocked ? 'bg-emerald-400' : 'bg-[#caa15a]/75'
                  }`}
                  style={{ width: `${ach.progressPct}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
