import React from 'react';
import { Anchor, AlertTriangle, Coins, Navigation, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { STRAIT_POLICY_META } from '../../engine/straitPolicyEngine';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';

interface StraitTransitConfirmModalProps {
  hidden?: boolean;
}

/**
 * v1.8.2 — Interactive HUD confirmation dialog shown when ordering a NavalFleet
 * through one or more foreign-controlled strategic straits with transit fees.
 */
export const StraitTransitConfirmModal: React.FC<StraitTransitConfirmModalProps> = ({
  hidden = false,
}) => {
  const pending = useGameStore((s) => s.pendingStraitTransit);
  const playerNationId = useGameStore((s) => s.playerNationId);
  const playerTreasury = useGameStore(
    (s) => s.nations[s.playerNationId]?.treasury ?? 0
  );
  const confirm = useGameStore((s) => s.confirmPendingStraitTransit);
  const dismiss = useGameStore((s) => s.dismissPendingStraitTransit);

  if (hidden || !pending || !playerNationId) return null;

  const treasuryAfter = Math.floor(playerTreasury) - pending.totalTollGold;
  const lowFunds = treasuryAfter < 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="strait-transit-confirm-title"
      data-testid="strait-transit-confirm-modal"
      className="fixed inset-0 z-[72] flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-3 sm:p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#14100c] border border-[#caa15a]/55 shadow-2xl overflow-hidden text-[#f3ead7]">
        {/* Header */}
        <div className="px-4 py-3 bg-[#100d09] border-b border-[#caa15a]/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#241b11] border border-[#e0b86e]/45 flex items-center justify-center shrink-0">
              <Anchor className="w-4 h-4 text-[#e0b86e]" />
            </div>
            <div className="min-w-0">
              <h2
                id="strait-transit-confirm-title"
                className="font-display text-sm font-bold text-[#faf3e3] truncate"
              >
                Boğaz Geçiş Ücreti Onayı
              </h2>
              <p className="text-[11px] text-[#b8a990] truncate">
                {pending.fleetName} ({pending.shipCount} gemi) → {pending.destinationLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Kapat"
            onClick={dismiss}
            className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[#b8a990] hover:text-[#faf3e3] hover:bg-[#221a12] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          <p className="text-xs text-[#d8cbb5] leading-relaxed">
            Bu rota yabancı devletlerin kontrolündeki{' '}
            <strong className="text-[#e0b86e] font-mono-num">
              {pending.straits.length} stratejik boğazdan
            </strong>{' '}
            geçiyor. Donanmanız her boğazdan geçerken aşağıdaki geçiş ücreti ilgili
            devletin hazinesine aktarılır:
          </p>

          <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
            {pending.straits.map((st) => (
              <div
                key={st.straitId}
                data-testid={`strait-transit-fee-row-${st.straitId}`}
                className="px-3 py-2 rounded-xl bg-[#1b1510] border border-[#caa15a]/30 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <NationFlagCanvasBadge
                    nationId={st.controllerId}
                    flagCode={st.controllerFlagCode}
                    color={st.controllerColor}
                    width={28}
                    height={20}
                    className="rounded shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#f3ead7] truncate">
                      {st.straitName}
                    </div>
                    <div className="text-[10.5px] text-[#b8a990] truncate">
                      {st.controllerName} · {STRAIT_POLICY_META[st.policy].shortLabel}
                      {st.discountLabel ? (
                        <span className="text-emerald-400 font-semibold">
                          {' '}
                          · {st.discountLabel}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="font-mono-num text-xs font-extrabold text-[#e0b86e] shrink-0">
                  -{st.tollGold} A
                </div>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="rounded-xl bg-[#100d09] border border-[#caa15a]/30 px-3 py-2.5 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#c5b79e] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-[#e0b86e]" />
                <span>Toplam Geçiş Ücreti</span>
              </span>
              <span
                data-testid="strait-transit-total-fee"
                className="font-mono-num font-extrabold text-[#e0b86e]"
              >
                -{pending.totalTollGold.toLocaleString('tr-TR')} Altın
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono-num text-[#b8a990]">
              <span>Mevcut Hazine</span>
              <span className={lowFunds ? 'text-amber-300 font-bold' : 'text-[#f3ead7]'}>
                {Math.floor(playerTreasury).toLocaleString('tr-TR')} Altın
              </span>
            </div>
          </div>

          {lowFunds && (
            <div className="rounded-xl bg-amber-950/35 border border-amber-500/45 px-3 py-2 text-[11px] text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Mevcut hazineniz toplam ücretten düşük; geçiş anında kasadaki mevcut altın
                tahsil edilir.
              </span>
            </div>
          )}

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              data-testid="strait-transit-cancel-btn"
              onClick={dismiss}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-[#1c1610] hover:bg-[#271f16] border border-[#caa15a]/35 text-xs font-bold text-[#d8cbb5] cursor-pointer transition-colors"
            >
              Vazgeç
            </button>
            <button
              type="button"
              data-testid="strait-transit-confirm-btn"
              onClick={confirm}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border border-[#f2d699] text-[#14100c] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow cursor-pointer hover:brightness-105"
            >
              <Navigation className="w-3.5 h-3.5 shrink-0" />
              <span>Onayla (-{pending.totalTollGold}A)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
