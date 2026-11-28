import React, { useMemo } from 'react';
import { CheckCircle2, Landmark, MapPin, ShieldAlert, Sparkles, X } from 'lucide-react';
import { Nation, PostPeaceAssimilationPrompt, Territory } from '../../types/game';
import { getTerritoryAssimilationEfficiency } from '../../engine/simulationEngine';
import { cleanProvinceName } from '../../utils/formatters';

interface PostPeaceAssimilationBannerProps {
  prompt: PostPeaceAssimilationPrompt | null;
  territories: Record<string, Territory>;
  playerNation: Nation | undefined;
  hidden?: boolean;
  onOpenAssimilationScreen: () => void;
  onBatchAssimilateNow: () => void;
  onDismiss: () => void;
}

export const PostPeaceAssimilationBanner: React.FC<
  PostPeaceAssimilationBannerProps
> = ({
  prompt,
  territories,
  playerNation,
  hidden = false,
  onOpenAssimilationScreen,
  onBatchAssimilateNow,
  onDismiss,
}) => {
  if (hidden || !prompt || !playerNation) return null;

  const pendingTerritories = prompt.territoryIds
    .map((id) => territories[id])
    .filter(
      (t): t is Territory =>
        Boolean(
          t &&
            t.ownerId === playerNation.id &&
            !t.isOccupied &&
            (t.assimilation ?? 100) < 100
        )
    );

  if (pendingTerritories.length === 0) return null;

  const unstartedCount = pendingTerritories.filter(
    (t) => !t.isAssimilating
  ).length;
  const batchCost = unstartedCount * 180;
  const previewNames = pendingTerritories
    .slice(0, 3)
    .map((t) => cleanProvinceName(t.name))
    .join(', ');
  const moreCount = Math.max(0, pendingTerritories.length - 3);

  return (
    <aside
      role="region"
      aria-label="Fetih sonrası asimilasyon uyarısı"
      data-testid="post-peace-assimilation-banner"
      className="hud-assimilation-banner fixed top-[5.2rem] sm:top-16 left-1/2 -translate-x-1/2 z-[46] w-[calc(100vw-20px)] max-w-[440px] rounded-2xl bg-[#14100c]/98 border-2 border-[#e0b86e]/75 shadow-2xl p-3.5 text-[#f3ead7] pointer-events-auto"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#261d13] border border-[#e0b86e]/55 flex items-center justify-center shrink-0 text-[#e0b86e]">
            <Landmark className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-display font-bold text-[#e0b86e]">
              Yeni Fethedilen {pendingTerritories.length} Eyalet Asimilasyon Bekliyor
            </div>
            <div className="text-[11px] text-[#d8cbb5] mt-0.5 truncate">
              {previewNames}
              {moreCount > 0 ? ` ve +${moreCount} eyalet` : ''}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Asimilasyon uyarısını kapat"
          className="p-1 rounded-lg text-[#b8a990] hover:text-white hover:bg-[#241c13] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-[11px] leading-snug text-amber-200/90 bg-[#1d1610] border border-[#caa15a]/25 rounded-xl px-2.5 py-2 mt-2">
        Asimile edilmeyen şehirler yalnızca <strong>~%18–35 vergi &amp; insan gücü</strong> verir, idari gider yükü oluşturur ve isyan riski taşır.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5">
        <button
          type="button"
          data-testid="post-peace-open-assimilation-btn"
          onClick={onOpenAssimilationScreen}
          className="min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] text-[#14100c] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Landmark className="w-3.5 h-3.5 shrink-0" />
          <span>Asimilasyon Ekranına Git</span>
        </button>
        {unstartedCount > 0 && (
          <button
            type="button"
            data-testid="post-peace-batch-assimilate-btn"
            disabled={playerNation.treasury < 180}
            onClick={() => {
              onBatchAssimilateNow();
              onDismiss();
            }}
            className="min-h-[40px] px-3 rounded-xl bg-[#211a12] hover:bg-[#2c2318] disabled:opacity-45 disabled:cursor-not-allowed border border-[#caa15a]/45 text-[#f3ead7] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
            <span>Tümünü Başlat ({batchCost.toLocaleString('tr-TR')}A)</span>
          </button>
        )}
      </div>
    </aside>
  );
};

interface AssimilationManagementModalProps {
  open: boolean;
  playerNation: Nation | undefined;
  territories: Record<string, Territory>;
  highlightedTerritoryIds?: string[];
  onClose: () => void;
  onAssimilateTerritory: (territoryId: string) => void;
  onBatchAssimilate: () => void;
  onSelectTerritory: (territoryId: string) => void;
}

export const AssimilationManagementModal: React.FC<
  AssimilationManagementModalProps
> = ({
  open,
  playerNation,
  territories,
  highlightedTerritoryIds = [],
  onClose,
  onAssimilateTerritory,
  onBatchAssimilate,
  onSelectTerritory,
}) => {
  const highlightSet = useMemo(
    () => new Set(highlightedTerritoryIds),
    [highlightedTerritoryIds]
  );

  const { unassimilatedProvinces, unstartedProvinces, occupiedCount } = useMemo(() => {
    if (!playerNation) {
      return {
        unassimilatedProvinces: [] as Territory[],
        unstartedProvinces: [] as Territory[],
        occupiedCount: 0,
      };
    }
    const owned = Object.values(territories).filter(
      (t) => t && t.ownerId === playerNation.id
    );
    const occCount = owned.filter((t) => t.isOccupied).length;
    const unassim = owned
      .filter(
        (t) =>
          !t.isOccupied &&
          !(t.coreOwnerId === playerNation.id && (t.assimilation ?? 100) >= 100) &&
          (t.assimilation ?? 100) < 100
      )
      .sort((a, b) => {
        const aHi = highlightSet.has(a.id) ? 1 : 0;
        const bHi = highlightSet.has(b.id) ? 1 : 0;
        if (aHi !== bHi) return bHi - aHi;
        const aRun = a.isAssimilating ? 1 : 0;
        const bRun = b.isAssimilating ? 1 : 0;
        if (aRun !== bRun) return aRun - bRun;
        return (a.assimilation ?? 25) - (b.assimilation ?? 25);
      });
    return {
      unassimilatedProvinces: unassim,
      unstartedProvinces: unassim.filter((t) => !t.isAssimilating),
      occupiedCount: occCount,
    };
  }, [territories, playerNation, highlightSet]);

  if (!open || !playerNation) return null;

  const affordableCount = Math.min(
    unstartedProvinces.length,
    Math.floor(playerNation.treasury / 180)
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Asimilasyon ve Eyalet Entegrasyonu Ekranı"
      data-testid="assimilation-management-modal"
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 pl-[max(0.65rem,env(safe-area-inset-left,0px))] pr-[max(0.65rem,env(safe-area-inset-right,0px))] pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))]"
    >
      <div className="w-full max-w-3xl max-h-[calc(100dvh-1.25rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] bg-[#14100c] border border-[#caa15a]/55 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#f3ead7]">
        {/* Header */}
        <div className="px-4 py-3 bg-[#100d09] border-b border-[#caa15a]/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#261d13] border border-[#e0b86e]/50 flex items-center justify-center text-[#e0b86e] shrink-0">
              <Landmark className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-display font-bold text-[#f3ead7] truncate">
                Asimilasyon &amp; Eyalet Entegrasyonu
              </h2>
              <p className="text-[11px] text-[#b8a990] truncate">
                Fethedilen şehirleri %100 entegre ederek tam vergi/insan gücü alın ve isyanları önleyin.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono-num text-xs font-bold text-[#e0b86e] px-2.5 py-1 rounded-lg bg-[#1c1610] border border-[#caa15a]/30">
              {Math.floor(playerNation.treasury).toLocaleString('tr-TR')} Altın
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Asimilasyon ekranını kapat"
              className="w-8 h-8 rounded-lg bg-[#1c1610] hover:bg-[#2a2016] border border-[#caa15a]/30 flex items-center justify-center text-[#d8cbb5] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Top Summary & Batch Action */}
        <div className="px-4 py-2.5 bg-[#18130e] border-b border-[#caa15a]/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-[#d8cbb5]">
              Bekleyen: <strong className="text-[#e0b86e] font-mono-num">{unassimilatedProvinces.length}</strong> eyalet
            </span>
            <span className="text-[#b8a990]">
              Başlatılmamış: <strong className="text-amber-300 font-mono-num">{unstartedProvinces.length}</strong> (180 Altın / şehir)
            </span>
            {occupiedCount > 0 && (
              <span className="text-rose-300 text-[11px]">
                · {occupiedCount} geçici savaş işgalindeki şehir barıştan sonra açılır
              </span>
            )}
          </div>

          {unstartedProvinces.length > 0 && (
            <button
              type="button"
              data-testid="assimilation-modal-batch-btn"
              disabled={affordableCount <= 0}
              onClick={onBatchAssimilate}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] disabled:opacity-45 disabled:cursor-not-allowed text-[#14100c] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                {affordableCount >= unstartedProvinces.length
                  ? `Tümünü Başlat (${(unstartedProvinces.length * 180).toLocaleString('tr-TR')} Altın)`
                  : `${Math.max(1, affordableCount)} Eyaleti Başlat (${(Math.max(1, affordableCount) * 180).toLocaleString('tr-TR')} Altın)`}
              </span>
            </button>
          )}
        </div>

        {/* Province List */}
        <div className="p-3.5 sm:p-4 overflow-y-auto space-y-2 flex-1">
          {unassimilatedProvinces.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <div className="text-sm font-bold text-[#f3ead7]">
                Tüm Kalıcı Eyaletleriniz %100 Entegre!
              </div>
              <p className="text-xs text-[#b8a990] max-w-md mx-auto">
                Ülkenizdeki tüm kalıcı şehirlerden %100 vergi, üretim ve insan gücü verimi alınıyor.
              </p>
            </div>
          ) : (
            unassimilatedProvinces.map((t) => {
              const assimPct = Math.round(t.assimilation ?? 25);
              const effPct = Math.round(
                getTerritoryAssimilationEfficiency(t, playerNation.id) * 100
              );
              const unrestPct = Math.round(t.unrest ?? 0);
              const canStart = !t.isAssimilating && playerNation.treasury >= 180;
              const isHighlighted = highlightSet.has(t.id);

              return (
                <div
                  key={t.id}
                  className={`rounded-xl p-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    isHighlighted
                      ? 'bg-[#221a11] border-[#e0b86e]/65'
                      : 'bg-[#1a140f] border-[#caa15a]/25'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-[#faf3e3]">
                        {cleanProvinceName(t.name)}
                      </span>
                      {isHighlighted && (
                        <span className="px-1.5 py-0.5 rounded bg-[#e0b86e]/20 border border-[#e0b86e]/50 text-[10px] font-bold text-[#e0b86e]">
                          Yeni Fetih
                        </span>
                      )}
                      <span className="text-[11px] font-mono-num text-amber-300">
                        Verim: %{effPct}
                      </span>
                      {unrestPct >= 45 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono-num text-rose-300">
                          <ShieldAlert className="w-3 h-3 shrink-0" />
                          <span>Huzursuzluk %{unrestPct}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 rounded-full bg-[#0e0b08] overflow-hidden border border-[#caa15a]/20">
                        <div
                          className={`h-full transition-all ${
                            t.isAssimilating ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.max(4, assimPct)}%` }}
                        />
                      </div>
                      <span className="font-mono-num text-[11px] font-bold text-[#d8cbb5] w-11 text-right">
                        %{assimPct}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTerritory(t.id);
                        onClose();
                      }}
                      title="Haritada bu eyalete git"
                      className="min-h-[36px] px-2.5 rounded-lg bg-[#120e0a] hover:bg-[#241c13] border border-[#caa15a]/30 text-[#d8cbb5] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#e0b86e]" />
                      <span>Harita</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`assimilate-row-${t.id}`}
                      disabled={!canStart}
                      onClick={() => onAssimilateTerritory(t.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                        t.isAssimilating
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40 cursor-default'
                          : canStart
                          ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c]'
                          : 'bg-[#120e0a] text-[#6e624f] border border-[#caa15a]/20 cursor-not-allowed'
                      }`}
                    >
                      {t.isAssimilating ? 'Sürüyor...' : 'Asimile Et · 180A'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
