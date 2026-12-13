import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Crown,
  Database,
  History,
  Info,
  RefreshCw,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import {
  APP_BUILD_DATE,
  APP_CREATOR,
  APP_CREATOR_TITLE,
  APP_VERSION,
  UPCOMING_ROADMAP,
  VERSION_RELEASES,
} from '../../data/versionAndChangelog';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { useTranslation } from '../../i18n/useTranslation';
import { useAiDiplomacyStore } from '../../store/useAiDiplomacyStore';
import { forceRefreshAppCache } from '../../utils/pwaUpdateManager';
import { sound } from '../../utils/soundEngine';
import { AdminLabGateSection } from './AdminLabGateSection';

interface VersionAndRoadmapModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VersionAndRoadmapModal: React.FC<VersionAndRoadmapModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'CHANGELOG' | 'ROADMAP'>(
    'CHANGELOG'
  );
  const [isRefreshingCache, setIsRefreshingCache] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [refreshError, setRefreshError] = useState<'OFFLINE' | 'UNREACHABLE' | null>(
    null
  );
  const [serviceWorkerReady, setServiceWorkerReady] = useState(false);
  const [cacheBucketCount, setCacheBucketCount] = useState<number | null>(null);

  const adminLabUnlocked = useAiDiplomacyStore((s) => s.adminLabUnlocked);
  const [secretLabRevealed, setSecretLabRevealed] = useState(false);
  const secretTapCountRef = useRef(0);
  const lastSecretTapAtRef = useRef(0);

  useEffect(() => {
    if (!isOpen) {
      secretTapCountRef.current = 0;
      lastSecretTapAtRef.current = 0;
      if (!adminLabUnlocked) {
        setSecretLabRevealed(false);
      }
      return;
    }
    if (typeof window === 'undefined') return;
    const syncOnline = () => {
      const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setIsOnline(online);
      if (online) {
        setRefreshError((prev) => (prev === 'OFFLINE' ? null : prev));
      }
    };
    syncOnline();
    setServiceWorkerReady(
      typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker?.controller)
    );
    if (typeof caches !== 'undefined') {
      caches.keys().then((keys) => setCacheBucketCount(keys.length)).catch(() => setCacheBucketCount(null));
    }
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, [isOpen, adminLabUnlocked]);

  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const handleVersionBadgeSecretTap = () => {
    const now = Date.now();
    if (now - lastSecretTapAtRef.current > 4000) {
      secretTapCountRef.current = 0;
    }
    lastSecretTapAtRef.current = now;
    secretTapCountRef.current += 1;
    if (secretTapCountRef.current >= 5) {
      secretTapCountRef.current = 0;
      sound.playClick();
      setSecretLabRevealed(true);
    }
  };

  const handleForceRefresh = async () => {
    sound.playClick();
    if (!isOnline) {
      setRefreshError('OFFLINE');
      return;
    }
    setRefreshError(null);
    setIsRefreshingCache(true);
    const res = await forceRefreshAppCache();
    if (!res.ok) {
      setIsRefreshingCache(false);
      setRefreshError(res.reason);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-2.5 sm:p-5 [@media(max-height:540px)_and_(orientation:landscape)]:p-2 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.625rem,env(safe-area-inset-left,0px))] pr-[max(0.625rem,env(safe-area-inset-right,0px))] bg-black/80 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="version-roadmap-title"
        tabIndex={-1}
        data-testid="version-roadmap-modal"
        className="w-full max-w-2xl [@media(max-height:540px)_and_(orientation:landscape)]:max-w-4xl max-h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] [@media(max-height:540px)_and_(orientation:landscape)]:max-h-[calc(100dvh-1rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex flex-col rounded-2xl bg-[#14100c] border border-[#caa15a]/50 shadow-2xl text-[#f3ead7] overflow-hidden"
      >
        {/* Top Header */}
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 [@media(max-height:540px)_and_(orientation:landscape)]:px-3.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-2 border-b border-[#caa15a]/30 bg-[#1b1510] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 [@media(max-height:540px)_and_(orientation:landscape)]:w-8 [@media(max-height:540px)_and_(orientation:landscape)]:h-8 rounded-xl bg-[#271e15] border border-[#caa15a]/50 flex items-center justify-center shrink-0">
              <Info className="w-4 h-4 text-[#e0b86e]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="version-roadmap-title"
                  className="font-display text-base sm:text-lg [@media(max-height:540px)_and_(orientation:landscape)]:text-sm font-bold text-[#f5ecd9] truncate"
                >
                  {t('version.title')}
                </h2>
                <span
                  data-testid="version-secret-trigger"
                  onClick={handleVersionBadgeSecretTap}
                  className="px-2 py-0.5 rounded-md bg-[#2a2015] border border-[#caa15a]/55 text-[11px] font-mono-num font-bold text-[#e0b86e] select-none"
                >
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-[#b9aa92] truncate [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
                {t('version.subtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.playClick();
              onClose();
            }}
            aria-label={t('common.close')}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#241c14] hover:bg-[#31261b] border border-[#caa15a]/40 flex items-center justify-center text-[#e6dac4] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Responsive Body: Vertical Stack on Portrait/Desktop, 2-Column Split on Phone Landscape */}
        <div className="flex-1 min-h-0 flex flex-col [@media(max-height:540px)_and_(orientation:landscape)]:grid [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-[245px_minmax(0,1fr)] [@media(max-height:540px)_and_(orientation:landscape)]:grid-rows-[auto_auto_minmax(0,1fr)]">
          {/* Creator Plaque (Kadir) */}
          <div className="shrink-0 px-4 py-3 sm:px-5 [@media(max-height:540px)_and_(orientation:landscape)]:px-3 [@media(max-height:540px)_and_(orientation:landscape)]:py-2.5 bg-gradient-to-r from-[#211911] via-[#1b140d] to-[#211911] border-b border-[#caa15a]/25 [@media(max-height:540px)_and_(orientation:landscape)]:col-start-1 [@media(max-height:540px)_and_(orientation:landscape)]:row-start-1 [@media(max-height:540px)_and_(orientation:landscape)]:border-r [@media(max-height:540px)_and_(orientation:landscape)]:border-r-[#caa15a]/25 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#caa15a]/18 border border-[#caa15a]/50 flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4 text-[#e0b86e]" />
              </div>
              <div className="min-w-0">
                <div className="text-[10.5px] uppercase tracking-[0.14em] text-[#c7b38e] font-semibold truncate">
                  {APP_CREATOR_TITLE}
                </div>
                <div className="text-sm sm:text-base font-display font-extrabold text-[#f7eedb] tracking-wide truncate">
                  {APP_CREATOR}
                </div>
              </div>
            </div>
            <div className="text-right text-[11px] text-[#b9aa92] shrink-0 [@media(max-height:540px)_and_(orientation:landscape)]:hidden">
              <div className="font-mono-num text-[#e0b86e] font-bold">
                {t('version.activeVersion', { version: APP_VERSION })}
              </div>
              <div>{t('version.pwaBadge')}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 px-4 py-2.5 sm:px-5 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-3 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1 [@media(max-height:540px)_and_(orientation:landscape)]:px-3 [@media(max-height:540px)_and_(orientation:landscape)]:py-1.5 bg-[#17110c] border-b border-[#caa15a]/20">
            <div className="rounded-lg border border-[#caa15a]/25 bg-[#211911] px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1 flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              <div className="min-w-0"><div className="text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[8px] text-[#b9aa92] truncate">{t('version.serviceWorker')}</div><div className="text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] font-bold text-[#f3ead7] truncate">{serviceWorkerReady ? t('version.ready') : t('version.pending')}</div></div>
            </div>
            <div className="rounded-lg border border-[#caa15a]/25 bg-[#211911] px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1 flex items-center gap-2 min-w-0">
              <Database className="w-4 h-4 text-[#e0b86e] shrink-0" />
              <div className="min-w-0"><div className="text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[8px] text-[#b9aa92] truncate">{t('version.assetCache')}</div><div className="text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] font-bold text-[#f3ead7] truncate">{cacheBucketCount === null ? '—' : t('version.cacheBucketCount', { count: cacheBucketCount })}</div></div>
            </div>
            <div className="rounded-lg border border-[#caa15a]/25 bg-[#211911] px-2.5 py-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-1.5 [@media(max-height:540px)_and_(orientation:landscape)]:py-1 [@media(max-height:540px)_and_(orientation:landscape)]:gap-1 flex items-center gap-2 min-w-0">
              <Info className="w-4 h-4 text-[#e0b86e] shrink-0" />
              <div className="min-w-0"><div className="text-[10px] [@media(max-height:540px)_and_(orientation:landscape)]:text-[8px] text-[#b9aa92] truncate">{t('version.buildInfo')}</div><div className="text-xs [@media(max-height:540px)_and_(orientation:landscape)]:text-[9px] font-bold text-[#f3ead7] truncate">v{APP_VERSION} · {APP_BUILD_DATE}</div></div>
            </div>
          </div>

          {/* Tab Bar */}
          <div className="shrink-0 px-4 pt-3 sm:px-5 [@media(max-height:540px)_and_(orientation:landscape)]:col-start-1 [@media(max-height:540px)_and_(orientation:landscape)]:row-start-2 [@media(max-height:540px)_and_(orientation:landscape)]:px-3 [@media(max-height:540px)_and_(orientation:landscape)]:py-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:bg-[#18130e] [@media(max-height:540px)_and_(orientation:landscape)]:border-r [@media(max-height:540px)_and_(orientation:landscape)]:border-r-[#caa15a]/25">
            <div className="grid grid-cols-2 [@media(max-height:540px)_and_(orientation:landscape)]:grid-cols-1 gap-1.5 p-1 rounded-xl bg-[#0e0b08] border border-[#caa15a]/25">
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setActiveTab('CHANGELOG');
                }}
                className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center [@media(max-height:540px)_and_(orientation:landscape)]:justify-start gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'CHANGELOG'
                    ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c]'
                    : 'text-[#d8cbb5] hover:text-white'
                }`}
              >
                <History className="w-4 h-4 shrink-0" />
                <span>{t('version.tabChangelog')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setActiveTab('ROADMAP');
                }}
                className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center [@media(max-height:540px)_and_(orientation:landscape)]:justify-start gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'ROADMAP'
                    ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c]'
                    : 'text-[#d8cbb5] hover:text-white'
                }`}
              >
                <Compass className="w-4 h-4 shrink-0" />
                <span>{t('version.tabRoadmap')}</span>
              </button>
            </div>
          </div>

          {/* Content Body */}
          <div
            data-testid="version-modal-scroll-body"
            className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 sm:px-5 [@media(max-height:540px)_and_(orientation:landscape)]:col-start-2 [@media(max-height:540px)_and_(orientation:landscape)]:row-start-1 [@media(max-height:540px)_and_(orientation:landscape)]:row-span-3 [@media(max-height:540px)_and_(orientation:landscape)]:px-4 [@media(max-height:540px)_and_(orientation:landscape)]:py-3 space-y-3"
          >
            {(secretLabRevealed || adminLabUnlocked) && (
              <AdminLabGateSection
                onLocked={() => setSecretLabRevealed(false)}
              />
            )}
            {activeTab === 'CHANGELOG' ? (
              VERSION_RELEASES.map((release) => (
                <div
                  key={release.version}
                  className={`p-3.5 sm:p-4 rounded-xl border space-y-2 ${
                    release.isCurrent
                      ? 'bg-[#1c1610] border-[#caa15a]/55'
                      : 'bg-[#16110d] border-[#caa15a]/22'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#2a2015] border border-[#caa15a]/45 text-xs font-mono-num font-bold text-[#e0b86e]">
                        v{release.version}
                      </span>
                      {release.isCurrent && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[10.5px] font-bold text-emerald-300">
                          {t('version.currentBadge')}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#b4a48b]">
                      {release.dateLabel}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-[15px] font-display font-bold text-[#f7eedb]">
                    {release.title}
                  </h3>
                  <ul className="space-y-1.5 text-[13px] text-[#e6dcc9] leading-relaxed">
                    {release.highlights.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#e0b86e] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ) : (
              UPCOMING_ROADMAP.map((milestone) => (
                <div
                  key={milestone.targetVersion}
                  className="p-3.5 sm:p-4 rounded-xl bg-[#18130e] border border-[#caa15a]/35 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-[#2a2015] border border-[#caa15a]/45 text-xs font-mono-num font-bold text-[#e0b86e]">
                      {t('version.targetPrefix', { version: milestone.targetVersion })}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#caa15a]/15 border border-[#caa15a]/35 text-[10.5px] font-semibold text-[#e7ca8b]">
                      {milestone.statusLabel}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-[15px] font-display font-bold text-[#f7eedb]">
                    {milestone.title}
                  </h3>
                  <ul className="space-y-1.5 text-[13px] text-[#e6dcc9] leading-relaxed">
                    {milestone.items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#e0b86e] shrink-0 mt-2" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>

          {/* Footer Cache Refresh Utility */}
          <div className="shrink-0 px-4 py-3 sm:px-5 bg-[#1b1510] border-t border-[#caa15a]/30 [@media(max-height:540px)_and_(orientation:landscape)]:col-start-1 [@media(max-height:540px)_and_(orientation:landscape)]:row-start-3 [@media(max-height:540px)_and_(orientation:landscape)]:bg-[#18130e] [@media(max-height:540px)_and_(orientation:landscape)]:border-t-0 [@media(max-height:540px)_and_(orientation:landscape)]:border-r [@media(max-height:540px)_and_(orientation:landscape)]:border-r-[#caa15a]/25 [@media(max-height:540px)_and_(orientation:landscape)]:px-3 [@media(max-height:540px)_and_(orientation:landscape)]:py-2.5 [@media(max-height:540px)_and_(orientation:landscape)]:flex [@media(max-height:540px)_and_(orientation:landscape)]:flex-col [@media(max-height:540px)_and_(orientation:landscape)]:justify-end [@media(max-height:540px)_and_(orientation:landscape)]:overflow-y-auto space-y-2">
            {(!isOnline || refreshError) && (
              <div
                role="alert"
                data-testid="version-offline-guard-alert"
                className="px-3 py-2 rounded-xl bg-amber-950/55 border border-amber-500/45 text-[11px] text-amber-200 flex items-center gap-2"
              >
                {refreshError === 'UNREACHABLE' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span>
                  {refreshError === 'UNREACHABLE'
                    ? t('version.unreachableError')
                    : refreshError === 'OFFLINE'
                    ? t('version.offlineBlockedError')
                    : t('version.offlineNote')}
                </span>
              </div>
            )}
            <div className="flex flex-col sm:flex-row [@media(max-height:540px)_and_(orientation:landscape)]:flex-col sm:items-center [@media(max-height:540px)_and_(orientation:landscape)]:items-stretch justify-between gap-2.5">
              <div className="text-[11px] text-[#b9aa92] [@media(max-height:540px)_and_(orientation:landscape)]:text-[10.5px]">
                {!isOnline ? t('version.offlineNote') : t('version.footerNote')}
              </div>
              <button
                type="button"
                data-testid="version-cache-refresh-btn"
                disabled={isRefreshingCache || !isOnline}
                onClick={handleForceRefresh}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors ${
                  !isOnline
                    ? 'bg-[#1a1510] border-[#caa15a]/25 text-[#8f826d] cursor-not-allowed opacity-75'
                    : 'bg-[#271e15] hover:bg-[#33271b] border-[#caa15a]/50 text-[#f3ead7] cursor-pointer disabled:opacity-60'
                }`}
              >
                {!isOnline ? (
                  <WifiOff className="w-3.5 h-3.5 text-amber-400/80" />
                ) : (
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#e0b86e] ${
                      isRefreshingCache ? 'animate-spin' : ''
                    }`}
                  />
                )}
                <span>
                  {!isOnline
                    ? t('version.refreshOfflineBtn')
                    : isRefreshingCache
                    ? t('version.refreshingBtn')
                    : t('version.refreshBtn')}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
