import React, { useMemo, useState } from 'react';
import type {
  ActiveWar,
  DiplomaticRelation,
  Nation,
  ResourceType,
  Territory,
} from '../../../types/game';
import type { TradeConcessionDirection } from '../../../types/economy';
import {
  computeGlobalProductMarket,
  computeNationConcessionCashflow,
  computeTradeCountryRankings,
  evaluateTradeConcessionOffer,
  getAllTradeConcessions,
  type ConcessionDurationYears,
} from '../../../engine/economy/tradeConcessionEngine';
import { useGameStore } from '../../../store/useGameStore';
import { NationFlagCanvasBadge } from '../../../map/nationFlagRenderer';
import { AoH3GlyphSvg } from '../../illustrations/AoH3Illustrations';
import { TradeProductPieChart } from './TradeProductPieChart';
import {
  ActiveConcessionsList,
  TradeConcessionOfferBuilder,
} from './TradeConcessionOfferPanel';
import { sound } from '../../../utils/soundEngine';

type TradeSubTab = 'PRODUCTS' | 'COUNTRIES' | 'OFFERS' | 'CONCESSIONS';

interface TradeAndConcessionsHubProps {
  playerNation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  tick: number;
  blockadeRatio: number;
}

export const TradeAndConcessionsHub: React.FC<TradeAndConcessionsHubProps> = ({
  playerNation,
  nations,
  territories,
  relations,
  wars,
  tick,
  blockadeRatio,
}) => {
  const proposeTradeConcession = useGameStore((s) => s.proposeTradeConcession);
  const cancelTradeConcession = useGameStore((s) => s.cancelTradeConcession);

  const [subTab, setSubTab] = useState<TradeSubTab>('PRODUCTS');
  const [selectedResource, setSelectedResource] = useState<ResourceType | null>(null);
  const [direction, setDirection] = useState<TradeConcessionDirection>('BUY_CONCESSION');
  const [targetNationId, setTargetNationId] = useState<string>('');
  const [offerResource, setOfferResource] = useState<ResourceType | null>(null);
  const [durationYears, setDurationYears] = useState<ConcessionDurationYears>(10);
  const [offerPct, setOfferPct] = useState<number>(100);

  const market = useMemo(
    () => computeGlobalProductMarket(territories, nations, wars),
    [territories, nations, wars]
  );

  const countries = useMemo(
    () => computeTradeCountryRankings(market, nations, relations, wars, playerNation.id),
    [market, nations, relations, wars, playerNation.id]
  );

  const playerConcessions = useMemo(
    () =>
      getAllTradeConcessions(nations).filter(
        (c) => c.grantorNationId === playerNation.id || c.holderNationId === playerNation.id
      ),
    [nations, playerNation.id]
  );

  const concessionCashflow = useMemo(
    () => computeNationConcessionCashflow(playerNation.id, nations, wars, blockadeRatio),
    [playerNation.id, nations, wars, blockadeRatio]
  );

  const activeMarketEntry = useMemo(() => {
    if (market.length === 0) return null;
    if (selectedResource) {
      const found = market.find((m) => m.resource === selectedResource);
      if (found) return found;
    }
    return market[0];
  }, [market, selectedResource]);

  const foreignCountries = useMemo(
    () => countries.filter((c) => c.nationId !== playerNation.id),
    [countries, playerNation.id]
  );

  const effectiveTargetId = useMemo(() => {
    if (targetNationId && nations[targetNationId] && !nations[targetNationId].isEliminated) {
      return targetNationId;
    }
    const nonWarForeign = foreignCountries.find((c) => !c.isAtWarWithPlayer);
    return nonWarForeign?.nationId || foreignCountries[0]?.nationId || '';
  }, [targetNationId, nations, foreignCountries]);

  const availableOfferResources = useMemo(() => {
    const grantorId =
      direction === 'BUY_CONCESSION' ? effectiveTargetId : playerNation.id;
    const produced = market.filter((m) =>
      m.producers.some((p) => p.nationId === grantorId)
    );
    return produced.length > 0 ? produced : market;
  }, [direction, effectiveTargetId, playerNation.id, market]);

  const effectiveOfferResource: ResourceType = useMemo(() => {
    if (
      offerResource &&
      availableOfferResources.some((m) => m.resource === offerResource)
    ) {
      return offerResource;
    }
    return availableOfferResources[0]?.resource || activeMarketEntry?.resource || 'TAHIL';
  }, [offerResource, availableOfferResources, activeMarketEntry]);

  const offerEvaluation = useMemo(() => {
    const target = effectiveTargetId ? nations[effectiveTargetId] : undefined;
    if (!target) return null;
    return evaluateTradeConcessionOffer({
      direction,
      resource: effectiveOfferResource,
      playerNation,
      targetNation: target,
      durationYears,
      offerMultiplier: offerPct / 100,
      market,
      relations,
      wars,
      nations,
    });
  }, [
    effectiveTargetId,
    nations,
    direction,
    effectiveOfferResource,
    playerNation,
    durationYears,
    offerPct,
    market,
    relations,
    wars,
  ]);

  const jumpToConcessionOffer = (
    nationId: string,
    res?: ResourceType,
    dir: TradeConcessionDirection = 'BUY_CONCESSION'
  ) => {
    sound.playClick();
    setDirection(dir);
    setTargetNationId(nationId);
    if (res) setOfferResource(res);
    setOfferPct(100);
    setSubTab('OFFERS');
  };

  const netMonthlyConcession =
    (concessionCashflow.concessionIncome - concessionCashflow.concessionOutflow) * 30;

  return (
    <div
      data-testid="trade-concessions-hub"
      className="bg-[#14100c] border border-[#caa15a]/40 rounded-xl p-2 space-y-1.5"
    >
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#caa15a]/20">
        <h3 className="text-[11px] font-display font-bold text-[#f3ead7] flex items-center gap-1.5 min-w-0">
          <AoH3GlyphSvg name="globe" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
          <span className="truncate">Ürün Pazarı &amp; İmtiyazlar</span>
        </h3>
        <div className="text-[10px] font-mono-num text-[#b8a990] shrink-0">
          {market.length} Ürün · {playerConcessions.length} İmtiyaz
          {netMonthlyConcession !== 0 && (
            <span
              className={`ml-1.5 font-bold ${
                netMonthlyConcession > 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              ({netMonthlyConcession > 0 ? '+' : ''}
              {netMonthlyConcession.toLocaleString('tr-TR')}/ay)
            </span>
          )}
        </div>
      </div>

      {/* 4-Subtab Switcher: Ürünler · Ülkeler · Teklifler · İmtiyazlar */}
      <div
        role="tablist"
        aria-label="Ticaret ve İmtiyaz Sekmeleri"
        className="grid grid-cols-4 gap-1 bg-[#120e0a] p-0.5 rounded-lg border border-[#caa15a]/25"
      >
        {(
          [
            { id: 'PRODUCTS', label: 'Ürünler', testId: 'trade-subtab-products' },
            { id: 'COUNTRIES', label: 'Ülkeler', testId: 'trade-subtab-countries' },
            { id: 'OFFERS', label: 'Teklifler', testId: 'trade-subtab-offers' },
            {
              id: 'CONCESSIONS',
              label:
                playerConcessions.length > 0
                  ? `İmtiyaz (${playerConcessions.length})`
                  : 'İmtiyazlar',
              testId: 'trade-subtab-concessions',
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            data-testid={tab.testId}
            onClick={() => {
              sound.playClick();
              setSubTab(tab.id);
            }}
            className={`min-h-[30px] px-1 py-0.5 rounded-md text-[10.5px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === tab.id
                ? 'bg-[#caa15a] text-[#14100c] shadow'
                : 'text-[#d8cbb5] hover:text-[#faf3e3]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SUBTAB 1: ÜRÜNLER */}
      {subTab === 'PRODUCTS' && activeMarketEntry && (
        <div className="space-y-1.5" data-testid="trade-products-view">
          <div className="flex gap-1 overflow-x-auto pb-0.5">
            {market.map((entry) => {
              const isSelected = entry.resource === activeMarketEntry.resource;
              return (
                <button
                  key={entry.resource}
                  type="button"
                  data-testid={`trade-product-btn-${entry.resource}`}
                  onClick={() => {
                    sound.playClick();
                    setSelectedResource(entry.resource);
                  }}
                  className={`min-h-[28px] px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#2a2117] border-[#e0b86e] text-[#faf3e3]'
                      : 'bg-[#18130e] border-[#caa15a]/25 text-[#c9bba3] hover:text-[#faf3e3]'
                  }`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span>{entry.shortName}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px] text-[#c9bba3]">
            <span className="font-bold text-[#f3ead7] truncate">
              {activeMarketEntry.label} ·{' '}
              <span className="font-mono-num font-normal text-[#b8a990]">
                {activeMarketEntry.totalProvinces} Eyalet
              </span>
            </span>
            {activeMarketEntry.warAffectedPct > 0 && (
              <span className="font-mono-num text-amber-300 font-semibold shrink-0">
                %{activeMarketEntry.warAffectedPct} Savaşta
              </span>
            )}
          </div>

          <TradeProductPieChart
            productShortName={activeMarketEntry.shortName}
            productColor={activeMarketEntry.color}
            slices={activeMarketEntry.pieSlices}
            playerNationId={playerNation.id}
            playerSharePct={
              activeMarketEntry.producers.find((p) => p.nationId === playerNation.id)
                ?.sharePct ?? 0
            }
          />

          <div className="space-y-1 max-h-[210px] overflow-y-auto pr-0.5">
            {activeMarketEntry.producers.slice(0, 8).map((prod) => {
              const isPlayer = prod.nationId === playerNation.id;
              return (
                <div
                  key={prod.nationId}
                  className="rounded-lg bg-[#19140f] border border-[#caa15a]/20 px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <NationFlagCanvasBadge
                      nationId={prod.nationId}
                      flagCode={prod.flagCode}
                      color={prod.color}
                      width={22}
                      height={15}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#faf3e3] truncate">
                        {prod.nationName}
                        {isPlayer ? ' (Sen)' : ''}
                      </div>
                      <div className="text-[10px] font-mono-num text-[#b8a990]">
                        {prod.provinceCount} Ey. · %{prod.sharePct.toFixed(1)} · ~
                        {(prod.estimatedDailyTransferGold * 30).toLocaleString('tr-TR')} A/ay
                      </div>
                    </div>
                  </div>

                  {!isPlayer && (
                    <button
                      type="button"
                      disabled={prod.hasActiveConcession}
                      onClick={() =>
                        jumpToConcessionOffer(
                          prod.nationId,
                          activeMarketEntry.resource,
                          'BUY_CONCESSION'
                        )
                      }
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 whitespace-nowrap transition-colors ${
                        prod.hasActiveConcession
                          ? 'bg-[#211b15] text-[#8c7f6a] border border-[#caa15a]/15 cursor-not-allowed'
                          : 'bg-[#292016] hover:bg-[#382b1d] text-[#e0b86e] border border-[#caa15a]/45 cursor-pointer'
                      }`}
                    >
                      {prod.hasActiveConcession ? 'Aktif' : 'İmtiyaz Al'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 2: ÜLKELER */}
      {subTab === 'COUNTRIES' && (
        <div className="space-y-1.5 max-h-[320px] overflow-y-auto pr-0.5" data-testid="trade-countries-view">
          {countries.slice(0, 14).map((c) => {
            const isPlayer = c.nationId === playerNation.id;
            return (
              <div
                key={c.nationId}
                className="rounded-lg bg-[#19140f] border border-[#caa15a]/20 px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <NationFlagCanvasBadge
                    nationId={c.nationId}
                    flagCode={c.flagCode}
                    color={c.color}
                    width={24}
                    height={16}
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[11px] font-bold text-[#faf3e3] truncate">
                      {c.nationName}
                      {isPlayer ? ' (Sen)' : ''}
                    </div>
                    <div className="text-[10px] font-mono-num text-[#b8a990] truncate">
                      {c.topResources.map((r) => `${r.label} %${r.sharePct.toFixed(0)}`).join(' · ')}
                      {!isPlayer && (
                        <>
                          {' · '}
                          <span
                            className={
                              c.isAtWarWithPlayer
                                ? 'text-rose-400 font-semibold'
                                : c.isEmbargoedWithPlayer
                                ? 'text-amber-300 font-semibold'
                                : c.relationScore >= 15
                                ? 'text-emerald-400'
                                : 'text-[#c9bba3]'
                            }
                          >
                            {c.isAtWarWithPlayer
                              ? 'Savaşta'
                              : c.isEmbargoedWithPlayer
                              ? 'Ambargo'
                              : `İlişki ${c.relationScore >= 0 ? '+' : ''}${Math.round(c.relationScore)}`}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {!isPlayer && (
                  <button
                    type="button"
                    disabled={c.isAtWarWithPlayer || c.isEmbargoedWithPlayer}
                    onClick={() =>
                      jumpToConcessionOffer(
                        c.nationId,
                        c.topResources[0]?.resource,
                        'BUY_CONCESSION'
                      )
                    }
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 whitespace-nowrap transition-colors ${
                      c.isAtWarWithPlayer || c.isEmbargoedWithPlayer
                        ? 'bg-[#211b15] text-[#857865] border border-[#caa15a]/15 cursor-not-allowed'
                        : 'bg-[#292016] hover:bg-[#382b1d] text-[#e0b86e] border border-[#caa15a]/45 cursor-pointer'
                    }`}
                  >
                    İmtiyaz
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* SUBTAB 3: TEKLİFLER */}
      {subTab === 'OFFERS' && (
        <TradeConcessionOfferBuilder
          direction={direction}
          onChangeDirection={(dir) => {
            setDirection(dir);
            setOfferPct(100);
          }}
          effectiveTargetId={effectiveTargetId}
          onChangeTargetNationId={setTargetNationId}
          foreignCountries={foreignCountries}
          effectiveOfferResource={effectiveOfferResource}
          onChangeOfferResource={setOfferResource}
          availableOfferResources={availableOfferResources}
          durationYears={durationYears}
          onChangeDurationYears={setDurationYears}
          offerPct={offerPct}
          onChangeOfferPct={setOfferPct}
          offerEvaluation={offerEvaluation}
          onSubmitOffer={() => {
            const ok = proposeTradeConcession({
              direction,
              resource: effectiveOfferResource,
              targetNationId: effectiveTargetId,
              durationYears,
              offerMultiplier: offerPct / 100,
            });
            if (ok) setSubTab('CONCESSIONS');
          }}
        />
      )}

      {/* SUBTAB 4: AKTİF İMTİYAZLAR */}
      {subTab === 'CONCESSIONS' && (
        <ActiveConcessionsList
          concessions={playerConcessions}
          playerNationId={playerNation.id}
          nations={nations}
          tick={tick}
          blockadeRatio={blockadeRatio}
          onCancelConcession={cancelTradeConcession}
          onStartNewOffer={() => setSubTab('OFFERS')}
        />
      )}
    </div>
  );
};
