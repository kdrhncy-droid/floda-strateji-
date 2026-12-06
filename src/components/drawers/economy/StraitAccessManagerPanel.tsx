import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type {
  ActiveWar,
  DiplomaticActionType,
  DiplomaticRelation,
  Nation,
} from "../../../types/game";
import type { StraitNationAccessRule } from "../../../types/economy";
import type { StraitLiveStatus } from "../../../engine/straitsAndTradeEngine";
import { getOrCreateRelation, isAtWar } from "../../../engine/core/diplomacyHelpers";
import {
  computeNavalStraitTransitFee,
  resolveNationStraitAccess,
} from "../../../engine/straitTransitToll";
import { cleanNationName } from "../../../utils/formatters";
import { NationFlagCanvasBadge } from "../../../map/nationFlagRenderer";
import { AoH3GlyphSvg } from "../../illustrations/AoH3Illustrations";

interface StraitAccessManagerPanelProps {
  strait: StraitLiveStatus;
  playerNationId: string;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  onSetStraitNationAccess: (
    straitId: string,
    targetNationId: string,
    decision: StraitNationAccessRule | null
  ) => void;
  onDiplomaticAction?: (
    targetNationId: string,
    action: DiplomaticActionType
  ) => void;
}

type AccessFilter = "ALL" | "CUSTOM" | "TRADE";

export const StraitAccessManagerPanel: React.FC<StraitAccessManagerPanelProps> = ({
  strait,
  playerNationId,
  nations,
  relations,
  wars,
  onSetStraitNationAccess,
  onDiplomaticAction,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AccessFilter>("ALL");

  const player = nations[playerNationId];
  const explicitRules = player?.straitNationAccess?.[strait.def.id] || {};

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = Object.values(nations)
      .filter((n) => n && !n.isEliminated && n.id !== playerNationId)
      .map((target) => {
        const rel = getOrCreateRelation(relations, playerNationId, target.id);
        const atWar = isAtWar(wars, playerNationId, target.id);
        const rule = explicitRules[target.id] ?? null;
        const access = resolveNationStraitAccess({
          straitId: strait.def.id,
          moverNationId: target.id,
          controllerId: playerNationId,
          nations,
          relations,
          wars,
        });
        const estFee = computeNavalStraitTransitFee({
          baseDailyToll: strait.def.baseDailyToll,
          shipCount: 5,
          controllerPolicy: access.policy,
          isAllied: access.isAllied,
          isVassalPair: access.isVassalPair,
          hasTradeAgreement: access.hasTradeAgreement,
        });
        return { target, rel, atWar, rule, access, estFee };
      })
      .filter((item) => {
        if (filter === "CUSTOM" && !item.rule) return false;
        if (filter === "TRADE" && !item.rel.hasTradeAgreement) return false;
        if (q) {
          const clean = cleanNationName(item.target.name).toLowerCase();
          return clean.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        const aCustom = a.rule ? 1 : 0;
        const bCustom = b.rule ? 1 : 0;
        if (aCustom !== bCustom) return bCustom - aCustom;
        const aWar = a.atWar ? 1 : 0;
        const bWar = b.atWar ? 1 : 0;
        if (aWar !== bWar) return bWar - aWar;
        const aTrade = a.rel.hasTradeAgreement ? 1 : 0;
        const bTrade = b.rel.hasTradeAgreement ? 1 : 0;
        if (aTrade !== bTrade) return bTrade - aTrade;
        return b.rel.score - a.rel.score;
      });
    return list;
  }, [nations, relations, wars, playerNationId, strait, explicitRules, query, filter]);

  return (
    <div
      data-testid={`strait-access-panel-${strait.def.id}`}
      className="mt-1.5 pt-2 border-t border-[#caa15a]/25 space-y-2"
    >
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="w-3 h-3 text-[#9e907a] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ülke ara..."
            aria-label={`${strait.def.name} ülke geçiş izni ara`}
            className="w-full min-h-[32px] pl-6 pr-2 py-1 rounded-lg bg-[#120e0a] border border-[#caa15a]/30 text-[10.5px] text-[#f3ead7] placeholder-[#867965] focus:outline-none focus:border-[#e0b86e]"
          />
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {(
            [
              ["ALL", "Tümü"],
              ["CUSTOM", "Özel"],
              ["TRADE", "Ticaret"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[32px] px-2 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                filter === id
                  ? "bg-[#e0b86e] border-[#f2d699] text-[#14100c]"
                  : "bg-[#120e0a] border-[#caa15a]/25 text-[#c8bba4] hover:border-[#caa15a]/55"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1 max-h-[190px] overflow-y-auto pr-0.5">
        {rows.length === 0 ? (
          <div className="text-[10.5px] text-[#9b8d77] text-center py-2">
            Eşleşen devlet bulunamadı.
          </div>
        ) : (
          rows.slice(0, 30).map(({ target, rel, atWar, rule, access, estFee }) => {
            const statusText = atWar
              ? "Savaşta"
              : access.isVassalPair
              ? "Vasal · Ücretsiz"
              : rel.isAllied
              ? `Müttefik · ~${estFee.tollGold}A`
              : rel.hasTradeAgreement
              ? `Ticaret · ~${estFee.tollGold}A`
              : `İlişki ${rel.score >= 0 ? `+${rel.score}` : rel.score} · ~${estFee.tollGold}A`;

            return (
              <div
                key={target.id}
                data-testid={`strait-access-row-${strait.def.id}-${target.id}`}
                className="px-2 py-1.5 rounded-lg bg-[#14100c] border border-[#caa15a]/20 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <NationFlagCanvasBadge
                      nationId={target.id}
                      flagCode={target.flagCode}
                      color={target.color}
                      width={24}
                      height={17}
                      className="rounded shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-bold text-[#f3ead7] truncate">
                        {cleanNationName(target.name)}
                      </div>
                      <div className="text-[9.5px] font-mono-num text-[#b8a990] truncate">
                        {statusText}
                      </div>
                    </div>
                  </div>

                  {onDiplomaticAction && !atWar && !rel.hasTradeAgreement && (
                    <button
                      type="button"
                      title={`${cleanNationName(target.name)} ile Ticaret Anlaşması imzala`}
                      onClick={() => onDiplomaticAction(target.id, "TRADE")}
                      className="min-h-[28px] px-1.5 py-0.5 rounded bg-[#211910] hover:bg-[#2f2317] border border-[#caa15a]/35 text-[9.5px] font-bold text-[#e0b86e] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <AoH3GlyphSvg name="handshake" className="w-3 h-3 shrink-0" />
                      <span>Ticaret</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    data-testid={`strait-access-default-${strait.def.id}-${target.id}`}
                    onClick={() =>
                      onSetStraitNationAccess(strait.def.id, target.id, null)
                    }
                    className={`min-h-[30px] px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition-colors cursor-pointer ${
                      rule === null
                        ? "bg-[#2a2117] border-[#e0b86e]/70 text-[#f3ead7]"
                        : "bg-[#120e0a] border-[#caa15a]/20 text-[#9c8e78] hover:border-[#caa15a]/50"
                    }`}
                  >
                    Genel
                  </button>
                  <button
                    type="button"
                    data-testid={`strait-access-allow-${strait.def.id}-${target.id}`}
                    onClick={() =>
                      onSetStraitNationAccess(strait.def.id, target.id, "ALLOW")
                    }
                    className={`min-h-[30px] px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition-colors cursor-pointer ${
                      rule === "ALLOW"
                        ? "bg-emerald-700/85 border-emerald-400 text-white"
                        : "bg-[#120e0a] border-[#caa15a]/20 text-[#c8bba4] hover:border-emerald-500/50"
                    }`}
                  >
                    İzin Ver
                  </button>
                  <button
                    type="button"
                    data-testid={`strait-access-deny-${strait.def.id}-${target.id}`}
                    onClick={() =>
                      onSetStraitNationAccess(strait.def.id, target.id, "DENY")
                    }
                    className={`min-h-[30px] px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition-colors cursor-pointer ${
                      rule === "DENY"
                        ? "bg-rose-700/85 border-rose-400 text-white"
                        : "bg-[#120e0a] border-[#caa15a]/20 text-[#c8bba4] hover:border-rose-500/50"
                    }`}
                  >
                    Yasakla
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
