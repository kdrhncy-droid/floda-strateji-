import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type {
  ActiveWar,
  DiplomaticActionType,
  DiplomaticRelation,
  Nation,
} from "../../../types/game";
import type { StraitNationAccessRule, StraitPolicyMode } from "../../../types/economy";
import type { StraitLiveStatus } from "../../../engine/straitsAndTradeEngine";
import {
  getActiveStraitPolicy,
  STRAIT_POLICY_META,
} from "../../../engine/straitPolicyEngine";
import {
  computeNavalStraitTransitFee,
  resolveNationStraitAccess,
} from "../../../engine/straitTransitToll";
import { isAtWar } from "../../../engine/core/diplomacyHelpers";
import { cleanNationName } from "../../../utils/formatters";
import { NationFlagCanvasBadge } from "../../../map/nationFlagRenderer";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";
import { StraitAccessManagerPanel } from "./StraitAccessManagerPanel";

interface StraitPolicySectionProps {
  allWorldStraits: StraitLiveStatus[];
  playerNationId: string;
  nations: Record<string, Nation>;
  relations?: Record<string, DiplomaticRelation>;
  wars?: ActiveWar[];
  onSelectTerritory: (territoryId: string) => void;
  onSetStraitPolicy?: (straitId: string, policy: StraitPolicyMode) => void;
  onSetStraitNationAccess?: (
    straitId: string,
    targetNationId: string,
    decision: StraitNationAccessRule | null
  ) => void;
  onRequestStraitPassage?: (straitId: string) => void;
  onRetaliateStraitBlock?: (straitId: string) => void;
  onDiplomaticAction?: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
}

const POLICY_ORDER: StraitPolicyMode[] = ["OPEN", "HIGH_TOLL", "CLOSED"];

const POLICY_GLYPHS: Record<StraitPolicyMode, "compass" | "gold" | "lock"> = {
  OPEN: "compass",
  HIGH_TOLL: "gold",
  CLOSED: "lock",
};

export const StraitPolicySection: React.FC<StraitPolicySectionProps> = ({
  allWorldStraits,
  playerNationId,
  nations,
  relations = {},
  wars = [],
  onSelectTerritory,
  onSetStraitPolicy,
  onSetStraitNationAccess,
  onRequestStraitPassage,
  onRetaliateStraitBlock,
  onDiplomaticAction,
}) => {
  const [expandedStraitId, setExpandedStraitId] = useState<string | null>(null);

  return (
    <div
      data-testid="economy-strait-policy-list"
      className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5"
    >
      {allWorldStraits.map((st) => {
        const rawShare = st.ownerTollShares[playerNationId] || 0;
        const { policy, controllerId } = getActiveStraitPolicy(st, nations);
        const policyMult = STRAIT_POLICY_META[policy].tollMult;
        const myShare = Math.round(rawShare * policyMult);
        const domNation = controllerId ? nations[controllerId] : null;
        const canControl = controllerId === playerNationId && Boolean(onSetStraitPolicy);
        const firstShoreId = st.activeShoreIds[0];
        const isExpanded = expandedStraitId === st.def.id;

        const ownRules = canControl
          ? nations[playerNationId]?.straitNationAccess?.[st.def.id] || {}
          : {};
        const allowCount = Object.values(ownRules).filter((v) => v === "ALLOW").length;
        const denyCount = Object.values(ownRules).filter((v) => v === "DENY").length;

        const foreignAccess =
          controllerId && controllerId !== playerNationId
            ? resolveNationStraitAccess({
                straitId: st.def.id,
                moverNationId: playerNationId,
                controllerId,
                nations,
                relations,
                wars,
              })
            : null;
        const foreignEstFee = foreignAccess
          ? computeNavalStraitTransitFee({
              baseDailyToll: st.def.baseDailyToll,
              shipCount: 5,
              controllerPolicy: foreignAccess.policy,
              isAllied: foreignAccess.isAllied,
              isVassalPair: foreignAccess.isVassalPair,
              hasTradeAgreement: foreignAccess.hasTradeAgreement,
            })
          : null;
        const atWarWithCtrl =
          Boolean(controllerId && controllerId !== playerNationId) &&
          isAtWar(wars, playerNationId, controllerId!);

        return (
          <div
            key={st.def.id}
            data-testid={`strait-row-${st.def.id}`}
            className={`px-2.5 py-2 rounded-lg border space-y-1.5 text-[11px] ${
              foreignAccess && !foreignAccess.allowed
                ? "bg-rose-950/30 border-rose-500/55"
                : policy === "CLOSED"
                ? "bg-rose-950/25 border-rose-500/50"
                : myShare > 0
                ? "bg-[#211910] border-[#e0b86e]/65"
                : st.isContestedByWar
                ? "bg-rose-950/25 border-rose-500/45"
                : "bg-[#1b1510] border-[#caa15a]/25"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="font-bold text-[#f3ead7] flex items-center gap-1.5 truncate">
                  <AoH3GlyphSvg
                    name={
                      policy === "CLOSED" || (foreignAccess && !foreignAccess.allowed)
                        ? "lock"
                        : "anchor"
                    }
                    className={`w-3.5 h-3.5 shrink-0 ${
                      policy === "CLOSED" || (foreignAccess && !foreignAccess.allowed)
                        ? "text-rose-400"
                        : "text-[#e0b86e]"
                    }`}
                  />
                  <span className="truncate">{st.def.name}</span>
                  {policy !== "OPEN" && (
                    <span
                      className={`text-[9.5px] font-extrabold shrink-0 ${
                        policy === "CLOSED" ? "text-rose-300" : "text-amber-300"
                      }`}
                    >
                      · {STRAIT_POLICY_META[policy].shortLabel}
                    </span>
                  )}
                </div>

                <div className="text-[10px] font-mono-num text-[#b8a990] flex items-center gap-1.5 truncate">
                  {domNation && (
                    <NationFlagCanvasBadge
                      nationId={domNation.id}
                      flagCode={domNation.flagCode}
                      color={domNation.color}
                      width={18}
                      height={12}
                      className="rounded-[2px] shrink-0"
                    />
                  )}
                  <span className="truncate">
                    {domNation ? cleanNationName(domNation.name) : "Paylaşımlı"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-400 font-bold shrink-0">
                    +{myShare > 0 ? myShare : Math.round(st.totalDailyToll * policyMult)}A/g
                  </span>
                </div>

                {foreignAccess && foreignEstFee && (
                  <div className="text-[9.5px] font-mono-num pt-0.5 flex flex-wrap items-center gap-2">
                    {foreignAccess.allowed ? (
                      <>
                        <span className="text-emerald-300 font-semibold inline-flex items-center gap-1">
                          <AoH3GlyphSvg name="check" className="w-2.5 h-2.5 shrink-0" />
                          <span>
                            {foreignAccess.explicitRule === "ALLOW" ? "Özel İzinli" : "Geçiş Açık"}
                          </span>
                        </span>
                        <span className="text-[#e0b86e] font-bold inline-flex items-center gap-1">
                          <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 shrink-0" />
                          <span>
                            {foreignEstFee.tollGold === 0
                              ? "Ücretsiz"
                              : `~${foreignEstFee.tollGold}A`}
                            {foreignEstFee.discountLabel
                              ? ` (${foreignEstFee.discountLabel})`
                              : ""}
                          </span>
                        </span>
                      </>
                    ) : (
                      <span className="text-rose-300 font-semibold inline-flex items-center gap-1">
                        <AoH3GlyphSvg name="ban" className="w-2.5 h-2.5 shrink-0" />
                        <span>
                          {foreignAccess.reasonCode === "EXPLICIT_DENY"
                            ? "Geçiş Yasaklandı"
                            : foreignAccess.reasonCode === "WAR"
                            ? "Savaş Ablukası"
                            : foreignAccess.reasonCode === "EMBARGO"
                            ? "Ticaret Ambargosu"
                            : "Kapalı · İzin Gerekli"}
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {firstShoreId && (
                <button
                  type="button"
                  onClick={() => onSelectTerritory(firstShoreId)}
                  aria-label={`${st.def.name} boğazına odaklan`}
                  className="min-h-[34px] px-2 py-1 rounded-lg bg-[#241c14] hover:bg-[#31261b] border border-[#caa15a]/35 text-[10.5px] font-semibold text-[#e0b86e] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <AoH3GlyphSvg name="pin" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {canControl && onSetStraitPolicy && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1">
                  {POLICY_ORDER.map((mode) => {
                    const active = policy === mode;
                    const meta = STRAIT_POLICY_META[mode];
                    return (
                      <button
                        key={mode}
                        type="button"
                        data-testid={`strait-policy-${st.def.id}-${mode}`}
                        title={meta.description}
                        onClick={() => onSetStraitPolicy(st.def.id, mode)}
                        className={`min-h-[34px] px-1.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                          active
                            ? mode === "CLOSED"
                              ? "bg-rose-700/85 border-rose-400 text-white"
                              : "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border-[#f2d699] text-[#14100c]"
                            : "bg-[#14100c] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/60"
                        }`}
                      >
                        <AoH3GlyphSvg name={POLICY_GLYPHS[mode]} className="w-3 h-3 shrink-0" />
                        <span>{meta.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {onSetStraitNationAccess && (
                  <button
                    type="button"
                    data-testid={`strait-manage-access-${st.def.id}`}
                    onClick={() =>
                      setExpandedStraitId(isExpanded ? null : st.def.id)
                    }
                    className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-[#14100c] hover:bg-[#1e1710] border border-[#caa15a]/35 text-[10.5px] font-bold text-[#e0b86e] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Ülke Geçiş İzinleri
                        {allowCount > 0 || denyCount > 0
                          ? ` (${allowCount} İzin · ${denyCount} Yasak)`
                          : ""}
                      </span>
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                )}

                {isExpanded && onSetStraitNationAccess && (
                  <StraitAccessManagerPanel
                    strait={st}
                    playerNationId={playerNationId}
                    nations={nations}
                    relations={relations}
                    wars={wars}
                    onSetStraitNationAccess={onSetStraitNationAccess}
                    onDiplomaticAction={onDiplomaticAction}
                  />
                )}
              </div>
            )}

            {!canControl &&
              controllerId &&
              domNation &&
              !atWarWithCtrl &&
              foreignAccess && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {onRequestStraitPassage &&
                    foreignAccess.explicitRule !== "ALLOW" &&
                    (!foreignAccess.allowed || policy === "CLOSED") && (
                      <button
                        type="button"
                        data-testid={`strait-request-passage-${st.def.id}`}
                        onClick={() => onRequestStraitPassage(st.def.id)}
                        className="flex-1 min-h-[34px] px-2 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] border border-[#f2d699] text-[#14100c] text-[10px] font-extrabold flex items-center justify-center gap-1 cursor-pointer hover:brightness-105"
                      >
                        <AoH3GlyphSvg name="scroll" className="w-3 h-3 shrink-0" />
                        <span>Boğaz Geçiş İzni İste</span>
                      </button>
                    )}

                  {onDiplomaticAction && !foreignAccess.hasTradeAgreement && (
                    <button
                      type="button"
                      data-testid={`strait-propose-trade-${st.def.id}`}
                      onClick={() => onDiplomaticAction(controllerId, "TRADE")}
                      className="flex-1 min-h-[34px] px-2 py-1 rounded-lg bg-[#14100c] hover:bg-[#231b12] border border-[#caa15a]/45 text-[#e0b86e] text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <AoH3GlyphSvg name="handshake" className="w-3 h-3 shrink-0" />
                      <span>Ticaret Anlaşması (-%35)</span>
                    </button>
                  )}

                  {!foreignAccess.allowed && onRetaliateStraitBlock && (
                    <button
                      type="button"
                      data-testid={`strait-retaliate-${st.def.id}`}
                      title="Kendi boğazlarınızda bu ülkeyi yasaklar, karşılıklı ticaret ambargosu uygular ve Serbest Geçiş Hakkı savaş sebebi açar."
                      onClick={() => onRetaliateStraitBlock(st.def.id)}
                      className="w-full min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/75 border border-rose-400/65 text-rose-100 text-[10.5px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                      <span>Misilleme &amp; Savaş Sebebi</span>
                    </button>
                  )}
                </div>
              )}
          </div>
        );
      })}
    </div>
  );
};
