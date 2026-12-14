import React from 'react';
import { Check, Pause, ShieldAlert, Users, X } from 'lucide-react';
import type { PendingMilitaryAidOffer } from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';

interface IncomingMilitaryAidModalProps {
  offer: PendingMilitaryAidOffer | null;
  queueLength?: number;
  onRespond: (offerId: string, accept: boolean) => void;
}

/**
 * Centered HUD modal displayed when another country sends military aid troops.
 * The simulation stays auto-paused until the player accepts or declines.
 */
export const IncomingMilitaryAidModal: React.FC<IncomingMilitaryAidModalProps> = ({
  offer,
  queueLength = 1,
  onRespond,
}) => {
  if (!offer) return null;

  const senderName = cleanNationName(offer.senderNationName);
  const inf = offer.units?.infantry ?? offer.troops;
  const arm = offer.units?.armor ?? 0;
  const air = offer.units?.airDrone ?? 0;
  const supplyOver = offer.projectedPlayerSupplyPct > 100;
  const supplyWarn = offer.projectedPlayerSupplyPct >= 88;

  return (
    <div
      data-testid="incoming-military-aid-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center px-3 py-3 bg-black/68 backdrop-blur-[1px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="military-aid-modal-title"
        className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-2xl border border-[#caa15a]/65 bg-gradient-to-b from-[#1f1810]/98 via-[#17120c]/98 to-[#120e09]/98 shadow-[0_24px_60px_rgba(0,0,0,0.85)] text-[#f5ecd9] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-2.5 bg-[#120e0a] border-b border-[#caa15a]/35 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-[10px] font-bold text-amber-200 shrink-0">
              <Pause className="w-3 h-3" />
              <span>Oyun Duraklatıldı</span>
            </span>
            {queueLength > 1 && (
              <span className="text-[10px] font-mono-num font-bold text-[#c7b79d]">
                1/{queueLength}
              </span>
            )}
          </div>
          <span className="text-[10px] uppercase tracking-[0.08em] font-bold text-[#c89d54]">
            Askeri Destek
          </span>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 overflow-y-auto overscroll-contain">
          <div className="flex items-center gap-3">
            <div className="rounded-lg p-1 bg-[#251d14] border border-[#caa15a]/45 shadow shrink-0">
              <NationFlagCanvasBadge
                nationId={offer.senderNationId}
                flagCode={offer.senderFlagCode}
                color={offer.senderColor}
                width={52}
                height={34}
              />
            </div>
            <div className="min-w-0">
              <h3
                id="military-aid-modal-title"
                className="font-display text-sm sm:text-base font-bold text-[#f8f0df] leading-snug"
              >
                {senderName} sana {offer.troops.toLocaleString('tr-TR')} asker göndermek istiyor
              </h3>
              <p className="text-[11px] text-[#c7b89f] mt-0.5">
                Konuşlanma noktası:{' '}
                <strong className="text-[#f3d99c]">
                  {cleanNationName(offer.destinationTerritoryName)}
                </strong>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-[#120e0a]/90 border border-[#caa15a]/25 p-2.5 space-y-1">
              <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-[#b8a78c]">
                <Users className="w-3 h-3 text-[#e0b86e]" />
                <span>Birlik Dağılımı</span>
              </div>
              <div className="font-mono-num text-[11px] text-[#f4ead5] space-y-0.5">
                <div>Piyade: {inf.toLocaleString('tr-TR')}</div>
                {arm > 0 && <div>Zırhlı: {arm.toLocaleString('tr-TR')}</div>}
                {air > 0 && <div>Hava/Topçu: {air.toLocaleString('tr-TR')}</div>}
              </div>
            </div>

            <div
              className={`rounded-xl border p-2.5 space-y-1 ${
                supplyOver
                  ? 'bg-rose-950/35 border-rose-500/45'
                  : supplyWarn
                  ? 'bg-amber-950/35 border-amber-500/45'
                  : 'bg-[#120e0a]/90 border-[#caa15a]/25'
              }`}
            >
              <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-[#b8a78c]">
                {supplyOver && <ShieldAlert className="w-3 h-3 text-rose-400 shrink-0" />}
                <span>Ulusal İkmal Yükü</span>
              </div>
              <div
                className={`font-mono-num text-sm font-extrabold ${
                  supplyOver
                    ? 'text-rose-300'
                    : supplyWarn
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              >
                %{Math.round(offer.playerCurrentSupplyPct)} → %
                {Math.round(offer.projectedPlayerSupplyPct)}
              </div>
              <div className="text-[10px] text-[#c7b89f]">
                {supplyOver
                  ? 'Kapasiteyi aşar; ikmal maliyeti artar.'
                  : 'İkmal hattı kabul edilebilir düzeyde.'}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#120e0a] border-t border-[#caa15a]/30 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            data-testid="decline-military-aid-btn"
            onClick={() => {
              sound.playClick();
              onRespond(offer.id, false);
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#241b16] hover:bg-rose-950/85 border border-rose-500/40 text-xs font-bold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Geri Çevir</span>
          </button>

          <button
            type="button"
            data-testid="accept-military-aid-btn"
            onClick={() => {
              sound.playClick();
              onRespond(offer.id, true);
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-110 text-[#14100c] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow transition-all"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Kabul Et</span>
          </button>
        </div>
      </div>
    </div>
  );
};
