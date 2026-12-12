import React, { useMemo } from 'react';
import { Swords, X, AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
import type { Nation, Territory } from '../../../types/game';
import { formatPopulation } from '../../../utils/formatters';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { PEACE_ARMY_CAP_COST } from '../../../engine/actions/peaceBudgetCalculator';

/**
 * v1.7.14 — AoH3 tarzı "Barış Antlaşması · Taleplerde Bulun" panosu.
 *
 * AoH3'te barış ekranı tek bir panel: iki bayrak, hedefin vilayet/nüfus bilgisi,
 * büyük bir barış puanı sayacı ve "Talepler" başlığı altında maliyeti üzerinde
 * yazan talep karoları (vilayet, tazminat, vasal, haraç, ordu sınırı, tam ilhak).
 * Bizde puan bütçesi çağ + teknolojiyle ölçekleniyor; karo maliyetleri motorun
 * `peaceConferenceDemandsMode` hesabıyla birebir aynı.
 */

export interface AoH3PeaceTreatyBoardProps {
  /** Üstteki barış kartının içine gömülüyken dış çerçeve/arka plan çizilmez. */
  embedded?: boolean;
  playerNation: Nation;
  enemyNation: Nation;
  territories: Record<string, Territory>;
  warBalanceScore: number;
  effectivePeaceScore: number;
  /** Kalan barış puanı (bütçe - harcanan). */
  availableBudget: number;
  maxBudgetCapacity: number;
  spentPoints: number;
  canDemandTerritory: boolean;
  isOverBudget: boolean;
  selectedProvinceCount: number;
  /** Seçilen vilayetlerin toplam puan maliyeti. */
  provincePointCost: number;
  projectedAE: number;
  triggersCoalition: boolean;
  remainingProvincesCount: number;
  canFullAnnexUnconditionally: boolean;
  unconditionalFullAnnexSelected: boolean;
  demandVassal: boolean;
  demandTribute: boolean;
  demandReparations: boolean;
  demandArmyCap: boolean;
  onToggleFullAnnex: () => void;
  onToggleVassal: () => void;
  onToggleTribute: () => void;
  onToggleReparations: () => void;
  onToggleArmyCap: () => void;
}

/** Motor formülünün birebir önizlemesi (bkz. peaceConferenceDemandsMode.ts). */
function estimateReparationsGold(treasury: number, remainingProvinces: number): number {
  const safeTreasury = Math.max(0, treasury);
  const cashFromEnemy = Math.min(safeTreasury, 1100, Math.max(300, Math.round(safeTreasury * 0.55)));
  const bondBonus = Math.min(450, remainingProvinces * 40, Math.max(0, safeTreasury - cashFromEnemy));
  return Math.min(1250, cashFromEnemy + bondBonus);
}

function vassalPointCost(remainingProvinces: number): number {
  if (remainingProvinces <= 0) return 0;
  if (remainingProvinces <= 3) return 35;
  if (remainingProvinces <= 7) return 50;
  if (remainingProvinces <= 11) return 78;
  return 115;
}

interface DemandTileProps {
  testId: string;
  glyph: 'pin' | 'flag' | 'gold' | 'caravan' | 'crown' | 'shield';
  title: string;
  hint: string;
  costLabel: string;
  active: boolean;
  disabled?: boolean;
  disabledHint?: string;
  onToggle?: () => void;
}

const DemandTile: React.FC<DemandTileProps> = ({
  testId,
  glyph,
  title,
  hint,
  costLabel,
  active,
  disabled = false,
  disabledHint,
  onToggle,
}) => (
  <button
    type="button"
    data-testid={testId}
    disabled={disabled}
    title={disabled ? disabledHint : hint}
    aria-pressed={active}
    onClick={() => {
      if (!disabled) onToggle?.();
    }}
    className={`group relative flex flex-col gap-1 [@media(max-height:540px)_and_(orientation:landscape)]:gap-0.5 rounded-xl border px-2 py-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 text-left transition-colors ${
      disabled
        ? 'cursor-not-allowed border-[#caa15a]/15 bg-[#120e0b]/60 opacity-55'
        : !onToggle
        ? 'cursor-default border-[#caa15a]/25 bg-[#120e0b]'
        : active
        ? 'cursor-pointer border-[#e0b86e] bg-[#2a2013] shadow-[inset_0_0_0_1px_rgba(224,184,110,0.35)]'
        : 'cursor-pointer border-[#caa15a]/25 bg-[#120e0b] hover:border-[#caa15a]/55 hover:bg-[#1c1610]'
    }`}
  >
    <div className="flex min-w-0 items-center gap-1.5 pr-3">
      <AoH3GlyphSvg
        name={glyph}
        className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#f0c987]' : 'text-[#c2a678]'}`}
      />
      <span
        className={`truncate text-[10.5px] font-bold leading-tight ${
          active ? 'text-[#faf3e3]' : 'text-[#e3d7c0]'
        }`}
      >
        {title}
      </span>
    </div>
    <div className="flex items-center justify-between gap-1">
      <span className="truncate text-[9px] leading-tight text-[#9c8f78]">{hint}</span>
      <span
        className={`shrink-0 rounded px-1 py-[1px] font-mono-num text-[9.5px] font-bold ${
          active
            ? 'bg-[#e0b86e]/25 text-[#f6d79c]'
            : 'bg-[#caa15a]/12 text-[#c8b48a]'
        }`}
      >
        {costLabel}
      </span>
    </div>
    {active && (
      <span className="pointer-events-none absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[#e0b86e]/80 bg-[#2a2013]">
        <CheckCircle2 className="h-2 w-2 text-[#f0c987]" />
      </span>
    )}
  </button>
);

export const AoH3PeaceTreatyBoard: React.FC<AoH3PeaceTreatyBoardProps> = ({
  embedded = false,
  playerNation,
  enemyNation,
  territories,
  warBalanceScore,
  effectivePeaceScore,
  availableBudget,
  maxBudgetCapacity,
  spentPoints,
  canDemandTerritory,
  isOverBudget,
  selectedProvinceCount,
  provincePointCost,
  projectedAE,
  triggersCoalition,
  remainingProvincesCount,
  canFullAnnexUnconditionally,
  unconditionalFullAnnexSelected,
  demandVassal,
  demandTribute,
  demandReparations,
  demandArmyCap,
  onToggleFullAnnex,
  onToggleVassal,
  onToggleTribute,
  onToggleReparations,
  onToggleArmyCap,
}) => {
  const enemyStats = useMemo(() => {
    let provinces = 0;
    let population = 0;
    for (const terr of Object.values(territories)) {
      if (!terr) continue;
      const isEnemyLand =
        terr.ownerId === enemyNation.id || terr.occupiedFromId === enemyNation.id;
      if (!isEnemyLand) continue;
      provinces += 1;
      population += terr.population || 0;
    }
    return { provinces, population };
  }, [territories, enemyNation.id]);

  const vassalCost = vassalPointCost(remainingProvincesCount);
  const reparationsGold = demandReparations
    ? estimateReparationsGold(enemyNation.treasury, remainingProvincesCount)
    : 0;

  const budgetTotal = unconditionalFullAnnexSelected ? Infinity : availableBudget + spentPoints;
  const usedPct = Number.isFinite(budgetTotal) && budgetTotal > 0
    ? Math.min(100, Math.round((spentPoints / budgetTotal) * 100))
    : 0;
  const scorePct = Math.max(0, Math.min(100, Math.round(effectivePeaceScore)));

  const thresholdTone = !canDemandTerritory
    ? 'text-rose-200'
    : isOverBudget
    ? 'text-rose-200'
    : spentPoints > 0
    ? 'text-[#f6d79c]'
    : 'text-[#d8cbb5]';

  return (
    <div
      data-testid="aoh3-peace-treaty-board"
      className={
        embedded
          ? 'overflow-hidden rounded-xl bg-[#171310]/60'
          : 'overflow-hidden rounded-2xl border border-[#caa15a]/45 bg-gradient-to-b from-[#221a12] to-[#171310] shadow-lg'
      }
    >
      {/* Başlık: bayraklar + hedef */}
      <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/30 bg-[#191410] px-3 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5">
        <div className="flex min-w-0 items-center gap-2 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1.5">
          <NationFlagCanvasBadge
            nationId={playerNation.id}
            flagCode={playerNation.flagCode}
            color={playerNation.color}
            width={30}
            height={20}
          />
          <div className="min-w-0">
            <div className="truncate font-display text-[12.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] font-bold leading-tight text-[#faf3e3]">
              {playerNation.name.replace(/\s*\((1440|2026)\)\s*$/, '')}
            </div>
            <div className="text-[9px] leading-tight text-[#a89b84]">Taleplerde Bulun</div>
          </div>
          <Swords className="h-3.5 w-3.5 shrink-0 text-[#b04a3a]" />
          <NationFlagCanvasBadge
            nationId={enemyNation.id}
            flagCode={enemyNation.flagCode}
            color={enemyNation.color}
            width={30}
            height={20}
          />
          <div className="min-w-0">
            <div className="truncate font-display text-[12.5px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[11px] font-bold leading-tight text-[#f0c6b8]">
              {enemyNation.name.replace(/\s*\((1440|2026)\)\s*$/, '')}
            </div>
            <div className="text-[9px] leading-tight text-[#a89b84]">Barış Antlaşması</div>
          </div>
        </div>
        <div className="hidden shrink-0 items-center gap-2 text-[9.5px] sm:flex [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
          <span className="rounded-md border border-[#caa15a]/25 bg-[#120e0b] px-1.5 py-[2px] text-[#cbbda4]">
            <span className="text-[#8f8471]">Vilayet </span>
            <strong className="font-mono-num text-[#f3ead7]">{enemyStats.provinces}</strong>
          </span>
          <span className="rounded-md border border-[#caa15a]/25 bg-[#120e0b] px-1.5 py-[2px] text-[#cbbda4]">
            <span className="text-[#8f8471]">Nüfus </span>
            <strong className="font-mono-num text-[#f3ead7]">
              {formatPopulation(enemyStats.population)}
            </strong>
          </span>
        </div>
      </div>

      {/* Puan bloğu: AoH3 "Score" satırı */}
      <div className="space-y-1.5 px-3 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5">
        <div className="flex items-end justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-[#a89b84]">
              Barış Puanı
            </span>
            <span className="font-mono-num text-[17px] font-extrabold leading-none text-[#f6d79c]">
              {spentPoints}
            </span>
            <span className="font-mono-num text-[11px] font-bold leading-none text-[#8f8471]">
              /{unconditionalFullAnnexSelected ? 'MAX' : availableBudget}
            </span>
            {maxBudgetCapacity !== availableBudget + spentPoints && !unconditionalFullAnnexSelected && (
              <span className="text-[9px] text-[#7d7261]">(kapasite {maxBudgetCapacity})</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[9.5px]">
            <span className="rounded-md border border-[#caa15a]/25 bg-[#120e0b] px-1.5 py-[2px] text-[#cbbda4]">
              <AoH3GlyphSvg name="gold" className="mr-1 inline h-2.5 w-2.5 text-[#e0b86e]" />
              <span className="text-[#8f8471]">Altın </span>
              <strong className="font-mono-num text-[#f3ead7]">{reparationsGold}</strong>
            </span>
            <span
              className={`rounded-md border px-1.5 py-[2px] font-mono-num ${
                triggersCoalition
                  ? 'border-rose-500/60 bg-rose-950/50 text-rose-200'
                  : projectedAE >= 75
                  ? 'border-amber-500/50 bg-amber-950/40 text-amber-200'
                  : 'border-[#caa15a]/25 bg-[#120e0b] text-[#cbbda4]'
              }`}
              title="Seçilen taleplerin tetikleyeceği saldırgan genişleme (AE)"
            >
              AE +{projectedAE.toFixed(1)}
            </span>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full border border-black/50 bg-[#0e0b08]">
          <div
            className={`h-full transition-[width] duration-300 ${
              isOverBudget
                ? 'bg-gradient-to-r from-rose-600 to-rose-800'
                : 'bg-gradient-to-r from-[#8f6a34] to-[#e0b86e]'
            }`}
            style={{ width: `${isOverBudget ? 100 : usedPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div
            data-testid="peace-threshold-banner"
            className={`flex items-center gap-1.5 text-[10px] leading-tight ${thresholdTone}`}
          >
            {!canDemandTerritory ? (
              <Lock className="h-3 w-3 shrink-0 text-rose-300" />
            ) : isOverBudget ? (
              <AlertTriangle className="h-3 w-3 shrink-0 text-rose-300" />
            ) : (
              <CheckCircle2 className="h-3 w-3 shrink-0 text-[#e0b86e]" />
            )}
            <span>
              {!canDemandTerritory
                ? `Toprak talebi kilitli — savaş skoru %${Math.round(warBalanceScore)} (gereken %90+).`
                : isOverBudget
                ? `Puan bütçesi aşıldı (+${spentPoints - availableBudget}).`
                : spentPoints > 0
                ? `${enemyNation.name} bu şartları kabul ediyor (${spentPoints} puan).`
                : 'Talep seçilmedi — toprak seçin veya bir şart ekleyin.'}
            </span>
          </div>
          <span className="text-[9px] text-[#7d7261]">
            Savaş Dengesi %{scorePct} · Seçili {selectedProvinceCount} vilayet
          </span>
        </div>
        {triggersCoalition && (
          <div
            data-testid="peace-coalition-warning"
            role="alert"
            className="flex items-start gap-1.5 rounded-lg border border-rose-500/55 bg-rose-950/45 px-2 py-1.5 text-[10px] leading-tight text-rose-100"
          >
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-rose-300" />
            <span>
              <strong>Koalisyon uyarısı:</strong> Bu barış şartları Agresif Genişlemeyi %100 eşiğine getiriyor veya üzerinde tutuyor. Anlaşma kabul edilirse yeni devletler size savaş açabilir.
            </span>
          </div>
        )}
      </div>

      {/* Talepler */}
      <div className="border-t border-[#caa15a]/25 bg-[#14100c] px-3 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-2 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[#a89b84]">
            <AoH3GlyphSvg name="scroll" className="h-3 w-3 text-[#caa15a]" />
            Talepler
          </span>
          <span className="font-mono-num text-[9.5px] text-[#8f8471]">
            {selectedProvinceCount} vilayet · {provincePointCost}P
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-2">
          <DemandTile
            testId="peace-clause-provinces"
            glyph="pin"
            title="Vilayet Talebi"
            hint={selectedProvinceCount > 0 ? `${selectedProvinceCount} vilayet seçili` : 'Haritadan seç'}
            costLabel={provincePointCost > 0 ? `${provincePointCost}P` : '—'}
            active={selectedProvinceCount > 0}
            disabled={!canDemandTerritory}
            disabledHint="Toprak talebi için %90 savaş skoru gerekir"
          />
          {canFullAnnexUnconditionally && (
            <DemandTile
              testId="peace-clause-full-annex"
              glyph="flag"
              title="Tam İlhak"
              hint="%100 işgal · tek savaşta"
              costLabel="MAX"
              active={unconditionalFullAnnexSelected}
              onToggle={onToggleFullAnnex}
            />
          )}
          <DemandTile
            testId="peace-clause-reparations"
            glyph="gold"
            title="Savaş Tazminatı"
            hint={demandReparations ? `${reparationsGold} altın alırsın` : 'Düşman hazinesinden altın'}
            costLabel="+15P"
            active={demandReparations}
            onToggle={onToggleReparations}
          />
          <DemandTile
            testId="peace-clause-tribute"
            glyph="caravan"
            title="Haraca Bağla"
            hint="Yıllık gelir payı"
            costLabel="20P"
            active={demandTribute}
            onToggle={onToggleTribute}
          />
          <DemandTile
            testId="peace-clause-vassal"
            glyph="crown"
            title="Vasal Yap"
            hint="Bağlı devlet + geçiş"
            costLabel={`${vassalCost || 35}P`}
            active={demandVassal && !unconditionalFullAnnexSelected}
            disabled={unconditionalFullAnnexSelected || remainingProvincesCount <= 0}
            disabledHint={
              unconditionalFullAnnexSelected
                ? 'Tam ilhakta ayrı vasal şartı eklenemez'
                : 'Düşmandan vilayet kalmadı'
            }
            onToggle={onToggleVassal}
          />
          <DemandTile
            testId="peace-clause-army-cap"
            glyph="shield"
            title="Ordu Sınırı"
            hint="Ateşkes boyunca asker tavanı"
            costLabel={`${PEACE_ARMY_CAP_COST}P`}
            active={demandArmyCap && !unconditionalFullAnnexSelected}
            disabled={unconditionalFullAnnexSelected}
            disabledHint="Tam ilhakta ordu sınırı uygulanmaz"
            onToggle={onToggleArmyCap}
          />
        </div>

        {/* Seçili talep sepeti */}
        {spentPoints > 0 && (
          <div
            data-testid="peace-demand-basket"
            className="mt-1.5 flex flex-wrap items-center gap-1 text-[9.5px]"
          >
            {selectedProvinceCount > 0 && (
              <span className="rounded-full border border-[#caa15a]/35 bg-[#caa15a]/12 px-1.5 py-[1px] text-[#e6d6b4]">
                {selectedProvinceCount} vilayet · {provincePointCost}P
              </span>
            )}
            {demandReparations && (
              <span className="rounded-full border border-[#caa15a]/35 bg-[#caa15a]/12 px-1.5 py-[1px] text-[#e6d6b4]">
                Tazminat · 15P
              </span>
            )}
            {demandTribute && (
              <span className="rounded-full border border-[#caa15a]/35 bg-[#caa15a]/12 px-1.5 py-[1px] text-[#e6d6b4]">
                Haraç · 20P
              </span>
            )}
            {demandVassal && !unconditionalFullAnnexSelected && (
              <span className="rounded-full border border-[#caa15a]/35 bg-[#caa15a]/12 px-1.5 py-[1px] text-[#e6d6b4]">
                Vasal · {vassalCost}P
              </span>
            )}
            {demandArmyCap && !unconditionalFullAnnexSelected && (
              <span className="rounded-full border border-[#caa15a]/35 bg-[#caa15a]/12 px-1.5 py-[1px] text-[#e6d6b4]">
                Ordu Sınırı · {PEACE_ARMY_CAP_COST}P
              </span>
            )}
            {unconditionalFullAnnexSelected && (
              <span className="rounded-full border border-rose-400/50 bg-rose-950/40 px-1.5 py-[1px] text-rose-200">
                <X className="mr-0.5 inline h-2.5 w-2.5" />
                Kayıtsız Şartsız Teslimiyet
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
