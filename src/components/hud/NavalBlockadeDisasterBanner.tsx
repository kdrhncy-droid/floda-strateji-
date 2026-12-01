import React from 'react';
import { AlertTriangle, Anchor, X } from 'lucide-react';
import { NavalBlockadeDisasterAlert } from '../../types/game';
import { sound } from '../../utils/soundEngine';

interface NavalBlockadeDisasterBannerProps {
  alert: NavalBlockadeDisasterAlert | null;
  onDismiss: () => void;
}

export const NavalBlockadeDisasterBanner: React.FC<
  NavalBlockadeDisasterBannerProps
> = ({ alert, onDismiss }) => {
  if (!alert) return null;

  return (
    <div
      data-testid="naval-blockade-disaster-banner"
      role="alert"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-[45] w-[min(560px,calc(100vw-1.5rem))] rounded-2xl bg-gradient-to-b from-[#2b0c0d]/97 to-[#17090a]/97 border-2 border-rose-500/80 shadow-[0_12px_40px_rgba(127,29,29,0.75)] px-4 py-3 text-[#fef2f2]"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-rose-900/80 border border-rose-400/60 flex items-center justify-center shrink-0 mt-0.5">
          <AlertTriangle className="w-5 h-5 text-amber-300" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-extrabold tracking-wide text-rose-200 uppercase">
              Kıyı Ablukası Felaketi!
            </span>
            <span className="px-1.5 py-0.5 rounded bg-rose-600/85 text-white font-mono-num text-[10px] font-extrabold">
              -%{alert.lossPct} İMHA
            </span>
          </div>
          <p className="text-xs text-rose-100/95 mt-1 leading-relaxed">
            <strong>{alert.territoryName}</strong> kıyısına çıkarma yapan
            ordunuz, <strong>{alert.enemyNationName}</strong> savaş
            donanmasının (<strong>{alert.enemyFleetName}</strong>) yoğun
            ateşi altında ezildi!{' '}
            <strong className="text-amber-300 font-mono-num">
              {alert.troopsLost.toLocaleString('tr-TR')}
            </strong>{' '}
            asker saniyeler içinde yok oldu; yalnızca{' '}
            <strong className="text-emerald-300 font-mono-num">
              {alert.survivingTroops.toLocaleString('tr-TR')}
            </strong>{' '}
            asker karaya çıkabildi.
          </p>
          <div className="flex items-center gap-1.5 mt-1.5 text-[10.5px] text-rose-300/90">
            <Anchor className="w-3 h-3 shrink-0" />
            <span>
              Çıkarma yapmadan önce kendi savaş donanmanızla düşman ablukasını kırın.
            </span>
          </div>
        </div>
        <button
          type="button"
          aria-label="Abluka uyarısını kapat"
          onClick={() => {
            sound.playClick();
            onDismiss();
          }}
          className="w-8 h-8 rounded-xl bg-rose-950/90 hover:bg-rose-800/80 border border-rose-400/40 flex items-center justify-center text-rose-200 shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
