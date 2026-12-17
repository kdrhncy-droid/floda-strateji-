import React, { useEffect, useMemo, useRef } from 'react';
import {
  Anchor, Building2, Check, Coins, Crown, FlaskConical, Globe, Hammer, Handshake, Landmark,
  ScrollText, Shield, ShieldAlert, Sparkles, Swords, UserPlus, Users, X,
} from 'lucide-react';
import type { BottomDrawerTab, BuildingType, Nation } from '../../types/game';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { sound } from '../../utils/soundEngine';
import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import type {
  ParchmentAlertCategory,
  ParchmentAlertItem,
  ParchmentAlertKind,
  ParchmentAlertSummary,
} from './parchmentAlertBuilders';

export {
  buildImperialParchmentAlerts,
  type BuildParchmentAlertsInput,
  type ParchmentAlertCategory,
  type ParchmentAlertItem,
  type ParchmentAlertKind,
  type ParchmentAlertSummary,
} from './parchmentAlertBuilders';

interface ImperialParchmentHubProps {
  open: boolean;
  summary: ParchmentAlertSummary;
  territoryCount: number;
  nations: Record<string, Nation>;
  onClose: () => void;
  onFocusTerritory: (territoryId: string, coords?: [number, number]) => void;
  onOpenConstructionForProvince: (
    territoryId: string,
    building: BuildingType,
    coords?: [number, number]
  ) => void;
  onDismissNavalBlockade: () => void;
  onDismissSupplyOverflow: () => void;
  onDismissEnemyWarJustification: () => void;
  onInspectNation: (nationId: string) => void;
  onOpenWarForIncident: (nationId: string) => void;
  onDismissIncident: (key: string, tick: number) => void;
  onRespondOffer: (accept: boolean, offerId: string) => void;
  onOpenCasusBelliChoice: (justificationId: string) => void;
  onCancelWarJustification: (justificationId: string) => void;
  onOpenAssimilationScreen: () => void;
  onBatchAssimilateNow: () => void;
  onOpenCouncilAdvisors: () => void;
  onOpenLegacyModal: () => void;
  onOpenAdvantages: () => void;
  onOpenTechTree: () => void;
  onOpenFormables: () => void;
  onOpenPlayerInvestments: () => void;
  onOpenManpowerModal: () => void;
  onSetActiveTab: (tab: BottomDrawerTab) => void;
}

const CATEGORY_ORDER: Array<{
  key: ParchmentAlertCategory;
  label: string;
  accentClass: string;
}> = [
  { key: 'URGENT', label: 'Acil Durumlar', accentClass: 'text-rose-300' },
  { key: 'DIPLOMACY', label: 'Diplomasi & Savaş', accentClass: 'text-[#f3d48c]' },
  { key: 'STATE', label: 'Divan, Miras & Medeniyet', accentClass: 'text-[#e0b86e]' },
  {
    key: 'OPPORTUNITIES',
    label: 'Yatırımlar & Geliştirmeler',
    accentClass: 'text-emerald-300',
  },
];

function renderItemIcon(kind: ParchmentAlertKind) {
  switch (kind) {
    case 'SUPPLY_LINE_THREAT':
    case 'NATIONAL_SUPPLY_OVERAGE':
    case 'SUPPLY_OVERFLOW':
    case 'ENEMY_WAR_JUSTIFICATION':
      return <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" />;
    case 'NAVAL_BLOCKADE':
      return <Anchor className="w-4 h-4 text-rose-300 shrink-0" />;
    case 'DIPLOMATIC_INCIDENT':
      return <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />;
    case 'DIPLOMATIC_OFFER':
      return <Handshake className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'PLAYER_WAR_JUSTIFICATION':
      return <Swords className="w-4 h-4 text-amber-300 shrink-0" />;
    case 'POST_PEACE_ASSIMILATION':
      return <Landmark className="w-4 h-4 text-[#e0b86e] shrink-0" />;
    case 'MISSING_ADVISORS':
      return <UserPlus className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'LEGACY_READY':
      return <Crown className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'TECH_ADVANTAGE_READY':
      return <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />;
    case 'IDLE_RESEARCH':
      return <FlaskConical className="w-4 h-4 text-sky-300 shrink-0" />;
    case 'FORMABLE_READY':
      return <Shield className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'PERMANENT_INVESTMENT':
      return <Building2 className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'ARMY_MODERNIZATION':
      return <Swords className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'NAVY_MODERNIZATION':
      return <Anchor className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'REFORM_AVAILABLE':
      return <ScrollText className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'TREASURY_DEVELOPMENT':
      return <Coins className="w-4 h-4 text-[#f3d48c] shrink-0" />;
    case 'BUILDING_COMPLETED':
      return <Hammer className="w-4 h-4 text-emerald-300 shrink-0" />;
    case 'WORLD_NEWS':
      return <Globe className="w-4 h-4 text-sky-300 shrink-0" />;
  }
}

export const ImperialParchmentHub: React.FC<ImperialParchmentHubProps> = ({
  open,
  summary,
  territoryCount,
  nations,
  onClose,
  onFocusTerritory,
  onOpenConstructionForProvince,
  onDismissNavalBlockade,
  onDismissSupplyOverflow,
  onDismissEnemyWarJustification,
  onInspectNation,
  onOpenWarForIncident,
  onDismissIncident,
  onRespondOffer,
  onOpenCasusBelliChoice,
  onCancelWarJustification,
  onOpenAssimilationScreen,
  onBatchAssimilateNow,
  onOpenCouncilAdvisors,
  onOpenLegacyModal,
  onOpenAdvantages,
  onOpenTechTree,
  onOpenFormables,
  onOpenPlayerInvestments,
  onOpenManpowerModal,
  onSetActiveTab,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (
        target.closest('[data-testid="hud-parchment-btn"]') ||
        target.closest('[data-testid="hud-parchment-landscape-btn"]')
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, onClose]);

  const grouped = useMemo(() => {
    const map: Record<ParchmentAlertCategory, ParchmentAlertItem[]> = {
      URGENT: [],
      DIPLOMACY: [],
      STATE: [],
      OPPORTUNITIES: [],
    };
    for (const item of summary.items) {
      map[item.category].push(item);
    }
    return map;
  }, [summary.items]);

  if (!open) return null;

  return (
    <aside
      ref={panelRef}
      role="dialog"
      aria-label="Devlet Parşömeni — Görevler ve Bildirimler"
      data-testid="imperial-parchment-hub"
      onWheel={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      className="fixed top-[calc(env(safe-area-inset-top,0px)+6.35rem)] sm:top-[58px] left-2 sm:left-3 z-[64] w-[min(calc(100vw-1rem),400px)] max-h-[calc(100dvh-10.75rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[min(74dvh,560px)] [@media(max-height:540px)_and_(orientation:landscape)]:top-[calc(env(safe-area-inset-top,0px)+3.05rem)] [@media(max-height:540px)_and_(orientation:landscape)]:left-[4.55rem] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-3.75rem-env(safe-area-inset-bottom,0px))] flex flex-col rounded-xl border border-[#caa15a]/75 bg-gradient-to-b from-[#211910]/98 via-[#17120c]/98 to-[#110d09]/98 shadow-[0_22px_54px_rgba(0,0,0,0.88)] text-[#f3ead7] pointer-events-auto overflow-hidden"
    >
      {/* Antique brass & vellum scroll header */}
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#2c2115] via-[#241b11] to-[#1a140d] border-b border-[#caa15a]/45 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <AoH3PaintedEmblem id="notif_scroll" size="sm" />
          <div className="min-w-0">
            <h2 className="font-display text-xs sm:text-[13px] font-bold tracking-[0.06em] uppercase text-[#f6e3b6] truncate">
              Bildirimler &amp; Devlet Gündemi
            </h2>
            <p className="text-[10.5px] text-[#b9a98e] font-mono-num truncate">
              {territoryCount} Eyalet · {summary.totalCount} Bekleyen Bildirim
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="close-parchment-hub-btn"
          aria-label="Devlet Parşömenini kapat"
          onClick={() => {
            sound.playClick();
            onClose();
          }}
          className="w-7 h-7 rounded-lg bg-black/35 hover:bg-[#33271a] border border-[#caa15a]/35 text-[#cbbba2] hover:text-[#faf2e2] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable categorized items */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] px-3 py-2.5 space-y-3 custom-scrollbar">
        {summary.totalCount === 0 ? (
          <div
            data-testid="parchment-empty-state"
            className="py-8 px-4 text-center space-y-2"
          >
            <AoH3PaintedEmblem id="notif_scroll" size="lg" className="mx-auto" />
            <div className="text-xs font-bold text-[#e5d8bf]">
              Devlet İşleri Yolunda
            </div>
            <p className="text-[11px] text-[#a7977e] leading-relaxed">
              Bekleyen uyarı, diplomatik teklif veya acil görev bulunmuyor.
            </p>
          </div>
        ) : (
          CATEGORY_ORDER.map(({ key, label, accentClass }) => {
            const list = grouped[key];
            if (list.length === 0) return null;
            return (
              <section key={key} className="space-y-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span
                    className={`text-[10px] font-display font-bold uppercase tracking-[0.12em] ${accentClass}`}
                  >
                    {label}
                  </span>
                  <span className="text-[10px] font-mono-num text-[#9f8f75]">
                    {list.length}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {list.map((item) => {
                    const flagNation = item.flagNationId
                      ? nations[item.flagNationId]
                      : undefined;
                    return (
                      <div
                        key={item.id}
                        data-testid={`parchment-item-${item.kind}`}
                        className={`rounded-lg border px-2.5 py-2 transition-colors ${
                          item.category === 'URGENT'
                            ? 'bg-[#251213]/85 border-rose-500/45'
                            : 'bg-[#1b150f]/90 border-[#caa15a]/28 hover:border-[#caa15a]/50'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <div className="mt-0.5 shrink-0">
                            {flagNation ? (
                              <NationFlagCanvasBadge
                                nationId={flagNation.id}
                                flagCode={flagNation.flagCode}
                                color={flagNation.color}
                                width={26}
                                height={18}
                              />
                            ) : (
                              renderItemIcon(item.kind)
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[11.5px] font-bold text-[#f6ecd7] leading-snug">
                                {item.title}
                              </span>
                              {item.meta && (
                                <span className="text-[10px] font-mono-num font-semibold text-[#d9ba7b] shrink-0">
                                  {item.meta}
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-[#c7b89e] leading-snug mt-0.5">
                              {item.subtitle}
                            </p>

                            {/* Action row */}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              {item.kind === 'SUPPLY_LINE_THREAT' &&
                                item.territoryId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onFocusTerritory(
                                        item.territoryId!,
                                        item.territoryCoords
                                      );
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-rose-700/80 hover:bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer"
                                  >
                                    Bölgeye Odaklan
                                  </button>
                                )}

                              {item.kind === 'NATIONAL_SUPPLY_OVERAGE' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onOpenPlayerInvestments();
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#b6892d] hover:bg-[#caa143] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <Hammer className="w-3 h-3" />
                                    <span>Lojistik Yatırımı</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onSetActiveTab('MILITARY');
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/40 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Ordu &amp; İkmal
                                  </button>
                                </>
                              )}

                              {item.kind === 'NAVAL_BLOCKADE' && (
                                <>
                                  {item.territoryId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onFocusTerritory(item.territoryId!);
                                        onClose();
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer"
                                    >
                                      Limana Bak
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onDismissNavalBlockade();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#d7c8ae] text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Okundu
                                  </button>
                                </>
                              )}

                              {item.kind === 'SUPPLY_OVERFLOW' &&
                                item.territoryId && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onOpenConstructionForProvince(
                                          item.territoryId!,
                                          item.suggestedBuilding || 'supplyDepot',
                                          item.territoryCoords
                                        );
                                        onClose();
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-[#b6892d] hover:bg-[#caa143] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <Hammer className="w-3 h-3" />
                                      <span>İkmal İnşa Et</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onFocusTerritory(
                                          item.territoryId!,
                                          item.territoryCoords
                                        );
                                        onClose();
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/40 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer"
                                    >
                                      Odaklan
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onDismissSupplyOverflow();
                                      }}
                                      className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#cbbca3] text-[10.5px] cursor-pointer"
                                    >
                                      Kapat
                                    </button>
                                  </>
                                )}

                              {item.kind === 'ENEMY_WAR_JUSTIFICATION' &&
                                item.nationId && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onInspectNation(item.nationId!);
                                        onDismissEnemyWarJustification();
                                        onClose();
                                      }}
                                      className="px-2.5 py-1 rounded-md bg-rose-700/85 hover:bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer"
                                    >
                                      Diplomasiye Bak
                                    </button>
                                    {item.id.startsWith('enemy-just-alert:') && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          sound.playClick();
                                          onDismissEnemyWarJustification();
                                        }}
                                        className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#d7c8ae] text-[10.5px] cursor-pointer"
                                      >
                                        Anlaşıldı
                                      </button>
                                    )}
                                  </>
                                )}

                              {item.kind === 'DIPLOMATIC_INCIDENT' && item.nationId && (
                                <>
                                  <button type="button" data-testid={`parchment-incident-diplomacy-${item.nationId}`}
                                    onClick={() => { sound.playClick(); onInspectNation(item.nationId!); onClose(); }}
                                    className="min-h-9 px-2.5 py-1 rounded-md bg-[#3a2b19] hover:bg-[#513b20] text-[#f5e3bf] text-[11px] font-bold cursor-pointer">
                                    Diplomasiyi Aç
                                  </button>
                                  <button type="button" data-testid={`parchment-incident-war-${item.nationId}`}
                                    onClick={() => { sound.playClick(); onOpenWarForIncident(item.nationId!); onClose(); }}
                                    className="min-h-9 px-2.5 py-1 rounded-md bg-rose-700/85 hover:bg-rose-600 text-white text-[11px] font-bold cursor-pointer">
                                    Savaş İlanını İncele
                                  </button>
                                  <button type="button" data-testid={`parchment-incident-dismiss-${item.nationId}`}
                                    onClick={() => { sound.playClick(); onDismissIncident(item.id.slice('incident:'.length), item.incidentTick!); }}
                                    className="min-h-9 px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#e5d8c2] text-[11px] cursor-pointer">
                                    Görmezden Gel
                                  </button>
                                </>
                              )}

                              {item.kind === 'DIPLOMATIC_OFFER' && item.offer && (
                                <>
                                  <button
                                    type="button"
                                    data-testid={`parchment-offer-accept-${item.offer.id}`}
                                    onClick={() => {
                                      sound.playClick();
                                      onRespondOffer(true, item.offer!.id);
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Kabul Et</span>
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`parchment-offer-decline-${item.offer.id}`}
                                    onClick={() => {
                                      sound.playClick();
                                      onRespondOffer(false, item.offer!.id);
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#2a1d19] hover:bg-rose-950/90 border border-rose-500/35 text-rose-200 text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Reddet
                                  </button>
                                  {item.nationId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onInspectNation(item.nationId!);
                                        onClose();
                                      }}
                                      className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#e6d8be] text-[10.5px] cursor-pointer"
                                    >
                                      Ülke
                                    </button>
                                  )}
                                </>
                              )}

                              {item.kind === 'PLAYER_WAR_JUSTIFICATION' &&
                                item.justification && (
                                  <>
                                    {item.justification.status === 'READY' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          sound.playClick();
                                          onOpenCasusBelliChoice(
                                            item.justification!.id
                                          );
                                          onClose();
                                        }}
                                        className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                      >
                                        Sebep Seç & İlan Et
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        sound.playClick();
                                        onCancelWarJustification(
                                          item.justification!.id
                                        );
                                      }}
                                      className="px-2 py-1 rounded-md bg-white/8 hover:bg-rose-950/70 text-[#cbbca3] hover:text-rose-200 text-[10.5px] cursor-pointer"
                                    >
                                      İptal
                                    </button>
                                  </>
                                )}

                              {item.kind === 'POST_PEACE_ASSIMILATION' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onBatchAssimilateNow();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                  >
                                    Toplu Asimile Et
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      sound.playClick();
                                      onOpenAssimilationScreen();
                                      onClose();
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/40 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    Yönet
                                  </button>
                                </>
                              )}

                              {item.kind === 'MISSING_ADVISORS' && (
                                <button
                                  type="button"
                                  data-testid="parchment-open-advisors-btn"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenCouncilAdvisors();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                >
                                  Danışman Ata
                                </button>
                              )}

                              {item.kind === 'LEGACY_READY' && (
                                <button
                                  type="button"
                                  data-testid="parchment-open-legacy-btn"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenLegacyModal();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                >
                                  Medeniyet Mirası
                                </button>
                              )}

                              {item.kind === 'TECH_ADVANTAGE_READY' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenAdvantages();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#24374a] hover:bg-[#2d465e] border border-sky-400/50 text-sky-100 text-[10.5px] font-bold cursor-pointer"
                                >
                                  Avantaj Seç
                                </button>
                              )}

                              {item.kind === 'IDLE_RESEARCH' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenTechTree();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#24374a] hover:bg-[#2d465e] border border-sky-400/50 text-sky-100 text-[10.5px] font-bold cursor-pointer"
                                >
                                  Teknoloji Ağacı
                                </button>
                              )}

                              {item.kind === 'FORMABLE_READY' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenFormables();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer"
                                >
                                  Medeniyet Şekillendir
                                </button>
                              )}

                              {item.kind === 'PERMANENT_INVESTMENT' && (
                                <button
                                  type="button"
                                  data-testid="parchment-open-investments-btn"
                                  onClick={() => {
                                    sound.playClick();
                                    onOpenPlayerInvestments();
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-emerald-700/85 hover:bg-emerald-600 text-white text-[10.5px] font-bold cursor-pointer"
                                >
                                  Yatırımları Aç
                                </button>
                              )}

                              {(item.kind === 'ARMY_MODERNIZATION' ||
                                item.kind === 'NAVY_MODERNIZATION') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onSetActiveTab('MILITARY');
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-emerald-700/85 hover:bg-emerald-600 text-white text-[10.5px] font-bold cursor-pointer"
                                >
                                  Ordu & Donanma
                                </button>
                              )}

                              {item.kind === 'REFORM_AVAILABLE' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    sound.playClick();
                                    onSetActiveTab('GOVERNMENT');
                                    onClose();
                                  }}
                                  className="px-2.5 py-1 rounded-md bg-emerald-700/85 hover:bg-emerald-600 text-white text-[10.5px] font-bold cursor-pointer"
                                >
                                  Reformlara Bak
                                </button>
                              )}

                              {item.kind === 'BUILDING_COMPLETED' && item.territoryId && (
                                <>
                                  <button type="button" data-testid={`parchment-building-focus-${item.territoryId}`}
                                    onClick={() => { sound.playClick(); onFocusTerritory(item.territoryId!, item.territoryCoords); if (item.incidentTick !== undefined) onDismissIncident(item.id.slice('building:'.length), item.incidentTick); onClose(); }}
                                    className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer">
                                    Şehre Odaklan
                                  </button>
                                  <button type="button" data-testid={`parchment-building-dismiss-${item.territoryId}`}
                                    onClick={() => { sound.playClick(); if (item.incidentTick !== undefined) onDismissIncident(item.id.slice('building:'.length), item.incidentTick); }}
                                    className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#d7c8ae] text-[10.5px] font-semibold cursor-pointer">
                                    Okundu
                                  </button>
                                </>
                              )}

                              {item.kind === 'TREASURY_DEVELOPMENT' && (
                                <>
                                  <button type="button" onClick={() => { sound.playClick(); onSetActiveTab('CONSTRUCTION'); onClose(); }}
                                    className="px-2.5 py-1 rounded-md bg-[#cfa144] hover:bg-[#dfb55d] text-[#14100b] text-[10.5px] font-extrabold cursor-pointer inline-flex items-center gap-1">
                                    <Hammer className="w-3 h-3" /><span>İnşaat</span>
                                  </button>
                                  <button type="button" onClick={() => { sound.playClick(); onOpenManpowerModal(); onClose(); }}
                                    className="px-2.5 py-1 rounded-md bg-[#2a2015] hover:bg-[#382b1d] border border-[#caa15a]/45 text-[#f3ead7] text-[10.5px] font-semibold cursor-pointer inline-flex items-center gap-1">
                                    <Users className="w-3 h-3" /><span>İnsan Gücü</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>
    </aside>
  );
};
