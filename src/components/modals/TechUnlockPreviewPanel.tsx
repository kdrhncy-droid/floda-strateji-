import React from 'react';
import {
  Anchor,
  Building2,
  Coins,
  Gauge,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import { GameModeId, Nation, TechDefinition } from '../../types/game';
import { buildTechUnlockPreview } from '../../engine/techUnlockPreview';
import { BUILDING_PURPOSE } from '../../engine/buildingImpactPreview';
import {
  getBuildingArtwork,
  getRecruitUnitArtwork,
} from '../drawers/buildingArtwork';

interface TechUnlockPreviewPanelProps {
  tech: TechDefinition;
  playerNation: Nation | undefined;
  gameMode: GameModeId;
}

function formatDelta(val: number): string {
  if (val > 0) return `+${val}`;
  return String(val);
}

function deltaToneClass(val: number, invertGood = false): string {
  if (val === 0) return 'text-[#b8a990]';
  const isGood = invertGood ? val < 0 : val > 0;
  return isGood ? 'text-emerald-300' : 'text-amber-300';
}

export const TechUnlockPreviewPanel: React.FC<TechUnlockPreviewPanelProps> = ({
  tech,
  playerNation,
  gameMode,
}) => {
  const preview = buildTechUnlockPreview(tech, playerNation, gameMode);
  const hasConcreteUnlocks =
    preview.unlockedBuildings.length > 0 ||
    preview.unlockedLandUnits.length > 0 ||
    preview.armyGenerationUpgrade !== null ||
    preview.unlockedWarships.length > 0;

  return (
    <div
      data-testid="tech-unlock-preview-panel"
      className="space-y-2 text-[10px]"
    >
      {/* 1. Unlocked Buildings */}
      {preview.unlockedBuildings.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[#e0b86e]">
            <Building2 className="w-3 h-3 shrink-0" />
            <span>Açılan Binalar ({preview.unlockedBuildings.length})</span>
          </div>
          {preview.unlockedBuildings.map((bld) => {
            const art = getBuildingArtwork(bld.id);
            return (
              <div
                key={bld.id}
                data-testid={`tech-unlock-building-${bld.id}`}
                className="rounded-lg bg-[#1c1610] border border-[#caa15a]/35 p-1.5 flex items-start gap-2"
              >
                <img
                  src={art.src}
                  alt={bld.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-md object-cover border border-[#caa15a]/30 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-[#faf3e3] truncate">
                      {bld.name}
                    </span>
                    <span className="font-mono-num text-[9.5px] text-amber-300 shrink-0">
                      Temel: {bld.baseCost}A · {bld.baseBuildDays}g
                    </span>
                  </div>
                  <div className="text-[9.5px] text-emerald-300 leading-snug">
                    {BUILDING_PURPOSE[bld.id]} · Etkiler eyalet ve koşullara bağlıdır.
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(preview.unlockedLandUnits.length > 0 || preview.armyGenerationUpgrade) && (
        <p className="text-[10px] text-[#c7b9a2] leading-snug">Fiyatlar, teknoloji açıldıktan ve varsa ordu modernizasyonu yapıldıktan sonraki 1.000 asker içindir; modernizasyon ayrıca yapılır. Mevcut reformlar ve savaş yorgunluğu esas alınır.</p>
      )}
      {/* 2. Unlocked Specialized Land Units (with Live Comparison against Player's Baseline Unit) */}
      {preview.unlockedLandUnits.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[#e0b86e]">
            <Swords className="w-3 h-3 shrink-0" />
            <span>Açılan Yeni Kara Birimleri</span>
          </div>
          {preview.unlockedLandUnits.map((unit) => {
            const art = getRecruitUnitArtwork(
              unit.id,
              gameMode,
              preview.armyGenerationUpgrade?.targetTier ?? 1
            );
            return (
              <div
                key={unit.id}
                data-testid={`tech-unlock-unit-${unit.id}`}
                className="rounded-lg bg-[#1c1610] border border-[#caa15a]/40 p-1.5 space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  <img
                    src={art.src}
                    alt={unit.name}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-md object-cover border border-[#caa15a]/35 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[#faf3e3] truncate">
                        {unit.name}
                      </span>
                      <span className="px-1 py-0.5 rounded bg-[#2b2116] border border-[#caa15a]/35 text-[8.5px] font-bold text-[#f3d285] shrink-0">
                        {unit.counterBadge}
                      </span>
                    </div>
                    <div className="text-[9px] text-[#c5b79e] leading-snug mt-0.5">
                      {unit.specialtySummary}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1 font-mono-num text-[9.5px]">
                  <div className="rounded bg-[#120e0a] px-1 py-0.5 text-center border border-[#caa15a]/20">
                    <span className="text-[8.5px] text-[#a89b84] block">Saldırı</span>
                    <strong className="text-rose-300">{unit.attack}</strong>
                  </div>
                  <div className="rounded bg-[#120e0a] px-1 py-0.5 text-center border border-[#caa15a]/20">
                    <span className="text-[8.5px] text-[#a89b84] block">Savunma</span>
                    <strong className="text-sky-300">{unit.defense}</strong>
                  </div>
                  <div className="rounded bg-[#120e0a] px-1 py-0.5 text-center border border-[#caa15a]/20">
                    <span className="text-[8.5px] text-[#a89b84] block">Hız</span>
                    <strong className="text-emerald-300">{unit.speed}</strong>
                  </div>
                  <div className="rounded bg-[#120e0a] px-1 py-0.5 text-center border border-[#caa15a]/20">
                    <span className="text-[8.5px] text-[#a89b84] block">1B Altın</span>
                    <strong className="text-amber-300">{unit.goldCostPer1k}A</strong>
                  </div>
                </div>

                {/* Live Comparison Strip vs Player's Current Baseline Unit */}
                <div className="flex flex-wrap items-center justify-between gap-1 px-1.5 py-1 rounded bg-[#120e0a]/90 border border-[#342a1f] text-[9px] font-mono-num">
                  <span className="font-sans text-[#b8a990]">
                    Mevcut <strong className="text-[#f3ead7]">{unit.comparison.baselineName}</strong> kıyasla:
                  </span>
                  <div className="flex items-center gap-1.5 font-bold">
                    <span className={deltaToneClass(unit.comparison.atkDelta)}>
                      Sld {formatDelta(unit.comparison.atkDelta)}
                    </span>
                    <span className={deltaToneClass(unit.comparison.defDelta)}>
                      Svn {formatDelta(unit.comparison.defDelta)}
                    </span>
                    <span className={deltaToneClass(unit.comparison.goldDelta, true)}>
                      {formatDelta(unit.comparison.goldDelta)}A
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Army Generation Upgrade Comparison vs Player's Current Army */}
      {preview.armyGenerationUpgrade && (
        <div
          data-testid="tech-army-comparison-card"
          className="rounded-lg bg-[#1a140e] border border-[#e0b86e]/45 p-1.5 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="font-extrabold text-[9.5px] uppercase tracking-wider text-[#e0b86e] flex items-center gap-1">
              <Swords className="w-3 h-3 shrink-0" />
              <span>
                Ordu Kıyaslaması ({preview.armyGenerationUpgrade.currentGenLabel} →{' '}
                {preview.armyGenerationUpgrade.targetGenLabel})
              </span>
            </span>
            {preview.armyGenerationUpgrade.combatBonusDeltaPct > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/45 text-[9px] font-mono-num font-bold text-emerald-300 shrink-0">
                +%{preview.armyGenerationUpgrade.combatBonusDeltaPct} Güç
              </span>
            )}
          </div>

          <div className="space-y-1">
            {preview.armyGenerationUpgrade.unitComparisons.map((row) => (
              <div
                key={row.unitType}
                className="rounded-md bg-[#120e0a] border border-[#342a1f] px-1.5 py-1 space-y-0.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-[#faf3e3] truncate">
                    {row.nextName}
                  </span>
                  <span className="font-mono-num text-[9px] text-amber-300 shrink-0 inline-flex items-center gap-0.5">
                    <Coins className="w-2.5 h-2.5" />
                    {row.goldCostPer1k}A · {row.dailyUpkeepPer1k.toFixed(2)}/g
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1 font-mono-num text-[9px]">
                  <span className="inline-flex items-center gap-0.5 text-[#d8cbb5]">
                    <Swords className="w-2.5 h-2.5 text-rose-400" />
                    {row.currentAtk}→<strong className="text-[#faf3e3]">{row.nextAtk}</strong>
                    {row.atkDelta !== 0 && (
                      <span className={deltaToneClass(row.atkDelta)}>
                        ({formatDelta(row.atkDelta)})
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[#d8cbb5]">
                    <Shield className="w-2.5 h-2.5 text-sky-400" />
                    {row.currentDef}→<strong className="text-[#faf3e3]">{row.nextDef}</strong>
                    {row.defDelta !== 0 && (
                      <span className={deltaToneClass(row.defDelta)}>
                        ({formatDelta(row.defDelta)})
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[#d8cbb5]">
                    <Gauge className="w-2.5 h-2.5 text-emerald-400" />
                    {row.nextSpd}
                    {row.spdDelta !== 0 && (
                      <span className={deltaToneClass(row.spdDelta)}>
                        ({formatDelta(row.spdDelta)})
                      </span>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Unlocked Warships (with Comparison vs Player's Current Fleet Era) */}
      {preview.unlockedWarships.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-wider text-sky-300">
            <Anchor className="w-3 h-3 shrink-0" />
            <span>Açılan Savaş Gemileri ({preview.unlockedWarships.length})</span>
          </div>
          {preview.unlockedWarships.map((ship) => (
            <div
              key={ship.id}
              data-testid={`tech-unlock-ship-${ship.id}`}
              className="rounded-lg bg-[#161a1f] border border-sky-500/30 p-1.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold text-[#faf3e3] truncate">
                  {ship.name}
                </span>
                <span className="font-mono-num text-[9px] text-amber-300 shrink-0">
                  {ship.goldCost}A · -{ship.dailyUpkeepGold}A/g
                </span>
              </div>
              <div className="flex items-center justify-between gap-1 font-mono-num text-[9px] text-[#d8cbb5]">
                <span>
                  Sld <strong className="text-rose-300">{ship.attack}</strong>
                  {ship.comparison && ship.comparison.atkDelta !== 0 && (
                    <span className={`ml-0.5 ${deltaToneClass(ship.comparison.atkDelta)}`}>
                      ({formatDelta(ship.comparison.atkDelta)})
                    </span>
                  )}
                </span>
                <span>
                  Svn <strong className="text-sky-300">{ship.defense}</strong>
                  {ship.comparison && ship.comparison.defDelta !== 0 && (
                    <span className={`ml-0.5 ${deltaToneClass(ship.comparison.defDelta)}`}>
                      ({formatDelta(ship.comparison.defDelta)})
                    </span>
                  )}
                </span>
                <span>
                  Gövde <strong className="text-emerald-300">{ship.hullHp}</strong>
                  {ship.comparison && ship.comparison.hullDelta !== 0 && (
                    <span className={`ml-0.5 ${deltaToneClass(ship.comparison.hullDelta)}`}>
                      ({formatDelta(ship.comparison.hullDelta)})
                    </span>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 5. Systemic State Bonuses (when tech unlocks modifiers instead of physical units/buildings) */}
      {!hasConcreteUnlocks && preview.systemicBonuses.length > 0 && (
        <div className="rounded-lg bg-[#1a150f] border border-[#caa15a]/30 p-1.5 space-y-1">
          <div className="flex items-center gap-1 text-[9.5px] font-extrabold uppercase tracking-wider text-[#e0b86e]">
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>Devlet Etkileri</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {preview.systemicBonuses.map((bonus, i) => (
              <span
                key={i}
                className="px-1.5 py-0.5 rounded bg-[#120e0a] border border-emerald-500/35 text-emerald-300 font-semibold text-[9.5px]"
              >
                {bonus}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
