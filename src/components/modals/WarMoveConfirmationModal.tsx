import { AoH3PaintedEmblem } from '../common/AoH3PaintedEmblem';
import React from 'react';
import {
  AlertTriangle,
  Compass,
  Route,
  ShieldAlert,
  Swords,
  X,
} from 'lucide-react';
import {
  DiplomaticActionType,
  DiplomaticRelation,
  Nation,
  PendingWarMoveRequest,
  SeaArmy,
  Territory,
} from '../../types/game';
import {
  calculateMilitaryAccessOfferCost,
  evaluateMilitaryAccessUltimatumStrength,
} from '../../engine/diplomacyAndWarActions';
import {
  computeTargetDefensiveCoalition,
  getOrCreateRelation,
} from '../../engine/core/diplomacyHelpers';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import {
  cleanNationName,
  cleanProvinceName,
  formatTroopsShort,
} from '../../utils/formatters';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';

interface WarMoveConfirmationModalProps {
  pendingWarMove: PendingWarMoveRequest | null;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  seaArmies: SeaArmy[];
  hidden?: boolean;
  onConfirmWarMove: () => void;
  onRequestMilitaryAccess: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
  onDismiss: () => void;
}

export const WarMoveConfirmationModal: React.FC<WarMoveConfirmationModalProps> = ({
  pendingWarMove,
  playerNationId,
  nations,
  territories,
  relations,
  seaArmies,
  hidden = false,
  onConfirmWarMove,
  onRequestMilitaryAccess,
  onDismiss,
}) => {
  const corridorBlockingId = pendingWarMove?.corridorBlockingNationId;
  const isCorridorPrompt = Boolean(corridorBlockingId);
  const pendingTargetNation = pendingWarMove
    ? nations[pendingWarMove.targetNationId]
    : null;
  const pendingBlockingNation = corridorBlockingId
    ? nations[corridorBlockingId]
    : pendingTargetNation;
  const pendingFromTerritory = pendingWarMove
    ? territories[pendingWarMove.fromId]
    : null;
  const pendingSourceSeaArmy = pendingWarMove?.sourceSeaArmyId
    ? seaArmies.find((s) => s.id === pendingWarMove.sourceSeaArmyId) || null
    : null;
  const pendingToTerritory = pendingWarMove
    ? territories[pendingWarMove.toId]
    : null;

  const isOpen = Boolean(
    !hidden &&
      pendingWarMove &&
      pendingTargetNation &&
      pendingBlockingNation &&
      (pendingFromTerritory || pendingSourceSeaArmy) &&
      pendingToTerritory
  );

  const dialogRef = useAccessibleDialog(isOpen, onDismiss);

  if (
    !isOpen ||
    !pendingWarMove ||
    !pendingTargetNation ||
    !pendingBlockingNation ||
    !pendingToTerritory
  ) {
    return null;
  }

  const effectiveDiplomacyNationId =
    corridorBlockingId || pendingWarMove.targetNationId;
  const playerNat = nations[playerNationId];
  const relWithBlocking = getOrCreateRelation(
    relations,
    playerNationId,
    effectiveDiplomacyNationId
  );
  const totalPlayerGarrison = Object.values(territories)
    .filter((t) => t.ownerId === playerNationId)
    .reduce((sum, t) => sum + t.garrison, 0);

  const offerGoldCost = calculateMilitaryAccessOfferCost(
    effectiveDiplomacyNationId,
    territories,
    relWithBlocking.score
  );
  const ultimatumEval = evaluateMilitaryAccessUltimatumStrength({
    requesterNationId: playerNationId,
    targetNationId: effectiveDiplomacyNationId,
    requesterArmyOverride: totalPlayerGarrison,
    territories,
    nations,
    relations,
  });

  const canStandardAccess =
    !relWithBlocking.hasEmbargo && relWithBlocking.score >= 5;
  const canPaidOffer =
    !relWithBlocking.hasEmbargo &&
    relWithBlocking.score >= -35 &&
    (playerNat?.treasury || 0) >= offerGoldCost;
  const canUltimatum =
    !relWithBlocking.isAllied &&
    !relWithBlocking.allianceType &&
    !relWithBlocking.hasNonAggression &&
    pendingBlockingNation.vassalOf !== playerNationId;

  const targetDefenders = computeTargetDefensiveCoalition({
    targetNationId: effectiveDiplomacyNationId,
    attackerNationId: playerNationId,
    nations,
    relations,
    territories,
  });

  if (isCorridorPrompt) {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 bg-black/80 backdrop-blur-[2px]">
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="corridor-access-title"
          aria-describedby="corridor-access-description"
          tabIndex={-1}
          className="w-full max-w-md bg-[#14100c] border border-[#caa15a]/65 rounded-2xl shadow-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain text-[#f3ead7]"
        >
          <div className="px-4 py-3 bg-gradient-to-r from-[#281f12] via-[#1b1510] to-[#14100c] border-b border-[#caa15a]/35 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#caa15a]/20 border border-[#caa15a]/50 flex items-center justify-center shadow">
                <Route className="w-5 h-5 text-[#e0b86e]" />
              </div>
              <div>
                <h3
                  id="corridor-access-title"
                  className="font-display font-bold text-sm sm:text-base text-[#f3ead7]"
                >
                  Askerî Geçiş Koridoru Gerekli
                </h3>
                <p className="text-[11px] text-[#e0b86e]">
                  Aradaki Tarafsız Devlet: {cleanNationName(pendingBlockingNation.name)}
                </p>
              </div>
            </div>
            <button
              onClick={onDismiss}
              aria-label="Askerî geçiş koridoru penceresini kapat"
              className="w-7 h-7 rounded-lg bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/25 flex items-center justify-center text-[#9d8f76] hover:text-[#f3ead7] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#0f0c09] border border-[#caa15a]/25">
              <div className="flex items-center gap-2.5">
                <NationFlagCanvasBadge
                  nationId={pendingBlockingNation.id}
                  flagCode={pendingBlockingNation.flagCode}
                  color={pendingBlockingNation.color}
                  width={38}
                  height={26}
                />
                <div>
                  <div className="font-bold text-[#f3ead7] text-sm">
                    {cleanNationName(pendingBlockingNation.name)}
                  </div>
                  <div className="text-[11px] text-[#9d8f76]">
                    İlişki:{' '}
                    <strong
                      className={
                        relWithBlocking.score >= 5
                          ? 'text-emerald-400'
                          : relWithBlocking.score < 0
                          ? 'text-rose-400'
                          : 'text-[#e0b86e]'
                      }
                    >
                      {relWithBlocking.score > 0
                        ? `+${relWithBlocking.score}`
                        : relWithBlocking.score}
                    </strong>{' '}
                    · Güç Oranı:{' '}
                    <strong className="text-[#e0b86e]">
                      {ultimatumEval.actualRatio}x / {ultimatumEval.requiredRatio}x
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <p
              id="corridor-access-description"
              className="text-[#d4c8b4] leading-relaxed"
            >
              Ordular tarafsız ülke topraklarının üstünden atlayamaz.{' '}
              <strong>{cleanProvinceName(pendingToTerritory.name)}</strong> (
              {cleanNationName(pendingTargetNation.name)}) cephesine karadan
              ulaşabilmek için aradaki{' '}
              <strong>{cleanNationName(pendingBlockingNation.name)}</strong>{' '}
              devletinden geçici Askerî Geçiş İzni alabilir, altın teklif
              edebilir veya zayıfsa ültimatom gönderebilirsiniz:
            </p>

            <div className="space-y-2 pt-1">
              {canStandardAccess && (
                <button
                  onClick={() =>
                    onRequestMilitaryAccess(
                      effectiveDiplomacyNationId,
                      'MILITARY_ACCESS'
                    )
                  }
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-900/60 hover:bg-emerald-800/75 border border-emerald-500/45 text-emerald-100 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-emerald-300" />
                  <span>Askerî Geçiş İzni Al ve Cepheye Yürü (10 DP)</span>
                </button>
              )}

              <button
                onClick={() =>
                  onRequestMilitaryAccess(
                    effectiveDiplomacyNationId,
                    'OFFER_MILITARY_ACCESS'
                  )
                }
                disabled={!canPaidOffer}
                className="w-full py-2.5 px-4 rounded-xl bg-[#caa15a]/20 hover:bg-[#caa15a]/30 disabled:opacity-45 disabled:cursor-not-allowed border border-[#caa15a]/50 text-[#e0b86e] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <AoH3PaintedEmblem id="gold" size="2xs" />
                <span>
                  Altın Teklifli Geçiş İzni Al ve Yürü (-{offerGoldCost} Altın · 10 DP)
                </span>
              </button>

              {canUltimatum && (
                <button
                  onClick={() =>
                    onRequestMilitaryAccess(
                      effectiveDiplomacyNationId,
                      'ULTIMATUM_MILITARY_ACCESS'
                    )
                  }
                  className={`w-full py-2.5 px-4 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 cursor-pointer ${
                    ultimatumEval.willAccept
                      ? 'bg-amber-900/55 hover:bg-amber-800/70 border-amber-400/50 text-amber-100'
                      : 'bg-[#261616] hover:bg-[#331d1d] border-rose-500/40 text-rose-200'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 text-amber-300" />
                  <span>
                    {ultimatumEval.willAccept
                      ? `Geçiş Ültimatomu Gönder — Boyun Eğecek (${ultimatumEval.actualRatio}x · 16 DP)`
                      : `Geçiş Ültimatomu Gönder (${ultimatumEval.actualRatio}x/${ultimatumEval.requiredRatio}x · 16 DP)`}
                  </span>
                </button>
              )}

              <button
                onClick={() => {
                  onDismiss();
                  onRequestMilitaryAccess(
                    effectiveDiplomacyNationId,
                    'DECLARE_WAR'
                  );
                }}
                className="w-full py-2 px-4 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Swords className="w-4 h-4" />
                <span>
                  {cleanNationName(pendingBlockingNation.name)} Devletine Savaş Aç
                </span>
              </button>

              <button
                onClick={onDismiss}
                className="w-full py-2 px-4 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/20 text-[#9d8f76] hover:text-[#f3ead7] font-semibold text-xs cursor-pointer"
              >
                Hareket Emrini İptal Et
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 bg-black/80 backdrop-blur-[2px]">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="war-confirmation-title"
        aria-describedby="war-confirmation-description"
        tabIndex={-1}
        className="w-full max-w-md bg-[#14100c] border border-rose-500/60 rounded-2xl shadow-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain text-[#f3ead7]"
      >
        <div className="px-4 py-3 bg-gradient-to-r from-[#281214] via-[#1b1510] to-[#14100c] border-b border-rose-500/35 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-900/70 border border-rose-500/50 flex items-center justify-center shadow">
              <ShieldAlert className="w-5 h-5 text-rose-200" />
            </div>
            <div>
              <h3
                id="war-confirmation-title"
                className="font-display font-bold text-sm sm:text-base text-[#f3ead7]"
              >
                Sınır İhlali & Savaş İlanı Onayı
              </h3>
              <p className="text-[11px] text-rose-300">
                Diplomatik Kural: Tarafsız Ülke Toprağı
              </p>
            </div>
          </div>
          <button
            onClick={onDismiss}
            aria-label="Savaş ilanı onayını kapat"
            className="w-7 h-7 rounded-lg bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/25 flex items-center justify-center text-[#9d8f76] hover:text-[#f3ead7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#0f0c09] border border-[#caa15a]/25">
            <div className="flex items-center gap-2.5">
              <NationFlagCanvasBadge
                nationId={pendingTargetNation.id}
                flagCode={pendingTargetNation.flagCode}
                color={pendingTargetNation.color}
                width={38}
                height={26}
              />
              <div>
                <div className="font-bold text-[#f3ead7] text-sm">
                  {cleanNationName(pendingTargetNation.name)}
                </div>
                <div className="text-[11px] text-[#9d8f76]">
                  Hedef Eyalet:{' '}
                  <strong className="text-[#e0b86e]">
                    {cleanProvinceName(pendingToTerritory.name)}
                  </strong>{' '}
                  ({formatTroopsShort(pendingToTerritory.garrison)} Garnizon)
                </div>
              </div>
            </div>
          </div>

          <p
            id="war-confirmation-description"
            className="text-[#d4c8b4] leading-relaxed"
          >
            {pendingSourceSeaArmy ? (
              <>
                <strong>{pendingSourceSeaArmy.name}</strong> donanmanızdaki{' '}
                {formatTroopsShort(pendingSourceSeaArmy.troops)} askeri amfibi
                çıkarma ile{' '}
              </>
            ) : pendingWarMove.sourceTerritoryIds &&
              pendingWarMove.sourceTerritoryIds.length > 1 ? (
              <>
                <strong>
                  {pendingWarMove.sourceTerritoryIds.length} eyaletinizdeki
                </strong>{' '}
                (
                {pendingWarMove.sourceTerritoryIds
                  .slice(0, 3)
                  .map((id) => cleanProvinceName(territories[id]?.name || id))
                  .join(', ')}
                {pendingWarMove.sourceTerritoryIds.length > 3
                  ? ` +${pendingWarMove.sourceTerritoryIds.length - 3}`
                  : ''}
                ) ordularınızı{' '}
              </>
            ) : (
              <>
                <strong>
                  {cleanProvinceName(pendingFromTerritory?.name || '')}
                </strong>{' '}
                eyaletindeki ordunuzu{' '}
              </>
            )}
            <strong>{cleanNationName(pendingTargetNation.name)}</strong>{' '}
            egemenliğindeki{' '}
            <strong>{cleanProvinceName(pendingToTerritory.name)}</strong>{' '}
            toprağına yürütmek üzeresiniz. Aranızda resmi bir savaş veya askeri
            geçiş antlaşması bulunmuyor.
          </p>

          <div
            data-testid="war-move-target-allies"
            className="rounded-xl bg-[#18120e] border border-[#caa15a]/30 p-3 space-y-2"
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-[#e0b86e]">
              <span>Müttefikler &amp; Savunma Paktı (Karşı Cephede Savaşa Girecekler)</span>
              <span className="font-mono-num">{targetDefenders.length} Ülke</span>
            </div>
            {targetDefenders.length === 0 ? (
              <div className="text-[11px] text-[#9b8e78]">
                Hedef ülkenin savaşa katılacak aktif müttefiki veya savunma paktı yok.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {targetDefenders.map((entry) => (
                  <div
                    key={entry.nation.id}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-950/45 border border-rose-500/40 text-[11px]"
                  >
                    <NationFlagCanvasBadge
                      nationId={entry.nation.id}
                      flagCode={entry.nation.flagCode}
                      color={entry.nation.color}
                      width={20}
                      height={14}
                    />
                    <span className="font-bold text-rose-100">
                      {cleanNationName(entry.nation.name)}
                    </span>
                    <span className="text-[9.5px] text-rose-300">
                      ({entry.reason})
                    </span>
                    {entry.troops > 0 && (
                      <span className="font-mono-num text-[10px] font-bold text-amber-300">
                        · {formatTroopsShort(entry.troops)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2 pt-1">
            <button
              onClick={onConfirmWarMove}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-900/70 hover:bg-rose-800/80 border border-rose-500/50 text-rose-100 font-bold text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              <span>Resmen Savaş İlan Et ve Taarruza Geç</span>
            </button>

            {!pendingSourceSeaArmy && (
              <button
                onClick={() => {
                  onRequestMilitaryAccess(
                    pendingWarMove.targetNationId,
                    canStandardAccess
                      ? 'MILITARY_ACCESS'
                      : 'OFFER_MILITARY_ACCESS'
                  );
                }}
                className="w-full py-2 px-4 rounded-xl bg-[#caa15a]/15 hover:bg-[#caa15a]/25 border border-[#caa15a]/40 text-[#e0b86e] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-[#e0b86e]" />
                <span>
                  {canStandardAccess
                    ? 'Savaşmadan Askeri Geçiş İzni İste (10 DP)'
                    : `Altın Teklifli Askeri Geçiş İzni İste (-${offerGoldCost} Altın · 10 DP)`}
                </span>
              </button>
            )}

            <button
              onClick={onDismiss}
              className="w-full py-2 px-4 rounded-xl bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/20 text-[#9d8f76] hover:text-[#f3ead7] font-semibold text-xs cursor-pointer"
            >
              Hareket Emrini İptal Et
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
