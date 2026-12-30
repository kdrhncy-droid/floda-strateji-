import React from 'react';
import type { Nation, ResourceType } from '../../../types/game';
import type { TradeConcession, TradeConcessionDirection } from '../../../types/economy';
import { RESOURCE_INFO } from '../../../data/world2026Data';
import {
  CONCESSION_DURATIONS,
  type ConcessionDurationYears,
  type GlobalProductMarketEntry,
  type TradeConcessionEvaluation,
  type TradeCountrySummary,
} from '../../../engine/economy/tradeConcessionEngine';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { cleanNationName } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';

function formatRemainingDuration(remainingTicks: number): string {
  const safeDays = Math.max(0, Math.round(remainingTicks));
  const years = Math.floor(safeDays / 365);
  const months = Math.floor((safeDays % 365) / 30);
  if (years > 0 && months > 0) return `${years} Yıl ${months} Ay`;
  if (years > 0) return `${years} Yıl`;
  return `${Math.max(1, months)} Ay`;
}

interface TradeConcessionOfferBuilderProps {
  direction: TradeConcessionDirection;
  onChangeDirection: (dir: TradeConcessionDirection) => void;
  effectiveTargetId: string;
  onChangeTargetNationId: (id: string) => void;
  foreignCountries: TradeCountrySummary[];
  effectiveOfferResource: ResourceType;
  onChangeOfferResource: (res: ResourceType) => void;
  availableOfferResources: GlobalProductMarketEntry[];
  durationYears: ConcessionDurationYears;
  onChangeDurationYears: (yr: ConcessionDurationYears) => void;
  offerPct: number;
  onChangeOfferPct: (pct: number) => void;
  offerEvaluation: TradeConcessionEvaluation | null;
  onSubmitOffer: () => void;
}

export const TradeConcessionOfferBuilder: React.FC<TradeConcessionOfferBuilderProps> = ({
  direction,
  onChangeDirection,
  effectiveTargetId,
  onChangeTargetNationId,
  foreignCountries,
  effectiveOfferResource,
  onChangeOfferResource,
  availableOfferResources,
  durationYears,
  onChangeDurationYears,
  offerPct,
  onChangeOfferPct,
  offerEvaluation,
  onSubmitOffer,
}) => (
  <div className="space-y-2.5" data-testid="trade-concession-offer-panel">
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        data-testid="concession-dir-buy"
        onClick={() => {
          sound.playClick();
          onChangeDirection('BUY_CONCESSION');
        }}
        className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
          direction === 'BUY_CONCESSION'
            ? 'bg-[#292016] border-[#e0b86e] text-[#faf3e3]'
            : 'bg-[#18130e] border-[#caa15a]/25 text-[#c5b79e]'
        }`}
      >
        İmtiyaz Al (Peşin Öde)
      </button>
      <button
        type="button"
        data-testid="concession-dir-sell"
        onClick={() => {
          sound.playClick();
          onChangeDirection('SELL_CONCESSION');
        }}
        className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
          direction === 'SELL_CONCESSION'
            ? 'bg-[#292016] border-[#e0b86e] text-[#faf3e3]'
            : 'bg-[#18130e] border-[#caa15a]/25 text-[#c5b79e]'
        }`}
      >
        İmtiyaz Ver (Nakit Al)
      </button>
    </div>

    <div className="grid grid-cols-2 gap-2">
      <label className="space-y-1">
        <span className="block text-[10px] font-bold text-[#b8a990]">Taraf Devlet</span>
        <select
          data-testid="concession-target-select"
          value={effectiveTargetId}
          onChange={(e) => onChangeTargetNationId(e.target.value)}
          className="w-full min-h-[38px] px-2 py-1 rounded-lg bg-[#19140f] border border-[#caa15a]/35 text-[11px] font-semibold text-[#faf3e3] focus:outline-none focus:border-[#e0b86e]"
        >
          {foreignCountries.map((c) => (
            <option key={c.nationId} value={c.nationId} className="bg-[#14100c]">
              {c.nationName} ({c.relationScore >= 0 ? '+' : ''}
              {Math.round(c.relationScore)})
            </option>
          ))}
        </select>
      </label>

      <label className="space-y-1">
        <span className="block text-[10px] font-bold text-[#b8a990]">Ürün</span>
        <select
          data-testid="concession-resource-select"
          value={effectiveOfferResource}
          onChange={(e) => onChangeOfferResource(e.target.value as ResourceType)}
          className="w-full min-h-[38px] px-2 py-1 rounded-lg bg-[#19140f] border border-[#caa15a]/35 text-[11px] font-semibold text-[#faf3e3] focus:outline-none focus:border-[#e0b86e]"
        >
          {availableOfferResources.map((m) => (
            <option key={m.resource} value={m.resource} className="bg-[#14100c]">
              {m.label}
            </option>
          ))}
        </select>
      </label>
    </div>

    <div className="flex items-center justify-between gap-2">
      <span className="text-[10.5px] font-bold text-[#b8a990]">Sözleşme Süresi</span>
      <div className="grid grid-cols-2 gap-1.5 w-[170px]">
        {CONCESSION_DURATIONS.map((yr) => (
          <button
            key={yr}
            type="button"
            data-testid={`concession-dur-${yr}`}
            onClick={() => {
              sound.playClick();
              onChangeDurationYears(yr);
            }}
            className={`min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold font-mono-num transition-colors cursor-pointer ${
              durationYears === yr
                ? 'bg-[#caa15a] border-[#e0b86e] text-[#14100c]'
                : 'bg-[#19140f] border-[#caa15a]/30 text-[#d8cbb5]'
            }`}
          >
            {yr} Yıl
          </button>
        ))}
      </div>
    </div>

    {offerEvaluation && (
      <>
        <div className="rounded-xl bg-[#19140f] border border-[#caa15a]/25 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[#c5b79e]">
              Peşin Bedel{' '}
              <strong className="font-mono-num text-[#faf3e3]">
                {offerEvaluation.offeredUpfrontGold.toLocaleString('tr-TR')} A
              </strong>
            </span>
            <span className="font-mono-num text-[10.5px]">
              <strong
                className={
                  offerEvaluation.valuationTier === 'GENEROUS'
                    ? 'text-emerald-400'
                    : offerEvaluation.valuationTier === 'FAIR'
                    ? 'text-[#e0b86e]'
                    : 'text-rose-400'
                }
              >
                {offerEvaluation.valuationLabel}
              </strong>
              {' · '}
              <span className={offerEvaluation.willAccept ? 'text-emerald-300' : 'text-rose-300'}>
                Kabul %{offerEvaluation.acceptChancePct}
              </span>
            </span>
          </div>

          <input
            type="range"
            data-testid="concession-price-slider"
            min={75}
            max={135}
            step={5}
            value={offerPct}
            onChange={(e) => onChangeOfferPct(Number(e.target.value))}
            aria-label="İmtiyaz peşin bedel oranı"
            className="w-full accent-[#e0b86e] cursor-pointer"
          />

          <div className="flex justify-between text-[9.5px] font-mono-num text-[#9f917a]">
            <span>%75 İndirimli</span>
            <span>Adil ({offerEvaluation.fairUpfrontGold.toLocaleString('tr-TR')} A)</span>
            <span>%135 Cömert</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-[#caa15a]/15 text-center">
            <div>
              <div className="text-[9.5px] text-[#9f917a]">Peşin Hazine</div>
              <div
                className={`font-mono-num tabular-nums text-[11px] font-bold ${
                  offerEvaluation.playerUpfrontDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {offerEvaluation.playerUpfrontDelta >= 0 ? '+' : ''}
                {offerEvaluation.playerUpfrontDelta.toLocaleString('tr-TR')} A
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-[#9f917a]">Aylık Akış</div>
              <div
                className={`font-mono-num tabular-nums text-[11px] font-bold ${
                  offerEvaluation.playerMonthlyDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {offerEvaluation.playerMonthlyDelta >= 0 ? '+' : ''}
                {offerEvaluation.playerMonthlyDelta.toLocaleString('tr-TR')} A
              </div>
            </div>
            <div>
              <div className="text-[9.5px] text-[#9f917a]">{durationYears} Yıllık Net</div>
              <div
                className={`font-mono-num tabular-nums text-[11px] font-bold ${
                  offerEvaluation.playerNetBalanceGold >= 0 ? 'text-[#e0b86e]' : 'text-[#c9bba3]'
                }`}
              >
                {offerEvaluation.playerNetBalanceGold >= 0 ? '+' : ''}
                {offerEvaluation.playerNetBalanceGold.toLocaleString('tr-TR')} A
              </div>
            </div>
          </div>
        </div>

        <div
          className={`text-[10.5px] leading-snug ${
            offerEvaluation.blockedReason
              ? 'text-rose-300'
              : offerEvaluation.willAccept
              ? 'text-emerald-300/95'
              : 'text-amber-300'
          }`}
        >
          {offerEvaluation.reason}
        </div>

        <button
          type="button"
          data-testid="concession-submit-btn"
          disabled={Boolean(offerEvaluation.blockedReason)}
          onClick={onSubmitOffer}
          className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
            offerEvaluation.blockedReason
              ? 'bg-[#221c16] text-[#847763] border border-[#caa15a]/20 cursor-not-allowed'
              : offerEvaluation.willAccept
              ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:brightness-105 text-[#14100c] shadow cursor-pointer'
              : 'bg-[#292016] hover:bg-[#36291c] text-[#f3ead7] border border-[#caa15a]/45 cursor-pointer'
          }`}
        >
          {durationYears} Yıllık İmtiyaz Teklifini Gönder
        </button>
      </>
    )}
  </div>
);

interface ActiveConcessionsListProps {
  concessions: TradeConcession[];
  playerNationId: string;
  nations: Record<string, Nation>;
  tick: number;
  blockadeRatio: number;
  onCancelConcession: (id: string) => void;
  onStartNewOffer: () => void;
}

export const ActiveConcessionsList: React.FC<ActiveConcessionsListProps> = ({
  concessions,
  playerNationId,
  nations,
  tick,
  blockadeRatio,
  onCancelConcession,
  onStartNewOffer,
}) => (
  <div className="space-y-2" data-testid="trade-concessions-active-panel">
    {concessions.length === 0 ? (
      <div className="rounded-xl bg-[#19140f] border border-[#caa15a]/20 p-3.5 text-center space-y-2">
        <p className="text-xs text-[#b8a990]">
          Henüz yürürlükte bir 5 veya 10 yıllık ürün imtiyazınız yok.
        </p>
        <button
          type="button"
          onClick={() => {
            sound.playClick();
            onStartNewOffer();
          }}
          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#292016] hover:bg-[#382b1d] border border-[#caa15a]/45 text-[11px] font-bold text-[#e0b86e] cursor-pointer"
        >
          Yeni İmtiyaz Teklif Et
        </button>
      </div>
    ) : (
      <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-0.5">
        {concessions.map((c) => {
          const isHolder = c.holderNationId === playerNationId;
          const peerId = isHolder ? c.grantorNationId : c.holderNationId;
          const peer = nations[peerId];
          const resMeta = RESOURCE_INFO[c.resource] || RESOURCE_INFO.TAHIL;
          const effDaily = isHolder
            ? Math.round(c.dailyTransferGold * (1 - Math.min(1, blockadeRatio) * 0.5))
            : c.dailyTransferGold;
          const monthly = effDaily * 30;
          return (
            <div
              key={c.id}
              data-testid={`active-concession-row-${c.id}`}
              className="rounded-xl bg-[#19140f] border border-[#caa15a]/25 p-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <NationFlagCanvasBadge
                  nationId={peerId}
                  flagCode={peer?.flagCode || peerId}
                  color={peer?.color || '#c89d54'}
                  width={24}
                  height={16}
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] font-bold text-[#faf3e3] truncate">
                    {resMeta.name} · {cleanNationName(peer?.name || peerId)}
                  </div>
                  <div className="text-[10px] font-mono-num text-[#b8a990]">
                    <span className={isHolder ? 'text-emerald-400' : 'text-amber-300'}>
                      {isHolder ? 'Alınan' : 'Verilen'}
                    </span>
                    {' · '}Kalan {formatRemainingDuration(c.expiresTick - tick)}
                    {' · '}
                    <span
                      className={
                        isHolder ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'
                      }
                    >
                      {isHolder ? '+' : '-'}
                      {monthly.toLocaleString('tr-TR')} A/ay
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                data-testid="concession-cancel-btn"
                onClick={() => onCancelConcession(c.id)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#241614] hover:bg-rose-950/60 border border-rose-500/40 text-[10px] font-bold text-rose-300 shrink-0 cursor-pointer"
              >
                Feshet
              </button>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
