import React from 'react';
import {
  AlertTriangle,
  Crosshair,
  Hammer,
  PauseCircle,
  ShieldAlert,
  X,
} from 'lucide-react';
import { BuildingType, SupplyOverflowAlert } from '../../types/game';
import { sound } from '../../utils/soundEngine';

interface SupplyOverflowBannerProps {
  alert: SupplyOverflowAlert | null;
  onDismiss: () => void;
  onFocusProvince: (territoryId: string, coords: [number, number]) => void;
  onOpenConstruction: (
    territoryId: string,
    building: BuildingType,
    coords: [number, number]
  ) => void;
}

export const SupplyOverflowBanner: React.FC<SupplyOverflowBannerProps> = ({
  alert,
  onDismiss,
  onFocusProvince,
  onOpenConstruction,
}) => {
  if (!alert) return null;

  return (
    <div
      data-testid="supply-overflow-alert"
      role="alertdialog"
      aria-labelledby="supply-overflow-title"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-[46] w-[min(620px,calc(100vw-1.5rem))] rounded-2xl bg-gradient-to-b from-[#23190d]/98 to-[#140e08]/98 border-2 border-[#d49a3a]/85 shadow-[0_16px_48px_rgba(0,0,0,0.82)] px-4 py-3.5 text-[#f9edd4]"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-900/75 border border-amber-400/60 flex items-center justify-center shrink-0 mt-0.5">
          <AlertTriangle className="w-5 h-5 text-amber-300" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <h3
              id="supply-overflow-title"
              className="font-display text-xs sm:text-sm font-extrabold tracking-wide text-[#f9df9d] uppercase"
            >
              İkmal Sınırı Aşıldı
            </h3>
            <span className="px-2 py-0.5 rounded bg-amber-700/80 border border-amber-400/50 text-amber-100 text-[10px] font-bold flex items-center gap-1">
              <PauseCircle className="w-3 h-3" />
              Oyun Duraklatıldı
            </span>
            <span className="px-2 py-0.5 rounded bg-rose-900/85 border border-rose-400/50 text-rose-100 font-mono-num text-[10px] font-bold">
              +{alert.excessTroops.toLocaleString('tr-TR')} Fazla Asker
            </span>
          </div>

          <p className="text-xs text-[#ebd9b8] mt-1.5 leading-relaxed">
            <strong className="text-white">{alert.territoryName}</strong> ({alert.weatherLabel}) eyaletine yığılan ordu yerel ikmal kapasitesini aştı. Ordunuz kendiliğinden erimez; bu eyalete şu an güvenle sığan sınır{' '}
            <strong className="text-emerald-300 font-mono-num">
              {alert.supplyLimit.toLocaleString('tr-TR')}
            </strong>{' '}
            askerdir.
          </p>

          <div className="grid grid-cols-3 gap-2 mt-2.5">
            <div className="rounded-lg bg-[#19120a] border border-[#c89d54]/25 px-2.5 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#b7a382]">
                Mevcut Ordu
              </div>
              <div className="font-mono-num text-sm font-bold text-amber-300">
                {alert.currentTroops.toLocaleString('tr-TR')}
              </div>
            </div>
            <div className="rounded-lg bg-[#19120a] border border-emerald-500/35 px-2.5 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#b7a382]">
                İkmal Sınırı (Max)
              </div>
              <div
                data-testid="supply-overflow-limit-value"
                className="font-mono-num text-sm font-bold text-emerald-300"
              >
                {alert.supplyLimit.toLocaleString('tr-TR')}
              </div>
            </div>
            <div className="rounded-lg bg-[#19120a] border border-rose-500/35 px-2.5 py-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#b7a382]">
                Sınır Aşımı
              </div>
              <div className="font-mono-num text-sm font-bold text-rose-300">
                +{alert.excessTroops.toLocaleString('tr-TR')}
              </div>
            </div>
          </div>

          <div className="mt-2.5 rounded-xl bg-[#161009] border border-[#c89d54]/25 p-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#ecd29d] mb-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>İkmal sınırını artırmak için bu eyalette yükseltilebilecek binalar:</span>
            </div>
            <div className="space-y-1">
              {alert.upgradeOptions.map((opt) => (
                <button
                  key={opt.buildingId}
                  type="button"
                  data-testid={`supply-overflow-building-${opt.buildingId}`}
                  onClick={() => {
                    sound.playClick();
                    onOpenConstruction(
                      alert.territoryId,
                      opt.buildingId,
                      alert.coords
                    );
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left transition cursor-pointer ${
                    opt.recommended
                      ? 'bg-[#261b0e] hover:bg-[#332412] border-[#d49a3a]/45 text-[#fff2d6]'
                      : 'bg-[#1c150c] hover:bg-[#271e12] border-[#c89d54]/20 text-[#dac6a3]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <span>{opt.name}</span>
                      <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-black/35 text-[#cab48e]">
                        Sv. {opt.currentLevel}
                      </span>
                      {opt.recommended && (
                        <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 font-semibold">
                          En Etkili
                        </span>
                      )}
                    </div>
                    {opt.capitalBonusNote && (
                      <div className="text-[10px] text-[#baa685] truncate mt-0.5">
                        {opt.capitalBonusNote}
                      </div>
                    )}
                  </div>
                  <span className="font-mono-num text-[11px] font-bold text-emerald-300 shrink-0">
                    +{opt.supplyBonusPerLevel.toLocaleString('tr-TR')} / sv
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 mt-3">
            <button
              type="button"
              data-testid="supply-overflow-focus-btn"
              onClick={() => {
                sound.playClick();
                onFocusProvince(alert.territoryId, alert.coords);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#241c12] hover:bg-[#322719] border border-[#c89d54]/35 text-xs font-semibold text-[#e8d5b3] flex items-center gap-1.5 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
              Eyalete Odaklan
            </button>
            <button
              type="button"
              data-testid="supply-overflow-open-build-btn"
              onClick={() => {
                sound.playClick();
                onOpenConstruction(
                  alert.territoryId,
                  'supplyDepot',
                  alert.coords
                );
              }}
              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-b from-[#d9a441] to-[#b57e22] hover:brightness-110 text-[#1a1207] text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Hammer className="w-3.5 h-3.5" />
              İkmal Deposu İnşa Et
            </button>
            <button
              type="button"
              data-testid="supply-overflow-dismiss-btn"
              onClick={() => {
                sound.playClick();
                onDismiss();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#1d160e] hover:bg-[#2a2015] border border-[#c89d54]/30 text-xs font-semibold text-[#d3c1a1] cursor-pointer"
            >
              Anladım
            </button>
          </div>
        </div>

        <button
          type="button"
          aria-label="İkmal sınırı uyarısını kapat"
          onClick={() => {
            sound.playClick();
            onDismiss();
          }}
          className="w-8 h-8 rounded-xl bg-[#1b140b] hover:bg-[#2c2113] border border-[#c89d54]/35 flex items-center justify-center text-[#e5cfa4] shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
