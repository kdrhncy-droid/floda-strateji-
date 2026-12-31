import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Lock,
  Save,
} from 'lucide-react';
import type {
  GameModeId,
  Nation,
  ResourceBundle,
  UnitTemplate,
  UnitTemplateCategory,
} from '../../../types/game';
import { UNIT_CATEGORY_META } from '../../../data/unitEquipmentCatalog';
import {
  UNIT_TEMPLATE_NAME_MAX_LENGTH,
  resolveUnitTemplateStats,
  validateUnitTemplateName,
} from '../../../engine/unitTemplates';
import { classifyUnitTemplateRole } from '../../../engine/unitDesignVisibility';
import {
  buildEquipmentSlotOptions,
  buildTechLookupForMode,
  buildUnitCostBreakdownRows,
  computeTemplateStatDiff,
  formatEraLabelTr,
} from '../../../engine/unitDesignerHelper';
import {
  getDefaultUnitVisualId,
  getUnitVisualAssetsByCategory,
  resolveUnitVisualId,
} from '../../drawers/unitVisualLibrary';
import { UnitVisualPaintingThumb } from './UnitVisualPaintingThumb';
import { sound } from '../../../utils/soundEngine';

export interface UnitTemplateEditorViewProps {
  mode: 'create' | 'edit';
  category: UnitTemplateCategory;
  initialTemplate?: UnitTemplate | null;
  defaultSlots: Record<string, string>;
  playerNation: Nation;
  gameMode: GameModeId;
  availableResources: ResourceBundle;
  onCancel: () => void;
  onSubmit: (payload: {
    name: string;
    slots: Record<string, string>;
    iconKey: string;
    setAsDefault: boolean;
  }) => { ok: boolean; errorMessage?: string };
}

function formatSignedDelta(delta: number): string | null {
  if (!delta) return null;
  return `${delta > 0 ? '+' : ''}${delta}`;
}

export const UnitTemplateEditorView: React.FC<UnitTemplateEditorViewProps> = ({
  mode,
  category,
  initialTemplate,
  defaultSlots,
  playerNation,
  gameMode,
  availableResources,
  onCancel,
  onSubmit,
}) => {
  const categoryMeta = UNIT_CATEGORY_META[category];
  const visualAssets = useMemo(
    () => getUnitVisualAssetsByCategory(category),
    [category]
  );
  const techLookup = useMemo(() => buildTechLookupForMode(gameMode), [gameMode]);

  const [name, setName] = useState<string>(
    mode === 'edit' && initialTemplate ? initialTemplate.name : ''
  );
  const [slots, setSlots] = useState<Record<string, string>>(() =>
    mode === 'edit' && initialTemplate
      ? { ...initialTemplate.slots }
      : { ...defaultSlots }
  );
  const [iconKey, setIconKey] = useState<string>(() =>
    mode === 'edit' && initialTemplate
      ? resolveUnitVisualId(initialTemplate.iconKey, category, gameMode)
      : getDefaultUnitVisualId(category, gameMode)
  );
  const [setAsDefault, setSetAsDefault] = useState<boolean>(
    mode === 'edit' && initialTemplate ? initialTemplate.isDefault : false
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [nameTouched, setNameTouched] = useState<boolean>(false);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const draftTemplate: UnitTemplate = useMemo(
    () => ({
      id: initialTemplate?.id ?? 'draft_preview',
      category,
      name: name.trim() || categoryMeta.shortName,
      slots,
      version: initialTemplate ? initialTemplate.version + 1 : 1,
      isDefault: setAsDefault,
      iconKey,
    }),
    [initialTemplate, category, name, categoryMeta.shortName, slots, setAsDefault, iconKey]
  );

  const draftStats = useMemo(
    () => resolveUnitTemplateStats(draftTemplate, playerNation, gameMode),
    [draftTemplate, playerNation, gameMode]
  );

  const draftRole = useMemo(
    () => classifyUnitTemplateRole(draftTemplate, draftStats),
    [draftTemplate, draftStats]
  );

  const baselineStats = useMemo(
    () =>
      mode === 'edit' && initialTemplate
        ? resolveUnitTemplateStats(initialTemplate, playerNation, gameMode)
        : null,
    [mode, initialTemplate, playerNation, gameMode]
  );

  const statDiff = useMemo(
    () => computeTemplateStatDiff(draftStats, baselineStats),
    [draftStats, baselineStats]
  );

  const costRows = useMemo(
    () =>
      buildUnitCostBreakdownRows(category, draftStats.unitCost, availableResources),
    [category, draftStats.unitCost, availableResources]
  );

  const nameValidation = useMemo(() => validateUnitTemplateName(name), [name]);
  const showInlineNameError =
    (nameTouched || Boolean(submitError)) && !nameValidation.ok;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setNameTouched(true);
    if (!nameValidation.ok) {
      sound.playDeny();
      setSubmitError(nameValidation.errorMessage ?? 'Geçerli bir birim adı girin.');
      nameInputRef.current?.focus();
      return;
    }
    const result = onSubmit({
      name: nameValidation.name,
      slots,
      iconKey,
      setAsDefault,
    });
    if (!result.ok) {
      setSubmitError(result.errorMessage ?? 'Tasarım kaydedilemedi.');
    } else {
      setSubmitError(null);
    }
  };

  const selectedVisualMeta =
    visualAssets.find((v) => v.id === iconKey) ?? visualAssets[0];

  return (
    <form
      onSubmit={handleSave}
      data-testid="unit-designer-editor-form"
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      {/* Compact Editor Sub-Header */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 sm:px-5 py-1.5 border-b border-[#caa15a]/20 bg-[#15100c]">
        <button
          type="button"
          data-testid="unit-editor-back-btn"
          onClick={() => {
            sound.playClick();
            onCancel();
          }}
          className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[#caa15a]/30 bg-[#1e1710] hover:bg-[#2a2016] text-xs font-bold text-[#e5d9c3] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Listeye Dön</span>
        </button>

        <div className="min-w-0 text-right">
          <div className="font-display text-xs sm:text-sm font-bold text-[#faf2e0] truncate">
            {mode === 'edit' ? 'Tasarımı Geliştir / Düzenle' : `Yeni ${categoryMeta.shortName} Tasarımı`}
          </div>
          {mode === 'edit' && initialTemplate && (
            <div className="text-[10.5px] text-[#b8a990] font-mono-num">
              Yerinde güncelleme · v{initialTemplate.version} → v{initialTemplate.version + 1}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Editor Workspace (side-by-side 2-col on landscape phones sm/md+) */}
      <div
        data-testid="unit-editor-scroll-body"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-5 py-3 scroll-pb-20"
      >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
        {/* LEFT COLUMN: Naming + Live Stats/Cost */}
        <div className="sm:col-span-5 space-y-3 min-w-0">
          {/* 1. Custom Naming & Portrait Preview */}
          <section className="rounded-2xl border border-[#caa15a]/30 bg-[#16110d] p-3.5 space-y-3">
            <div className="flex items-center gap-3 min-w-0">
              <UnitVisualPaintingThumb
                visualId={iconKey}
                category={category}
                gameMode={gameMode}
                alt={selectedVisualMeta?.label ?? categoryMeta.name}
                className="w-[76px] h-[76px] rounded-xl"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <label
                  htmlFor="unit-template-name-input"
                  className="block text-xs font-bold text-[#e0b86e]"
                >
                  Özel Birim Adı
                </label>
                <input
                  ref={nameInputRef}
                  id="unit-template-name-input"
                  data-testid="unit-template-name-input"
                  type="text"
                  value={name}
                  maxLength={UNIT_TEMPLATE_NAME_MAX_LENGTH}
                  autoComplete="off"
                  placeholder={
                    category === 'tank'
                      ? 'Örn: Ağır Şahin Tankı'
                      : category === 'naval'
                      ? 'Örn: Barbaros Zırhlısı'
                      : 'Örn: Keskin Nişancı Bölüğü'
                  }
                  onChange={(e) => {
                    setName(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  onBlur={() => setNameTouched(true)}
                  onFocus={(e) => {
                    // Keep input safely visible when iOS software keyboard slides up
                    e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className={`w-full min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold bg-[#0f0c09] text-[#faf2e0] placeholder:text-[#7e715d] focus:outline-none focus:ring-2 ${
                    showInlineNameError
                      ? 'border-rose-400 focus:ring-rose-400/50'
                      : 'border-[#caa15a]/40 focus:border-[#e0b86e] focus:ring-[#e0b86e]/40'
                  }`}
                />
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="text-[#a89b86] truncate">
                    Türkçe harfler desteklenir (ğ, ü, ş, ı, İ, ö, ç)
                  </span>
                  <span className="font-mono-num tabular-nums text-[#b8a990] shrink-0">
                    {name.trim().length}/{UNIT_TEMPLATE_NAME_MAX_LENGTH}
                  </span>
                </div>
              </div>
            </div>

            {showInlineNameError && (
              <div
                role="alert"
                data-testid="unit-name-error"
                className="flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/50 px-3 py-2 text-xs font-semibold text-rose-200"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{nameValidation.errorMessage}</span>
              </div>
            )}

            <label className="min-h-[44px] flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border border-[#caa15a]/25 bg-[#120e0a] hover:border-[#caa15a]/50 cursor-pointer select-none transition-colors">
              <input
                type="checkbox"
                data-testid="unit-template-default-checkbox"
                checked={setAsDefault}
                onChange={(e) => setSetAsDefault(e.target.checked)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  setAsDefault
                    ? 'border-[#f0cf80] bg-[#caa15a] text-[#14100c]'
                    : 'border-[#caa15a]/45 bg-[#1c150f] text-transparent'
                }`}
              >
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span className="text-xs font-semibold text-[#e8dcc6]">
                Bu kategoride varsayılan birim olarak ayarla
              </span>
            </label>
          </section>

          {/* 2. Live Stat & Multi-Resource Cost Panel */}
          <section
            data-testid="unit-live-stats-panel"
            className="rounded-2xl border border-[#caa15a]/35 bg-[#16110d] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xs sm:text-sm font-bold text-[#e0b86e]">
                Canlı Savaş Gücü &amp; Kaynak Maliyeti
              </h3>
              <span className="text-[11px] font-mono-num tabular-nums text-[#cfc3ae]">
                {draftStats.buildDays} gün · -{draftStats.dailyUpkeepGold}A/g
              </span>
            </div>

            {/* Tactical Role & Trade-off Summary */}
            <div
              data-testid="unit-editor-tactical-role"
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] leading-snug ${
                draftRole.tone === 'emerald'
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-100'
                  : draftRole.tone === 'rose'
                  ? 'border-rose-500/40 bg-rose-950/35 text-rose-100'
                  : draftRole.tone === 'sky'
                  ? 'border-sky-500/40 bg-sky-950/35 text-sky-100'
                  : 'border-[#caa15a]/35 bg-[#1d160f] text-[#f3e5c7]'
              }`}
            >
              <span className="font-extrabold">{draftRole.labelTr}:</span>{' '}
              <span className="opacity-90">{draftRole.detailTr}</span>
            </div>

            {/* Live Stat Grid */}
            <div className="grid grid-cols-2 gap-1.5 font-mono-num tabular-nums">
              {[
                { label: 'Saldırı', value: draftStats.attack, diff: statDiff.attack },
                { label: 'Savunma', value: draftStats.defense, diff: statDiff.defense },
                { label: 'Hız', value: draftStats.speed, diff: statDiff.speed },
                category === 'naval'
                  ? { label: 'Gövde Dayanımı', value: draftStats.hullHp, diff: statDiff.hullHp }
                  : { label: 'Zırh / Delme', value: `${draftStats.armor}/${draftStats.piercing}`, diff: statDiff.armor },
              ].map((stat) => {
                const deltaText = formatSignedDelta(stat.diff);
                return (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-[#100c09] border border-[#3a2f22] px-2.5 py-2"
                  >
                    <div className="text-[10px] text-[#a89b86]">{stat.label}</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-sm font-extrabold text-[#faf2e0]">
                        {stat.value}
                      </span>
                      {deltaText && (
                        <span
                          className={`text-[10.5px] font-bold ${
                            stat.diff > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          ({deltaText})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Multi-Resource Cost Breakdown */}
            <div className="space-y-1.5 pt-1 border-t border-[#caa15a]/15">
              <div className="text-[11px] font-semibold text-[#cbbda4]">
                Birim Başına Gereken Kaynaklar
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono-num tabular-nums">
                {costRows.map((row) => (
                  <div
                    key={row.key}
                    data-testid={`unit-cost-row-${row.key}`}
                    className={`rounded-xl border px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs ${
                      row.sufficient
                        ? 'border-[#3a2f22] bg-[#100c09] text-[#f3ead7]'
                        : 'border-rose-500/45 bg-rose-950/35 text-rose-200'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0 truncate">
                      {row.sufficient ? (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertCircle
                          className="w-3.5 h-3.5 text-rose-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span className="truncate">{row.label}</span>
                    </span>
                    <span className="shrink-0 font-bold">
                      {row.required.toLocaleString('tr-TR')}
                      <span className="text-[10px] font-normal text-[#a89b86] ml-1">
                        / {row.available.toLocaleString('tr-TR')}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Oil-Painting Visual Picker + Tech-Gated Equipment Selectors */}
        <div className="sm:col-span-7 space-y-3 min-w-0">
          {/* 3. Oil-Painting Visual Picker (10-15 era-ordered paintings) */}
          <section className="rounded-2xl border border-[#caa15a]/30 bg-[#16110d] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xs sm:text-sm font-bold text-[#e0b86e]">
                Yağlı Boya Birim Görseli ({visualAssets.length} Seçenek)
              </h3>
              <span className="text-[11px] text-[#b8a990] truncate">
                {selectedVisualMeta?.label}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Yağlı boya birim görseli seçimi"
              data-testid="unit-visual-picker"
              className="flex gap-2 overflow-x-auto pb-1.5 snap-x snap-mandatory lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible lg:pb-0"
            >
              {visualAssets.map((visual) => {
                const isSelected = visual.id === iconKey;
                return (
                  <button
                    key={visual.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`unit-visual-opt-${visual.id}`}
                    onClick={() => {
                      sound.playClick();
                      setIconKey(visual.id);
                    }}
                    className={`relative shrink-0 w-[104px] sm:w-auto min-h-[104px] rounded-xl overflow-hidden border-2 text-left snap-start cursor-pointer transition-all ${
                      isSelected
                        ? 'border-[#f0cf80] ring-2 ring-[#e0b86e]/50 shadow-[0_0_16px_rgba(224,184,110,0.3)]'
                        : 'border-[#caa15a]/25 hover:border-[#caa15a]/65'
                    }`}
                  >
                    <UnitVisualPaintingThumb
                      visualId={visual.id}
                      category={category}
                      gameMode={gameMode}
                      alt={visual.label}
                      showScrim
                      className="w-full h-[104px] rounded-none border-0"
                    />
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#e0b86e] text-[#14100c] flex items-center justify-center shadow"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                    <div className="absolute inset-x-0 bottom-0 p-1.5 leading-tight">
                      <div className="text-[9px] text-[#e0b86e] font-semibold truncate">
                        {formatEraLabelTr(visual.era)}
                      </div>
                      <div className="text-[10.5px] font-bold text-[#faf2e0] truncate">
                        {visual.label}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Tech-Gated Equipment Selectors */}
          <section className="space-y-3">
            {categoryMeta.slots.map((slotKey) => {
              const slotLabel = categoryMeta.slotLabels[slotKey] || slotKey;
              const options = buildEquipmentSlotOptions({
                category,
                slot: slotKey,
                nation: playerNation,
                gameMode,
                techLookup,
              });
              const activeModId = slots[slotKey];

              return (
                <div
                  key={slotKey}
                  data-testid={`unit-slot-group-${slotKey}`}
                  className="rounded-2xl border border-[#caa15a]/30 bg-[#16110d] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display text-xs sm:text-sm font-bold text-[#e0b86e]">
                      {slotLabel}
                    </h4>
                    <span className="text-[11px] text-[#a89b86]">
                      {options.filter((o) => o.unlocked).length}/{options.length} Açık
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {options.map((opt) => {
                      const isSelected = activeModId === opt.module.id;
                      const locked = !opt.unlocked;
                      return (
                        <button
                          key={opt.module.id}
                          type="button"
                          disabled={locked}
                          aria-pressed={isSelected}
                          aria-disabled={locked}
                          data-testid={`unit-module-${opt.module.id}`}
                          onClick={() => {
                            if (locked) return;
                            sound.playClick();
                            setSlots((prev) => ({
                              ...prev,
                              [slotKey]: opt.module.id,
                            }));
                          }}
                          className={`min-h-[56px] rounded-xl border p-2.5 text-left flex flex-col justify-between gap-1.5 transition-colors ${
                            locked
                              ? 'border-[#3a3126] bg-[#100d0a]/75 opacity-60 cursor-not-allowed'
                              : isSelected
                              ? 'border-[#f0cf80] bg-[#2a2013] shadow-[inset_0_0_0_1px_rgba(240,207,128,0.35)] cursor-pointer'
                              : 'border-[#caa15a]/25 bg-[#120e0a] hover:border-[#caa15a]/60 hover:bg-[#1d1711] cursor-pointer'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-[#faf2e0] leading-snug">
                              {opt.displayName}
                            </span>
                            {locked ? (
                              <Lock
                                className="w-3.5 h-3.5 text-amber-400/80 shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                            ) : isSelected ? (
                              <Check
                                className="w-4 h-4 text-[#f0cf80] shrink-0"
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>

                          {opt.statBadges.length > 0 && (
                            <div className="text-[10.5px] font-mono-num tabular-nums text-emerald-300/95">
                              {opt.statBadges.join(' · ')}
                            </div>
                          )}

                          {locked ? (
                            <div className="text-[10.5px] font-semibold text-amber-300/90">
                              Kilitli · Gerekli Teknoloji:{' '}
                              {opt.requiredTechName ?? opt.requiredTechId}
                              {opt.requiredTechTier ? ` (Sv.${opt.requiredTechTier})` : ''}
                            </div>
                          ) : opt.costBadges.length > 0 ? (
                            <div className="text-[10.5px] font-mono-num tabular-nums text-[#b8a990]">
                              {opt.costBadges.join(' · ')}
                            </div>
                          ) : (
                            <div className="text-[10.5px] text-[#a89b86]">
                              Ek teçhizat maliyeti yok
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      </div>

      {submitError && nameValidation.ok && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-950/50 px-3 py-2 text-xs font-semibold text-rose-200"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}
      </div>

      {/* Pinned Bottom Save / Cancel Bar (always visible & >= 44px touch targets) */}
      <div className="shrink-0 grid grid-cols-2 gap-2.5 px-3.5 sm:px-5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] border-t border-[#caa15a]/25 bg-[#19130d]">
        <button
          type="button"
          data-testid="unit-editor-cancel-btn"
          onClick={() => {
            sound.playClick();
            onCancel();
          }}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-[#caa15a]/35 bg-[#1e1710] hover:bg-[#2a2016] text-xs sm:text-sm font-bold text-[#e5d9c3] cursor-pointer transition-colors"
        >
          İptal
        </button>
        <button
          type="submit"
          data-testid="unit-editor-save-btn"
          className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-xs sm:text-sm font-extrabold text-[#14100c] flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
        >
          <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{mode === 'edit' ? 'Geliştirmeyi Kaydet' : 'Tasarımı Oluştur'}</span>
        </button>
      </div>
    </form>
  );
};
