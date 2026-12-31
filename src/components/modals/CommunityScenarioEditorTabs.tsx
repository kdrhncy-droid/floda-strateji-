import React from 'react';
import { Check, Copy, Download, Plus, Trash2, Upload } from 'lucide-react';
import { GAME_MODES } from '../../data/world2026Data';
import { getScenarioStartYear } from '../../data/scenarioRegistry';
import type { GameModeId } from '../../types/game';
import type {
  CommunityDiplomacyOverride,
  CommunityScenarioDefinition,
} from '../../engine/customScenarioEditorEngine';
import type { InitialWorldBundle } from '../../engine/core/worldTypes';

export const CommunityEditorGeneralTab: React.FC<{
  draft: CommunityScenarioDefinition;
  onUpdateDraft: (updater: (prev: CommunityScenarioDefinition) => CommunityScenarioDefinition) => void;
}> = ({ draft, onUpdateDraft }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <label className="space-y-1 block">
      <span className="text-[11px] font-bold text-[#e0bc78]">Senaryo Adı</span>
      <input
        type="text"
        data-testid="community-editor-name-input"
        value={draft.name}
        onChange={(e) => onUpdateDraft((p) => ({ ...p, name: e.target.value }))}
        placeholder="Örn: Alternatif 1914 Osmanlı Zaferi"
        className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#0d0a08] border border-[#4a3c2c] text-xs text-[#f5ecd9]"
      />
    </label>

    <label className="space-y-1 block">
      <span className="text-[11px] font-bold text-[#e0bc78]">Temel Dönem Haritası</span>
      <select
        data-testid="community-editor-base-mode-select"
        value={draft.baseModeId}
        onChange={(e) => {
          const nextBase = e.target.value as GameModeId;
          onUpdateDraft((p) => ({
            ...p,
            baseModeId: nextBase,
            startYear: getScenarioStartYear(nextBase),
          }));
        }}
        className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#0d0a08] border border-[#4a3c2c] text-xs text-[#f5ecd9]"
      >
        {GAME_MODES.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </label>

    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-[#e0bc78]">Başlangıç Yılı</span>
        <input
          type="number"
          min={1000}
          max={2200}
          data-testid="community-editor-year-input"
          value={draft.startYear}
          onChange={(e) =>
            onUpdateDraft((p) => ({ ...p, startYear: Number(e.target.value) || p.startYear }))
          }
          className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#0d0a08] border border-[#4a3c2c] font-mono-num text-xs text-[#f5ecd9]"
        />
      </label>

      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-[#e0bc78]">Yapımcı</span>
        <input
          type="text"
          value={draft.author}
          onChange={(e) => onUpdateDraft((p) => ({ ...p, author: e.target.value }))}
          className="w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#0d0a08] border border-[#4a3c2c] text-xs text-[#f5ecd9]"
        />
      </label>
    </div>

    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-[#e0bc78]">
          Hazine Çarpanı ({draft.goldMultiplier.toFixed(2)}x)
        </span>
        <input
          type="range"
          min={0.5}
          max={2.5}
          step={0.1}
          value={draft.goldMultiplier}
          onChange={(e) =>
            onUpdateDraft((p) => ({ ...p, goldMultiplier: Number(e.target.value) }))
          }
          className="w-full accent-[#c89d54]"
        />
      </label>

      <label className="space-y-1 block">
        <span className="text-[11px] font-bold text-[#e0bc78]">
          Başlangıç Gerilimi (%{draft.startingTension})
        </span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={draft.startingTension}
          onChange={(e) =>
            onUpdateDraft((p) => ({ ...p, startingTension: Number(e.target.value) }))
          }
          className="w-full accent-[#c89d54]"
        />
      </label>
    </div>

    <label className="space-y-1 block sm:col-span-2">
      <span className="text-[11px] font-bold text-[#e0bc78]">Senaryo Açıklaması</span>
      <textarea
        rows={2}
        value={draft.description}
        onChange={(e) => onUpdateDraft((p) => ({ ...p, description: e.target.value }))}
        className="w-full px-2.5 py-1.5 rounded-lg bg-[#0d0a08] border border-[#4a3c2c] text-xs text-[#f5ecd9]"
      />
    </label>
  </div>
);

const RELATION_LABELS: Record<CommunityDiplomacyOverride['relationType'], string> = {
  ALLIANCE: 'İttifak',
  WAR: 'Başlangıç Savaşı',
  NON_AGGRESSION: 'Saldırmazlık',
  RIVAL: 'Düşman / Rakip',
};

interface DiplomacyTabProps {
  draft: CommunityScenarioDefinition;
  baseBundle: InitialWorldBundle;
  sortedNations: Array<{ id: string; name: string }>;
  dipNationA: string;
  dipNationB: string;
  dipType: CommunityDiplomacyOverride['relationType'];
  onChangeNationA: (id: string) => void;
  onChangeNationB: (id: string) => void;
  onChangeDipType: (t: CommunityDiplomacyOverride['relationType']) => void;
  onAddDiplomacy: () => void;
  onRemoveDiplomacy: (index: number) => void;
}

export const CommunityEditorDiplomacyTab: React.FC<DiplomacyTabProps> = ({
  draft,
  baseBundle,
  sortedNations,
  dipNationA,
  dipNationB,
  dipType,
  onChangeNationA,
  onChangeNationB,
  onChangeDipType,
  onAddDiplomacy,
  onRemoveDiplomacy,
}) => (
  <div className="space-y-3">
    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-2.5 rounded-lg bg-[#0f0c09] border border-[#32291f]">
      <select
        value={dipNationA}
        onChange={(e) => onChangeNationA(e.target.value)}
        className="min-h-[34px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
      >
        {sortedNations.slice(0, 60).map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
          </option>
        ))}
      </select>
      <select
        value={dipNationB}
        onChange={(e) => onChangeNationB(e.target.value)}
        className="min-h-[34px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
      >
        {sortedNations.slice(0, 60).map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
          </option>
        ))}
      </select>
      <select
        value={dipType}
        onChange={(e) =>
          onChangeDipType(e.target.value as CommunityDiplomacyOverride['relationType'])
        }
        className="min-h-[34px] px-2 py-1 rounded bg-[#18130e] border border-[#3e3326] text-xs text-[#f5ecd9]"
      >
        <option value="ALLIANCE">İttifak</option>
        <option value="WAR">Başlangıç Savaşı</option>
        <option value="NON_AGGRESSION">Saldırmazlık</option>
        <option value="RIVAL">Düşman / Rakip</option>
      </select>
      <button
        type="button"
        data-testid="community-editor-add-diplomacy-btn"
        onClick={onAddDiplomacy}
        className="min-h-[34px] px-3 py-1 rounded bg-[#c89d54] hover:bg-[#d8af65] text-[#14100c] text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Ekle</span>
      </button>
    </div>

    {draft.diplomacyOverrides.length === 0 ? (
      <p className="text-xs text-[#9e927d] text-center py-4">
        Henüz özel ittifak veya başlangıç savaşı eklenmedi. Yukarıdan iki ülke seçip ekleyebilirsiniz.
      </p>
    ) : (
      <div className="space-y-1.5">
        {draft.diplomacyOverrides.map((d, idx) => (
          <div
            key={`${d.nationA}_${d.nationB}_${idx}`}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#19140f] border border-[#352b20] text-xs"
          >
            <span>
              <strong>{baseBundle.nations[d.nationA]?.name || d.nationA}</strong>
              <span className="mx-2 text-[#c89d54]">↔</span>
              <strong>{baseBundle.nations[d.nationB]?.name || d.nationB}</strong>
              <span className="ml-2 text-[#b8a990]">· {RELATION_LABELS[d.relationType]}</span>
            </span>
            <button
              type="button"
              aria-label="Kuralı sil"
              onClick={() => onRemoveDiplomacy(idx)}
              className="p-1 rounded text-red-400 hover:bg-red-950/60 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    )}
  </div>
);

interface JsonTabProps {
  serializedJson: string;
  copiedJson: boolean;
  jsonInput: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onCopyJson: () => void;
  onDownloadJson: () => void;
  onChangeJsonInput: (txt: string) => void;
  onImportJsonText: (txt: string) => void;
}

export const CommunityEditorJsonTab: React.FC<JsonTabProps> = ({
  serializedJson,
  copiedJson,
  jsonInput,
  fileInputRef,
  onCopyJson,
  onDownloadJson,
  onChangeJsonInput,
  onImportJsonText,
}) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#e0bc78]">Dışa Aktar (JSON)</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="community-editor-copy-json-btn"
            onClick={onCopyJson}
            className="min-h-[28px] px-2 py-1 rounded bg-[#231d16] border border-[#4a3c2c] text-[11px] font-bold text-[#e6c580] flex items-center gap-1 cursor-pointer"
          >
            {copiedJson ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedJson ? 'Kopyalandı' : 'Kopyala'}</span>
          </button>
          <button
            type="button"
            data-testid="community-editor-download-json-btn"
            onClick={onDownloadJson}
            className="min-h-[28px] px-2 py-1 rounded bg-[#231d16] border border-[#4a3c2c] text-[11px] font-bold text-[#e6c580] flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>İndir</span>
          </button>
        </div>
      </div>
      <pre
        data-testid="community-editor-json-preview"
        className="h-44 overflow-auto p-2 rounded-lg bg-[#0b0907] border border-[#32291f] font-mono text-[10.5px] text-[#d6cbb7]"
      >
        {serializedJson}
      </pre>
    </div>

    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#e0bc78]">İçe Aktar (JSON)</span>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="min-h-[28px] px-2 py-1 rounded bg-[#231d16] border border-[#4a3c2c] text-[11px] font-bold text-[#e6c580] flex items-center gap-1 cursor-pointer"
        >
          <Upload className="w-3 h-3" />
          <span>Dosya Seç</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            void file.text().then((txt) => {
              onChangeJsonInput(txt);
              onImportJsonText(txt);
            });
          }}
        />
      </div>
      <textarea
        rows={6}
        data-testid="community-editor-json-import-input"
        value={jsonInput}
        onChange={(e) => onChangeJsonInput(e.target.value)}
        placeholder="Topluluk senaryosu JSON metnini buraya yapıştırın..."
        className="w-full h-36 p-2 rounded-lg bg-[#0b0907] border border-[#32291f] font-mono text-[10.5px] text-[#f5ecd9]"
      />
      <button
        type="button"
        data-testid="community-editor-import-json-btn"
        onClick={() => onImportJsonText(jsonInput)}
        className="w-full min-h-[32px] px-3 py-1 rounded-lg bg-[#2c2318] hover:bg-[#3a2e20] border border-[#c89d54]/50 text-xs font-bold text-[#f0cf88] cursor-pointer"
      >
        JSON Metnini Doğrula & Yükle
      </button>
    </div>
  </div>
);
