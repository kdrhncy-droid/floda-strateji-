import React, { useMemo } from 'react';
import { Anchor, Compass, Shield, Swords } from 'lucide-react';
import type { GameModeId, Nation, NavalFleet } from '../../../types/game';
import { useGameStore } from '../../../store/useGameStore';
import { getAvailableAdmiralPool } from '../../../engine/admiralEngine';
import { getAdmiralPortraitUrl } from '../admiralArtwork';
import { sound } from '../../../utils/soundEngine';

interface AdmiralCommandPanelProps {
  playerNation: Nation;
  playerFleets: NavalFleet[];
  gameMode: GameModeId;
}

export const AdmiralCommandPanel: React.FC<AdmiralCommandPanelProps> = ({
  playerNation,
  playerFleets,
  gameMode,
}) => {
  const hireNavalAdmiral = useGameStore((s) => s.hireNavalAdmiral);
  const assignAdmiralToFleet = useGameStore((s) => s.assignAdmiralToFleet);

  const hiredAdmirals = playerNation.hiredAdmirals || [];
  const candidates = useMemo(
    () =>
      getAvailableAdmiralPool({
        nationId: playerNation.id,
        gameMode,
        hiredAdmirals,
      }),
    [playerNation.id, gameMode, hiredAdmirals]
  );

  const fleetByAdmiralId = useMemo(() => {
    const map = new Map<string, NavalFleet>();
    for (const f of playerFleets) {
      if (f.admiralId) map.set(f.admiralId, f);
    }
    return map;
  }, [playerFleets]);

  return (
    <section
      data-testid="naval-admirals-panel"
      className="rounded-2xl bg-[#14100c] border border-[#caa15a]/35 p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Anchor className="w-4 h-4 text-[#e0b86e] shrink-0" />
          <h4 className="text-xs font-extrabold text-[#faf1de] truncate">
            Donanma Amiralleri ({hiredAdmirals.length} Görevli)
          </h4>
        </div>
        <span className="text-[10px] text-[#b8a990] font-semibold">
          Filoya atandığında saldırı, zırh ve seyir hızı verir
        </span>
      </div>

      {/* Hired Admirals Roster */}
      {hiredAdmirals.length > 0 && (
        <div className="grid grid-cols-1 gap-2">
          {hiredAdmirals.map((admiral) => {
            const assignedFleet = fleetByAdmiralId.get(admiral.id) || null;
            return (
              <div
                key={admiral.id}
                data-testid={`hired-admiral-${admiral.id}`}
                className="rounded-xl bg-[#1b150f] border border-[#caa15a]/45 p-2 flex items-center gap-2.5"
              >
                <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#e0b86e]/65 bg-[#0e131b] shrink-0">
                  <img
                    src={getAdmiralPortraitUrl(admiral.portraitKey)}
                    alt={admiral.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top scale-[1.12]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-[#faf1de] truncate">
                      {admiral.name}
                    </span>
                    <span className="text-[9.5px] font-bold text-[#e0b86e] shrink-0">
                      {admiral.traitLabel}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#b8a990] truncate">
                    {admiral.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-num mt-1">
                    <span className="text-rose-300 inline-flex items-center gap-0.5">
                      <Swords className="w-3 h-3" />+{admiral.attackBonusPct}%
                    </span>
                    <span className="text-sky-300 inline-flex items-center gap-0.5">
                      <Shield className="w-3 h-3" />+{admiral.defenseBonusPct}%
                    </span>
                    <span className="text-emerald-300 inline-flex items-center gap-0.5">
                      <Compass className="w-3 h-3" />+{admiral.speedBonusPct}%
                    </span>
                  </div>
                </div>
                <div className="shrink-0 flex flex-col gap-1 items-end">
                  {playerFleets.length > 0 ? (
                    <select
                      aria-label={`${admiral.name} filo ataması`}
                      data-testid={`assign-admiral-select-${admiral.id}`}
                      value={assignedFleet?.id || ''}
                      onChange={(e) => {
                        const fid = e.target.value;
                        if (fid) {
                          assignAdmiralToFleet(fid, admiral.id);
                        } else if (assignedFleet) {
                          assignAdmiralToFleet(assignedFleet.id, null);
                        }
                      }}
                      className="min-h-[36px] max-w-[138px] rounded-lg bg-[#120e0a] border border-[#caa15a]/45 px-2 text-[10.5px] font-bold text-[#f3ead7] outline-none"
                    >
                      <option value="">Yedekte (Boşta)</option>
                      {playerFleets.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[10px] text-[#9b8d77]">Aktif filo yok</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Available Candidates */}
      {candidates.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-[#caa15a]/20">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#b8a990]">
            Göreve Alınabilir Amiraller
          </div>
          <div className="grid grid-cols-1 gap-2">
            {candidates.map((cand) => {
              const canAfford = playerNation.treasury >= cand.hireCost;
              return (
                <div
                  key={cand.id}
                  data-testid={`candidate-admiral-${cand.id}`}
                  className="rounded-xl bg-[#19130d] border border-white/10 p-2 flex items-center gap-2.5"
                >
                  <div className="w-12 h-12 rounded-lg overflow-hidden border border-[#caa15a]/45 bg-[#0e131b] shrink-0">
                    <img
                      src={getAdmiralPortraitUrl(cand.portraitKey)}
                      alt={cand.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top scale-[1.12]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#faf1de] truncate">
                      {cand.name}
                    </div>
                    <div className="text-[10px] text-[#b8a990] truncate">
                      {cand.title} · {cand.traitLabel}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-num mt-0.5">
                      <span className="text-rose-300">+{cand.attackBonusPct}% Sld</span>
                      <span className="text-sky-300">+{cand.defenseBonusPct}% Zrh</span>
                      <span className="text-emerald-300">+{cand.speedBonusPct}% Hız</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`hire-admiral-btn-${cand.id}`}
                    disabled={!canAfford}
                    onClick={() => {
                      sound.playClick();
                      hireNavalAdmiral(cand.id);
                    }}
                    className={`min-h-[38px] px-2.5 rounded-lg text-[10.5px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      canAfford
                        ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] hover:brightness-105'
                        : 'bg-[#211a13] text-[#7a6d59] border border-[#342a1e] cursor-not-allowed'
                    }`}
                  >
                    {cand.hireCost.toLocaleString('tr-TR')} A
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
