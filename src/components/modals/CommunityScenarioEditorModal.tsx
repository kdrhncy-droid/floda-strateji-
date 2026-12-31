import React, { useMemo, useRef, useState } from 'react';
import {
  FileJson,
  Globe2,
  Play,
  Save,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { IDEOLOGIES } from '../../data/world2026Data';
import type { IdeologyId } from '../../types/game';
import { getOrBuildWorldBundleSync } from '../../workers/worldWorkerClient';
import {
  type CommunityDiplomacyOverride,
  type CommunityNationOverride,
  type CommunityScenarioDefinition,
  createDefaultCommunityScenario,
  parseCommunityScenarioJson,
  serializeCommunityScenario,
} from '../../engine/customScenarioEditorEngine';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { sound } from '../../utils/soundEngine';
import {
  CommunityEditorDiplomacyTab,
  CommunityEditorGeneralTab,
  CommunityEditorJsonTab,
} from './CommunityScenarioEditorTabs';

type EditorTabId = 'GENERAL' | 'NATIONS' | 'DIPLOMACY' | 'JSON';

export interface CommunityScenarioEditorModalProps {
  isOpen: boolean;
  initialScenario?: CommunityScenarioDefinition | null;
  onClose: () => void;
  onSaveOnly: (scenario: CommunityScenarioDefinition) => void;
  onSaveAndLaunch: (scenario: CommunityScenarioDefinition) => void;
}

const IDEOLOGY_LIST = Object.values(IDEOLOGIES);

const RELATION_LABELS: Record<CommunityDiplomacyOverride['relationType'], string> = {
  ALLIANCE: 'İttifak',
  WAR: 'Başlangıç Savaşı',
  NON_AGGRESSION: 'Saldırmazlık',
  RIVAL: 'Düşman / Rakip',
};

export const CommunityScenarioEditorModal: React.FC<CommunityScenarioEditorModalProps> = ({
  isOpen,
  initialScenario,
  onClose,
  onSaveOnly,
  onSaveAndLaunch,
}) => {
  const [draft, setDraft] = useState<CommunityScenarioDefinition>(
    () => initialScenario ?? createDefaultCommunityScenario('GREAT_WAR_1914')
  );
  const [activeTab, setActiveTab] = useState<EditorTabId>('GENERAL');
  const [selectedNationId, setSelectedNationId] = useState<string>(
    () => initialScenario?.featuredPlayerNationId || '792'
  );
  const [nationSearch, setNationSearch] = useState('');
  const [transferFromNationId, setTransferFromNationId] = useState<string>('');
  const [dipNationA, setDipNationA] = useState<string>('792');
  const [dipNationB, setDipNationB] = useState<string>('276');
  const [dipType, setDipType] = useState<CommunityDiplomacyOverride['relationType']>('ALLIANCE');
  const [jsonInput, setJsonInput] = useState('');
  const [statusFeedback, setStatusFeedback] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const dialogRef = useAccessibleDialog(isOpen, onClose);

  const baseBundle = useMemo(
    () => getOrBuildWorldBundleSync(draft.baseModeId),
    [draft.baseModeId]
  );

  const sortedNations = useMemo(() => {
    const provCounts: Record<string, number> = {};
    for (const t of Object.values(baseBundle.territories)) {
      provCounts[t.ownerId] = (provCounts[t.ownerId] || 0) + 1;
    }
    return Object.values(baseBundle.nations)
      .filter((n) => n && !n.isEliminated && (provCounts[n.id] || 0) > 0)
      .sort((a, b) => (provCounts[b.id] || 0) - (provCounts[a.id] || 0));
  }, [baseBundle]);

  const filteredNations = useMemo(() => {
    const q = nationSearch.trim().toLocaleLowerCase('tr-TR');
    if (!q) return sortedNations.slice(0, 48);
    return sortedNations
      .filter((n) => n.name.toLocaleLowerCase('tr-TR').includes(q) || n.id.includes(q))
      .slice(0, 48);
  }, [sortedNations, nationSearch]);

  const effectiveSelectedId = baseBundle.nations[selectedNationId]
    ? selectedNationId
    : sortedNations[0]?.id || '792';
  const baseNation = baseBundle.nations[effectiveSelectedId];

  const currentOverride = useMemo<CommunityNationOverride>(() => {
    return (
      draft.nationOverrides.find((ov) => ov.nationId === effectiveSelectedId) || {
        nationId: effectiveSelectedId,
      }
    );
  }, [draft.nationOverrides, effectiveSelectedId]);

  const serializedJson = useMemo(() => serializeCommunityScenario(draft), [draft]);

  if (!isOpen) return null;

  const upsertNationOverride = (patch: Partial<CommunityNationOverride>) => {
    setDraft((prev) => {
      const idx = prev.nationOverrides.findIndex((o) => o.nationId === effectiveSelectedId);
      const nextOv: CommunityNationOverride = {
        ...(idx >= 0 ? prev.nationOverrides[idx] : { nationId: effectiveSelectedId }),
        ...patch,
      };
      const nextList =
        idx >= 0
          ? prev.nationOverrides.map((o, i) => (i === idx ? nextOv : o))
          : [...prev.nationOverrides, nextOv];
      return { ...prev, nationOverrides: nextList };
    });
  };

  const handleTransferProvinces = (count: number) => {
    if (!transferFromNationId || transferFromNationId === effectiveSelectedId) return;
    const alreadyTransferred = new Set(draft.territoryTransfers.map((t) => t.territoryId));
    const candidates = Object.values(baseBundle.territories).filter(
      (t) =>
        t.ownerId === transferFromNationId &&
        !t.isCapital &&
        !alreadyTransferred.has(t.id)
    );
    const chosen = candidates.slice(0, count);
    if (chosen.length === 0) {
      setStatusFeedback({ kind: 'error', text: 'Seçili ülkede devredilecek uygun eyalet kalmadı.' });
      return;
    }
    setDraft((prev) => ({
      ...prev,
      territoryTransfers: [
        ...prev.territoryTransfers,
        ...chosen.map((t) => ({ territoryId: t.id, newOwnerId: effectiveSelectedId })),
      ],
    }));
    setStatusFeedback({
      kind: 'ok',
      text: `${chosen.length} eyalet ${baseNation?.name || effectiveSelectedId} sınırlarına eklendi.`,
    });
  };

  const handleAddDiplomacy = () => {
    if (!dipNationA || !dipNationB || dipNationA === dipNationB) {
      setStatusFeedback({ kind: 'error', text: 'İki farklı ülke seçin.' });
      return;
    }
    setDraft((prev) => ({
      ...prev,
      diplomacyOverrides: [
        ...prev.diplomacyOverrides.filter(
          (d) =>
            !(
              (d.nationA === dipNationA && d.nationB === dipNationB) ||
              (d.nationA === dipNationB && d.nationB === dipNationA)
            )
        ),
        { nationA: dipNationA, nationB: dipNationB, relationType: dipType },
      ],
    }));
    setStatusFeedback({ kind: 'ok', text: `${RELATION_LABELS[dipType]} kuralı eklendi.` });
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(serializedJson);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setStatusFeedback({ kind: 'error', text: 'Panoya kopyalanamadı, metni manuel kopyalayın.' });
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([serializedJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${draft.name.toLowerCase().replace(/[^a-z0-9ğüşöçı]+/gi, '_') || 'floda_senaryo'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusFeedback({ kind: 'ok', text: 'Senaryo JSON dosyası indirildi.' });
  };

  const handleImportJsonText = (raw: string) => {
    const res = parseCommunityScenarioJson(raw);
    if (!res.ok || !res.scenario) {
      setStatusFeedback({ kind: 'error', text: res.error || 'Geçersiz JSON.' });
      return;
    }
    setDraft(res.scenario);
    setSelectedNationId(res.scenario.featuredPlayerNationId || '792');
    setStatusFeedback({ kind: 'ok', text: `"${res.scenario.name}" başarıyla içeri aktarıldı.` });
  };

  const validateBeforeCommit = (): boolean => {
    if (draft.name.trim().length < 2) {
      setStatusFeedback({ kind: 'error', text: 'Senaryo adı en az 2 karakter olmalıdır.' });
      setActiveTab('GENERAL');
      return false;
    }
    return true;
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-2 sm:p-4"
      role="presentation"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="community-editor-title"
        data-testid="community-scenario-editor-modal"
        className="w-full max-w-4xl max-h-[94dvh] rounded-xl border border-[#c89d54]/50 bg-[#14110e] text-[#f5ecd9] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-[#3a3024] bg-[#1a1510] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Globe2 className="w-4 h-4 text-[#e0bc78] shrink-0" />
            <h2
              id="community-editor-title"
              className="font-display text-sm sm:text-base font-bold tracking-wide text-[#faf2e0] whitespace-nowrap"
            >
              Senaryo Editörü
            </h2>
            <span className="hidden sm:inline text-[11px] text-[#b8a990] whitespace-nowrap">
              · {draft.startYear} · {draft.nationOverrides.length} ülke · {draft.diplomacyOverrides.length} pakt/savaş
            </span>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0d0a08] border border-[#3a3024] shrink-0">
            {(
              [
                { id: 'GENERAL', label: 'Genel', icon: Globe2 },
                { id: 'NATIONS', label: 'Ülkeler', icon: Users },
                { id: 'DIPLOMACY', label: 'Diplomasi', icon: Swords },
                { id: 'JSON', label: 'JSON', icon: FileJson },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`community-editor-tab-${tab.id.toLowerCase()}`}
                  onClick={() => {
                    sound.playClick();
                    setActiveTab(tab.id);
                  }}
                  className={`min-h-[30px] px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#c89d54] text-[#14100c]'
                      : 'text-[#c9bba3] hover:text-[#f5ecd9]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="community-editor-close-btn"
            aria-label="Editörü kapat"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[32px] min-w-[32px] rounded-lg border border-[#3a3024] bg-[#211b14] hover:bg-[#2d241a] flex items-center justify-center text-[#d4c7b0] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Banner */}
        {statusFeedback && (
          <div
            data-testid="community-editor-status"
            className={`px-3 sm:px-4 py-1.5 text-xs font-semibold flex items-center justify-between border-b shrink-0 ${
              statusFeedback.kind === 'error'
                ? 'bg-red-950/70 border-red-700/50 text-red-200'
                : 'bg-emerald-950/65 border-emerald-700/50 text-emerald-200'
            }`}
          >
            <span>{statusFeedback.text}</span>
            <button
              type="button"
              onClick={() => setStatusFeedback(null)}
              className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
            >
              Tamam
            </button>
          </div>
        )}

        {/* Main Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3">
          {activeTab === 'GENERAL' && (
            <CommunityEditorGeneralTab draft={draft} onUpdateDraft={setDraft} />
          )}

          {activeTab === 'NATIONS' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Left Nation Selector */}
              <div className="space-y-2 border border-[#32291f] rounded-lg p-2 bg-[#0f0c09]">
                <input
                  type="text"
                  value={nationSearch}
                  onChange={(e) => setNationSearch(e.target.value)}
                  placeholder="Ülke ara..."
                  className="w-full min-h-[30px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
                />
                <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                  {filteredNations.map((n) => {
                    const isSel = n.id === effectiveSelectedId;
                    const hasOv = draft.nationOverrides.some((o) => o.nationId === n.id);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => setSelectedNationId(n.id)}
                        className={`w-full px-2 py-1.5 rounded text-left text-xs flex items-center justify-between gap-1 cursor-pointer ${
                          isSel
                            ? 'bg-[#c89d54] text-[#14100c] font-bold'
                            : 'bg-[#17130f] text-[#dfd4bf] hover:bg-[#221c15]'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/30"
                            style={{ backgroundColor: n.color }}
                          />
                          <span className="truncate">{n.name}</span>
                        </span>
                        {hasOv && (
                          <span className="text-[10px] font-mono-num shrink-0 opacity-85">
                            Düzenlendi
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Nation Editor Form */}
              {baseNation && (
                <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 border border-[#32291f] rounded-lg p-2.5 bg-[#0f0c09]">
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold text-[#e0bc78]">Ülke Adı</span>
                    <input
                      type="text"
                      data-testid="community-editor-nation-name-input"
                      value={currentOverride.customName ?? baseNation.name}
                      onChange={(e) => upsertNationOverride({ customName: e.target.value })}
                      className="w-full min-h-[32px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold text-[#e0bc78]">Lider / Hükümdar Adı</span>
                    <input
                      type="text"
                      data-testid="community-editor-ruler-name-input"
                      value={currentOverride.rulerName ?? baseNation.ruler?.name ?? ''}
                      onChange={(e) => upsertNationOverride({ rulerName: e.target.value })}
                      placeholder="Örn: Fatih, Atatürk, Napolyon..."
                      className="w-full min-h-[32px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold text-[#e0bc78]">İdeoloji</span>
                    <select
                      value={currentOverride.ideology ?? baseNation.ideology}
                      onChange={(e) =>
                        upsertNationOverride({ ideology: e.target.value as IdeologyId })
                      }
                      className="w-full min-h-[32px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
                    >
                      {IDEOLOGY_LIST.map((ideo) => (
                        <option key={ideo.id} value={ideo.id}>
                          {ideo.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 block">
                      <span className="text-[11px] font-bold text-[#e0bc78]">Hazine</span>
                      <input
                        type="number"
                        min={100}
                        max={500000}
                        data-testid="community-editor-treasury-input"
                        value={currentOverride.treasury ?? Math.round(baseNation.treasury)}
                        onChange={(e) =>
                          upsertNationOverride({ treasury: Number(e.target.value) || 500 })
                        }
                        className="w-full min-h-[32px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] font-mono-num text-xs text-[#f5ecd9]"
                      />
                    </label>

                    <label className="space-y-1 block">
                      <span className="text-[11px] font-bold text-[#e0bc78]">Ordu Gücü</span>
                      <select
                        value={String(currentOverride.armyMultiplier ?? 1)}
                        onChange={(e) =>
                          upsertNationOverride({ armyMultiplier: Number(e.target.value) })
                        }
                        className="w-full min-h-[32px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
                      >
                        <option value="0.5">0.5x (Zayıf)</option>
                        <option value="1">1.0x (Normal)</option>
                        <option value="1.5">1.5x (Güçlü)</option>
                        <option value="2">2.0x (Süper Güç)</option>
                        <option value="3">3.0x (İmparatorluk)</option>
                      </select>
                    </label>
                  </div>

                  {/* Quick Province Transfer */}
                  <div className="sm:col-span-2 pt-2 border-t border-[#2b231a] flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-[#e0bc78]">Toprak Devri:</span>
                    <select
                      value={transferFromNationId}
                      onChange={(e) => setTransferFromNationId(e.target.value)}
                      className="flex-1 min-w-[140px] min-h-[30px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
                    >
                      <option value="">Eyalet alınacak ülkeyi seç...</option>
                      {sortedNations
                        .filter((n) => n.id !== effectiveSelectedId)
                        .slice(0, 60)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleTransferProvinces(3)}
                      className="min-h-[30px] px-2.5 py-1 rounded bg-[#2c2318] hover:bg-[#3a2e20] border border-[#c89d54]/45 text-[11px] font-bold text-[#f0cf88] cursor-pointer whitespace-nowrap"
                    >
                      +3 Eyalet Ekle
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({ ...p, featuredPlayerNationId: effectiveSelectedId }))
                      }
                      className={`min-h-[30px] px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                        draft.featuredPlayerNationId === effectiveSelectedId
                          ? 'bg-[#c89d54] text-[#14100c] border-[#f0cf88]'
                          : 'bg-[#18130e] text-[#cfc3ae] border-[#3e3326]'
                      }`}
                    >
                      {draft.featuredPlayerNationId === effectiveSelectedId
                        ? 'Varsayılan Ülke'
                        : 'Varsayılan Yap'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'DIPLOMACY' && (
            <CommunityEditorDiplomacyTab
              draft={draft}
              baseBundle={baseBundle}
              sortedNations={sortedNations}
              dipNationA={dipNationA}
              dipNationB={dipNationB}
              dipType={dipType}
              onChangeNationA={setDipNationA}
              onChangeNationB={setDipNationB}
              onChangeDipType={setDipType}
              onAddDiplomacy={handleAddDiplomacy}
              onRemoveDiplomacy={(idx) =>
                setDraft((p) => ({
                  ...p,
                  diplomacyOverrides: p.diplomacyOverrides.filter((_, i) => i !== idx),
                }))
              }
            />
          )}

          {activeTab === 'JSON' && (
            <CommunityEditorJsonTab
              serializedJson={serializedJson}
              copiedJson={copiedJson}
              jsonInput={jsonInput}
              fileInputRef={fileInputRef}
              onCopyJson={() => void handleCopyJson()}
              onDownloadJson={handleDownloadJson}
              onChangeJsonInput={setJsonInput}
              onImportJsonText={handleImportJsonText}
            />
          )}
        </div>

        {/* Bottom Action Footer */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-t border-[#3a3024] bg-[#1a1510] shrink-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#221c15] border border-[#3f3427] text-xs font-semibold text-[#cfc3ae] cursor-pointer"
          >
            Vazgeç
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="community-editor-save-btn"
              onClick={() => {
                if (!validateBeforeCommit()) return;
                sound.playClick();
                onSaveOnly(draft);
              }}
              className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#282118] hover:bg-[#332a1e] border border-[#c89d54]/50 text-xs font-bold text-[#f0cf88] flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Kaydet</span>
            </button>
            <button
              type="button"
              data-testid="community-editor-play-btn"
              onClick={() => {
                if (!validateBeforeCommit()) return;
                sound.playClick();
                onSaveAndLaunch(draft);
              }}
              className="min-h-[34px] px-4 py-1.5 rounded-lg bg-[#c89d54] hover:bg-[#d8af65] text-[#14100c] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Kaydet & Haritada Başlat</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
