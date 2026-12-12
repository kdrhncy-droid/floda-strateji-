import React, { useMemo, useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { CommandDrawersProps } from "./drawerTypes";
import { DiplomaticCapacityStrip } from "./diplomacy/DiplomaticCapacityStrip";
import { VassalManagementSection } from "./diplomacy/VassalManagementSection";
import { describePactCapacity } from "../../engine/actions/diplomacy/pactCapacityRules";
import {
  getOrCreateRelation,
  isAtWar,
} from "../../engine/simulationEngine";
import { calculateWarPeaceBudget } from "../../engine/diplomacyAndWarActions";
import {
  formatRemainingDurationShort,
} from "../../engine/diplomaticRealismEngine";
import { NationFlagCanvasBadge } from "../../map/nationFlagRenderer";
import { cleanNationName, formatTroopsShort } from "../../utils/formatters";
import { Nation, Territory } from "../../types/game";
import { AoH3GlyphSvg, AoH3MenuBanner } from "../illustrations/AoH3Illustrations";
import { AoH3PaintedEmblem } from "../common/AoH3PaintedEmblem";
import { HOI4_HYBRID_PROFILE_ID } from "../../data/modProfiles";
import { useModProfiles } from "../../hooks/useModProfiles";
import { Hoi4DiplomacyPanel } from "../hud/hoi4/Hoi4DiplomacyPanel";

export const DiplomacyDrawer: React.FC<CommandDrawersProps> = (props) => {
  const { onClose, playerNation, territories, nations, relations, wars, movements, onPeaceDeal, onSelectTerritory, onInspectNation, onOpenWarModal, onCallAllyToWar, onDiplomaticAction, onSetVassalPolicy, onPacifyVassal, onReleaseVassal, tick = 0 } = props;
  const { activeProfile } = useModProfiles();
  const [diploFilter, setDiploFilter] = useState<
    "ALL" | "ALLIES" | "NEIGHBORS" | "WARS"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const { provsByNation, marchingByNation, neighborNationIds } = useMemo(() => {
    const provMap = new Map<string, Territory[]>();
    const troopMap = new Map<string, number>();
    const neighbors = new Set<string>();

    for (const t of Object.values(territories)) {
      if (!t) continue;
      const list = provMap.get(t.ownerId);
      if (list) list.push(t);
      else provMap.set(t.ownerId, [t]);

      if (t.siege?.attackerId && t.siege.attackerTroops > 0) {
        troopMap.set(
          t.siege.attackerId,
          (troopMap.get(t.siege.attackerId) || 0) + t.siege.attackerTroops
        );
      }

      if (t.stationedArmies && t.stationedArmies.length > 0) {
        for (const st of t.stationedArmies) {
          if (st.troops > 0) {
            troopMap.set(st.ownerId, (troopMap.get(st.ownerId) || 0) + st.troops);
          }
        }
      }

      if (t.ownerId === playerNation.id) {
        for (const nbId of t.neighbors) {
          const nbOwner = territories[nbId]?.ownerId;
          if (nbOwner && nbOwner !== playerNation.id) {
            neighbors.add(nbOwner);
          }
        }
      }
    }

    for (const mv of movements) {
      troopMap.set(mv.ownerId, (troopMap.get(mv.ownerId) || 0) + mv.troops);
    }

    return {
      provsByNation: provMap,
      marchingByNation: troopMap,
      neighborNationIds: neighbors,
    };
  }, [territories, movements, playerNation.id]);

  const playerCapacity = useMemo(
    () =>
      describePactCapacity({
        nation: playerNation,
        territories,
        relations,
        nations,
      }),
    [playerNation, territories, relations, nations]
  );

  const pactSummary = useMemo(() => {
    const allies: {
      nation: Nation;
      kind: "OFFENSIVE" | "DEFENSIVE" | "VASSAL";
      remainingDays?: number;
    }[] = [];
    let tradeCount = 0;
    let nonAggressionCount = 0;

    for (const n of Object.values(nations)) {
      if (!n || n.id === playerNation.id || n.isEliminated) continue;
      const rel = getOrCreateRelation(relations, playerNation.id, n.id);
      if (rel.hasTradeAgreement) tradeCount += 1;
      if (rel.hasNonAggression) nonAggressionCount += 1;

      const remainingDays =
        typeof rel.allianceExpiresAtTick === "number" &&
        rel.allianceExpiresAtTick > tick
          ? Math.max(1, rel.allianceExpiresAtTick - tick)
          : undefined;

      if (n.vassalOf === playerNation.id) {
        allies.push({ nation: n, kind: "VASSAL" });
      } else if (rel.allianceType === "OFFENSIVE") {
        allies.push({ nation: n, kind: "OFFENSIVE", remainingDays });
      } else if (rel.allianceType === "DEFENSIVE" || rel.isAllied) {
        allies.push({ nation: n, kind: "DEFENSIVE", remainingDays });
      }
    }

    allies.sort((a, b) => {
      const rank = (k: "OFFENSIVE" | "DEFENSIVE" | "VASSAL") =>
        k === "OFFENSIVE" ? 0 : k === "VASSAL" ? 1 : 2;
      return rank(a.kind) - rank(b.kind);
    });

    const alliedIdSet = new Set(allies.map((a) => a.nation.id));
    const offensiveCount = allies.filter((a) => a.kind === "OFFENSIVE").length;
    const defensiveCount = allies.filter((a) => a.kind === "DEFENSIVE").length;

    return {
      allies,
      alliedIdSet,
      offensiveCount,
      defensiveCount,
      tradeCount,
      nonAggressionCount,
    };
  }, [nations, relations, playerNation.id, tick]);

  const playerWars = useMemo(
    () =>
      wars.filter(
        (w) =>
          w.attackerId === playerNation.id ||
          w.defenderId === playerNation.id ||
          w.attackers.includes(playerNation.id) ||
          w.defenders.includes(playerNation.id)
      ),
    [wars, playerNation.id]
  );

  const orderedRealms = useMemo(() => {
    const others = Object.values(nations)
      .filter((n) => n.id !== playerNation.id && !n.isEliminated)
      .filter((n) => {
        if (diploFilter === "ALLIES") {
          return pactSummary.alliedIdSet.has(n.id);
        }
        if (diploFilter === "NEIGHBORS") {
          return neighborNationIds.has(n.id);
        }
        if (diploFilter === "WARS") {
          const rel = getOrCreateRelation(relations, playerNation.id, n.id);
          return (
            Boolean(isAtWar(wars, playerNation.id, n.id)) ||
            rel.hasEmbargo ||
            rel.score < -15
          );
        }
        return true;
      })
      .sort((a, b) => {
        const aWar = isAtWar(wars, playerNation.id, a.id) ? 1 : 0;
        const bWar = isAtWar(wars, playerNation.id, b.id) ? 1 : 0;
        if (aWar !== bWar) return bWar - aWar;
        const aAllied = pactSummary.alliedIdSet.has(a.id) ? 1 : 0;
        const bAllied = pactSummary.alliedIdSet.has(b.id) ? 1 : 0;
        if (aAllied !== bAllied) return bAllied - aAllied;
        const aProvs = provsByNation.get(a.id)?.length || 0;
        const bProvs = provsByNation.get(b.id)?.length || 0;
        return bProvs - aProvs;
      });

    const list = diploFilter === "ALL" ? [playerNation, ...others] : others;
    const normQuery = searchQuery.trim().toLocaleLowerCase("tr-TR");
    if (!normQuery) return list;
    return list.filter((n) =>
      cleanNationName(n.name).toLocaleLowerCase("tr-TR").includes(normQuery)
    );
  }, [
    nations,
    playerNation,
    diploFilter,
    searchQuery,
    neighborNationIds,
    pactSummary.alliedIdSet,
    relations,
    wars,
    provsByNation,
  ]);

  if (activeProfile.id === HOI4_HYBRID_PROFILE_ID) {
    return <Hoi4DiplomacyPanel {...props} />;
  }

  return (
    <div className="space-y-2.5">
      {/* AoH3 Illustrated Oil-Painting Diplomacy Banner */}
      <AoH3MenuBanner
        artKey="COURT"
        branch="ADMINISTRATION"
        title="Diplomasi"
        subtitle={`${pactSummary.allies.length} İttifak · ${playerWars.length} Savaş`}
        icon="handshake"
        rightSlot={
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-[#14100c]/85 border border-[#caa15a]/35 font-mono-num text-[10.5px]">
            <span className="text-[#e0b86e] font-bold">
              {(playerNation.diplomacyPoints ?? 100).toFixed(0)} DP
            </span>
            <span className="text-[#caa15a]/40">·</span>
            <span
              title="Agresiflik 100 olursa koalisyon savaşı başlar"
              className={
                playerNation.aggressiveExpansion >= 90
                  ? "text-rose-400 font-extrabold animate-pulse"
                  : playerNation.aggressiveExpansion >= 60
                  ? "text-amber-400 font-bold"
                  : "text-emerald-400 font-bold"
              }
            >
              AE {Math.round(playerNation.aggressiveExpansion)}
            </span>
          </div>
        }
      />

      {/* Compact Active Wars & Allied Pact Flags Strip */}
      <div
        data-testid="diplomacy-alliance-hub"
        className="bg-[#14100c] border border-[#caa15a]/35 rounded-xl p-2.5 space-y-2"
      >
        <div
          data-testid="diplomacy-quota-strip"
          className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono-num text-[#d8cbb5]"
        >
          <span className="font-display text-xs font-bold text-[#f3ead7] flex items-center gap-1.5">
            <AoH3PaintedEmblem
              id="nav_diplomacy"
              size="xs"
              fallback={<AoH3GlyphSvg name="handshake" className="w-3.5 h-3.5 text-[#e0b86e]" />}
            />
            <span>İttifak &amp; Kontenjan</span>
          </span>
          <DiplomaticCapacityStrip capacity={playerCapacity} />
        </div>

        {/* Player Active Wars */}
        {playerWars.length > 0 && (
          <div className="space-y-1.5">
            {playerWars.map((w) => {
              const isAttackerSide =
                w.attackerId === playerNation.id ||
                w.attackers.includes(playerNation.id);
              const enemyId = isAttackerSide ? w.defenderId : w.attackerId;
              const enemy = nations[enemyId];
              const playerWarScore = calculateWarPeaceBudget(
                w,
                playerNation.id,
                territories
              ).warBalanceScore;

              return (
                <div
                  key={w.id}
                  className="bg-rose-950/30 border border-rose-500/45 rounded-lg px-2 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {enemy && (
                      <NationFlagCanvasBadge
                        nationId={enemy.id}
                        flagCode={enemy.flagCode}
                        color={enemy.color}
                        width={24}
                        height={16}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#f3ead7] truncate">
                        {cleanNationName(enemy?.name || "Düşman")}
                      </div>
                      <div className="text-[10px] font-mono-num font-bold flex items-center gap-1.5">
                        <span
                          className={
                            playerWarScore >= 15
                              ? "text-emerald-400"
                              : playerWarScore <= -15
                              ? "text-rose-400"
                              : "text-[#e0b86e]"
                          }
                        >
                          Skor: {playerWarScore > 0 ? `+${playerWarScore}` : playerWarScore}%
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenWarModal) onOpenWarModal(w.id);
                      else onPeaceDeal(w.id, "WHITE_PEACE");
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] text-[10.5px] font-extrabold shadow flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <AoH3PaintedEmblem
                      id="war"
                      size="2xs"
                      className="border-[#14100c]/40"
                      fallback={<AoH3GlyphSvg name="sword" className="w-3 h-3" />}
                    />
                    <span>Barış</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Allied Flags Strip */}
        {pactSummary.allies.length === 0 ? (
          <div className="text-[10.5px] text-[#9e907a]">
            Aktif ittifak yok — aşağıdan bir devlet seçin.
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {pactSummary.allies.map(({ nation: ally, kind, remainingDays }) => {
              const callableWar = playerWars.find(
                (w) =>
                  !w.attackers.includes(ally.id) &&
                  !w.defenders.includes(ally.id)
              );
              const kindLabel =
                kind === "OFFENSIVE"
                  ? "Tam İttifak"
                  : kind === "VASSAL"
                  ? "Vasal"
                  : "Savunma Paktı";
              const tooltip = `${cleanNationName(ally.name)} · ${kindLabel}${
                remainingDays !== undefined
                  ? ` · ${formatRemainingDurationShort(remainingDays)}`
                  : ""
              }`;

              return (
                <div
                  key={ally.id}
                  className="bg-[#1b1510] border border-[#caa15a]/45 rounded-lg p-1 flex items-center gap-1"
                >
                  <button
                    type="button"
                    data-testid={`diplo-drawer-ally-flag-${ally.id}`}
                    title={tooltip}
                    aria-label={tooltip}
                    onClick={() => onInspectNation?.(ally.id)}
                    className="flex items-center gap-1 rounded hover:brightness-110 transition-all cursor-pointer"
                  >
                    <NationFlagCanvasBadge
                      nationId={ally.id}
                      flagCode={ally.flagCode}
                      color={ally.color}
                      width={30}
                      height={20}
                    />
                    <AoH3PaintedEmblem
                      id={
                        kind === "OFFENSIVE"
                          ? "offensive_pact"
                          : kind === "VASSAL"
                          ? "vassal"
                          : "defensive_pact"
                      }
                      size="2xs"
                      fallback={
                        <AoH3GlyphSvg
                          name={
                            kind === "OFFENSIVE"
                              ? "sword"
                              : kind === "VASSAL"
                              ? "crown"
                              : "shield"
                          }
                          className="w-2.5 h-2.5 text-[#e0b86e] shrink-0"
                        />
                      }
                    />
                  </button>
                  {callableWar && onCallAllyToWar && (
                    <button
                      type="button"
                      data-testid={`call-ally-${ally.id}`}
                      onClick={() => onCallAllyToWar(callableWar.id, ally.id)}
                      className="px-1.5 py-0.5 rounded bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] text-[9.5px] font-black cursor-pointer"
                    >
                      Çağır
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <VassalManagementSection playerNation={playerNation} nations={nations} territories={territories} relations={relations} wars={wars} currentTick={tick} onSetVassalPolicy={onSetVassalPolicy} onPacifyVassal={onPacifyVassal} onReleaseVassal={onReleaseVassal} onDiplomaticAction={onDiplomaticAction} />

      {/* Search + Compact Filter Strip */}
      <div className="space-y-1.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#b8a990] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Devlet ara..."
            aria-label="Diplomasi listesinde devlet ara"
            data-testid="diplo-search-input"
            className="w-full min-h-[34px] pl-8 pr-8 py-1 rounded-xl bg-[#16120e] border border-[#caa15a]/30 focus:border-[#e0b86e] focus:outline-none text-xs text-[#faf3e3] placeholder:text-[#8e806a]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Aramayı temizle"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded flex items-center justify-center text-[#b8a990] hover:text-[#faf3e3] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {(
            [
              {
                id: "ALL",
                label: `Tümü (${Object.values(nations).filter((n) => !n.isEliminated).length})`,
              },
              { id: "ALLIES", label: `İttifak (${pactSummary.allies.length})` },
              { id: "NEIGHBORS", label: "Komşu" },
              { id: "WARS", label: "Savaş" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`diplo-filter-${f.id}`}
              onClick={() => setDiploFilter(f.id)}
              className={`min-h-[32px] px-1.5 py-1 rounded-lg text-[10.5px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                diploFilter === f.id
                  ? "bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14100c] font-bold"
                  : "bg-[#16120e] text-[#d8cbb5] border border-[#caa15a]/25 hover:border-[#caa15a]/55"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Clean AoH3 Nation Rows: [Flag | Country Name | Relation Score | Army Strength] */}
      <div className="space-y-1 lg:max-h-[440px] lg:overflow-y-auto pr-0.5">
        {orderedRealms.length === 0 ? (
          <div className="p-4 text-center rounded-xl bg-[#16120e] border border-[#caa15a]/25 text-xs text-[#b8a990]">
            Bu filtreye uygun devlet bulunmuyor.
          </div>
        ) : (
          orderedRealms.map((realm) => {
            const isPlayer = realm.id === playerNation.id;
            const ownedProvs = provsByNation.get(realm.id) || [];
            const totalGarrison = ownedProvs.reduce(
              (sum, t) => sum + (t.garrison || 0),
              0
            );
            const totalArmy = totalGarrison + (marchingByNation.get(realm.id) || 0);
            const rel = isPlayer
              ? null
              : getOrCreateRelation(relations, playerNation.id, realm.id);
            const war = isPlayer
              ? null
              : isAtWar(wars, playerNation.id, realm.id);
            const playerWarScore = war
              ? calculateWarPeaceBudget(war, playerNation.id, territories)
                  .warBalanceScore
              : null;

            return (
              <div
                key={realm.id}
                data-testid={`diplomacy-nation-card-${realm.id}`}
                className={`relative overflow-hidden rounded-xl border flex items-center justify-between gap-1.5 transition-colors ${
                  isPlayer
                    ? "bg-[#211910] border-[#e0b86e]"
                    : war
                    ? "bg-rose-950/25 border-rose-500/45"
                    : rel?.allianceType || rel?.isAllied
                    ? "bg-[#1c1610] border-[#caa15a]/55"
                    : "bg-[#15110d] border-[#caa15a]/25 hover:border-[#caa15a]/55"
                }`}
              >
                <span
                  className="absolute inset-y-0 left-0 w-1"
                  style={{ backgroundColor: realm.color }}
                  aria-hidden="true"
                />

                {/* Clickable Row -> Opens Spacious NationDiplomacyModal */}
                <button
                  type="button"
                  data-testid={`diplo-inspect-${realm.id}`}
                  onClick={() => onInspectNation?.(realm.id)}
                  aria-label={`${cleanNationName(realm.name)} ülke özetini aç`}
                  className="flex-1 min-w-0 pl-2.5 pr-1 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <NationFlagCanvasBadge
                      nationId={realm.id}
                      flagCode={realm.flagCode}
                      color={realm.color}
                      width={28}
                      height={19}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="text-xs font-bold text-[#f3ead7] truncate">
                          {cleanNationName(realm.name)}
                        </span>
                        {isPlayer && (
                          <span className="text-[9.5px] font-black text-[#e0b86e] shrink-0">
                            · SİZ
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono-num text-[#b8a990] flex items-center gap-1.5">
                        <span
                          data-testid={`diplo-army-${realm.id}`}
                          className="inline-flex items-center gap-1 text-[#f3ead7] font-semibold"
                        >
                          <AoH3PaintedEmblem
                            id="army"
                            size="2xs"
                            className="w-3.5 h-3.5"
                            fallback={<AoH3GlyphSvg name="sword" className="w-2.5 h-2.5 text-[#e0b86e]" />}
                          />
                          <span>{formatTroopsShort(totalArmy)}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          data-testid={`diplo-gold-${realm.id}`}
                          className="inline-flex items-center gap-1 text-[#e0b86e]"
                        >
                          <AoH3GlyphSvg name="gold" className="w-2.5 h-2.5 shrink-0" />
                          <span>{Math.floor(realm.treasury).toLocaleString("tr-TR")}A</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Relation Score / War Status */}
                  <div className="flex items-center gap-1 font-mono-num text-[11px] font-bold shrink-0">
                    {isPlayer ? (
                      <AoH3PaintedEmblem
                        id="vassal"
                        size="2xs"
                        fallback={<AoH3GlyphSvg name="crown" className="w-3.5 h-3.5 text-[#e0b86e]" />}
                      />
                    ) : war ? (
                      <span className="text-rose-300 inline-flex items-center gap-1">
                        <AoH3PaintedEmblem
                          id="war"
                          size="2xs"
                          fallback={<AoH3GlyphSvg name="sword" className="w-3 h-3" />}
                        />
                        <span>
                          {(playerWarScore ?? war.attackerWarScore) > 0
                            ? `+${playerWarScore ?? war.attackerWarScore}`
                            : playerWarScore ?? war.attackerWarScore}
                          %
                        </span>
                      </span>
                    ) : rel?.allianceType === "OFFENSIVE" ? (
                      <span className="text-emerald-400">İttifak</span>
                    ) : rel?.allianceType === "DEFENSIVE" || rel?.isAllied ? (
                      <span className="text-emerald-400">Savunma</span>
                    ) : (
                      <span
                        className={
                          (rel?.score ?? 0) >= 25
                            ? "text-emerald-400"
                            : (rel?.score ?? 0) <= -25
                            ? "text-rose-400"
                            : "text-[#d8cbb5]"
                        }
                      >
                        {(rel?.score ?? 0) > 0
                          ? `+${rel?.score}`
                          : rel?.score ?? 0}
                      </span>
                    )}
                    <ChevronRight className="w-3.5 h-3.5 text-[#caa15a]" />
                  </div>
                </button>

                {/* Compact Map Focus Pin */}
                <button
                  type="button"
                  onClick={() => {
                    const capId = realm.capitalTerritoryId || ownedProvs[0]?.id;
                    if (capId) {
                      onSelectTerritory(capId);
                      onClose();
                    }
                  }}
                  aria-label={`${cleanNationName(realm.name)} başkentini haritada göster`}
                  title="Haritada Odaklan"
                  className="mr-1.5 w-8 h-8 rounded-lg bg-[#1b1510] hover:bg-[#271f17] border border-[#caa15a]/25 text-[#e0b86e] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <AoH3GlyphSvg name="pin" className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
