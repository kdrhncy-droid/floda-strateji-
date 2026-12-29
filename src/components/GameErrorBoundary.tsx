import React from 'react';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import { APP_VERSION } from '../data/versionAndChangelog';
import { useGameStore } from '../store/useGameStore';
import {
  buildCrashReport,
  formatCrashReportText,
  recordCrashReport,
  type CrashContextSnapshot,
  type CrashReport,
} from '../utils/crashDiagnostics';
import { isModuleScriptLoadError } from '../utils/lazyWithRetry';

function readSafeCrashContext(): CrashContextSnapshot {
  try {
    const st = useGameStore.getState();
    return {
      appVersion: APP_VERSION,
      screenState: st.screenState,
      gameMode: st.gameMode,
      tick: st.tick,
      activeTab: st.activeTab,
      playerNationId: st.playerNationId,
      selectedTerritoryId: st.selectedTerritoryId,
      activeWarModalId: st.activeWarModalId,
      activeBattleOverviewTerritoryId: st.activeBattleOverviewTerritoryId,
      showNewsDrawer: st.showNewsDrawer,
      showSystemModal: st.showSystemModal,
      showAnnualNewspaperModal: st.showAnnualNewspaperModal,
    };
  } catch {
    return { appVersion: APP_VERSION };
  }
}

function clearCrashProneUiState(): void {
  const st = useGameStore.getState();
  st.setSpeed(0);
  st.setActiveTab('NONE');
  st.setPendingWarMove(null);
  st.setSelectedTerritoryId(null);
  st.setSelectedArmyStackId(null);
  st.setSelectedSeaArmyId(null);
  st.setSelectedNavalFleetId(null);
  st.setArmyOrderSourceId(null);
  st.setSeaArmyOrderSourceId(null);
  st.setNavalFleetOrderSourceId(null);
  st.setActiveWarModalId(null);
  st.setActiveBattleOverviewTerritoryId(null);
  st.setShowNewsDrawer(false);
  st.setShowSystemModal(false);
  st.closeAnnualNewspaperModal();
  st.openWarDeclarationModal(null);
  st.openCasusBelliChoice(null);
  st.dismissWarAnnouncement();
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMsg: string;
  isModuleError: boolean;
  report: CrashReport | null;
  copied: boolean;
}

export class GameErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMsg: '',
      isModuleError: false,
      report: null,
      copied: false,
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    const errorMsg =
      error instanceof Error ? error.message : 'Bilinmeyen çalışma zamanı hatası';
    return {
      hasError: true,
      errorMsg,
      isModuleError: isModuleScriptLoadError(error),
      copied: false,
    };
  }

  componentDidCatch(error: unknown, errorInfo: React.ErrorInfo): void {
    const report = buildCrashReport({
      source: 'REACT_BOUNDARY',
      error,
      componentStack: errorInfo.componentStack ?? undefined,
      context: readSafeCrashContext(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
    });
    recordCrashReport(report);
    this.setState({ report });
  }

  handleRecover = () => {
    if (this.state.isModuleError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    try {
      clearCrashProneUiState();
    } catch {
      // ignore if store itself is corrupted
    }
    this.setState({
      hasError: false,
      errorMsg: '',
      isModuleError: false,
      report: null,
      copied: false,
    });
  };

  handleResetToMenu = () => {
    if (this.state.isModuleError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    // Intentionally avoid startNewGame() here: rebuilding the entire world map
    // inside a crash recovery handler risks losing progress or triggering a second crash.
    try {
      clearCrashProneUiState();
      useGameStore.getState().setScreenState('TITLE_MENU');
    } catch {
      if (typeof window !== 'undefined') {
        window.location.reload();
        return;
      }
    }
    this.setState({
      hasError: false,
      errorMsg: '',
      isModuleError: false,
      report: null,
      copied: false,
    });
  };

  handleCopyReport = async () => {
    if (!this.state.report) return;
    const text = formatCrashReportText(this.state.report);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        this.setState({ copied: true });
        return;
      }
    } catch {
      // fall through to textarea fallback for older iOS WebViews
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      this.setState({ copied: true });
    } catch {
      // ignore clipboard restriction
    }
  };

  render() {
    if (this.state.hasError) {
      const reportCode = this.state.report?.code;
      return (
        <div className="w-screen h-[100dvh] bg-slate-950 text-slate-100 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="max-w-md w-full max-h-[92dvh] overflow-y-auto bg-slate-900 border border-amber-500/50 rounded-2xl p-4 sm:p-6 space-y-3 sm:space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 sm:w-7 sm:h-7 text-amber-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h2 className="font-display font-bold text-sm sm:text-base text-white">
                  Oyun Oturumu Koruma Kalkanı
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                  {this.state.isModuleError
                    ? 'Arayüz dosyası bağlantısı kesildi veya sürüm güncellendi. Sayfayı yenileyerek kayıtlarınız korunarak devam edebilirsiniz.'
                    : 'Sefer sırasında beklenmeyen bir hata yakalandı ve oyun duraklatıldı. Açık paneller temizlenip kaldığınız yerden güvenle devam edebilirsiniz.'}
                </p>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
              {reportCode && (
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-amber-300">
                  <span>Hata Kodu: {reportCode}</span>
                  <button
                    type="button"
                    onClick={() => void this.handleCopyReport()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    {this.state.copied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        Kopyalandı
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Detayı Kopyala
                      </>
                    )}
                  </button>
                </div>
              )}
              <div className="text-[11px] font-mono text-rose-300 break-words">
                {this.state.errorMsg}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={this.handleRecover}
                className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                {this.state.isModuleError
                  ? 'Sayfayı Yenile ve Devam Et'
                  : 'Seferi Onar ve Devam Et'}
              </button>
              <button
                type="button"
                onClick={this.handleResetToMenu}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs cursor-pointer"
              >
                {this.state.isModuleError ? 'Yeniden Yükle' : 'Ana Menüye Dön'}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
