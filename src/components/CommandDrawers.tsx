import React, { Suspense, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Landmark, X } from 'lucide-react';
import { CommandDrawersProps } from './drawers/drawerTypes';
import { AoH3GlyphSvg } from './illustrations/AoH3Illustrations';
import { AoH3PaintedEmblem } from './common/AoH3PaintedEmblem';
import { NationFlagCanvasBadge } from '../map/nationFlagRenderer';
import { sound } from '../utils/soundEngine';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import {
  InvestmentModeSwitcher,
  isInvestmentDrawerTab,
} from './drawers/InvestmentModeSwitcher';

const loadProvinceDrawer = () => import('./drawers/ProvinceDrawer').then((m) => ({ default: m.ProvinceDrawer }));
const loadEconomyDrawer = () => import('./drawers/EconomyDrawer').then((m) => ({ default: m.EconomyDrawer }));
const loadEconomyInvestmentDrawer = () => import('./drawers/EconomyInvestmentDrawer').then((m) => ({ default: m.EconomyInvestmentDrawer }));
const loadProvinceInvestmentDrawer = () => import('./drawers/ProvinceInvestmentDrawer').then((m) => ({ default: m.ProvinceInvestmentDrawer }));
const loadConstructionDrawer = () => import('./drawers/ConstructionDrawer').then((m) => ({ default: m.ConstructionDrawer }));
const loadDiplomacyDrawer = () => import('./drawers/DiplomacyDrawer').then((m) => ({ default: m.DiplomacyDrawer }));
const loadGovernmentTechDrawer = () => import('./drawers/GovernmentTechDrawer').then((m) => ({ default: m.GovernmentTechDrawer }));
const loadMilitaryDrawer = () => import('./drawers/MilitaryDrawer').then((m) => ({ default: m.MilitaryDrawer }));

const ProvinceDrawer = lazyWithRetry(loadProvinceDrawer);
const EconomyDrawer = lazyWithRetry(loadEconomyDrawer);
const EconomyInvestmentDrawer = lazyWithRetry(loadEconomyInvestmentDrawer);
const ProvinceInvestmentDrawer = lazyWithRetry(loadProvinceInvestmentDrawer);
const ConstructionDrawer = lazyWithRetry(loadConstructionDrawer);
const DiplomacyDrawer = lazyWithRetry(loadDiplomacyDrawer);
const GovernmentTechDrawer = lazyWithRetry(loadGovernmentTechDrawer);
const MilitaryDrawer = lazyWithRetry(loadMilitaryDrawer);

export function prefetchAllCommandDrawers(): Promise<void> {
  return Promise.all([
    loadProvinceDrawer().catch(() => undefined),
    loadEconomyDrawer().catch(() => undefined),
    loadEconomyInvestmentDrawer().catch(() => undefined),
    loadProvinceInvestmentDrawer().catch(() => undefined),
    loadConstructionDrawer().catch(() => undefined),
    loadDiplomacyDrawer().catch(() => undefined),
    loadGovernmentTechDrawer().catch(() => undefined),
    loadMilitaryDrawer().catch(() => undefined),
  ]).then(() => undefined);
}

export type { CommandDrawersProps } from './drawers/drawerTypes';

export const CommandDrawers: React.FC<CommandDrawersProps> = (props) => {
  const {
    activeTab,
    onClose,
    selectedTerritory,
    territories,
    playerNation,
    onOpenAssimilationModal,
  } = props;
  const [drawerSizeMode, setDrawerSizeMode] = useState<'FULL' | 'COMPACT' | 'MINIMIZED'>('FULL');
  const [requestedMilitaryTab, setRequestedMilitaryTab] = useState<{
    tab: 'RECRUIT' | 'INDUSTRY';
    seq: number;
  } | null>(null);
  const effectiveRequestedMilitaryTab =
    props.requestedMilitaryTab &&
    (!requestedMilitaryTab || props.requestedMilitaryTab.seq >= requestedMilitaryTab.seq)
      ? props.requestedMilitaryTab
      : requestedMilitaryTab;

  const handleOpenMilitaryEquipment = () => {
    setRequestedMilitaryTab({ tab: 'INDUSTRY', seq: Date.now() });
    props.onSetActiveTab?.('MILITARY');
  };

  const unassimilatedCount = useMemo(() => {
    if (!playerNation) return 0;
    return Object.values(territories).filter(
      (t) =>
        t &&
        t.ownerId === playerNation.id &&
        !t.isOccupied &&
        !(t.coreOwnerId === playerNation.id && (t.assimilation ?? 100) >= 100) &&
        (t.assimilation ?? 100) < 100
    ).length;
  }, [territories, playerNation]);

  if (activeTab === 'NONE') return null;

  const cycleSizeMode = () => {
    sound.playClick();
    setDrawerSizeMode((prev) =>
      prev === 'FULL' ? 'COMPACT' : prev === 'COMPACT' ? 'MINIMIZED' : 'FULL'
    );
  };

  const isProvinceInvestTab = isInvestmentDrawerTab(activeTab);
  const isFullScreenConstruction = activeTab === 'CONSTRUCTION';
  const isLeftDockedMilitary = activeTab === 'MILITARY' || isProvinceInvestTab;

  const provinceInvestTitle =
    activeTab === 'ECONOMY_INVEST'
      ? 'Ekonomiye Yatırım'
      : activeTab === 'POPULATION_GROWTH'
      ? 'Nüfus Artış Hızını Artır'
      : activeTab === 'TAX_EFFICIENCY'
      ? 'Vergi Verimliliğini Artır'
      : 'İnsan Gücünü Artır';

  const provinceInvestHeaderBg =
    activeTab === 'POPULATION_GROWTH'
      ? 'bg-gradient-to-r from-[#132920] via-[#183327] to-[#111915]'
      : activeTab === 'TAX_EFFICIENCY'
      ? 'bg-gradient-to-r from-[#2c2111] via-[#362815] to-[#1a1510]'
      : 'bg-gradient-to-r from-[#2c1519] via-[#34191d] to-[#1a1112]';

  return (
    <div
      data-testid="command-drawer-wrapper"
      data-drawer-tab={activeTab}
      data-drawer-size={isFullScreenConstruction ? 'FULLSCREEN' : drawerSizeMode}
      className={
        isFullScreenConstruction
          ? 'hud-drawer-wrapper fixed inset-0 z-[105] m-0 p-0 w-screen h-[100dvh] max-w-none pointer-events-auto flex flex-col'
          : isLeftDockedMilitary
          ? 'hud-drawer-wrapper fixed inset-x-0 bottom-16 sm:inset-x-auto sm:left-2.5 sm:top-14 sm:bottom-16 landscape:inset-x-auto landscape:left-2 landscape:top-12 landscape:bottom-14 z-40 px-2 sm:px-0 landscape:px-0 w-full sm:w-[420px] landscape:w-[min(395px,48vw)] lg:w-[445px] pointer-events-none flex flex-col justify-end sm:justify-start'
          : 'hud-drawer-wrapper fixed inset-x-0 bottom-16 z-40 mx-auto max-w-6xl px-2 sm:px-4 pointer-events-none'
      }
    >
      <div
        role="region"
        data-testid={`command-drawer-${activeTab.toLowerCase()}`}
        aria-label={
          activeTab === 'GOVERNMENT'
            ? 'Yönetim & Divan'
            : activeTab === 'ECONOMY'
            ? 'Hazine & Bütçe'
            : isProvinceInvestTab
            ? provinceInvestTitle
            : activeTab === 'MILITARY'
            ? 'Ordugâh'
            : activeTab === 'DIPLOMACY'
            ? 'Diplomasi'
            : activeTab === 'CONSTRUCTION'
            ? 'İnşaat'
            : 'Eyalet Komuta Merkezi'
        }
        onWheel={(e) => e.stopPropagation()}
        onTouchMove={(e) => e.stopPropagation()}
        className={`hud-drawer-card pointer-events-auto flex flex-col overflow-hidden transition-all ${
          isFullScreenConstruction
            ? 'bg-[#0e0b08] border-0 rounded-none shadow-none w-full h-full max-h-[100dvh]'
            : `bg-[#14100c]/98 border border-[#caa15a]/45 rounded-t-3xl sm:rounded-2xl shadow-2xl ${
                drawerSizeMode === 'MINIMIZED'
                  ? 'max-h-[48px]'
                  : drawerSizeMode === 'COMPACT'
                  ? 'max-h-[38dvh] landscape:max-h-[48dvh]'
                  : isLeftDockedMilitary
                  ? 'max-h-[56dvh] sm:max-h-full landscape:max-h-full h-auto sm:h-full landscape:h-full'
                  : 'max-h-[50dvh] sm:max-h-[78dvh] landscape:max-h-[82dvh]'
              }`
        }`}
      >
        {/* Top Grab Handle & Header (Unified Obsidian + Antique Gold Frame) */}
        <div
          className={`hud-drawer-header flex items-center justify-between border-b border-[#caa15a]/25 shrink-0 gap-2 ${
            isFullScreenConstruction
              ? 'px-3 py-1 pt-[max(0.2rem,env(safe-area-inset-top,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] bg-[#110d09]'
              : `px-3.5 sm:px-5 py-2 sm:py-2.5 ${
                  isProvinceInvestTab ? provinceInvestHeaderBg : 'bg-[#100d09]'
                }`
          }`}
        >
          <div className="hud-drawer-header-title flex items-center gap-2 min-w-0">
            {activeTab === 'TERRITORY' && (
              <>
                <AoH3PaintedEmblem
                  id="nav_province"
                  size="sm"
                  fallback={
                    <AoH3GlyphSvg
                      name={selectedTerritory?.isCapital ? 'star' : 'shield'}
                      className="w-4 h-4 sm:w-5 sm:h-5 text-[#e0b86e] shrink-0"
                    />
                  }
                />
                <h2 className="font-display text-xs sm:text-base font-bold text-[#f3ead7] truncate">
                  {selectedTerritory
                    ? selectedTerritory.name.replace(/^★\s*/, '')
                    : 'Eyalet Komuta Merkezi'}
                </h2>
              </>
            )}
            {activeTab === 'ECONOMY' && (
              <>
                <AoH3PaintedEmblem
                  id="nav_economy"
                  size="sm"
                  fallback={
                    <AoH3GlyphSvg
                      name="gold"
                      className="w-4 h-4 sm:w-5 sm:h-5 text-[#e0b86e] shrink-0"
                    />
                  }
                />
                <h2 className="font-display text-xs sm:text-base font-bold text-[#f3ead7] truncate">
                  Hazine &amp; Bütçe
                </h2>
              </>
            )}
            {isProvinceInvestTab && (
              <>
                <div
                  data-testid="eco-invest-header-flag"
                  className="shrink-0 rounded-[3px] overflow-hidden border border-[#e0b86e]/65 shadow-md"
                >
                  <NationFlagCanvasBadge
                    flagCode={playerNation.flagCode}
                    nationId={playerNation.id}
                    color={playerNation.color}
                    width={30}
                    height={20}
                  />
                </div>
                <h2 className="font-display text-xs sm:text-base font-bold text-[#f7eed8] truncate">
                  {provinceInvestTitle}
                </h2>
              </>
            )}
            {activeTab === 'DIPLOMACY' && (
              <>
                <AoH3PaintedEmblem
                  id="nav_diplomacy"
                  size="sm"
                  fallback={
                    <AoH3GlyphSvg
                      name="handshake"
                      className="w-4 h-4 sm:w-5 sm:h-5 text-[#e0b86e] shrink-0"
                    />
                  }
                />
                <h2 className="font-display text-xs sm:text-base font-bold text-[#f3ead7] truncate">
                  Diplomasi
                </h2>
              </>
            )}
            {activeTab === 'GOVERNMENT' && (
              <>
                <AoH3PaintedEmblem
                  id="nav_government"
                  size="sm"
                  fallback={
                    <AoH3GlyphSvg
                      name="crown"
                      className="w-4 h-4 sm:w-5 sm:h-5 text-[#e0b86e] shrink-0"
                    />
                  }
                />
                <h2 className="font-display text-xs sm:text-base font-bold text-[#f3ead7] truncate">
                  Yönetim &amp; Divan
                </h2>
              </>
            )}
            {activeTab === 'MILITARY' && (
              <>
                <AoH3PaintedEmblem
                  id="army"
                  size="sm"
                  fallback={
                    <AoH3GlyphSvg
                      name="sword"
                      className="w-4 h-4 sm:w-5 sm:h-5 text-[#e0b86e] shrink-0"
                    />
                  }
                />
                <h2 className="font-display text-xs sm:text-base font-bold text-[#f3ead7] truncate">
                  Ordugâh
                </h2>
              </>
            )}
            {activeTab === 'CONSTRUCTION' && (
              <>
                <AoH3PaintedEmblem
                  id="nav_construction"
                  size="sm"
                  fallback={
                    <AoH3GlyphSvg
                      name="hammer"
                      className="w-4 h-4 sm:w-5 sm:h-5 text-[#e0b86e] shrink-0"
                    />
                  }
                />
                <h2 className="font-display text-xs sm:text-base font-bold text-[#f3ead7] truncate">
                  İnşaat
                </h2>
              </>
            )}
          </div>

          <div className="hud-drawer-header-controls flex items-center gap-1.5 shrink-0">
            {isFullScreenConstruction && playerNation && (
              <div
                data-testid="construction-header-treasury"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1a140d] border border-[#caa15a]/40 font-mono-num tabular-nums text-[11px] font-extrabold text-[#f3d285]"
              >
                <AoH3PaintedEmblem id="gold" size="2xs" />
                <span>{Math.floor(playerNation.treasury ?? 0).toLocaleString('tr-TR')}</span>
                <span className="hidden sm:inline text-[9.5px] font-semibold text-[#b8a990]">Altın</span>
              </div>
            )}
            {onOpenAssimilationModal && unassimilatedCount > 0 && !isFullScreenConstruction && (
              <button
                type="button"
                data-testid="drawer-open-assimilation-btn"
                onClick={() => {
                  sound.playClick();
                  onOpenAssimilationModal();
                }}
                className="px-2.5 min-h-[34px] sm:min-h-[36px] rounded-xl text-[11px] font-extrabold bg-amber-950/60 hover:bg-amber-900/70 text-[#e0b86e] border border-[#e0b86e]/55 flex items-center gap-1 transition-colors cursor-pointer"
                title="Asimile edilmemiş eyaletleri entegre et"
              >
                <Landmark className="w-3.5 h-3.5 shrink-0" />
                <span>Asimilasyon ({unassimilatedCount})</span>
              </button>
            )}
            {!isFullScreenConstruction && (
              <button
                type="button"
                onClick={cycleSizeMode}
                className="hud-drawer-size-btn lg:hidden px-2.5 min-h-[34px] sm:min-h-[36px] rounded-xl text-[11px] font-semibold bg-[#1b1510] hover:bg-[#261d14] text-[#e0b86e] border border-[#caa15a]/35 flex items-center gap-1 transition-colors cursor-pointer"
                title="Panel Boyutunu Değiştir (Tam / Yarım / Haritayı Gör)"
              >
                {drawerSizeMode === 'MINIMIZED' ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden min-[430px]:inline">
                  {drawerSizeMode === 'FULL'
                    ? 'Yarım Panel'
                    : drawerSizeMode === 'COMPACT'
                    ? 'Haritayı Gör'
                    : 'Paneli Aç'}
                </span>
              </button>
            )}
            <button
              type="button"
              aria-label="Paneli kapat"
              data-testid="drawer-close-btn"
              onClick={() => {
                sound.playClick();
                onClose();
              }}
              className={`${
                isFullScreenConstruction
                  ? 'min-w-[30px] min-h-[30px]'
                  : 'min-w-[34px] min-h-[34px] sm:min-w-[36px] sm:min-h-[36px]'
              } rounded-xl flex items-center justify-center text-[#b8a990] hover:text-[#faf3e3] hover:bg-[#1e1812] border border-transparent hover:border-[#caa15a]/30 transition-colors cursor-pointer`}
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Unified 4-way Investment Mode Switcher */}
        {drawerSizeMode !== 'MINIMIZED' &&
          isInvestmentDrawerTab(activeTab) &&
          props.onSetActiveTab && (
            <InvestmentModeSwitcher
              activeTab={activeTab}
              onSelectTab={(nextTab) => props.onSetActiveTab?.(nextTab)}
            />
          )}

        {/* Scrollable Body */}
        {drawerSizeMode !== 'MINIMIZED' && (
          <div
            className={`hud-drawer-body overflow-x-hidden overscroll-contain flex-1 min-h-0 ${
              isFullScreenConstruction
                ? 'p-1.5 sm:p-2.5 overflow-hidden flex flex-col'
                : isProvinceInvestTab
                ? 'p-3 sm:p-4 overflow-hidden flex flex-col'
                : 'p-3 sm:p-4 overflow-y-auto touch-pan-y [-webkit-overflow-scrolling:touch] space-y-4'
            }`}
          >
            <Suspense fallback={<div className="min-h-24 flex items-center justify-center text-xs text-[#b9aa92]" role="status">Komuta paneli yükleniyor…</div>}>
              {activeTab === 'TERRITORY' && <ProvinceDrawer {...props} />}
            {activeTab === 'ECONOMY' && (
              <EconomyDrawer
                {...props}
                onOpenMilitaryEquipment={handleOpenMilitaryEquipment}
              />
            )}
            {activeTab === 'ECONOMY_INVEST' && <EconomyInvestmentDrawer {...props} />}
            {activeTab === 'POPULATION_GROWTH' && (
              <ProvinceInvestmentDrawer {...props} kind="POPULATION_GROWTH" />
            )}
            {activeTab === 'TAX_EFFICIENCY' && (
              <ProvinceInvestmentDrawer {...props} kind="TAX_EFFICIENCY" />
            )}
            {activeTab === 'MANPOWER_INVEST' && (
              <ProvinceInvestmentDrawer {...props} kind="MANPOWER_INVEST" />
            )}
            {activeTab === 'CONSTRUCTION' && <ConstructionDrawer {...props} />}
            {activeTab === 'DIPLOMACY' && <DiplomacyDrawer {...props} />}
            {activeTab === 'GOVERNMENT' && <GovernmentTechDrawer {...props} />}
              {activeTab === 'MILITARY' && (
                <MilitaryDrawer
                  {...props}
                  requestedMilitaryTab={effectiveRequestedMilitaryTab}
                />
              )}
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
};
