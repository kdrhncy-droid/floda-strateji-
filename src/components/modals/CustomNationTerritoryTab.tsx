import React from 'react';
import {
  AlertTriangle,
  Crown,
  Link2,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { Territory } from '../../types/game';
import type {
  CustomNationContiguityReport,
  CustomNationDraft,
} from '../../engine/world/customNationBuilder';
import { cleanProvinceName, formatNumber } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface CustomNationTerritoryTabProps {
  draft: CustomNationDraft;
  selectedProvinces: Territory[];
  contiguity: CustomNationContiguityReport;
  disconnectedSet: Set<string>;
  onUpdateDraft: (partial: Partial<CustomNationDraft>) => void;
  onToggleProvince: (territoryId: string) => void;
  onSetCapital: (territoryId: string) => void;
  onClearProvinces: () => void;
}

export const CustomNationTerritoryTab: React.FC<CustomNationTerritoryTabProps> = ({
  draft,
  selectedProvinces,
  contiguity,
  disconnectedSet,
  onUpdateDraft,
  onToggleProvince,
  onSetCapital,
  onClearProvinces,
}) => {
  return (
    <>
      <div className="p-2 rounded-lg bg-[#241b12] border border-[#c89d54]/45 text-[11px] text-[#f3e4c3] leading-snug space-y-1.5">
        <div>
          Harita üzerinde eyaletlere tıklayarak ülke sınırlarını çiz. İlk seçtiğin veya taç simgesine bastığın eyalet başkent olur.
        </div>
        <label className="flex items-center justify-between gap-2 pt-1 border-t border-[#c89d54]/25 cursor-pointer select-none">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-[#e6c580]">
            <Link2 className="w-3 h-3 shrink-0" />
            <span>Sadece Komşu İl Seç</span>
          </span>
          <input
            type="checkbox"
            data-testid="custom-nation-contiguous-toggle"
            checked={Boolean(draft.contiguousOnly)}
            onChange={(e) => {
              sound.playClick();
              onUpdateDraft({ contiguousOnly: e.target.checked });
            }}
            className="accent-[#c89d54] w-3.5 h-3.5 cursor-pointer"
          />
        </label>
      </div>

      {!contiguity.isContiguous && selectedProvinces.length > 1 && (
        <div
          data-testid="custom-nation-contiguity-warning"
          className="p-2 rounded-lg bg-amber-950/65 border border-amber-400/55 text-[10.5px] text-amber-100 flex items-start gap-2 leading-snug"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
          <span>
            Kopuk toprak uyarısı: Seçili eyaletler{' '}
            <strong>{contiguity.componentCount} ayrı parça</strong> oluşturuyor.
            Başkente sınırı olmayan illerde ikmal ve savunma zorlaşır.
          </span>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-bold text-[#e6c580]">
          Seçilen Topraklar ({selectedProvinces.length})
        </span>
        {selectedProvinces.length > 0 && (
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClearProvinces();
            }}
            className="px-2 py-1 rounded bg-[#2a1918] hover:bg-[#3c211f] border border-rose-500/40 text-[10px] font-bold text-rose-200 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Temizle</span>
          </button>
        )}
      </div>

      {selectedProvinces.length === 0 ? (
        <div className="py-5 px-3 rounded-lg bg-[#1b1611] border border-dashed border-[#4a3c2c] text-center text-xs text-[#a89b86]">
          Henüz eyalet seçilmedi. Sol taraftaki haritadan dilediğin topraklara tıkla.
        </div>
      ) : (
        <div className="space-y-1">
          {selectedProvinces.map((terr) => {
            const isCap = draft.capitalTerritoryId === terr.id;
            const isDisconnected = disconnectedSet.has(terr.id);
            return (
              <div
                key={terr.id}
                className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 ${
                  isCap
                    ? 'bg-[#c89d54]/18 border-[#e6c580]'
                    : isDisconnected
                    ? 'bg-amber-950/30 border-amber-500/45'
                    : 'bg-[#1c1611] border-[#342a1f]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#faf2e0] truncate flex items-center gap-1">
                    {isCap && <Crown className="w-3 h-3 text-[#f3d182] shrink-0" />}
                    <span>{cleanProvinceName(terr.name)}</span>
                    {isDisconnected && (
                      <span className="text-[9px] font-bold text-amber-300 shrink-0">
                        · Kopuk
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[#a89b86] font-mono-num">
                    GSYH {formatNumber(terr.baseGdp)} · Nüfus {formatNumber(terr.population)}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      sound.playClick();
                      onSetCapital(terr.id);
                    }}
                    title="Başkent Yap"
                    className={`px-1.5 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                      isCap
                        ? 'bg-[#e6c580] text-[#15110d] border-[#f6e0a8]'
                        : 'bg-[#14100c] text-[#d6b36c] border-[#453728] hover:border-[#e6c580]'
                    }`}
                  >
                    {isCap ? 'Başkent' : 'Başkent Yap'}
                  </button>
                  <button
                    type="button"
                    aria-label={`${cleanProvinceName(terr.name)} çıkar`}
                    onClick={() => {
                      sound.playClick();
                      onToggleProvince(terr.id);
                    }}
                    className="w-6 h-6 rounded bg-[#2a1918] hover:bg-[#412220] border border-rose-500/35 text-rose-200 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
