import React, { useEffect, useMemo, useState } from 'react';
import { HeartHandshake, Minus, Plus, Shield, Swords, X } from 'lucide-react';
import { ActiveBattle, GameModeId, Nation, Territory } from '../../../types/game';
import {
  ALL_LAND_UNIT_TYPES,
  getLandUnitStats,
} from '../../../data/landUnitCatalog';
import {
  computeMilitaryAidRelationGain,
  getSelectableMilitaryAidArmies,
} from '../../../engine/actions/militaryAidActions';
import { fitUnitsToTargetTroops } from '../../../engine/core/separateArmiesHelpers';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { cleanNationName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';

interface MilitaryAidModalProps {
  isOpen: boolean;
  playerNationId: string;
  targetNation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  battles?: ActiveBattle[];
  gameMode?: GameModeId;
  currentRelationScore: number;
  onSendMilitaryAid: (params: {
    targetNationId: string;
    sourceTerritoryId: string;
    armyStackId?: string | null;
    troopsToSend: number;
  }) => void;
  onClose: () => void;
}

export const MilitaryAidModal: React.FC<MilitaryAidModalProps> = ({
  isOpen,
  playerNationId,
  targetNation,
  nations,
  territories,
  battles = [],
  gameMode = 'EMPIRES_1440',
  currentRelationScore,
  onSendMilitaryAid,
  onClose,
}) => {
  const selectableArmies = useMemo(
    () =>
      isOpen
        ? getSelectableMilitaryAidArmies({
            donorNationId: playerNationId,
            nations,
            territories,
            battles,
          })
        : [],
    [isOpen, playerNationId, nations, territories, battles]
  );

  const [selectedKey, setSelectedKey] = useState<string>('');
  const [troopsToSend, setTroopsToSend] = useState<number>(0);

  const selectedArmy = useMemo(
    () =>
      selectableArmies.find((a) => a.key === selectedKey) ||
      selectableArmies[0] ||
      null,
    [selectableArmies, selectedKey]
  );

  useEffect(() => {
    if (!selectedArmy) {
      setSelectedKey('');
      setTroopsToSend(0);
      return;
    }
    if (selectedArmy.key !== selectedKey) {
      setSelectedKey(selectedArmy.key);
      setTroopsToSend(selectedArmy.troops);
    } else if (troopsToSend <= 0 || troopsToSend > selectedArmy.troops) {
      setTroopsToSend(selectedArmy.troops);
    }
  }, [selectedArmy, selectedKey, troopsToSend]);

  if (!isOpen) return null;

  const minTroops = selectedArmy ? Math.min(1000, selectedArmy.troops) : 0;
  const clampedTroops = selectedArmy
    ? Math.max(minTroops, Math.min(selectedArmy.troops, Math.round(troopsToSend)))
    : 0;
  const relationGain = computeMilitaryAidRelationGain(clampedTroops);
  const projectedScore = Math.max(
    -100,
    Math.min(100, currentRelationScore + relationGain)
  );

  const previewUnits = selectedArmy
    ? fitUnitsToTargetTroops(selectedArmy.units, clampedTroops)
    : null;
  const previewBreakdown =
    previewUnits && selectedArmy
      ? ALL_LAND_UNIT_TYPES.filter((ut) => (previewUnits[ut] || 0) > 0).map(
          (ut) => ({
            id: ut,
            name: getLandUnitStats(ut, selectedArmy.modernizedTier, gameMode)
              .shortName,
            count: previewUnits[ut] || 0,
          })
        )
      : [];

  return (
    <div
      data-testid="military-aid-modal"
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88vh] overflow-hidden rounded-2xl border border-[#caa15a]/55 bg-[#15110d] text-[#f3ead7] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#caa15a]/30 bg-gradient-to-r from-[#221a12] via-[#1b140e] to-[#15110d] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <NationFlagCanvasBadge
              nationId={targetNation.id}
              flagCode={targetNation.flagCode}
              color={targetNation.color}
              width={28}
              height={19}
            />
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-[#caa15a] font-bold">
                Seferî Askerî Destek Sevkiyatı · Bekleme Süresi Yok
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#f8f0df] truncate">
                {cleanNationName(targetNation.name)} Ordusuna Asker Gönder
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="w-8 h-8 rounded-lg bg-[#241c14] hover:bg-[#31261b] border border-[#caa15a]/35 flex items-center justify-center text-[#d8c7a8] cursor-pointer shrink-0"
            aria-label="Kapat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3.5">
          {selectableArmies.length === 0 ? (
            <div className="rounded-xl border border-[#caa15a]/25 bg-[#1d1711] p-5 text-center text-xs text-[#cbb894]">
              Şu anda muharebe veya kuşatma dışında sevk edilebilecek hazır bir ordunuz bulunmuyor.
            </div>
          ) : (
            <>
              {/* Step 1: Select concrete player army stack */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-[#e7d4ae]">
                    1. Gönderilecek Orduyu Seçin ({selectableArmies.length} Ayrı Ordu)
                  </span>
                  <span className="text-[11px] text-[#b8a582]">
                    Her 1.000 Asker = +1 İlişki
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-0.5">
                  {selectableArmies.map((army) => {
                    const active = selectedArmy?.key === army.key;
                    return (
                      <button
                        key={army.key}
                        type="button"
                        data-testid={`military-aid-army-option-${army.armyStackId}`}
                        onClick={() => {
                          sound.playClick();
                          setSelectedKey(army.key);
                          setTroopsToSend(army.troops);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#2b2114] border-[#e0b86e] shadow-md'
                            : 'bg-[#1b1510] hover:bg-[#241c14] border-[#caa15a]/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#f8f0df] truncate">
                            {army.armyName}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-[#14100c] border border-[#caa15a]/40 text-[11px] font-mono font-extrabold text-[#e0b86e] shrink-0">
                            {formatTroopsShort(army.troops)}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[#c7b38e]">
                          <span>
                            {army.troops.toLocaleString('tr-TR')} Asker
                          </span>
                          <span className="text-emerald-300 font-semibold">
                            Teknoloji ×{army.techMultiplier.toFixed(2)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Troop count slider & presets */}
              {selectedArmy && (
                <div className="rounded-xl border border-[#caa15a]/30 bg-[#1b1510] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#e7d4ae]">
                      2. Gönderilecek Asker Sayısı
                    </span>
                    <span
                      data-testid="military-aid-selected-troops"
                      className="text-sm font-mono font-extrabold text-[#f8f0df]"
                    >
                      {clampedTroops.toLocaleString('tr-TR')} /{' '}
                      {selectedArmy.troops.toLocaleString('tr-TR')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="military-aid-step-minus"
                      onClick={() => {
                        sound.playClick();
                        setTroopsToSend((prev) =>
                          Math.max(minTroops, (prev || selectedArmy.troops) - 1000)
                        );
                      }}
                      className="w-8 h-8 rounded-lg bg-[#261e16] hover:bg-[#33281d] border border-[#caa15a]/35 flex items-center justify-center text-[#e0b86e] cursor-pointer shrink-0"
                      aria-label="1000 azalt"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>

                    <input
                      type="range"
                      data-testid="military-aid-troops-slider"
                      min={minTroops}
                      max={selectedArmy.troops}
                      step={selectedArmy.troops >= 2000 ? 500 : 50}
                      value={clampedTroops}
                      onChange={(e) => setTroopsToSend(Number(e.target.value))}
                      className="flex-1 accent-[#e0b86e] cursor-pointer"
                    />

                    <button
                      type="button"
                      data-testid="military-aid-step-plus"
                      onClick={() => {
                        sound.playClick();
                        setTroopsToSend((prev) =>
                          Math.min(
                            selectedArmy.troops,
                            (prev || minTroops) + 1000
                          )
                        );
                      }}
                      className="w-8 h-8 rounded-lg bg-[#261e16] hover:bg-[#33281d] border border-[#caa15a]/35 flex items-center justify-center text-[#e0b86e] cursor-pointer shrink-0"
                      aria-label="1000 artır"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { label: '%25', ratio: 0.25 },
                      { label: '%50', ratio: 0.5 },
                      { label: '%75', ratio: 0.75 },
                      { label: 'Tamamı', ratio: 1 },
                    ].map((preset) => {
                      const targetVal = Math.max(
                        minTroops,
                        Math.round(selectedArmy.troops * preset.ratio)
                      );
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            sound.playClick();
                            setTroopsToSend(targetVal);
                          }}
                          className={`py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            clampedTroops === targetVal
                              ? 'bg-[#caa15a] text-[#14100c] border-[#e0b86e]'
                              : 'bg-[#241c14] hover:bg-[#30251b] text-[#e7d4ae] border-[#caa15a]/30'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Preserved Unit Composition & Tech Summary */}
                  {previewBreakdown.length > 0 && (
                    <div className="pt-1 border-t border-[#caa15a]/20 flex flex-wrap gap-1.5">
                      {previewBreakdown.map((u) => (
                        <span
                          key={u.id}
                          className="px-2 py-0.5 rounded-md bg-[#14100c] border border-[#caa15a]/25 text-[10px] text-[#dfd0b2]"
                        >
                          {u.name}:{' '}
                          <strong className="text-[#f8f0df]">
                            {u.count.toLocaleString('tr-TR')}
                          </strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Live Diplomatic & Military Impact Strip */}
              {selectedArmy && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-2.5 flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-[10px] text-emerald-200/80">
                        Diplomatik İlişki Kazancı
                      </div>
                      <div
                        data-testid="military-aid-relation-preview"
                        className="text-xs font-extrabold text-emerald-300"
                      >
                        +{relationGain} İlişki ({currentRelationScore} →{' '}
                        {projectedScore > 0 ? `+${projectedScore}` : projectedScore})
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#caa15a]/35 bg-[#221a12] p-2.5 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#e0b86e] shrink-0" />
                    <div>
                      <div className="text-[10px] text-[#cbb894]">
                        Korunan Ordu Kalitesi
                      </div>
                      <div className="text-xs font-extrabold text-[#f8f0df]">
                        Kademe {selectedArmy.modernizedTier} · ×
                        {selectedArmy.techMultiplier.toFixed(2)} Teknoloji
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#caa15a]/30 bg-[#1a140f] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#241c14] hover:bg-[#31261b] border border-[#caa15a]/30 text-xs font-bold text-[#dfd0b2] cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="button"
            data-testid="confirm-send-military-aid-btn"
            disabled={!selectedArmy || clampedTroops <= 0}
            onClick={() => {
              if (!selectedArmy || clampedTroops <= 0) return;
              onSendMilitaryAid({
                targetNationId: targetNation.id,
                sourceTerritoryId: selectedArmy.territoryId,
                armyStackId: selectedArmy.armyStackId,
                troopsToSend: clampedTroops,
              });
            }}
            className="min-h-[38px] px-4 rounded-xl bg-gradient-to-r from-[#d4aa60] to-[#b8893d] hover:from-[#e2bb73] hover:to-[#caa15a] disabled:opacity-45 text-[#14100c] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>
              Askerî Desteği Gönder (
              {clampedTroops > 0 ? formatTroopsShort(clampedTroops) : '0'})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
