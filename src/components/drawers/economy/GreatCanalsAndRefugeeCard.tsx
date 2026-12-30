import React, { useMemo } from 'react';
import { Anchor, Compass, Users } from 'lucide-react';
import type { GameModeId, Nation, Territory } from '../../../types/game';
import { resolveGreatCanalStatuses } from '../../../engine/canalEventsEngine';
import {
  getNationRefugeePolicy,
  REFUGEE_POLICY_META,
} from '../../../engine/refugeeFlowEngine';
import { useGameStore } from '../../../store/useGameStore';
import { sound } from '../../../utils/soundEngine';

interface GreatCanalsAndRefugeeCardProps {
  playerNation: Nation;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  tick: number;
  gameMode: GameModeId;
  onSelectTerritory?: (territoryId: string) => void;
}

export const GreatCanalsAndRefugeeCard: React.FC<GreatCanalsAndRefugeeCardProps> = ({
  playerNation,
  territories,
  nations,
  tick,
  gameMode,
  onSelectTerritory,
}) => {
  const setRefugeePolicy = useGameStore((s) => s.setRefugeePolicy);
  const canalStatuses = useMemo(
    () =>
      resolveGreatCanalStatuses({
        territories,
        nations,
        tick,
        gameMode,
      }),
    [territories, nations, tick, gameMode]
  );

  const activePolicy = getNationRefugeePolicy(playerNation);
  const activeMeta = REFUGEE_POLICY_META[activePolicy];
  const admittedTotal = playerNation.recentRefugeesReceived || 0;

  return (
    <div className="space-y-3">
      {/* Great Canals Status Card (Suez 1869, Kiel 1895, Panama 1914) */}
      <section
        data-testid="great-canals-card"
        className="rounded-xl border border-[#caa15a]/35 bg-[#14100c] p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Anchor className="w-4 h-4 text-sky-400 shrink-0" />
            <h4 className="text-xs font-extrabold text-[#faf1de] truncate">
              Büyük Stratejik Kanallar
            </h4>
          </div>
          <span className="text-[10px] text-[#b8a990] font-mono-num shrink-0">
            Süveyş · Kiel · Panama
          </span>
        </div>

        <div className="space-y-1.5">
          {canalStatuses.map((st) => {
            const isPlayerOwner = st.controllerNationId === playerNation.id;
            return (
              <div
                key={st.canal.id}
                data-testid={`canal-card-${st.canal.id.toLowerCase()}`}
                className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${
                  st.isOpen
                    ? isPlayerOwner
                      ? 'bg-[#17231c] border-emerald-500/45'
                      : 'bg-[#19140e] border-[#caa15a]/30'
                    : 'bg-[#110d09] border-white/10'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11.5px] font-extrabold text-[#faf1de] truncate">
                      {st.canal.name}
                    </span>
                    <span
                      className={`text-[9.5px] font-mono-num font-bold shrink-0 ${
                        st.isOpen ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {st.isOpen ? 'AÇIK' : `${st.canal.openYear}`}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#a99b84] truncate">
                    {st.canal.strategicRoute} · <span className="text-[#d6c8b0]">Kontrol: <strong>{st.controllerNationName}</strong></span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-mono-num font-bold text-[#e0b86e] whitespace-nowrap">
                    {st.isOpen
                      ? `+${st.canal.dailyTollGold} A/g`
                      : `${st.yearsUntilOpen} yıl`}
                  </span>
                  {st.provinceId && onSelectTerritory && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        onSelectTerritory(st.provinceId!);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#231b12] hover:bg-[#312619] border border-[#caa15a]/35 text-[10px] font-bold text-[#f3ead7] cursor-pointer"
                    >
                      <Compass className="w-3 h-3 text-[#e0b86e]" />
                      Konum
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Wartime Refugee Policy Card */}
      <section
        data-testid="refugee-policy-card"
        className="rounded-xl border border-[#caa15a]/35 bg-[#14100c] p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Users className="w-4 h-4 text-[#e0b86e] shrink-0" />
            <h4 className="text-xs font-extrabold text-[#faf1de] truncate">
              Savaş Mülteci Politikası
            </h4>
          </div>
          {admittedTotal > 0 && (
            <span className="text-[10px] font-mono-num font-bold text-emerald-300 shrink-0">
              +{admittedTotal.toLocaleString('tr-TR')} Kabul Edilen
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'OPEN_DOORS', label: 'Açık Kapı' },
              { id: 'BORDER_CONTROL', label: 'Sınır Kontrolü' },
            ] as const
          ).map((opt) => {
            const active = activePolicy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`refugee-policy-${opt.id.toLowerCase()}`}
                aria-pressed={active}
                onClick={() => setRefugeePolicy(opt.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] border-[#f3ead7]'
                    : 'bg-[#1b1510] hover:bg-[#261e16] text-[#d8cbb5] border-[#3a2f22]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="text-[10.5px] text-[#b8a990] leading-snug">
          {activeMeta.shortSummary}
        </p>
      </section>
    </div>
  );
};
