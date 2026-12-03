import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Scale, Shield, Swords, X } from 'lucide-react';
import {
  DiplomaticRelation,
  Nation,
  Territory,
  WarJustification,
} from '../../types/game';
import { computeTargetDefensiveCoalition } from '../../engine/core/diplomacyHelpers';
import { NationFlagCanvasBadge } from '../../map/nationFlagRenderer';
import { cleanNationName, formatTroopsShort } from '../../utils/formatters';
import { sound } from '../../utils/soundEngine';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';

interface CasusBelliChoiceModalProps {
  justification: WarJustification | null;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  territories?: Record<string, Territory>;
  onSelectOption: (justificationId: string, optionId: string) => void;
  onDefer: () => void;
  onCancelJustification: (justificationId: string) => void;
}

export const CasusBelliChoiceModal: React.FC<CasusBelliChoiceModalProps> = ({
  justification,
  nations,
  relations = {},
  territories,
  onSelectOption,
  onDefer,
  onCancelJustification,
}) => {
  const target = justification ? nations[justification.targetNationId] : null;
  const targetDefenders = useMemo(
    () =>
      computeTargetDefensiveCoalition({
        targetNationId: target?.id,
        attackerNationId: justification?.attackerId || '',
        nations,
        relations,
        territories,
      }),
    [target?.id, justification?.attackerId, nations, relations, territories]
  );
  const options = justification?.options ?? [];
  const isOpen = Boolean(
    justification &&
      justification.status === 'READY' &&
      target &&
      options.length >= 2
  );
  const dialogRef = useAccessibleDialog(isOpen, onDefer);

  if (!isOpen || !justification || !target) return null;

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center p-3 bg-black/82 backdrop-blur-[2px]"
      onClick={onDefer}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="casus-belli-modal-title"
        tabIndex={-1}
        data-testid="casus-belli-choice-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-xl bg-[#14100c] border border-[#caa15a]/65 shadow-[0_24px_64px_rgba(0,0,0,0.88)] text-[#f3ead7] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#2c1215] via-[#1d1510] to-[#14100c] border-b border-[#caa15a]/35 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <NationFlagCanvasBadge
              nationId={target.id}
              flagCode={target.flagCode}
              color={target.color}
              width={40}
              height={28}
            />
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#e0b86e]">
                Savaş Sebebi Hazır · Diplomatik Karar
              </div>
              <h3
                id="casus-belli-modal-title"
                className="font-display font-bold text-sm sm:text-base text-[#faf3e3] truncate"
              >
                {cleanNationName(target.name)} Üzerine Sefer Gerekçesi Seçin
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onDefer}
            aria-label="Kararı beklet"
            className="w-8 h-8 rounded-lg bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/30 flex items-center justify-center text-[#b8a990] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          <p className="text-xs text-[#c5b79e] leading-relaxed">
            Aylarca süren diplomatik hazırlık tamamlandı. Aşağıdaki iki gerekçeden
            birini seçtiğiniz anda{' '}
            <strong className="text-[#faf3e3]">
              {cleanNationName(target.name)}
            </strong>{' '}
            devletine karşı savaş derhal başlar. Mantıksız bir bahane seçerseniz
            yine savaş ilan edebilirsiniz, ancak komşu ve bölge devletleriyle
            ilişkileriniz zedelenir.
          </p>

          <section
            data-testid="casus-belli-target-allies"
            className="rounded-xl bg-[#18120e] border border-[#caa15a]/30 p-3 space-y-2"
          >
            <div className="flex items-center justify-between text-xs font-bold text-[#e0b86e]">
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>Müttefikler &amp; Savunma Paktı (Hedefin Yanında Katılacaklar)</span>
              </span>
              <span className="font-mono-num text-[11px]">
                {targetDefenders.length} Ülke
              </span>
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
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {options.map((opt) => {
              const isAbsurd = opt.kind === 'ABSURD';
              return (
                <div
                  key={opt.id}
                  data-testid={`casus-belli-option-${opt.kind.toLowerCase()}`}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 transition-colors ${
                    isAbsurd
                      ? 'bg-[#1c1011] border-rose-500/50 hover:border-rose-400/80'
                      : 'bg-[#19140e] border-[#caa15a]/50 hover:border-[#e0b86e]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.1em] ${
                          isAbsurd ? 'text-rose-300' : 'text-[#e0b86e]'
                        }`}
                      >
                        {isAbsurd ? (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Scale className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{opt.tagLabel}</span>
                      </span>
                      <span className="font-mono-num text-[10.5px] font-bold text-[#c5b79e]">
                        {(opt.dpCostOverride ?? 0) === 0
                          ? '0 DP'
                          : `${opt.dpCostOverride} DP`}
                      </span>
                    </div>

                    <h4 className="font-display font-bold text-sm text-[#faf3e3] leading-snug">
                      {opt.title}
                    </h4>

                    <p className="text-[11.5px] text-[#cbbda4] leading-relaxed">
                      {opt.description}
                    </p>

                    <div className="pt-2 border-t border-white/10 space-y-1 text-[11px] font-mono-num">
                      {isAbsurd ? (
                        <>
                          <div className="flex items-center justify-between text-rose-300">
                            <span>Komşu &amp; Güç İlişkileri</span>
                            <span className="font-bold">
                              {opt.thirdPartyRelationPenalty} (≤8 ülke)
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-amber-300">
                            <span>Saldırgan Yayılma Etkisi</span>
                            <span className="font-bold">
                              {opt.aeDelta >= 0 ? `+${opt.aeDelta}` : opt.aeDelta} AE
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center justify-between text-emerald-300">
                            <span>3. Ülke İlişkileri</span>
                            <span className="font-bold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Korunur
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-emerald-300/90">
                            <span>Saldırgan Yayılma Etkisi</span>
                            <span className="font-bold">
                              {opt.aeDelta >= 0 ? `+${opt.aeDelta}` : opt.aeDelta} AE
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`casus-belli-select-${opt.kind.toLowerCase()}`}
                    onClick={() => {
                      sound.playClick();
                      onSelectOption(justification.id, opt.id);
                    }}
                    className={`mt-3.5 min-h-[42px] w-full px-3 py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isAbsurd
                        ? 'bg-rose-800 hover:bg-rose-700 border border-rose-400/55 text-white'
                        : 'bg-gradient-to-r from-[#8b1e24] to-[#a9262c] hover:from-[#a1242b] hover:to-[#bf2d34] border border-[#e0b86e]/65 text-[#faf3e3]'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isAbsurd
                        ? 'Bahane ile Savaş İlan Et'
                        : 'Bu Sebeple Savaş İlan Et'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {justification.calledAllyIds.length > 0 && (
            <div className="text-[11px] text-[#c5b79e] border-t border-[#caa15a]/20 pt-2">
              Çağrılacak müttefikler:{' '}
              <strong className="text-[#e0b86e]">
                {justification.calledAllyIds
                  .map((id) => cleanNationName(nations[id]?.name || id))
                  .join(', ')}
              </strong>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#caa15a]/20">
            <button
              type="button"
              data-testid="casus-belli-cancel-btn"
              onClick={() => {
                sound.playClick();
                onCancelJustification(justification.id);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1b1510] hover:bg-rose-950/60 border border-rose-500/35 text-[11px] font-semibold text-rose-300 cursor-pointer"
            >
              Savaş Hazırlığını İptal Et
            </button>
            <button
              type="button"
              data-testid="casus-belli-defer-btn"
              onClick={() => {
                sound.playClick();
                onDefer();
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1b1510] hover:bg-[#2a2117] border border-[#caa15a]/35 text-[11px] font-semibold text-[#d8cbb5] cursor-pointer"
            >
              Şimdi Değil (Beklet)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
