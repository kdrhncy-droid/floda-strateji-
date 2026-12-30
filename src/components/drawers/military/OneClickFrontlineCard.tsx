import React, { useMemo, useState } from 'react';
import { Shield, Swords } from 'lucide-react';
import { useGameStore } from '../../../store/useGameStore';
import { findFrontlineCandidates } from '../../../engine/frontlineAssignmentEngine';
import { formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';

interface OneClickFrontlineCardProps {
  onDispatched?: () => void;
}

export const OneClickFrontlineCard: React.FC<OneClickFrontlineCardProps> = ({
  onDispatched,
}) => {
  const playerNationId = useGameStore((s) => s.playerNationId);
  const territories = useGameStore((s) => s.territories);
  const nations = useGameStore((s) => s.nations);
  const wars = useGameStore((s) => s.wars);
  const deployOneClickFrontline = useGameStore((s) => s.deployOneClickFrontline);

  const candidates = useMemo(
    () =>
      findFrontlineCandidates({
        playerNationId,
        territories,
        nations,
        wars,
      }),
    [playerNationId, territories, nations, wars]
  );

  const [selectedEnemyId, setSelectedEnemyId] = useState<string>('AUTO');

  const activeWarsCount = useMemo(
    () => candidates.filter((c) => c.isAtWar).length,
    [candidates]
  );

  const activeTarget = useMemo(() => {
    if (selectedEnemyId !== 'AUTO') {
      return candidates.find((c) => c.nationId === selectedEnemyId) || null;
    }
    return candidates[0] || null;
  }, [candidates, selectedEnemyId]);

  if (candidates.length === 0) return null;

  const targetIdArg = selectedEnemyId === 'AUTO' ? null : selectedEnemyId;
  const totalWarBorders = candidates
    .filter((c) => c.isAtWar)
    .reduce((sum, c) => sum + c.borderProvinceIds.length, 0);

  const borderSummary =
    selectedEnemyId === 'AUTO' && activeWarsCount > 0
      ? `${activeWarsCount} aktif savaş cephesi · ${totalWarBorders} sınır vilayeti`
      : activeTarget
      ? `${activeTarget.nationName} sınırı · ${activeTarget.borderProvinceIds.length} vilayet (${formatTroopsShort(activeTarget.ourBorderTroops)} vs ${formatTroopsShort(activeTarget.enemyBorderTroops)})`
      : 'Kara sınırı hazır';

  return (
    <section
      data-testid="one-click-frontline-card"
      className="rounded-xl border border-[#caa15a]/45 bg-[#16120c] p-3 flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#261c11] border border-[#caa15a]/45 flex items-center justify-center shrink-0">
            {activeWarsCount > 0 ? (
              <Swords className="w-4 h-4 text-rose-400" />
            ) : (
              <Shield className="w-4 h-4 text-[#e0b86e]" />
            )}
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-extrabold text-[#faf1de] leading-tight">
              Tek Tıkla Cephe Hattı
            </h4>
            <p className="text-[10.5px] text-[#b8a990] truncate">{borderSummary}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          <select
            aria-label="Cephe hedef ülkesi"
            data-testid="frontline-target-select"
            value={selectedEnemyId}
            onChange={(e) => setSelectedEnemyId(e.target.value)}
            className="min-h-[40px] flex-1 sm:flex-none sm:max-w-[170px] rounded-lg bg-[#1d1710] border border-[#caa15a]/40 px-2.5 text-[11px] font-bold text-[#f3ead7] outline-none"
          >
            <option value="AUTO">
              {activeWarsCount > 0
                ? `Tüm Savaş Cepheleri (${activeWarsCount})`
                : `Öncelikli Sınır (${candidates[0].nationName})`}
            </option>
            {candidates.slice(0, 12).map((c) => (
              <option key={c.nationId} value={c.nationId}>
                {c.isAtWar ? '⚔ ' : ''}
                {c.nationName} ({c.borderProvinceIds.length} sınır)
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="deploy-frontline-btn"
            onClick={() => {
              sound.playClick();
              deployOneClickFrontline(targetIdArg);
              onDispatched?.();
            }}
            className="min-h-[40px] px-3.5 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer shadow"
          >
            Cepheye Dağıt
          </button>
        </div>
      </div>
    </section>
  );
};
