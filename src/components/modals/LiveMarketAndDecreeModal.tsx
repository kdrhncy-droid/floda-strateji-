import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Coins,
  Flame,
  ScrollText,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  checkNationEmbargoCapability,
  computeNationCommodityBalance,
} from '../../engine/economy/liveCommodityMarketEngine';
import { computeWorldPowerRankings } from '../../engine/worldRankings';
import { useAiDiplomacyStore } from '../../store/useAiDiplomacyStore';
import { useGameStore } from '../../store/useGameStore';
import type { ResourceType } from '../../types/game';
import { cleanNationName } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { NationalDecreeAndFactionsTab } from './NationalDecreeAndFactionsTab';

interface LiveMarketAndDecreeModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'MARKET' | 'EMBARGO' | 'DECREE';
}

const DISPLAY_RESOURCES: ResourceType[] = [
  'PETROL',
  'DOGALGAZ',
  'TAHIL',
  'DEMIR_CELIK',
  'YARI_ILETKEN',
  'ALTIN',
  'NADIR_TOPRAK',
  'KOMUR',
  'BAKIR',
];

export const LiveMarketAndDecreeModal: React.FC<
  LiveMarketAndDecreeModalProps
> = ({ isOpen, onClose, initialTab = 'MARKET' }) => {
  const [activeTab, setActiveTab] = useState<'MARKET' | 'EMBARGO' | 'DECREE'>(
    initialTab
  );

  const playerNationId = useGameStore((s) => s.playerNationId);
  const gameMode = useGameStore((s) => s.gameMode);
  const nations = useGameStore((s) => s.nations);
  const territories = useGameStore((s) => s.territories);
  const relations = useGameStore((s) => s.relations);
  const wars = useGameStore((s) => s.wars);
  const diplomaticAction = useGameStore((s) => s.diplomaticAction);

  const discountContracts = useAiDiplomacyStore(
    (s) => s.resourceDiscountContracts
  );

  const { marketSummary, rankings, playerEmbargoCap, top15Powers } =
    useMemo(() => {
      const summary = computeNationCommodityBalance(
        playerNationId,
        nations,
        territories,
        relations,
        wars,
        discountContracts
      );
      const allRankings = computeWorldPowerRankings(
        nations,
        territories,
        [],
        gameMode
      );
      const cap = checkNationEmbargoCapability(playerNationId, allRankings);
      return {
        marketSummary: summary,
        rankings: allRankings,
        playerEmbargoCap: cap,
        top15Powers: allRankings.slice(0, 15),
      };
    }, [
      playerNationId,
      gameMode,
      nations,
      territories,
      relations,
      wars,
      discountContracts,
    ]);

  if (!isOpen) return null;

  const playerNation = nations[playerNationId];
  const cleanPlayer = playerNation
    ? cleanNationName(playerNation.name)
    : 'Devletimiz';

  return (
    <div
      data-testid="live-market-and-decree-modal"
      className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-5xl max-h-[90vh] rounded-2xl bg-[#16120e] border-2 border-[#c89d54]/70 shadow-2xl flex flex-col overflow-hidden text-[#f3ead7]">
        <header className="px-4 py-3 bg-gradient-to-r from-[#221a12] via-[#1b150e] to-[#221a12] border-b border-[#c89d54]/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-5 h-5 text-[#e0bc78] shrink-0" />
            <div>
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#faf3e3] uppercase tracking-wide">
                Yönetici AI Test Laboratuvarı · Canlı Piyasa, Ambargo &amp; Kararname
              </h2>
              <p className="text-[11px] text-[#b9aa90]">
                Savaşlara bağlı canlı emtia fiyatları, indirimli kaynak anlaşmaları, İlk 15 güç ambargosu ve yapay zeka kararname testi.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-live-market-modal-btn"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            className="w-8 h-8 rounded-lg bg-[#261e15] hover:bg-[#382b1e] border border-[#c89d54]/40 flex items-center justify-center text-[#e0bc78] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="px-4 pt-2.5 pb-2 bg-[#120f0b] border-b border-[#2e251b] flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            data-testid="tab-live-commodity-market"
            onClick={() => {
              sound.playClick();
              setActiveTab('MARKET');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'MARKET'
                ? 'bg-[#c89d54] text-[#14100c] border-[#f0d9a6]'
                : 'bg-[#1c1610] text-[#cfc3ae] border-[#3a3023] hover:border-[#c89d54]/60'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>Canlı Emtia Piyasası &amp; Savaş Şokları</span>
          </button>

          <button
            type="button"
            data-testid="tab-top15-embargo"
            onClick={() => {
              sound.playClick();
              setActiveTab('EMBARGO');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'EMBARGO'
                ? 'bg-[#c89d54] text-[#14100c] border-[#f0d9a6]'
                : 'bg-[#1c1610] text-[#cfc3ae] border-[#3a3023] hover:border-[#c89d54]/60'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>İlk 15 Küresel Güç Ambargo Masası</span>
          </button>

          <button
            type="button"
            data-testid="tab-national-decree"
            onClick={() => {
              sound.playClick();
              setActiveTab('DECREE');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'DECREE'
                ? 'bg-[#c89d54] text-[#14100c] border-[#f0d9a6]'
                : 'bg-[#1c1610] text-[#cfc3ae] border-[#3a3023] hover:border-[#c89d54]/60'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>Serbest Ulusal Kararname</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'MARKET' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-[#1c1610] border border-emerald-500/35 p-3">
                  <div className="text-[11px] text-[#a99b84]">Günlük İhracat Kazancı</div>
                  <div className="text-base font-extrabold text-emerald-300 font-mono-num mt-0.5">
                    +{marketSummary.totalDailyExportRevenue} Altın/gün
                  </div>
                  <div className="text-[10px] text-[#8f826d] mt-0.5">Fazla üretilen kaynakların satışından</div>
                </div>
                <div className="rounded-xl bg-[#1c1610] border border-rose-500/35 p-3">
                  <div className="text-[11px] text-[#a99b84]">Günlük İthalat Gideri</div>
                  <div className="text-base font-extrabold text-rose-300 font-mono-num mt-0.5">
                    -{marketSummary.totalDailyImportCost} Altın/gün
                  </div>
                  <div className="text-[10px] text-[#8f826d] mt-0.5">Eksik stratejik kaynak tedarik maliyeti</div>
                </div>
                <div className="rounded-xl bg-[#1c1610] border border-[#e0bc78]/45 p-3">
                  <div className="text-[11px] text-[#a99b84]">İndirimli Anlaşma Kazancı</div>
                  <div className="text-base font-extrabold text-[#e0bc78] font-mono-num mt-0.5">
                    +{marketSummary.totalDailyDiscountSavings} Altın/gün
                  </div>
                  <div className="text-[10px] text-[#8f826d] mt-0.5">İkili lider pazarlığı indirim tasarrufu</div>
                </div>
                <div className="rounded-xl bg-[#1c1610] border border-amber-500/35 p-3">
                  <div className="text-[11px] text-[#a99b84]">Ambargo Karaborsa Yükü</div>
                  <div className="text-base font-extrabold text-amber-300 font-mono-num mt-0.5">
                    -{marketSummary.embargoBlackMarketSurchargeGold} Altın/gün
                  </div>
                  <div className="text-[10px] text-[#8f826d] mt-0.5">İlk-15 ambargolarının ek maliyeti</div>
                </div>
              </div>

              {(marketSummary.hasStrategicFuelShortage ||
                marketSummary.hasStrategicFoodShortage) && (
                <div className="rounded-xl bg-rose-950/70 border border-rose-500/60 p-3 flex items-center gap-2.5 text-xs text-rose-200">
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                  <div>
                    <strong className="font-extrabold">STRATEJİK KAYNAK KITLIĞI UYARISI: </strong>
                    <span>
                      {marketSummary.hasStrategicFuelShortage
                        ? 'Ham Petrol açığı ve ağır ambargo/hazine yetersizliği nedeniyle ordularınız yakıt darboğazı yaşıyor! '
                        : ''}
                      {marketSummary.hasStrategicFoodShortage
                        ? 'Tahıl açığı nedeniyle şehirlerde gıda sıkıntısı baş gösterdi!'
                        : ''}{' '}
                      Üretici ülkelerle (ör. İran, Rusya) lider sohbetinden indirimli kaynak anlaşması imzalayın.
                    </span>
                  </div>
                </div>
              )}

              {discountContracts.length > 0 && (
                <div className="rounded-xl bg-[#1b2418] border border-emerald-500/45 p-3 space-y-1.5">
                  <div className="text-xs font-extrabold text-emerald-300">
                    Aktif İkili İndirimli Kaynak Antlaşmalarınız
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {discountContracts.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg bg-[#121810] border border-emerald-500/30 px-3 py-2 text-xs flex items-center justify-between"
                      >
                        <div>
                          <span className="font-bold text-[#faf3e3]">
                            {c.supplierNationName} → {c.resourceLabel}
                          </span>
                          <div className="text-[11px] text-emerald-300">
                            Piyasa: {c.baseMarketPrice}$ yerine Anlaşmalı:{' '}
                            <strong>{c.agreedUnitPrice}$</strong> (-%{c.discountPct})
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl bg-[#120e0a] border border-[#342a1e] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#1d1710] border-b border-[#342a1e] flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#e0bc78]">
                    {cleanPlayer} Stratejik Kaynak Üretim, Tüketim ve İthalat/İhracat Bilançosu
                  </span>
                  <span className="text-[11px] text-[#a99b84]">
                    Net Bilanço:{' '}
                    <strong
                      className={
                        marketSummary.netDailyCommodityBalance >= 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }
                    >
                      {marketSummary.netDailyCommodityBalance >= 0 ? '+' : ''}
                      {marketSummary.netDailyCommodityBalance} Altın/gün
                    </strong>
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#17120d] text-[11px] text-[#a99b84] border-b border-[#2b2218]">
                      <tr>
                        <th className="py-2 px-3">Emtia</th>
                        <th className="py-2 px-3">Üretim</th>
                        <th className="py-2 px-3">Tüketim</th>
                        <th className="py-2 px-3">Durum</th>
                        <th className="py-2 px-3">Canlı Piyasa</th>
                        <th className="py-2 px-3">Sizin Alım Fiyatınız</th>
                        <th className="py-2 px-3">Günlük Etki</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#241c14]">
                      {marketSummary.lineItems.map((item) => (
                        <tr key={item.resource} className="hover:bg-[#1b150f]">
                          <td className="py-2 px-3 font-bold text-[#faf3e3]">{item.label}</td>
                          <td className="py-2 px-3 font-mono-num">{item.producedUnits} br</td>
                          <td className="py-2 px-3 font-mono-num">{item.consumedUnits} br</td>
                          <td className="py-2 px-3 font-mono-num">
                            {item.netUnits >= 0 ? (
                              <span className="text-emerald-300 font-bold">+{item.netUnits} İhracat Fazlası</span>
                            ) : (
                              <span className="text-rose-300 font-bold">{item.netUnits} İthalat Açığı</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono-num text-[#e0bc78]">{item.liveMarketPrice}$</td>
                          <td className="py-2 px-3 font-mono-num">
                            <span>{item.effectiveImportPrice}$</span>
                            {item.activeDiscountSupplier && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-[10px] text-emerald-300">
                                {item.activeDiscountSupplier} İndirimi
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono-num font-bold">
                            {item.dailyExportIncome > 0 ? (
                              <span className="text-emerald-300">+{item.dailyExportIncome} Altın</span>
                            ) : item.dailyImportCost > 0 ? (
                              <span className="text-rose-300">-{item.dailyImportCost} Altın</span>
                            ) : (
                              <span className="text-[#8f826d]">Dengede</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl bg-[#120e0a] border border-[#342a1e] p-3 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#e0bc78]">
                  <Flame className="w-4 h-4 text-amber-400" />
                  <span>Küresel Savaşlara Bağlı Canlı Emtia Borsası (Savaş Çıkan Bölgenin Kaynağı Pahalanır)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {DISPLAY_RESOURCES.map((res) => {
                    const q = marketSummary.quotes[res];
                    if (!q) return null;
                    return (
                      <div
                        key={res}
                        className="rounded-lg bg-[#1a140e] border border-[#33281d] p-2.5 flex flex-col justify-between gap-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#faf3e3]">{q.label}</span>
                          <div className="flex items-center gap-1.5 font-mono-num">
                            <span className="text-xs font-extrabold text-[#e0bc78]">{q.livePrice}$</span>
                            {q.changePct > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-950/90 border border-rose-500/50 text-[10px] font-bold text-rose-300">
                                +%{q.changePct} Savaş Şoku
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-[10px] font-bold text-emerald-300">
                                Stabil
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-[10.5px] text-[#b5a68e] leading-snug">{q.warShockReason}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'EMBARGO' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#1c1610] border border-[#c89d54]/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs sm:text-sm font-extrabold text-[#faf3e3]">
                    {cleanPlayer} Küresel Güç Sıralaması: #{playerEmbargoCap.rank}
                  </div>
                  <p className="text-xs text-[#c7b89e]">
                    {playerEmbargoCap.allowed
                      ? `İlk 15 Küresel Güç içerisindesiniz! Uyguladığınız ambargolar hedef ülkeye "${playerEmbargoCap.tierLabel}" seviyesinde (+%${playerEmbargoCap.importSurchargePct} karaborsa ithalat darbesi) ağır ekonomik hasar verir.`
                      : playerEmbargoCap.reason}
                  </p>
                </div>
                <span
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border ${
                    playerEmbargoCap.allowed
                      ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                      : 'bg-rose-950/80 border-rose-500/50 text-rose-300'
                  }`}
                >
                  {playerEmbargoCap.allowed
                    ? `Ambargo Yetkisi Aktif (${playerEmbargoCap.tierLabel})`
                    : 'İlk 15 Dışı (Ambargo Uygulayamaz)'}
                </span>
              </div>

              <div className="rounded-xl bg-[#120e0a] border border-[#342a1e] p-3 space-y-2">
                <div className="text-xs font-extrabold text-rose-300">
                  Devletinize Uygulanan Aktif İlk-15 Güç Ambargoları ({marketSummary.activeEmbargoesOnNation.length})
                </div>
                {marketSummary.activeEmbargoesOnNation.length === 0 ? (
                  <p className="text-xs text-[#9b8e78]">
                    Şu anda İlk 15 küresel güçten devletinize uygulanan aktif bir ticaret ambargosu bulunmuyor.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {marketSummary.activeEmbargoesOnNation.map((emb) => (
                      <div
                        key={emb.embargoingNationId}
                        className="rounded-lg bg-rose-950/40 border border-rose-500/40 p-2.5 text-xs flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-[#faf3e3]">
                            #{emb.embargoingRank} {emb.embargoingNationName}
                          </div>
                          <div className="text-[11px] text-rose-300">
                            {emb.tierLabel} · +%{emb.importSurchargePct} İthalat Maliyeti · -{emb.dailyTradeDrainGold} Altın/gün
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#120e0a] border border-[#342a1e] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#1d1710] border-b border-[#342a1e] text-xs font-extrabold text-[#e0bc78]">
                  Küresel İlk 15 Ambargo Gücü Sıralaması &amp; Uygulanabilir Ambargolar
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#17120d] text-[11px] text-[#a99b84] border-b border-[#2b2218]">
                      <tr>
                        <th className="py-2 px-3">Sıra</th>
                        <th className="py-2 px-3">Devlet</th>
                        <th className="py-2 px-3">Ambargo Kademesi</th>
                        <th className="py-2 px-3">Karaborsa Etkisi</th>
                        <th className="py-2 px-3">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#241c14]">
                      {top15Powers.map((entry, idx) => {
                        const n = entry.nation;
                        if (!n) return null;
                        const rank = idx + 1;
                        const cap = checkNationEmbargoCapability(n.id, rankings);
                        const relKey = [playerNationId, n.id].sort().join('_');
                        const rel = relations[relKey];
                        const playerEmbargoingTarget = Boolean(
                          rel?.embargoingNationIds?.includes(playerNationId)
                        );
                        return (
                          <tr key={n.id} className="hover:bg-[#1b150f]">
                            <td className="py-2 px-3 font-mono-num font-bold text-[#e0bc78]">#{rank}</td>
                            <td className="py-2 px-3 font-bold text-[#faf3e3]">
                              {cleanNationName(n.name)}
                              {n.id === playerNationId && (
                                <span className="ml-1.5 text-[10px] text-emerald-300">(Siz)</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-[#d5c7b0]">{cap.tierLabel}</td>
                            <td className="py-2 px-3 font-mono-num text-rose-300 font-bold">
                              +%{cap.importSurchargePct} İthalat Darbesi
                            </td>
                            <td className="py-2 px-3">
                              {n.id !== playerNationId && playerEmbargoCap.allowed && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    diplomaticAction(n.id, 'EMBARGO');
                                  }}
                                  className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer border ${
                                    playerEmbargoingTarget
                                      ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                                      : 'bg-rose-950/70 border-rose-500/50 text-rose-200 hover:bg-rose-900/80'
                                  }`}
                                >
                                  {playerEmbargoingTarget ? 'Ambargoyu Kaldır' : 'Ambargo Uygula'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'DECREE' && (
            <NationalDecreeAndFactionsTab cleanPlayer={cleanPlayer} />
          )}
        </div>
      </div>
    </div>
  );
};
