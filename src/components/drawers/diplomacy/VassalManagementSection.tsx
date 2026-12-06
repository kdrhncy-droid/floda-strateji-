import React, { useMemo } from "react";
import type {
  ActiveWar,
  DiplomaticActionType,
  DiplomaticRelation,
  Nation,
  Territory,
} from "../../../types/game";
import type { VassalAutonomyLevel, VassalTributeRate } from "../../../types/economy";
import {
  computeOverlordVassalLedger,
  VASSAL_ANNEX_MAX_LIBERTY_DESIRE,
  VASSAL_AUTONOMY_CONFIG,
  VASSAL_PACIFY_DP_COST,
  VASSAL_PACIFY_GOLD_COST,
  VASSAL_TRIBUTE_OPTIONS,
} from "../../../engine/vassalGovernanceEngine";
import { NationFlagCanvasBadge } from "../../../map/nationFlagRenderer";
import { cleanNationName } from "../../../utils/formatters";
import { sound } from "../../../utils/soundEngine";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { AoH3PaintedEmblem } from "../../common/AoH3PaintedEmblem";

interface VassalManagementSectionProps {
  playerNation: Nation;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  currentTick: number;
  onSetVassalPolicy?: (
    vassalId: string,
    policy: { tributeRate?: VassalTributeRate; autonomy?: VassalAutonomyLevel }
  ) => void;
  onPacifyVassal?: (vassalId: string) => void;
  onReleaseVassal?: (vassalId: string) => void;
  onDiplomaticAction?: (targetNationId: string, action: DiplomaticActionType) => void;
}

const AUTONOMY_ORDER: VassalAutonomyLevel[] = ["AUTONOMOUS", "STANDARD", "STRICT"];

export const VassalManagementSection: React.FC<VassalManagementSectionProps> = ({
  playerNation,
  nations,
  territories,
  relations,
  wars,
  currentTick,
  onSetVassalPolicy,
  onPacifyVassal,
  onReleaseVassal,
  onDiplomaticAction,
}) => {
  const ledger = useMemo(
    () =>
      computeOverlordVassalLedger({
        overlordId: playerNation.id,
        nations,
        territories,
        relations,
        wars,
        currentTick,
      }),
    [playerNation.id, nations, territories, relations, wars, currentTick]
  );

  if (ledger.vassals.length === 0) return null;

  return (
    <div
      data-testid="diplomacy-vassal-hub"
      className="bg-[#14100c] border border-[#caa15a]/40 rounded-xl p-2.5 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#caa15a]/20 pb-1.5">
        <span className="font-display text-xs font-bold text-[#f3ead7] flex items-center gap-1.5">
          <AoH3PaintedEmblem
            id="vassal"
            size="xs"
            fallback={<AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />}
          />
          <span>Vasal Yönetimi ({ledger.vassals.length})</span>
        </span>
        <span className="font-mono-num text-[10.5px] font-bold text-emerald-400 inline-flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1">
            <AoH3GlyphSvg name="gold" className="w-3 h-3 shrink-0 text-[#e0b86e]" />
            <span>+{ledger.totalDailyTributeGold}A/g</span>
          </span>
          {ledger.totalDailyManpower > 0 && (
            <span className="inline-flex items-center gap-1 text-sky-300">
              <AoH3GlyphSvg name="users" className="w-3 h-3 shrink-0" />
              <span>+{ledger.totalDailyManpower} İG/g</span>
            </span>
          )}
        </span>
      </div>

      <div className="space-y-2">
        {ledger.vassals.map((prof) => {
          const vassal = nations[prof.vassalId];
          if (!vassal) return null;
          const barClass =
            prof.status === "REBELLIOUS"
              ? "bg-rose-500"
              : prof.status === "RESTLESS"
              ? "bg-amber-400"
              : "bg-emerald-500";
          const statusTextClass =
            prof.status === "REBELLIOUS"
              ? "text-rose-400"
              : prof.status === "RESTLESS"
              ? "text-amber-300"
              : "text-emerald-400";
          const canPacify =
            prof.pacifyCooldownDays === 0 &&
            (playerNation.treasury ?? 0) >= VASSAL_PACIFY_GOLD_COST &&
            (playerNation.diplomacyPoints ?? 0) >= VASSAL_PACIFY_DP_COST;

          return (
            <div
              key={vassal.id}
              data-testid={`vassal-card-${vassal.id}`}
              className="rounded-xl bg-[#1b1510] border border-[#caa15a]/30 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <NationFlagCanvasBadge
                    nationId={vassal.id}
                    flagCode={vassal.flagCode}
                    color={vassal.color}
                    width={24}
                    height={16}
                  />
                  <span className="text-xs font-bold text-[#faf3e3] truncate">
                    {cleanNationName(vassal.name)}
                  </span>
                </div>
                <div className="font-mono-num text-[10.5px] flex items-center gap-1.5 shrink-0">
                  <span className="text-emerald-400 font-bold">
                    +{prof.estimatedDailyTributeGold}A/g
                  </span>
                  {prof.estimatedDailyManpower > 0 && (
                    <span className="text-sky-300">+{prof.estimatedDailyManpower} İG</span>
                  )}
                </div>
              </div>

              {/* Liberty Desire Gauge */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono-num">
                  <span className="text-[#b8a990] flex items-center gap-1">
                    {prof.status === "REBELLIOUS" && (
                      <AoH3GlyphSvg name="alert" className="w-3 h-3 text-rose-400 shrink-0" />
                    )}
                    <span>Bağımsızlık İsteği</span>
                  </span>
                  <span className={`font-bold ${statusTextClass}`}>
                    %{prof.libertyDesire} · {prof.statusLabel}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#0d0a07] border border-[#caa15a]/25 overflow-hidden">
                  <div
                    className={`h-full transition-all ${barClass}`}
                    style={{ width: `${prof.libertyDesire}%` }}
                  />
                </div>
              </div>

              {/* Tribute Rate Controls */}
              {onSetVassalPolicy && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <div className="space-y-1">
                    <div className="text-[10px] text-[#9b8d77] font-semibold inline-flex items-center gap-1">
                      <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
                      <span>Haraç Oranı</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {VASSAL_TRIBUTE_OPTIONS.map((rate) => {
                        const active = prof.tributeRate === rate;
                        return (
                          <button
                            key={rate}
                            type="button"
                            data-testid={`vassal-tribute-${vassal.id}-${rate}`}
                            onClick={() => onSetVassalPolicy(vassal.id, { tributeRate: rate })}
                            className={`min-h-[34px] rounded-lg text-[10.5px] font-mono-num font-bold border transition-colors cursor-pointer ${
                              active
                                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c]"
                                : "bg-[#14100c] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/60"
                            }`}
                          >
                            %{rate}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10px] text-[#9b8d77] font-semibold inline-flex items-center gap-1">
                      <AoH3GlyphSvg name="scale" className="w-2.5 h-2.5 text-[#e0b86e] shrink-0" />
                      <span>Özerklik Statüsü</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {AUTONOMY_ORDER.map((lvl) => {
                        const active = prof.autonomy === lvl;
                        return (
                          <button
                            key={lvl}
                            type="button"
                            data-testid={`vassal-autonomy-${vassal.id}-${lvl}`}
                            title={VASSAL_AUTONOMY_CONFIG[lvl].description}
                            onClick={() => onSetVassalPolicy(vassal.id, { autonomy: lvl })}
                            className={`min-h-[34px] rounded-lg text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                              active
                                ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c] font-bold"
                                : "bg-[#14100c] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/60"
                            }`}
                          >
                            {VASSAL_AUTONOMY_CONFIG[lvl].shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Actions: Pacify, Annex, Release */}
              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                {onPacifyVassal && (
                  <button
                    type="button"
                    data-testid={`vassal-pacify-${vassal.id}`}
                    disabled={!canPacify}
                    onClick={() => onPacifyVassal(vassal.id)}
                    title={`${VASSAL_PACIFY_GOLD_COST} Altın + ${VASSAL_PACIFY_DP_COST} DP ile bağımsızlık isteğini düşür`}
                    className={`min-h-[38px] px-2 py-1 rounded-lg text-[10.5px] font-bold border flex items-center justify-center gap-1 transition-colors ${
                      canPacify
                        ? "bg-[#241c14] hover:bg-[#31261b] border-[#caa15a]/45 text-[#f3ead7] cursor-pointer"
                        : "bg-[#120e0a] border-[#caa15a]/15 text-[#7c6f5c] cursor-not-allowed"
                    }`}
                  >
                    <AoH3GlyphSvg name="handshake" className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {prof.pacifyCooldownDays > 0
                        ? `${prof.pacifyCooldownDays}g`
                        : `Yatıştır (${VASSAL_PACIFY_GOLD_COST}A)`}
                    </span>
                  </button>
                )}

                {onDiplomaticAction && (
                  <button
                    type="button"
                    data-testid={`vassal-annex-${vassal.id}`}
                    disabled={!prof.canAnnexByLiberty}
                    onClick={() => {
                      sound.playClick();
                      onDiplomaticAction(vassal.id, "ANNEX_VASSAL");
                    }}
                    title={
                      prof.canAnnexByLiberty
                        ? "Vasal devleti barışçıl biçimde ilhak et"
                        : `İlhak için bağımsızlık isteği %${VASSAL_ANNEX_MAX_LIBERTY_DESIRE} altında olmalı`
                    }
                    className={`min-h-[38px] px-2 py-1 rounded-lg text-[10.5px] font-bold border flex items-center justify-center gap-1 transition-colors ${
                      prof.canAnnexByLiberty
                        ? "bg-amber-950/60 hover:bg-amber-900/70 border-[#e0b86e]/55 text-[#f3ead7] cursor-pointer"
                        : "bg-[#120e0a] border-[#caa15a]/15 text-[#7c6f5c] cursor-not-allowed"
                    }`}
                  >
                    <AoH3GlyphSvg name="crown" className="w-3 h-3 shrink-0" />
                    <span>İlhak Et</span>
                  </button>
                )}

                {onReleaseVassal && (
                  <button
                    type="button"
                    data-testid={`vassal-release-${vassal.id}`}
                    onClick={() => onReleaseVassal(vassal.id)}
                    className="min-h-[38px] px-2 py-1 rounded-lg bg-[#14100c] hover:bg-[#221a12] border border-[#caa15a]/30 text-[#d8cbb5] text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <AoH3GlyphSvg name="dove" className="w-3 h-3 shrink-0" />
                    <span>Özgür Bırak</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
