import React, { useEffect, useMemo, useState } from 'react';
import { Anchor, Shield, Swords, X } from 'lucide-react';
import type {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  UnitTemplate,
  UnitTemplateCategory,
} from '../../../types/game';
import {
  ensureNationUnitTemplates,
  getRecruitableTemplatesForCategory,
} from '../../../engine/unitTemplates';
import { normalizeSlotsForCategory } from '../../../engine/unitTemplateSanitizer';
import { getNationResourceSnapshot } from '../../../engine/strategicEquipmentEconomy';
import { useGameStore } from '../../../store/useGameStore';
import { sound } from '../../../utils/soundEngine';
import { UnitTemplateListView } from './UnitTemplateListView';
import { UnitTemplateEditorView } from './UnitTemplateEditorView';
import { UnitDeleteConfirmModal } from './UnitDeleteConfirmModal';

export interface UnitDesignerModalProps {
  isOpen: boolean;
  initialCategory?: UnitTemplateCategory;
  playerNation: Nation | undefined;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  gameMode: GameModeId;
  onClose: () => void;
  onCreateTemplate: (params: {
    category: UnitTemplateCategory;
    name: string;
    slots: Record<string, string>;
    iconKey?: string;
    setAsDefault?: boolean;
  }) => { ok: boolean; errorMessage?: string };
  onUpgradeTemplate: (params: {
    templateId: string;
    name?: string;
    slots: Record<string, string>;
    iconKey?: string;
    setAsDefault?: boolean;
  }) => { ok: boolean; errorMessage?: string };
  onSetDefaultTemplate: (templateId: string) => { ok: boolean; errorMessage?: string };
  onDeleteTemplate: (templateId: string) => { ok: boolean; errorMessage?: string };
}

const CATEGORY_TABS: ReadonlyArray<{
  id: UnitTemplateCategory;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'infantry', label: 'Asker', Icon: Swords },
  { id: 'tank', label: 'Tank', Icon: Shield },
  { id: 'naval', label: 'Deniz', Icon: Anchor },
];

export const UnitDesignerModal: React.FC<UnitDesignerModalProps> = ({
  isOpen,
  initialCategory = 'infantry',
  playerNation,
  territories,
  relations,
  wars,
  gameMode,
  onClose,
  onCreateTemplate,
  onUpgradeTemplate,
  onSetDefaultTemplate,
  onDeleteTemplate,
}) => {
  const [activeCategory, setActiveCategory] =
    useState<UnitTemplateCategory>(initialCategory);
  const [editorState, setEditorState] = useState<
    { mode: 'create' } | { mode: 'edit'; template: UnitTemplate } | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitTemplate | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveCategory(initialCategory);
      setEditorState(null);
      setDeleteTarget(null);
    }
  }, [isOpen, initialCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleteTarget) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, deleteTarget, onClose]);

  const allTemplates = useMemo(
    () => (playerNation ? ensureNationUnitTemplates(playerNation, gameMode) : []),
    [playerNation, gameMode]
  );

  const categoryTemplates = useMemo(
    () =>
      playerNation
        ? getRecruitableTemplatesForCategory(playerNation, activeCategory, gameMode)
        : [],
    [playerNation, activeCategory, gameMode]
  );

  const availableResources = useMemo(
    () =>
      playerNation
        ? getNationResourceSnapshot({
            nation: playerNation,
            territories,
            relations,
            wars,
            gameMode,
          })
        : { gold: 0, manpower: 0, weapons: 0, oil: 0, tankParts: 0, navalParts: 0 },
    [playerNation, territories, relations, wars, gameMode]
  );

  const defaultSlotsForCategory = useMemo(
    () =>
      normalizeSlotsForCategory(activeCategory, undefined, playerNation, gameMode),
    [activeCategory, playerNation, gameMode]
  );

  if (!isOpen || !playerNation) return null;

  return (
    <div
      data-testid="unit-designer-backdrop"
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/75 sm:p-4 pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unit-designer-modal-title"
        data-testid="unit-designer-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1040px] h-[100dvh] sm:h-[94dvh] max-h-[100dvh] flex flex-col sm:rounded-2xl border-t sm:border border-[#caa15a]/45 bg-[#120e0a] text-[#f3ead7] shadow-[0_28px_80px_rgba(0,0,0,0.88)] overflow-hidden"
      >
        {/* Compact Safe-Area Header */}
        <header className="shrink-0 px-3.5 sm:px-5 py-1.5 sm:py-2 border-b border-[#caa15a]/25 bg-[#19130d] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              id="unit-designer-modal-title"
              className="font-display text-sm sm:text-base font-extrabold text-[#faf2e0] truncate"
            >
              Birim Tasarımcısı
            </h2>
            <div className="text-[10.5px] sm:text-[11px] font-mono-num tabular-nums text-[#b8a990] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Altın {availableResources.gold.toLocaleString('tr-TR')}</span>
              <span aria-hidden="true">·</span>
              <span>Silah {availableResources.weapons.toLocaleString('tr-TR')}</span>
              <span aria-hidden="true">·</span>
              <span>Petrol {availableResources.oil.toLocaleString('tr-TR')}</span>
              <span aria-hidden="true">·</span>
              <span>Tank Prç. {availableResources.tankParts.toLocaleString('tr-TR')}</span>
              <span aria-hidden="true">·</span>
              <span>Deniz Prç. {availableResources.navalParts.toLocaleString('tr-TR')}</span>
            </div>
          </div>

          <button
            type="button"
            data-testid="unit-designer-close-btn"
            aria-label="Birim Tasarımcısını kapat"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[#caa15a]/35 bg-[#231b12] hover:bg-[#312619] flex items-center justify-center text-[#e5d9c3] shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Category Segmented Tab Bar (shown in list mode; hidden in editor mode for compact mobile landscape space) */}
        {!editorState && (
          <div
            role="tablist"
            aria-label="Birim kategorileri"
            className="shrink-0 grid grid-cols-3 gap-1.5 px-3.5 sm:px-5 py-1.5 bg-[#15100c] border-b border-[#caa15a]/20"
          >
            {CATEGORY_TABS.map(({ id, label, Icon }) => {
              const count = allTemplates.filter((t) => t.category === id).length;
              const selected = activeCategory === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`unit-cat-tab-${id}`}
                  onClick={() => {
                    sound.playClick();
                    setActiveCategory(id);
                    setEditorState(null);
                  }}
                  className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    selected
                      ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] shadow'
                      : 'border border-[#caa15a]/25 bg-[#1b150f] text-[#dfd1b8] hover:bg-[#261e15]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                  <span
                    className={`font-mono-num tabular-nums text-[11px] ${
                      selected ? 'text-[#2b2010]' : 'text-[#a89b86]'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Content Body: Editor manages its own pinned footer + inner scroll; List scrolls directly */}
        {editorState ? (
          <UnitTemplateEditorView
            key={
              editorState.mode === 'edit'
                ? `edit_${editorState.template.id}_${editorState.template.version}`
                : `create_${activeCategory}`
            }
            mode={editorState.mode}
            category={activeCategory}
            initialTemplate={
              editorState.mode === 'edit' ? editorState.template : null
            }
            defaultSlots={defaultSlotsForCategory}
            playerNation={playerNation}
            gameMode={gameMode}
            availableResources={availableResources}
            onCancel={() => setEditorState(null)}
            onSubmit={(payload) => {
              const res =
                editorState.mode === 'edit'
                  ? onUpgradeTemplate({
                      templateId: editorState.template.id,
                      name: payload.name,
                      slots: payload.slots,
                      iconKey: payload.iconKey,
                      setAsDefault: payload.setAsDefault,
                    })
                  : onCreateTemplate({
                      category: activeCategory,
                      name: payload.name,
                      slots: payload.slots,
                      iconKey: payload.iconKey,
                      setAsDefault: payload.setAsDefault,
                    });
              if (res.ok) {
                setEditorState(null);
              }
              return res;
            }}
          />
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
            <UnitTemplateListView
              category={activeCategory}
              templates={categoryTemplates}
              allTemplates={allTemplates}
              playerNation={playerNation}
              gameMode={gameMode}
              availableResources={availableResources}
              onStartCreate={() => {
                sound.playClick();
                setEditorState({ mode: 'create' });
              }}
              onStartEdit={(tpl) => {
                sound.playClick();
                setEditorState({ mode: 'edit', template: tpl });
              }}
              onSetDefault={(tplId) => {
                onSetDefaultTemplate(tplId);
              }}
              onRequestDelete={(tpl) => {
                sound.playClick();
                setDeleteTarget(tpl);
              }}
            />
          </div>
        )}
      </div>

      <UnitDeleteConfirmModal
        template={deleteTarget}
        gameMode={gameMode}
        onCancel={() => {
          sound.playClick();
          setDeleteTarget(null);
        }}
        onConfirm={(tplId) => {
          const res = onDeleteTemplate(tplId);
          if (res.ok) {
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
};

export function UnitDesignerModalHost() {
  const isOpen = useGameStore((s) => s.showUnitDesignerModal);
  const initialCategory = useGameStore((s) => s.unitDesignerInitialCategory);
  const playerNationId = useGameStore((s) => s.playerNationId);
  const playerNation = useGameStore((s) => s.nations[playerNationId]);
  const territories = useGameStore((s) => s.territories);
  const relations = useGameStore((s) => s.relations);
  const wars = useGameStore((s) => s.wars);
  const gameMode = useGameStore((s) => s.gameMode);
  const closeUnitDesignerModal = useGameStore((s) => s.closeUnitDesignerModal);
  const createPlayerUnitTemplate = useGameStore((s) => s.createPlayerUnitTemplate);
  const upgradePlayerUnitTemplate = useGameStore((s) => s.upgradePlayerUnitTemplate);
  const setDefaultPlayerUnitTemplate = useGameStore((s) => s.setDefaultPlayerUnitTemplate);
  const deletePlayerUnitTemplate = useGameStore((s) => s.deletePlayerUnitTemplate);

  return (
    <UnitDesignerModal
      isOpen={isOpen}
      initialCategory={initialCategory}
      playerNation={playerNation}
      territories={territories}
      relations={relations}
      wars={wars}
      gameMode={gameMode}
      onClose={closeUnitDesignerModal}
      onCreateTemplate={createPlayerUnitTemplate}
      onUpgradeTemplate={upgradePlayerUnitTemplate}
      onSetDefaultTemplate={setDefaultPlayerUnitTemplate}
      onDeleteTemplate={deletePlayerUnitTemplate}
    />
  );
}
