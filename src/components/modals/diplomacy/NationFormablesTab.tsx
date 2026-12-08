import { AoH3PaintedEmblem } from '../../common/AoH3PaintedEmblem';
import React, { useMemo } from 'react';
import {
  Check,
  Crown,
  Landmark,
  Lock,
  MapPin,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  ActiveWar,
  FormableEmpireDefinition,
  GameModeId,
  Nation,
  Territory,
} from '../../../types/game';
import {
  FORMABLE_CIVILIZATIONS,
  getHistoricalConquestDecisionsForNation,
} from '../../../data/world2026Data';
import {
  evaluateCivilizationFormation,
  listFormableCivilizationsFor,
  resolveFormableHighlightTerritoryIds,
} from '../../../engine/empireAndArmyActions';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { cleanNationName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';

export interface NationFormablesTabProps {
  nation: Nation;
  isPlayerNation: boolean;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  onFormCivilization?: (civId: string) => void;
  onShowFormableOnMap?: (
    territoryIds: string[],
    label: string,
    focusTerritoryId?: string
  ) => void;
  onFocusTerritory?: (territoryId: string) => void;
}

const MAX_VISIBLE_PROVINCE_CHIPS = 44;

export const NationFormablesTab: React.FC<NationFormablesTabProps> = ({
  nation,
  isPlayerNation,
  nations,
  territories,
  wars,
  gameMode,
  onFormCivilization,
  onShowFormableOnMap,
  onFocusTerritory,
}) => {
  const visibleCivs = useMemo(() => {
    const eligibleCivs = listFormableCivilizationsFor(nation.id, gameMode);
    const eligibleDecisions = nation.id === '792'
      ? []
      : getHistoricalConquestDecisionsForNation(nation.id);
    const eligible = [...eligibleCivs, ...eligibleDecisions];
    return [...eligible].sort((a, b) => {
      const evA = evaluateCivilizationFormation({
        civ: a,
        nation,
        nations,
        territories,
        wars,
        gameMode,
      });
      const evB = evaluateCivilizationFormation({
        civ: b,
        nation,
        nations,
        territories,
        wars,
        gameMode,
      });
      // Ready-to-form first, then highest territory progress, then already formed
      if (evA.ok !== evB.ok) return evA.ok ? -1 : 1;
      if (evA.alreadyFormed !== evB.alreadyFormed) return evA.alreadyFormed ? 1 : -1;
      const ratioA =
        evA.progress.citiesRequired > 0
          ? evA.progress.citiesOwned / evA.progress.citiesRequired
          : 0;
      const ratioB =
        evB.progress.citiesRequired > 0
          ? evB.progress.citiesOwned / evB.progress.citiesRequired
          : 0;
      if (Math.abs(ratioA - ratioB) > 0.001) return ratioB - ratioA;
      return a.name.localeCompare(b.name, 'tr');
    });
  }, [nation, nations, territories, wars, gameMode]);

  const formedCivDef = useMemo(
    () =>
      nation.formedCivilizationId
        ? FORMABLE_CIVILIZATIONS.find((c) => c.id === nation.formedCivilizationId) || null
        : null,
    [nation.formedCivilizationId]
  );

  const handleShowOnMap = (civ: FormableEmpireDefinition) => {
    sound.playClick();
    const ids = resolveFormableHighlightTerritoryIds(civ, territories);
    if (ids.length === 0) return;
    const focusId =
      (civ.capitalTerritoryId && territories[civ.capitalTerritoryId]
        ? civ.capitalTerritoryId
        : ids[0]) || undefined;
    onShowFormableOnMap?.(ids, civ.name, focusId);
  };

  if (!isPlayerNation) return null;

  return (
    <div data-testid="nation-formables-tab" className="space-y-3 [@media(max-height:520px)]:space-y-2">
      {/* Top header strip */}
      <div className="rounded-xl bg-[#1b1510] border border-[#caa15a]/35 px-3.5 py-2.5 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Crown className="w-4 h-4 text-[#e0b86e] shrink-0" />
            <h3 className="font-display font-bold text-sm [@media(max-height:520px)]:text-xs text-[#f6ecd7]">
              Şekillendirilebilir Medeniyetler & Tarihî Fetih Fermanları
            </h3>
            {nation.imperialTitle && (
              <span className="px-2 py-0.5 rounded-md bg-[#2b2013] border border-[#e0b86e]/50 text-[10px] font-bold text-[#e0b86e]">
                Unvan: {nation.imperialTitle}
              </span>
            )}
          </div>
          <p className="text-[11px] [@media(max-height:520px)]:text-[10px] text-[#c5b79e] mt-0.5 leading-snug">
            {cleanNationName(nation.name)} için tarihî medeniyetler ve büyük fetih fermanları. Gerekli{' '}
            <strong className="text-[#f3ead7]">kilit şehirleri</strong> kalıcı olarak fethederek imparatorluk dönüşümlerini veya kalıcı fetih fermanlarını ilan edebilirsiniz.
          </p>
        </div>

        <span className="font-mono-num text-[11px] font-bold text-[#e0b86e] shrink-0">
          {cleanNationName(nation.name)} · {visibleCivs.length} Hedef
        </span>
      </div>

      {/* Currently formed banner if this nation already transformed */}
      {formedCivDef && (
        <div className="rounded-xl bg-gradient-to-r from-[#241c11] to-[#1a140e] border border-[#e0b86e]/55 px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <NationFlagCanvasBadge
              nationId={formedCivDef.id}
              flagCode={formedCivDef.newFlagCode}
              color={formedCivDef.newColor}
              width={32}
              height={21}
            />
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[#e0b86e] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Aktif Tarihî Kimlik: {formedCivDef.name}</span>
              </div>
              <div className="text-[10.5px] text-[#d8cbb5] truncate">
                {formedCivDef.bonusSummary}
              </div>
            </div>
          </div>
          <span className="text-[10px] font-mono-num font-bold text-[#e0b86e] shrink-0">
            +75 Prestij
          </span>
        </div>
      )}

      {/* Empty state for nations with no direct historical formables */}
      {visibleCivs.length === 0 ? (
        <div className="rounded-xl bg-[#16120e] border border-[#3a3024] p-5 text-center space-y-1.5">
          <div className="text-sm font-display font-bold text-[#f3ead7]">
            {cleanNationName(nation.name)} için şekillendirilebilir tarihî medeniyet yok
          </div>
          <p className="text-xs text-[#b8a990] max-w-md mx-auto">
            Her devlet yalnızca kendi medeniyet mirasına ait gerçek tarihî imparatorlukları şekillendirebilir.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 [@media(max-height:520px)]:space-y-2">
          {visibleCivs.map((civ) => {
            const ev = evaluateCivilizationFormation({
              civ,
              nation,
              nations,
              territories,
              wars,
              gameMode,
            });
            const canFormNow = isPlayerNation && ev.ok;
            const cityPct =
              ev.progress.citiesRequired > 0
                ? Math.round(
                    (ev.progress.citiesOwned / ev.progress.citiesRequired) * 100
                  )
                : 0;

            // Show key cities & unowned territories first so the checklist stays fast & actionable even for 200+ province empires
            const missingCities = ev.cityStatuses.filter((c) => !c.owned);
            const ownedCities = ev.cityStatuses.filter((c) => c.owned);
            const prioritizedCities = [...missingCities, ...ownedCities];
            const displayedCities = prioritizedCities.slice(0, MAX_VISIBLE_PROVINCE_CHIPS);
            const hiddenCityCount = Math.max(0, prioritizedCities.length - displayedCities.length);

            return (
              <div
                key={civ.id}
                data-testid={`formable-card-${civ.id}`}
                className={`rounded-xl border p-3 [@media(max-height:520px)]:p-2.5 transition-colors space-y-2.5 ${
                  ev.alreadyFormed
                    ? 'bg-[#1a1812] border-emerald-500/45'
                    : canFormNow
                    ? 'bg-gradient-to-b from-[#231b11] to-[#19140e] border-[#e0b86e]/80 shadow-lg'
                    : 'bg-[#16120e] border-[#3a3024]'
                }`}
              >
                {/* Row 1: Target Flag + Identity + Map & Form Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded-lg p-0.5 bg-[#0f0c09] border border-[#c89d54]/55 shrink-0 shadow">
                      <NationFlagCanvasBadge
                        nationId={civ.id}
                        flagCode={civ.newFlagCode}
                        color={civ.newColor}
                        width={52}
                        height={34}
                      />
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: civ.newColor }}
                          title={`Harita Rengi: ${civ.newColor}`}
                        />
                        <h4 className="font-display font-bold text-sm sm:text-[15px] text-[#faf1de] truncate">
                          {civ.name}
                        </h4>
                        {civ.category === 'CONQUEST_DECISION' && (
                          <span className="px-1.5 py-0.5 rounded bg-[#2a2014] border border-[#e0b86e]/40 text-[10px] font-bold text-[#e0b86e]">
                            Fetih Fermanı
                          </span>
                        )}
                        {civ.ideologyOnFormation && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-950/40 border border-violet-400/35 text-[10px] font-semibold text-violet-200">
                            İdeoloji: {civ.ideologyOnFormation === 'CONSTITUTIONAL_MONARCHY' ? 'Meşruti Monarşi' : 'Monarşi'}
                          </span>
                        )}
                        {ev.alreadyFormed && (
                          <span className="text-[10px] font-extrabold text-emerald-300 tracking-wide uppercase">
                            · {civ.category === 'CONQUEST_DECISION' ? 'İlan Edildi' : 'Kuruldu'}
                          </span>
                        )}
                        {!ev.alreadyFormed && ev.alreadyExistsElsewhere && (
                          <span className="text-[10px] font-bold text-rose-300">
                            · Haritada Mevcut
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-[#c5b79e] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {civ.capitalName && (
                          <span className="inline-flex items-center gap-1 text-[#e0bc78]">
                            <Landmark className="w-3 h-3 shrink-0" />
                            <span>Başkent: {civ.capitalName}</span>
                          </span>
                        )}
                        {civ.regionLabel && (
                          <>
                            <span className="text-[#5d5243]">·</span>
                            <span>{civ.regionLabel}</span>
                          </>
                        )}
                        <span className="text-[#5d5243]">·</span>
                        <span className="font-mono-num text-[#d8cbb5]">
                          {ev.progress.citiesOwned}/{ev.progress.citiesRequired} Toprak (%{cityPct})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onShowFormableOnMap && (
                      <button
                        type="button"
                        data-testid={`civ-show-on-map-${civ.id}`}
                        onClick={() => handleShowOnMap(civ)}
                        className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#231c14] hover:bg-[#31271b] border border-[#caa15a]/45 text-[#e0b86e] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        title="Gerekli tüm tarihî sınırları ve şehirleri haritada altın renkle vurgula"
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>Haritada Göster</span>
                      </button>
                    )}

                    {isPlayerNation && !ev.alreadyFormed && (
                      <button
                        type="button"
                        data-testid={`civ-form-btn-${civ.id}`}
                        disabled={!canFormNow}
                        onClick={() => {
                          if (!canFormNow) return;
                          sound.playClick();
                          onFormCivilization?.(civ.id);
                        }}
                        title={
                          canFormNow
                            ? civ.category === 'CONQUEST_DECISION'
                              ? `${civ.name} fermanını ilan et`
                              : `${civ.name} medeniyetini kur (bayrak, isim, renk ve başkent değişir)`
                            : ev.missing[0] || 'Koşullar sağlanmadı'
                        }
                        className={`min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1.5 transition-all ${
                          canFormNow
                            ? 'bg-gradient-to-r from-[#caa15a] to-[#e4bf74] hover:from-[#d9b26b] hover:to-[#f0ce84] text-[#14100c] shadow cursor-pointer'
                            : 'bg-[#1d1813] border border-[#3a3024] text-[#8c7e68] cursor-not-allowed'
                        }`}
                      >
                        {canFormNow ? (
                          <Crown className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {civ.category === 'CONQUEST_DECISION'
                            ? 'Fermanı İlan Et'
                            : 'Medeniyeti Şekillendir'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar + Lore/Bonus Line */}
                <div className="space-y-1.5">
                  <div className="w-full h-1.5 rounded-full bg-[#0d0a08] border border-[#342a1f] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        ev.alreadyFormed || cityPct >= 100
                          ? 'bg-emerald-500'
                          : 'bg-gradient-to-r from-[#a67c37] to-[#e4bf74]'
                      }`}
                      style={{ width: `${Math.min(100, cityPct)}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
                    <span className="text-[#dfd3bc] leading-snug">{civ.bonusSummary}</span>
                    <span className="font-mono-num text-[10.5px] text-[#e0b86e] shrink-0">
                      +{civ.treasuryReward.toLocaleString('tr-TR')} Altın · +
                      {formatTroopsShort(civ.manpowerReward)} İnsan Gücü · +{civ.stabilityReward}% İstikrar
                    </span>
                  </div>
                </div>

                {/* Requirements Strip (unboxed clean inline telemetry) */}
                <div className="pt-2 border-t border-[#2d251c] flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] font-mono-num">
                  <span
                    className={
                      ev.progress.citiesOwned >= ev.progress.citiesRequired
                        ? 'text-emerald-300'
                        : 'text-[#c5b79e]'
                    }
                  >
                    Gerekli Toprak: {ev.progress.citiesOwned}/{ev.progress.citiesRequired}
                  </span>
                  <span className="text-[#4a3e30]">·</span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      ev.progress.hasGold ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    <AoH3PaintedEmblem id="gold" size="2xs" />
                    <span>{(civ.goldCost || 0).toLocaleString('tr-TR')} Altın</span>
                  </span>
                  <span className="text-[#4a3e30]">·</span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      ev.progress.hasStability ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    <Shield className="w-3 h-3 shrink-0" />
                    <span>İstikrar ≥%{civ.requiredStability || 0}</span>
                  </span>
                  {civ.requiresPeace && (
                    <>
                      <span className="text-[#4a3e30]">·</span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          ev.progress.isAtPeace ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        <Swords className="w-3 h-3 shrink-0" />
                        <span>{ev.progress.isAtPeace ? 'Barış Halinde' : 'Savaşta (Barış Gerekli)'}</span>
                      </span>
                    </>
                  )}
                </div>

                {isPlayerNation && !ev.ok && ev.missing.length > 0 && (
                  <div data-testid={`civ-missing-${civ.id}`} className="text-[11px] text-amber-200 leading-snug space-y-0.5">
                    {ev.missing.map((reason) => <div key={reason}>• {reason}</div>)}
                  </div>
                )}

                {/* Scrollable Required Territories Checklist (Missing territories prioritized) */}
                <div className="space-y-1.5">
                  <div className="max-h-36 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                    {displayedCities.map((city) => (
                      <button
                        key={city.id}
                        type="button"
                        onClick={() => {
                          sound.playClick();
                          onFocusTerritory?.(city.id);
                        }}
                        title={city.temporarilyOccupied ? `${city.name}: Geçici işgal; kalıcı ilhak için barış anlaşması gerekir.` : city.occupiedByEnemy ? `${city.name}: Düşman işgalinde.` : `${city.name} eyaletini haritada incele`}
                        className={`px-2 py-1 rounded-lg border text-left text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer ${
                          city.owned
                            ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200 hover:bg-emerald-950/55'
                            : city.temporarilyOccupied || city.occupiedByEnemy
                            ? 'bg-amber-950/35 border-amber-500/40 text-amber-200 hover:bg-amber-950/55'
                            : 'bg-[#110d0a] border-[#2f271e] text-[#c5b79e] hover:border-[#caa15a]/45 hover:text-[#f3ead7]'
                        }`}
                      >
                        {city.owned ? (
                          <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                        ) : (
                          <X className="w-3 h-3 text-rose-400/80 shrink-0" />
                        )}
                        <span className="truncate font-medium">{city.name}{city.temporarilyOccupied ? ' (Geçici işgal)' : city.occupiedByEnemy ? ' (İşgal altında)' : ''}</span>
                      </button>
                    ))}
                  </div>
                  {hiddenCityCount > 0 && (
                    <div className="text-[10.5px] text-[#a7987f] flex items-center justify-between gap-2">
                      <span>
                        +{hiddenCityCount} tarihî eyalet daha gerekli ({missingCities.length} eksik · {ownedCities.length} elde)
                      </span>
                      {onShowFormableOnMap && (
                        <button
                          type="button"
                          onClick={() => handleShowOnMap(civ)}
                          className="text-[#e0b86e] hover:underline font-bold cursor-pointer"
                        >
                          Tüm sınırları haritada gör
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
