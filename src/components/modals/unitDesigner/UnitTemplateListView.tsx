import React from 'react';
import { Pencil, Plus, Star, Trash2 } from 'lucide-react';
import type {
  GameModeId,
  Nation,
  ResourceBundle,
  UnitTemplate,
  UnitTemplateCategory,
} from '../../../types/game';
import {
  UNIT_CATEGORY_META,
  UNIT_EQUIPMENT_MODULE_BY_ID,
  getModuleDisplayName,
} from '../../../data/unitEquipmentCatalog';
import {
  MAX_TEMPLATES_PER_CATEGORY,
  resolveUnitTemplateStats,
} from '../../../engine/unitTemplates';
import {
  buildUnitCostBreakdownRows,
  canDeleteUnitTemplate,
  formatEraLabelTr,
} from '../../../engine/unitDesignerHelper';
import { classifyUnitTemplateRole } from '../../../engine/unitDesignVisibility';
import { UnitVisualPaintingThumb } from './UnitVisualPaintingThumb';

export interface UnitTemplateListViewProps {
  category: UnitTemplateCategory;
  templates: UnitTemplate[];
  allTemplates: UnitTemplate[];
  playerNation: Nation;
  gameMode: GameModeId;
  availableResources: ResourceBundle;
  onStartCreate: () => void;
  onStartEdit: (template: UnitTemplate) => void;
  onSetDefault: (templateId: string) => void;
  onRequestDelete: (template: UnitTemplate) => void;
}

export const UnitTemplateListView: React.FC<UnitTemplateListViewProps> = ({
  category,
  templates,
  allTemplates,
  playerNation,
  gameMode,
  availableResources,
  onStartCreate,
  onStartEdit,
  onSetDefault,
  onRequestDelete,
}) => {
  const categoryMeta = UNIT_CATEGORY_META[category];
  const atLimit = templates.length >= MAX_TEMPLATES_PER_CATEGORY;

  return (
    <div className="space-y-3 pb-4">
      {/* Category Header + Primary CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-2 border-b border-[#caa15a]/20">
        <div className="min-w-0">
          <p className="text-xs text-[#cfc3ae] leading-snug">
            {categoryMeta.description}
          </p>
          <p className="text-[11px] text-[#a89b86] font-mono-num tabular-nums mt-0.5">
            Aktif tasarımlar: {templates.length} / {MAX_TEMPLATES_PER_CATEGORY}
          </p>
        </div>
        <button
          type="button"
          data-testid="unit-designer-new-btn"
          disabled={atLimit}
          onClick={onStartCreate}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed text-[#14100c] font-bold text-sm flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap shadow cursor-pointer transition-all"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Yeni Tasarım</span>
        </button>
      </div>

      {/* Template Cards Grid (1-col mobile, 2-col tablet/desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {templates.map((tpl) => {
          const stats = resolveUnitTemplateStats(tpl, playerNation, gameMode);
          const role = classifyUnitTemplateRole(tpl, stats);
          const costRows = buildUnitCostBreakdownRows(
            tpl.category,
            stats.unitCost,
            availableResources
          );
          const deleteCheck = canDeleteUnitTemplate(allTemplates, tpl.id);
          const slotSummaries = categoryMeta.slots
            .map((slotKey) => {
              const modId = tpl.slots[slotKey];
              const mod = modId ? UNIT_EQUIPMENT_MODULE_BY_ID[modId] : undefined;
              return mod ? getModuleDisplayName(mod, gameMode).shortName : null;
            })
            .filter(Boolean)
            .join(' · ');

          return (
            <article
              key={tpl.id}
              data-testid={`unit-template-card-${tpl.id}`}
              className={`rounded-2xl border p-3 flex flex-col gap-3 transition-colors ${
                tpl.isDefault
                  ? 'border-[#e0b86e]/65 bg-[#1b150f]'
                  : 'border-[#caa15a]/25 bg-[#15110d]'
              }`}
            >
              {/* Top Row: Oil-Painting Portrait + Name + Quiet Metadata */}
              <div className="flex items-start gap-3 min-w-0">
                <UnitVisualPaintingThumb
                  visualId={tpl.iconKey}
                  category={tpl.category}
                  gameMode={gameMode}
                  alt={tpl.name}
                  className="w-[72px] h-[72px] rounded-xl"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <h3
                      className="font-display text-sm sm:text-[15px] font-bold text-[#faf2e0] truncate min-w-0"
                      title={tpl.name}
                    >
                      {tpl.name}
                    </h3>
                    {tpl.isDefault && (
                      <span
                        data-testid={`unit-template-default-tag-${tpl.id}`}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#e8c67a] shrink-0 whitespace-nowrap"
                      >
                        <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        Varsayılan
                      </span>
                    )}
                  </div>

                  {/* Clean unboxed metadata (Zero-Pill discipline) */}
                  <div className="text-[11px] text-[#b8a990] font-mono-num tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span
                      data-testid={`unit-role-label-${tpl.id}`}
                      className={`font-sans font-bold ${
                        role.tone === 'emerald'
                          ? 'text-emerald-300'
                          : role.tone === 'rose'
                          ? 'text-rose-300'
                          : role.tone === 'sky'
                          ? 'text-sky-300'
                          : 'text-[#e8c67a]'
                      }`}
                    >
                      {role.labelTr}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>v{tpl.version}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatEraLabelTr(stats.eraGroup)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{stats.buildDays}g</span>
                  </div>

                  <p className="text-[11px] text-[#cfc3ae] truncate" title={slotSummaries}>
                    {slotSummaries}
                  </p>
                </div>
              </div>

              {/* Combat Stats Strip */}
              <div className="grid grid-cols-4 gap-1.5 text-center border-y border-[#caa15a]/15 py-2 font-mono-num tabular-nums">
                <div>
                  <div className="text-[10px] text-[#a89b86]">Saldırı</div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#faf2e0]">
                    {stats.attack}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#a89b86]">Savunma</div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#faf2e0]">
                    {stats.defense}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#a89b86]">Hız</div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#faf2e0]">
                    {stats.speed}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#a89b86]">
                    {tpl.category === 'naval' ? 'Gövde' : 'Zırh'}
                  </div>
                  <div className="text-xs sm:text-sm font-extrabold text-[#e0b86e]">
                    {tpl.category === 'naval' ? stats.hullHp : stats.armor}
                  </div>
                </div>
              </div>

              {/* Multi-Resource Cost Summary */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-num tabular-nums">
                {costRows.map((row) => (
                  <span
                    key={row.key}
                    className={row.sufficient ? 'text-[#d6c8b0]' : 'text-rose-300 font-semibold'}
                  >
                    {row.label}:{' '}
                    <strong className={row.sufficient ? 'text-[#faf2e0]' : 'text-rose-200'}>
                      {row.required.toLocaleString('tr-TR')}
                    </strong>
                  </span>
                ))}
              </div>

              {/* Touch-First Action Row (>= 44x44px hitboxes) */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  data-testid={`unit-template-edit-${tpl.id}`}
                  onClick={() => onStartEdit(tpl)}
                  className="min-h-[44px] flex-1 min-w-[132px] px-3 py-2 rounded-xl border border-[#caa15a]/45 bg-[#231b12] hover:bg-[#312518] text-xs font-bold text-[#f6ecd7] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Geliştir / Düzenle</span>
                </button>

                {!tpl.isDefault && (
                  <button
                    type="button"
                    data-testid={`unit-template-default-${tpl.id}`}
                    onClick={() => onSetDefault(tpl.id)}
                    aria-label={`${tpl.name} tasarımını varsayılan yap`}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-[#e0b86e]/45 bg-[#292014] hover:bg-[#382b1a] text-xs font-bold text-[#e8c67a] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Star className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Varsayılan Yap</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid={`unit-template-delete-${tpl.id}`}
                  disabled={!deleteCheck.allowed}
                  title={deleteCheck.allowed ? `${tpl.name} tasarımını sil` : deleteCheck.reason}
                  aria-label={
                    deleteCheck.allowed
                      ? `${tpl.name} tasarımını sil`
                      : `${tpl.name} silinemez: ${deleteCheck.reason}`
                  }
                  onClick={() => onRequestDelete(tpl)}
                  className="min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl border border-rose-500/35 bg-rose-950/35 hover:bg-rose-900/55 disabled:opacity-35 disabled:cursor-not-allowed text-xs font-bold text-rose-200 flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Sil</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
