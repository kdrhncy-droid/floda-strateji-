import React, { useMemo, useState } from "react";
import {
  Swords,
  Shield,
  X,
  Handshake,
  Crown,
  Coins,
  Flag,
  Users,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  SeaArmy,
  Territory,
} from "../../types/game";
import { NationFlagCanvasBadge } from "../../map/nationFlagRenderer";
import {
  calculateProjectedPeaceAE,
  calculateProvinceDevelopment,
  getOrCreateRelation,
} from "../../engine/simulationEngine";
import {
  calculateProvincePeaceScoreCost,
  calculateWarPeaceBudget,
  PeaceConferenceRequest,
  pickBudgetFittingPeaceProvinces,
} from "../../engine/diplomacyAndWarActions";
import { sound } from "../../utils/soundEngine";
import { formatTroopsShort } from "../../utils/formatters";
import { useAccessibleDialog } from "../../hooks/useAccessibleDialog";
import { AoH3GlyphSvg, AoH3MenuBanner } from "../illustrations/AoH3Illustrations";

export interface UnifiedWarAndPeaceModalProps {
  war: ActiveWar;
  playerWars: ActiveWar[];
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  movements: ArmyMovement[];
  battles?: ActiveBattle[];
  seaArmies?: SeaArmy[];
  tick: number;
  onSelectWar: (warId: string) => void;
  onCallAllyToWar: (warId: string, allyNationId: string) => void;
  onResolvePeaceConference: (request: PeaceConferenceRequest) => void;
  onClose: () => void;
}

export const UnifiedWarAndPeaceModal: React.FC<UnifiedWarAndPeaceModalProps> = ({
  war,
  playerWars,
  playerNationId,
  nations,
  territories,
  relations,
  movements,
  battles = [],
  seaArmies = [],
  tick,
  onSelectWar,
  onCallAllyToWar,
  onResolvePeaceConference,
  onClose,
}) => {
  const dialogRef = useAccessibleDialog(Boolean(war), onClose);

  const budgetInfo = useMemo(
    () => calculateWarPeaceBudget(war, playerNationId, territories),
    [war, playerNationId, territories]
  );

  const {
    warBalanceScore,
    occupiedEnemyProvinces,
    claimableEnemyProvinces,
    availableBudget,
    enemyNationId,
    isPlayerAttackerSide,
    isPlayerWarLeader,
    allyWarLeaderId,
  } = budgetInfo;

  const playerNation = nations[playerNationId];
  const enemyNation = nations[enemyNationId];

  const playerSideIds = useMemo(
    () =>
      Array.from(
        new Set([
          playerNationId,
          ...(isPlayerAttackerSide ? war.attackers : war.defenders),
        ])
      ),
    [playerNationId, isPlayerAttackerSide, war.attackers, war.defenders]
  );

  const victorProvinceCount = useMemo(
    () =>
      Object.values(territories).filter(
        (t) =>
          t &&
          ((t.ownerId === playerNationId && !t.isOccupied) ||
            (t.isOccupied &&
              (t.occupiedFromId ?? t.coreOwnerId) === playerNationId))
      ).length,
    [territories, playerNationId]
  );

  // Default selection: pre-select occupied enemy provinces that fit within `availableBudget`
  const [selectedTerritoryIds, setSelectedTerritoryIds] = useState<string[]>(() =>
    pickBudgetFittingPeaceProvinces({
      claimableEnemyProvinces,
      playerSideIds,
      victorNation: playerNation,
      enemyNation,
      availableBudget,
      victorProvinceCount,
      onlyOccupied: true,
    })
  );
  const [demandVassal, setDemandVassal] = useState<boolean>(false);
  const [demandTribute, setDemandTribute] = useState<boolean>(false);
  const [demandReparations, setDemandReparations] = useState<boolean>(false);
  const enemySideIds = useMemo(
    () =>
      Array.from(
        new Set([
          enemyNationId,
          ...(isPlayerAttackerSide ? war.defenders : war.attackers),
        ])
      ),
    [enemyNationId, isPlayerAttackerSide, war.attackers, war.defenders]
  );

  // Sum ALL active forces per nation: garrisons, marching armies, besieging armies, field battle attackers, and fleets!
  const armyByNation = useMemo(() => {
    const map: Record<string, number> = {};
    const battleTerrIds = new Set(battles.map((b) => b.territoryId));
    for (const t of Object.values(territories)) {
      if (!t) continue;
      if (t.ownerId) {
        map[t.ownerId] = (map[t.ownerId] || 0) + (t.garrison || 0);
      }
      if (
        t.siege &&
        t.siege.attackerId &&
        t.siege.attackerTroops > 0 &&
        !battleTerrIds.has(t.id)
      ) {
        map[t.siege.attackerId] =
          (map[t.siege.attackerId] || 0) + t.siege.attackerTroops;
      }
    }
    for (const mv of movements) {
      if (!mv?.ownerId) continue;
      map[mv.ownerId] = (map[mv.ownerId] || 0) + (mv.troops || 0);
    }
    for (const btl of battles) {
      if (!btl) continue;
      if (btl.attackerId && btl.attackerTroops > 0) {
        map[btl.attackerId] = (map[btl.attackerId] || 0) + btl.attackerTroops;
      }
      const terrOwner = territories[btl.territoryId]?.ownerId;
      if (btl.defenderId && btl.defenderId !== terrOwner && btl.defenderTroops > 0) {
        map[btl.defenderId] = (map[btl.defenderId] || 0) + btl.defenderTroops;
      }
    }
    for (const sa of seaArmies) {
      if (!sa?.ownerId || sa.troops <= 0) continue;
      map[sa.ownerId] = (map[sa.ownerId] || 0) + sa.troops;
    }
    return map;
  }, [territories, movements, battles, seaArmies]);

  const ourTotalArmy = playerSideIds.reduce(
    (sum, id) => sum + (armyByNation[id] || 0),
    0
  );
  const enemyTotalArmy = enemySideIds.reduce(
    (sum, id) => sum + (armyByNation[id] || 0),
    0
  );
  const combinedArmy = ourTotalArmy + enemyTotalArmy;
  const ourPowerPct =
    combinedArmy <= 0 ? 50 : Math.round((ourTotalArmy / combinedArmy) * 100);
  const ourBarWidthPct =
    combinedArmy <= 0
      ? 50
      : ourTotalArmy <= 0
      ? 0
      : enemyTotalArmy <= 0
      ? 100
      : Math.max(6, Math.min(94, ourPowerPct));

  const ourCasualties = isPlayerAttackerSide
    ? war.casualtiesAttacker
    : war.casualtiesDefender;
  const enemyCasualties = isPlayerAttackerSide
    ? war.casualtiesDefender
    : war.casualtiesAttacker;

  // Allies eligible to be called into this war
  const callableAllies = useMemo(() => {
    const list: Nation[] = [];
    for (const nat of Object.values(nations)) {
      if (
        !nat ||
        nat.isEliminated ||
        nat.id === playerNationId ||
        playerSideIds.includes(nat.id) ||
        enemySideIds.includes(nat.id)
      ) {
        continue;
      }
      const rel = getOrCreateRelation(relations, playerNationId, nat.id);
      const isAllyOrPact =
        rel.isAllied ||
        Boolean(rel.allianceType) ||
        nat.vassalOf === playerNationId;
      if (!isAllyOrPact) continue;

      const relWithEnemy = getOrCreateRelation(relations, nat.id, enemyNationId);
      if (relWithEnemy.truceUntilTick > tick && nat.vassalOf !== playerNationId) {
        continue;
      }
      list.push(nat);
    }
    return list;
  }, [
    nations,
    playerNationId,
    playerSideIds,
    enemySideIds,
    relations,
    enemyNationId,
    tick,
  ]);

  // Enrich claimable enemy provinces with development score & AoH3 relative warscore point cost
  const provinceEntries = useMemo(() => {
    return claimableEnemyProvinces
      .map((terr) => {
        const isOccupiedByUs =
          playerSideIds.includes(terr.ownerId) && Boolean(terr.isOccupied);
        const dev = calculateProvinceDevelopment(terr, enemyNation);
        const pointCost = calculateProvincePeaceScoreCost(
          terr,
          enemyNation,
          isOccupiedByUs,
          {
            victorNation: playerNation,
            victorProvinceCount,
            defeatedProvinceCount: claimableEnemyProvinces.length,
          }
        );
        return {
          territory: terr,
          isOccupiedByUs,
          devScore: dev.developmentScore,
          pointCost,
        };
      })
      .sort((a, b) => {
        if (a.isOccupiedByUs !== b.isOccupiedByUs) {
          return a.isOccupiedByUs ? -1 : 1;
        }
        return a.pointCost - b.pointCost;
      });
  }, [
    claimableEnemyProvinces,
    playerSideIds,
    enemyNation,
    playerNation,
    victorProvinceCount,
  ]);

  const validSelectedIds = useMemo(() => {
    const validSet = new Set(provinceEntries.map((p) => p.territory.id));
    return selectedTerritoryIds.filter((id) => validSet.has(id));
  }, [selectedTerritoryIds, provinceEntries]);

  const isFullAnnexSelected =
    provinceEntries.length > 0 &&
    validSelectedIds.length === provinceEntries.length;

  const fullEnemyCost = useMemo(
    () => provinceEntries.reduce((s, item) => s + item.pointCost, 0),
    [provinceEntries]
  );

  const rawTerritoryCost = useMemo(() => {
    const selSet = new Set(validSelectedIds);
    let sum = 0;
    for (const item of provinceEntries) {
      if (selSet.has(item.territory.id)) {
        sum += item.pointCost;
      }
    }
    return sum;
  }, [validSelectedIds, provinceEntries]);

  const remainingProvincesCount = Math.max(
    0,
    provinceEntries.length - validSelectedIds.length
  );
  const vassalCost =
    demandVassal && remainingProvincesCount > 0
      ? remainingProvincesCount <= 3
        ? 35
        : remainingProvincesCount <= 7
        ? 50
        : remainingProvincesCount <= 11
        ? 78
        : 115
      : 0;
  const tributeCost = demandTribute ? 20 : 0;
  const reparationsCost = demandReparations ? 15 : 0;
  const totalSpentPoints =
    rawTerritoryCost + vassalCost + tributeCost + reparationsCost;

  const isOverBudget = totalSpentPoints > availableBudget;
  const canSignDemands = totalSpentPoints > 0 && !isOverBudget;

  const peaceAE = useMemo(
    () =>
      calculateProjectedPeaceAE({
        territories,
        demandedTerritoryIds: validSelectedIds,
        isFullAnnex: isFullAnnexSelected,
        demandVassal: demandVassal && !isFullAnnexSelected,
        conquerorNation: playerNation,
      }),
    [
      territories,
      validSelectedIds,
      isFullAnnexSelected,
      demandVassal,
      playerNation,
    ]
  );

  const toggleProvinceDemand = (territoryId: string) => {
    sound.playClick();
    setSelectedTerritoryIds((prev) =>
      prev.includes(territoryId)
        ? prev.filter((id) => id !== territoryId)
        : [...prev, territoryId]
    );
  };

  const selectAllOccupied = () => {
    sound.playClick();
    setSelectedTerritoryIds(
      pickBudgetFittingPeaceProvinces({
        claimableEnemyProvinces,
        playerSideIds,
        victorNation: playerNation,
        enemyNation,
        availableBudget,
        victorProvinceCount,
        onlyOccupied: true,
      })
    );
  };

  const selectFullAnnexation = () => {
    sound.playClick();
    if (fullEnemyCost <= availableBudget) {
      setSelectedTerritoryIds(provinceEntries.map((p) => p.territory.id));
      setDemandVassal(false);
    } else {
      setSelectedTerritoryIds(
        pickBudgetFittingPeaceProvinces({
          claimableEnemyProvinces,
          playerSideIds,
          victorNation: playerNation,
          enemyNation,
          availableBudget,
          victorProvinceCount,
          onlyOccupied: false,
        })
      );
      setDemandVassal(false);
    }
  };

  if (!playerNation || !enemyNation) return null;

  const displayScore = warBalanceScore;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/82 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="unified-war-modal-title"
        tabIndex={-1}
        className="w-full max-w-4xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] bg-[#14110e] border border-[#caa15a]/50 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#f3ead7]"
      >
        {/* Top Header + Active War Switcher */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 bg-[#17120d] border-b border-[#caa15a]/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#100d09] border border-[#caa15a]/35">
              <NationFlagCanvasBadge
                nationId={playerNation.id}
                flagCode={playerNation.flagCode}
                color={playerNation.color}
                width={26}
                height={18}
              />
              <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 text-[#e0b86e]" />
              <NationFlagCanvasBadge
                nationId={enemyNation.id}
                flagCode={enemyNation.flagCode}
                color={enemyNation.color}
                width={26}
                height={18}
              />
            </div>
            <div className="min-w-0">
              <h2
                id="unified-war-modal-title"
                className="font-display font-bold text-sm sm:text-base text-[#faf3e3] truncate"
              >
                {war.name.replace(/\s*\((1440|2026)\)\s*/g, '')}
              </h2>
              <p className="text-[11px] text-[#c5b79e]">
                Tek Merkezli Savaş Masası & Savaş Puanı Bütçeli Barış Konferansı
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {playerWars.length > 1 && (
              <select
                value={war.id}
                onChange={(e) => {
                  sound.playClick();
                  onSelectWar(e.target.value);
                }}
                aria-label="Aktif savaş seç"
                className="px-2.5 py-1.5 rounded-xl bg-[#100d09] border border-[#caa15a]/40 text-xs font-bold text-[#e0b86e]"
              >
                {playerWars.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Savaş masasını kapat"
              className="w-8 h-8 rounded-xl bg-[#100d09] hover:bg-[#241c13] border border-[#caa15a]/30 flex items-center justify-center text-[#d8cbb5] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Power Balance & War Score Strip */}
        <div className="px-4 py-2.5 bg-[#1b1510] border-b border-[#caa15a]/25 space-y-1.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#e0b86e] inline-flex items-center gap-1.5">
              <AoH3GlyphSvg name="shield" className="w-3.5 h-3.5 shrink-0" />
              <span>
                Bizim Cephe: {formatTroopsShort(ourTotalArmy)} Asker · Kayıp:{' '}
                {formatTroopsShort(ourCasualties)}
              </span>
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-lg font-mono-num font-extrabold text-xs border ${
                displayScore > 0
                  ? 'bg-[#241c13] border-[#caa15a]/55 text-[#e0b86e]'
                  : displayScore < 0
                  ? 'bg-rose-950/75 border-rose-500/55 text-rose-200'
                  : 'bg-[#14100c] border-[#caa15a]/40 text-[#f3ead7]'
              }`}
            >
              Savaş Skoru: {displayScore > 0 ? `+${displayScore}%` : `${displayScore}%`} · İşgalimiz:{' '}
              {occupiedEnemyProvinces.length}/{claimableEnemyProvinces.length} Şehir
            </span>
            <span className="font-bold text-rose-300 inline-flex items-center gap-1.5">
              <AoH3GlyphSvg name="sword" className="w-3.5 h-3.5 shrink-0" />
              <span>
                Karşı Cephe: {formatTroopsShort(enemyTotalArmy)} Asker · Kayıp:{' '}
                {formatTroopsShort(enemyCasualties)}
              </span>
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-rose-900/70 overflow-hidden flex border border-black/50">
            <div
              className="h-full bg-gradient-to-r from-[#8f6a34] to-[#e0b86e] transition-all duration-300"
              style={{ width: `${ourBarWidthPct}%` }}
            />
            <div
              className="h-full bg-gradient-to-r from-rose-600 to-rose-800 transition-all duration-300"
              style={{ width: `${100 - ourBarWidthPct}%` }}
            />
          </div>
        </div>

        {/* Scrollable Content: Coalitions, Call Allies, and Point-Budget Peace Conference */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4 text-xs">
          <AoH3MenuBanner
            artKey="FORTRESS"
            branch="MILITARY"
            title={war.name.replace(/\s*\((1440|2026)\)\s*/g, '')}
            subtitle={`Savaş Skoru ${displayScore > 0 ? `+${displayScore}%` : `${displayScore}%`} · İşgal ${occupiedEnemyProvinces.length}/${claimableEnemyProvinces.length}`}
            icon="sword"
          />

          {/* 1. War Coalitions & Call Ally Bar */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Our Coalition + Call Ally */}
            <div className="p-3 rounded-xl bg-[#1b1510] border border-[#caa15a]/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#e0b86e] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Bizim Cephe & Müttefikler ({playerSideIds.length})</span>
                </span>
                <span className="text-[11px] font-mono-num text-[#f3ead7]">
                  Güç Oranı: %{ourPowerPct}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {playerSideIds.map((nId) => {
                  const nat = nations[nId];
                  if (!nat) return null;
                  return (
                    <div
                      key={nId}
                      className="px-2 py-1 rounded-lg bg-[#120e0b] border border-[#caa15a]/30 flex items-center gap-1.5"
                    >
                      <NationFlagCanvasBadge
                        nationId={nat.id}
                        flagCode={nat.flagCode}
                        color={nat.color}
                        width={18}
                        height={12}
                      />
                      <span className="font-bold text-[#f3ead7] text-[11px]">
                        {nat.name.replace(/\s*\((1440|2026)\)\s*$/, '')}
                      </span>
                      <span className="text-[10px] font-mono-num text-[#e0b86e]">
                        {formatTroopsShort(armyByNation[nId] || 0)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {callableAllies.length > 0 && (
                <div className="pt-1.5 border-t border-[#caa15a]/20 space-y-1.5">
                  <div className="text-[11px] font-bold text-[#e0b86e] flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>Savaşa Çağrılabilir Müttefikler ({callableAllies.length}):</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {callableAllies.map((ally) => (
                      <button
                        key={ally.id}
                        type="button"
                        onClick={() => onCallAllyToWar(war.id, ally.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/50 text-[#f3ead7] text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <NationFlagCanvasBadge
                          nationId={ally.id}
                          flagCode={ally.flagCode}
                          color={ally.color}
                          width={16}
                          height={11}
                        />
                        <AoH3GlyphSvg name="horn" className="w-3 h-3 text-[#e0b86e]" />
                        <span>{ally.name.replace(/\s*\((1440|2026)\)\s*$/, '')} Çağır</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Enemy Coalition */}
            <div className="p-3 rounded-xl bg-rose-950/20 border border-rose-500/35 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-300 flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5" />
                  <span>Karşı Cephe & Müttefikleri ({enemySideIds.length})</span>
                </span>
                <span className="text-[11px] font-mono-num text-rose-200">
                  Güç Oranı: %{100 - ourPowerPct}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {enemySideIds.map((nId) => {
                  const nat = nations[nId];
                  if (!nat) return null;
                  return (
                    <div
                      key={nId}
                      className="px-2 py-1 rounded-lg bg-black/45 border border-rose-500/30 flex items-center gap-1.5"
                    >
                      <NationFlagCanvasBadge
                        nationId={nat.id}
                        flagCode={nat.flagCode}
                        color={nat.color}
                        width={18}
                        height={12}
                      />
                      <span className="font-bold text-white text-[11px]">
                        {nat.name.replace(/\s*\((1440|2026)\)\s*$/, '')}
                      </span>
                      <span className="text-[10px] font-mono-num text-rose-300">
                        {formatTroopsShort(armyByNation[nId] || 0)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Point-Budget Peace Conference Builder */}
          <div className="p-3.5 rounded-2xl bg-[#1b1510] border border-[#caa15a]/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-sm text-[#e0b86e] flex items-center gap-1.5">
                  <Handshake className="w-4 h-4 text-[#caa15a]" />
                  <span>
                    {isPlayerWarLeader
                      ? 'Savaş Puanı Bütçeli Barış Konferansı'
                      : `Müttefik Koalisyon Savaşı (Lider: ${
                          (allyWarLeaderId &&
                            nations[allyWarLeaderId]?.name.replace(
                              /\s*\((1440|2026)\)\s*$/,
                              ''
                            )) ||
                          'Müttefik'
                        })`}
                  </span>
                </h3>
                <p className="text-[11px] text-[#c5b79e]">
                  {isPlayerWarLeader ? (
                    <>
                      Savaş puanı bütçeniz kadar ana hedef{' '}
                      <strong className="text-[#f3ead7]">
                        {enemyNation.name.replace(/\s*\((1440|2026)\)\s*$/, '')}
                      </strong>{' '}
                      şehirlerini talep edebilirsiniz (müttefiklerin işgal ettiği şehirler ilgili müttefike verilir).
                    </>
                  ) : (
                    <>
                      Bu savaşın lideri müttefikinizdir ve barış antlaşmasını müttefik lider sonuçlandırır. Dilerseniz yalnızca bizzat işgal ettiğiniz şehirleri talep edebilir veya istediğiniz an <strong>Ayrı Ateşkes</strong> ile savaştan çekilebilirsiniz.
                    </>
                  )}
                </p>
              </div>

              {/* Spent / Available War Score Budget Pill */}
              <div
                className={`px-3 py-1.5 rounded-xl border font-mono-num font-bold text-xs flex items-center gap-2 ${
                  isOverBudget
                    ? 'bg-rose-950/90 border-rose-500 text-rose-200'
                    : totalSpentPoints > 0
                    ? 'bg-[#251d14] border-[#e0b86e] text-[#e0b86e]'
                    : 'bg-[#120e0b] border-[#caa15a]/40 text-[#f3ead7]'
                }`}
              >
                <span>
                  Harcanan Puan: <strong>{totalSpentPoints}</strong> / Kazanılan Bütçe:{' '}
                  <strong>{availableBudget}</strong>
                </span>
              </div>
            </div>

            {/* Live Acceptance Status Banner (+25 War Score Requirement) */}
            <div
              className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                displayScore < 25
                  ? 'bg-[#14100c] border-[#caa15a]/45 text-[#e0b86e]'
                  : isOverBudget
                  ? 'bg-rose-950/60 border-rose-500/60 text-rose-200'
                  : totalSpentPoints > 0
                  ? 'bg-[#221a12] border-[#e0b86e]/60 text-[#f3ead7]'
                  : 'bg-[#120e0b] border-[#caa15a]/25 text-[#d8cbb5]'
              }`}
            >
              <div className="flex items-center gap-2">
                {displayScore < 25 ? (
                  <AoH3GlyphSvg name="lock" className="w-4 h-4 text-[#e0b86e] shrink-0" />
                ) : isOverBudget ? (
                  <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#e0b86e] shrink-0" />
                )}
                <span>
                  {displayScore < 25
                    ? `Savaş ilan edildikten hemen sonra barış yapılamaz! Barış antlaşması imzalayabilmek için Savaş Skorunda en az +25% önde olmalısınız (Mevcut: ${displayScore > 0 ? `+${displayScore}%` : `${displayScore}%`}).`
                    : isOverBudget
                    ? `Puan Bütçesi Aşıldı (+${totalSpentPoints - availableBudget} Puan fazla). Daha fazla şehir işgal edin veya talepleri azaltın.`
                    : totalSpentPoints > 0
                    ? `${enemyNation.name} seçilen barış şartlarını (${totalSpentPoints} Puan) kabul ediyor!`
                    : 'Aşağıdan talep edeceğiniz şehirleri veya antlaşma şartlarını seçin.'}
                </span>
              </div>
            </div>

            {/* Live Aggressive Expansion & World Coalition Preview */}
            <div
              data-testid="peace-conference-ae-banner"
              className={`rounded-xl px-3 py-2.5 border text-xs space-y-1.5 ${
                peaceAE.triggersCoalition
                  ? 'bg-rose-950/75 border-rose-500/80 text-rose-100'
                  : peaceAE.projectedTotal >= 75
                  ? 'bg-amber-950/55 border-amber-500/60 text-amber-100'
                  : 'bg-[#17120d] border-[#caa15a]/30 text-[#e8dcc8]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      peaceAE.triggersCoalition
                        ? 'text-rose-300'
                        : peaceAE.projectedTotal >= 75
                        ? 'text-amber-300'
                        : 'text-[#e0b86e]'
                    }`}
                  />
                  <span>Agresiflik &amp; Dünya Koalisyonu Etkisi</span>
                </span>
                <span className="font-mono-num text-[11px] font-extrabold">
                  Mevcut {Math.round(peaceAE.currentAE)} + Talep{' '}
                  <span
                    className={
                      peaceAE.adjustedGain > 0
                        ? peaceAE.triggersCoalition
                          ? 'text-rose-300'
                          : 'text-amber-300'
                        : 'text-[#c5b79e]'
                    }
                  >
                    +{Math.round(peaceAE.adjustedGain)}
                  </span>{' '}
                  = {Math.round(peaceAE.projectedTotal)} / 100
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#0c0907] border border-[#caa15a]/25 overflow-hidden flex">
                <div
                  className="h-full bg-[#caa15a] transition-all duration-200"
                  style={{ width: `${Math.min(100, peaceAE.currentAE)}%` }}
                />
                <div
                  className={`h-full transition-all duration-200 ${
                    peaceAE.triggersCoalition
                      ? 'bg-rose-500'
                      : peaceAE.projectedTotal >= 75
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100 - peaceAE.currentAE, peaceAE.adjustedGain)
                    )}%`,
                  }}
                />
              </div>
              <div className="text-[10.5px] leading-snug">
                {peaceAE.triggersCoalition ? (
                  <span className="font-extrabold text-rose-200">
                    TEHLİKE: Bu barış talebi agresifliği 100&apos;e ulaştırır — DÜNYA KOALİSYONU tüm devletlerle size savaş ilan eder!
                  </span>
                ) : peaceAE.projectedTotal >= 75 ? (
                  <span className="text-amber-200">
                    Dikkat: Koalisyon sınırına ({Math.round(100 - peaceAE.projectedTotal)} puan) yaklaşıyorsunuz. Talepleri azaltmayı düşünün.
                  </span>
                ) : (
                  <span className="text-[#b8a990]">
                    100 puana ulaşan ülkeye karşı Dünya Koalisyonu savaş açar. Agresiflik zamanla azalır.
                  </span>
                )}
              </div>
            </div>

            {/* Territory Demand Section with Quick Buttons (Select Occupied / Full Annexation / Clear) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#f3ead7] inline-flex items-center gap-1.5">
                  <AoH3GlyphSvg name="pin" className="w-3.5 h-3.5 text-[#e0b86e]" />
                  <span>
                    Şehir & Toprak Talepleri ({validSelectedIds.length}/{provinceEntries.length} Şehir Seçili · {rawTerritoryCost} Puan)
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={selectAllOccupied}
                    className="px-2.5 py-1 rounded-lg bg-[#241c13] hover:bg-[#31261a] border border-[#caa15a]/55 text-[#e0b86e] text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <AoH3GlyphSvg name="bolt" className="w-3 h-3" />
                    <span>İşgal Edilenleri Seç ({occupiedEnemyProvinces.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={selectFullAnnexation}
                    title={
                      fullEnemyCost > availableBudget
                        ? `Tüm ülkeyi tek savaşta ilhak etmek ${fullEnemyCost} Puan gerektirir (Barış Bütçe Sınırı: ${availableBudget}). Bütçenizin yettiği azami eyaleti seçer.`
                        : 'Tüm düşman şehirlerini seç'
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 ${
                      isFullAnnexSelected
                        ? 'bg-gradient-to-r from-[#caa15a] to-[#e0b86e] text-[#14110e] border-[#f3ead7]/60'
                        : 'bg-[#1d1710] hover:bg-[#2a2117] border-[#caa15a]/45 text-[#f3ead7]'
                    }`}
                  >
                    <AoH3GlyphSvg name="flag" className="w-3 h-3" />
                    <span>
                      {fullEnemyCost <= availableBudget
                        ? `Komple İlhak Et (${fullEnemyCost}P)`
                        : `Bütçe Kadar Seç (Tam İlhak: ${fullEnemyCost}P)`}
                    </span>
                  </button>
                  {validSelectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setSelectedTerritoryIds([]);
                      }}
                      className="px-2 py-1 rounded-lg bg-[#120e0b] hover:bg-[#1e1813] border border-[#caa15a]/25 text-[#c5b79e] text-[11px] font-semibold cursor-pointer"
                    >
                      Temizle
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-44 overflow-y-auto p-1 rounded-xl bg-[#0e0b08] border border-[#caa15a]/20">
                {provinceEntries.map(({ territory, isOccupiedByUs, devScore, pointCost }) => {
                  const isSelected = validSelectedIds.includes(territory.id);
                  return (
                    <button
                      key={territory.id}
                      type="button"
                      onClick={() => toggleProvinceDemand(territory.id)}
                      className={`p-2 rounded-lg border text-left transition-all flex items-center justify-between gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'bg-[#2a2013] border-[#e0b86e] text-[#f3ead7] shadow'
                          : isOccupiedByUs
                          ? 'bg-[#1d1710] border-[#caa15a]/50 text-[#f3ead7] hover:border-[#e0b86e]'
                          : 'bg-[#120e0b] border-[#caa15a]/20 text-[#c5b79e] hover:border-[#caa15a]/45'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[11px] truncate">
                          {territory.name.replace(/^★\s*/, '')}
                        </div>
                        <div className="text-[10px] text-[#c5b79e] flex items-center gap-1">
                          <span className="inline-flex items-center gap-0.5">
                            <AoH3GlyphSvg name="star" className="w-2.5 h-2.5 text-[#caa15a]" />
                            <span>{devScore}</span>
                          </span>
                          {isOccupiedByUs && (
                            <span className="text-[#e0b86e] font-semibold">· İşgalde</span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-extrabold shrink-0 ${
                          isSelected
                            ? 'bg-[#e0b86e] text-[#14100c]'
                            : 'bg-[#14100c] text-[#e0b86e] border border-[#caa15a]/30'
                        }`}
                      >
                        {pointCost}P
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Strategic Treaty Clauses (Vassalize / Tribute / Reparations) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={isFullAnnexSelected}
                onClick={() => {
                  sound.playClick();
                  setDemandVassal((v) => !v);
                }}
                className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  demandVassal && !isFullAnnexSelected
                    ? 'bg-[#281f13] border-[#e0b86e] text-[#f3ead7]'
                    : 'bg-[#120e0b] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                    <span>Vasal Yap</span>
                  </div>
                  <div className="text-[10px] text-[#b8a990]">
                    Kalan topraklarıyla bağlı devlet olur
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#caa15a]/20 border border-[#caa15a]/45 font-mono-num font-bold text-[11px] text-[#e0b86e] shrink-0">
                  {remainingProvincesCount <= 3 ? '35P' : '45P'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setDemandTribute((v) => !v);
                }}
                className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  demandTribute
                    ? 'bg-[#281f13] border-[#e0b86e] text-[#f3ead7]'
                    : 'bg-[#120e0b] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                    <span>Haraca Bağla</span>
                  </div>
                  <div className="text-[10px] text-[#b8a990]">
                    Düzenli haraç ve gelir payı öder
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#caa15a]/20 border border-[#caa15a]/45 font-mono-num font-bold text-[11px] text-[#e0b86e] shrink-0">
                  20P
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playClick();
                  setDemandReparations((v) => !v);
                }}
                className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  demandReparations
                    ? 'bg-[#281f13] border-[#e0b86e] text-[#f3ead7]'
                    : 'bg-[#120e0b] border-[#caa15a]/25 text-[#d8cbb5] hover:border-[#caa15a]/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-[#e0b86e] shrink-0" />
                    <span>Savaş Tazminatı</span>
                  </div>
                  <div className="text-[10px] text-[#b8a990]">
                    Hazineden nakit altın tazminatı
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#caa15a]/20 border border-[#caa15a]/45 font-mono-num font-bold text-[11px] text-[#e0b86e] shrink-0">
                  15P
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Unified Action Bar: Peace Demand / White Peace / Surrender */}
        <div className="px-3.5 sm:px-5 py-3 bg-[#17120d] border-t border-[#caa15a]/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canSignDemands || displayScore < 25}
              title={
                displayScore < 25
                  ? `Barış antlaşması için en az +25% Savaş Skoru gereklidir (Mevcut: ${displayScore}%)`
                  : undefined
              }
              onClick={() =>
                onResolvePeaceConference({
                  warId: war.id,
                  mode: 'PEACE_DEMANDS',
                  demandedTerritoryIds: validSelectedIds,
                  demandVassal: demandVassal && !isFullAnnexSelected,
                  demandTribute,
                  demandReparations,
                })
              }
              className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#caa15a] to-[#e0b86e] hover:from-[#d9b26b] hover:to-[#ecc77f] disabled:opacity-45 disabled:cursor-not-allowed text-[#14110e] font-extrabold text-xs shadow-lg flex items-center gap-1.5 cursor-pointer"
            >
              <AoH3GlyphSvg
                name={displayScore < 25 ? 'lock' : 'scroll'}
                className="w-3.5 h-3.5 shrink-0"
              />
              <span>
                {displayScore < 25
                  ? 'Barış İmzala (+25% Skor Şartı)'
                  : `Barış Talebini İmzala (${totalSpentPoints}/${availableBudget} Puan)`}
              </span>
            </button>

            {!isPlayerWarLeader ? (
              <button
                type="button"
                data-testid="separate-peace-btn"
                onClick={() =>
                  onResolvePeaceConference({
                    warId: war.id,
                    mode: 'SEPARATE_PEACE',
                  })
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#211a12] hover:bg-[#2c2318] border border-[#caa15a]/45 text-[#f3ead7] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <AoH3GlyphSvg
                  name="dove"
                  className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                />
                <span>Savaştan Çekil (Ayrı Ateşkes)</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={displayScore < 25}
                title={
                  displayScore < 25
                    ? `Beyaz barış için en az +25% Savaş Skoru gereklidir (Mevcut: ${displayScore}%)`
                    : undefined
                }
                onClick={() =>
                  onResolvePeaceConference({
                    warId: war.id,
                    mode: 'WHITE_PEACE',
                  })
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#211a12] hover:bg-[#2c2318] disabled:opacity-45 disabled:cursor-not-allowed border border-[#caa15a]/35 text-[#f3ead7] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <AoH3GlyphSvg
                  name={displayScore < 25 ? 'lock' : 'dove'}
                  className="w-3.5 h-3.5 text-[#e0b86e] shrink-0"
                />
                <span>
                  {displayScore < 25
                    ? 'Galipsiz Barış (+25% Şart)'
                    : 'Galipsiz Barış (Beyaz Barış)'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onResolvePeaceConference({
                  warId: war.id,
                  mode: 'SURRENDER',
                })
              }
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <AoH3GlyphSvg name="flag" className="w-3.5 h-3.5 shrink-0" />
              <span>Teslim Ol</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#120e0b] hover:bg-[#1e1813] border border-[#caa15a]/30 text-[#d8cbb5] font-semibold text-xs cursor-pointer"
          >
            Haritaya Dön
          </button>
        </div>
      </div>
    </div>
  );
};

