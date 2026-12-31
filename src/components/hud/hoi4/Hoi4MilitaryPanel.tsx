import React, { useEffect, useMemo, useState } from 'react';
import { CommandDrawersProps } from '../../drawers/drawerTypes';
import {
  getArmyGenerationInfo,
  getNationModernizedTier,
} from '../../../data/world2026Data';
import {
  computeNationManpowerCap,
  computeNationRegimentStats,
} from '../../../engine/simulationEngine';
import { getUnifiedActiveTroops } from '../../../engine/core/menuStatsLedger';
import { computeNationNavalUpkeep } from '../../../engine/navalFleetEngine';
import { computeNationIndustrialEquipmentProfile } from '../../../engine/industrialEquipmentEngine';
import { cleanProvinceName, formatTroopsShort } from '../../../utils/formatters';
import { sound } from '../../../utils/soundEngine';
import { RecruitMercenarySection } from '../../drawers/military/RecruitMercenarySection';
import { NavalDockyardSection } from '../../drawers/military/NavalDockyardSection';
import { MilitaryIndustryEquipmentSection } from '../../drawers/military/MilitaryIndustryEquipmentSection';
import { ForcesFrontSection } from '../../drawers/military/ForcesFrontSection';
import { CommandersSection } from '../../drawers/military/CommandersSection';
import {
  ArmyHelmetEmblem,
  NavalAnchorEmblem,
  RecruitTroopEmblem,
  SupplyCrateEmblem,
} from './Hoi4TacticalIcons';
import { useGameStore } from '../../../store/useGameStore';
import { Wrench } from 'lucide-react';

type Hoi4MilTab = 'RECRUIT' | 'NAVY' | 'LOGISTICS' | 'FORCES';

export const Hoi4MilitaryPanel: React.FC<CommandDrawersProps> = ({
  onSetActiveTab,
  playerNation,
  playerEconomy,
  selectedTerritory,
  territories,
  nations,
  relations,
  wars,
  battles = [],
  movements,
  seaArmies = [],
  selectedSeaArmyId = null,
  navalFleets = [],
  selectedNavalFleetId = null,
  aiCommanderEnabled = false,
  aiCommanderStance = 'BALANCED',
  aiCommanderScope = 'BOTH',
  onRecruitUnit,
  onBatchRecruitUnits,
  onHireMercenary,
  onHireForeignMercenary,
  onRecruitOrAssignGeneral,
  onModernizeNationalArmy,
  onBuildNavalShip,
  onModernizeNationalNavy,
  onSelectTerritory,
  onSelectSeaArmy,
  onSelectNavalFleet,
  onStartArmyOrderMode,
  onStartSeaArmyOrder,
  onStartNavalFleetOrder,
  onStartBatchMarch,
  onGatherAllArmies,
  onToggleAiCommander,
  onSetAiCommanderStance,
  onSetAiCommanderScope,
  onOpenPlayerInvestments,
  onUpdateMilitaryFactoryShare,
  onUpgradeBuilding,
  requestedMilitaryTab,
  onClose,
  tick = 0,
  gameMode = 'EMPIRES_1440',
}) => {
  const openUnitDesignerModal = useGameStore((s) => s.openUnitDesignerModal);
  const [tab, setTab] = useState<Hoi4MilTab>(
    requestedMilitaryTab?.tab === 'INDUSTRY' ? 'LOGISTICS' : 'RECRUIT'
  );

  useEffect(() => {
    if (requestedMilitaryTab?.tab === 'INDUSTRY') setTab('LOGISTICS');
    else if (requestedMilitaryTab?.tab === 'RECRUIT') setTab('RECRUIT');
  }, [requestedMilitaryTab?.seq, requestedMilitaryTab?.tab]);

  const ownedProvinces = useMemo(
    () =>
      Object.values(territories)
        .filter((t) => t && t.ownerId === playerNation.id && !t.isOccupied)
        .sort((a, b) => Number(b.isCapital) - Number(a.isCapital) || b.garrison - a.garrison),
    [territories, playerNation.id]
  );

  const preferredCityId =
    selectedTerritory &&
    selectedTerritory.ownerId === playerNation.id &&
    !selectedTerritory.isOccupied
      ? selectedTerritory.id
      : playerNation.capitalTerritoryId &&
        territories[playerNation.capitalTerritoryId]?.ownerId === playerNation.id
      ? playerNation.capitalTerritoryId
      : ownedProvinces[0]?.id || '';

  const [recruitCityId, setRecruitCityId] = useState<string>(preferredCityId);

  useEffect(() => {
    if (
      selectedTerritory &&
      selectedTerritory.ownerId === playerNation.id &&
      !selectedTerritory.isOccupied
    ) {
      setRecruitCityId(selectedTerritory.id);
    }
  }, [selectedTerritory?.id, selectedTerritory?.ownerId, selectedTerritory?.isOccupied, playerNation.id]);

  const activeRecruitCity =
    territories[recruitCityId] && territories[recruitCityId].ownerId === playerNation.id
      ? territories[recruitCityId]
      : territories[preferredCityId] || null;

  const modernizedTier = getNationModernizedTier(playerNation);
  const activeArmyGen = getArmyGenerationInfo(gameMode, modernizedTier);
  const manpowerCap = computeNationManpowerCap(playerNation, territories, gameMode);
  const equipmentProfile = useMemo(
    () =>
      computeNationIndustrialEquipmentProfile({
        nation: playerNation,
        territories: ownedProvinces,
        wars,
        energyProductionMult: playerEconomy.energyProfile?.productionMultiplier ?? 1.0,
        gameMode,
      }),
    [playerNation, ownedProvinces, wars, playerEconomy.energyProfile?.productionMultiplier, gameMode]
  );
  const navalUpkeepInfo = useMemo(
    () => computeNationNavalUpkeep(playerNation.id, navalFleets),
    [playerNation.id, navalFleets]
  );

  const relevantBattles = useMemo(
    () =>
      battles.filter(
        (b) => b.attackerId === playerNation.id || b.defenderId === playerNation.id
      ),
    [battles, playerNation.id]
  );
  const relevantMovements = useMemo(
    () =>
      movements.filter((m) => {
        if (m.ownerId === playerNation.id) return true;
        return territories[m.toTerritoryId]?.ownerId === playerNation.id;
      }),
    [movements, playerNation.id, territories]
  );
  const allPlayerArmies = useMemo(
    () =>
      Object.values(territories)
        .filter((t) => t.ownerId === playerNation.id && t.garrison >= 200)
        .sort((a, b) => b.garrison - a.garrison),
    [territories, playerNation.id]
  );
  const playerSeaArmies = useMemo(
    () => seaArmies.filter((s) => s.ownerId === playerNation.id && s.troops > 0),
    [seaArmies, playerNation.id]
  );
  const totalStandingArmy = useMemo(() => {
    const fallbackArmy =
      allPlayerArmies.reduce((s, t) => s + t.garrison, 0) +
      playerSeaArmies.reduce((s, a) => s + a.troops, 0) +
      relevantMovements
        .filter((m) => m.ownerId === playerNation.id)
        .reduce((s, m) => s + m.troops, 0);
    return getUnifiedActiveTroops(playerEconomy, fallbackArmy);
  }, [allPlayerArmies, playerSeaArmies, relevantMovements, playerNation.id, playerEconomy]);
  const regimentStats = useMemo(
    () => computeNationRegimentStats(playerNation, ownedProvinces, totalStandingArmy, gameMode),
    [playerNation, ownedProvinces, totalStandingArmy, gameMode]
  );
  const nationalSupply = playerEconomy.nationalSupply;
  const supplyHealthPct = nationalSupply?.totalCapacity
    ? Math.max(
        5,
        Math.min(
          100,
          Math.round(
            (1 -
              Math.max(0, nationalSupply.activeTroops - nationalSupply.totalCapacity) /
                Math.max(1, nationalSupply.totalCapacity)) *
              100
          )
        )
      )
    : 100;

  const capitalDisplayName = useMemo(() => {
    const capT = playerNation.capitalTerritoryId
      ? territories[playerNation.capitalTerritoryId]
      : ownedProvinces.find((p) => p.isCapital);
    return capT ? cleanProvinceName(capT.name) : 'Başkent';
  }, [playerNation.capitalTerritoryId, territories, ownedProvinces]);

  const supplyNeedProvinces = useMemo(
    () =>
      ownedProvinces
        .filter((t) => (t.unsuppliedDays || 0) > 0 || t.garrison >= 2500)
        .slice(0, 6),
    [ownedProvinces]
  );

  return (
    <div data-testid="hoi4-military-panel" className="space-y-3 text-xs text-slate-100">
      {/* Top KPI Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-md bg-[#11161f] border border-slate-700/80 p-2.5 font-mono-num">
        <div>
          <div className="text-[9.5px] uppercase text-slate-400">Ordu / İkmal</div>
          <div className="text-sm font-extrabold text-white">
            {formatTroopsShort(totalStandingArmy)}{' '}
            <span className="text-[10px] font-semibold text-slate-400">
              / {formatTroopsShort(nationalSupply?.totalCapacity ?? manpowerCap)}
            </span>
          </div>
        </div>
        <div>
          <div className="text-[9.5px] uppercase text-slate-400">Alay Sınırı</div>
          <div
            className={`text-sm font-extrabold ${
              regimentStats.currentRegiments > regimentStats.regimentLimit
                ? 'text-amber-300'
                : 'text-emerald-300'
            }`}
          >
            {regimentStats.currentRegiments} / {regimentStats.regimentLimit}
          </div>
        </div>
        <div>
          <div className="text-[9.5px] uppercase text-slate-400">İkmal Ağı</div>
          <div
            className={`text-sm font-extrabold ${
              nationalSupply?.status === 'CRITICAL' ? 'text-rose-400' : 'text-emerald-300'
            }`}
          >
            %{supplyHealthPct} ({formatTroopsShort(nationalSupply?.activeTroops ?? totalStandingArmy)}/
            {formatTroopsShort(nationalSupply?.totalCapacity ?? totalStandingArmy)})
          </div>
        </div>
        <div>
          <div className="text-[9.5px] uppercase text-slate-400">Savaş Donanması</div>
          <div className="text-sm font-extrabold text-sky-300">
            {navalUpkeepInfo.totalWarships} Gemi
          </div>
        </div>
      </div>

      {/* Birim Tasarımcısı CTA */}
      <button
        type="button"
        data-testid="open-unit-designer-btn"
        onClick={() => {
          sound.playClick();
          openUnitDesignerModal(tab === 'NAVY' ? 'naval' : 'infantry');
        }}
        className="min-h-[44px] w-full px-3 py-2 rounded-lg border border-amber-400/50 bg-[#18202c] hover:bg-[#1f2938] text-xs sm:text-sm font-bold text-amber-100 flex items-center justify-between gap-2 cursor-pointer transition-colors"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <Wrench className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <span className="truncate">Birim Tasarımcısı (Asker · Tank · Deniz)</span>
        </span>
        <span className="text-[11px] font-extrabold text-amber-300 shrink-0">Tasarla</span>
      </button>

      {/* 4 Clean Sub-Tabs */}
      <div role="tablist" aria-label="HOI4 Askerî Komuta" className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {(
          [
            { id: 'RECRUIT' as const, label: 'Seferberlik & Birimler', Icon: RecruitTroopEmblem },
            { id: 'NAVY' as const, label: 'Donanma Komutanlığı', Icon: NavalAnchorEmblem },
            { id: 'LOGISTICS' as const, label: 'Lojistik & İkmal', Icon: SupplyCrateEmblem },
            { id: 'FORCES' as const, label: 'Cephe & Paşalar', Icon: ArmyHelmetEmblem },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                sound.playClick();
                setTab(id);
              }}
              className={`min-h-[38px] px-2.5 rounded border text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                active
                  ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                  : 'bg-[#131922] border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'RECRUIT' && (
        <RecruitMercenarySection
          playerNation={playerNation}
          playerEconomy={playerEconomy}
          territories={territories}
          nations={nations}
          relations={relations}
          wars={wars}
          tick={tick}
          gameMode={gameMode}
          ownedProvinces={ownedProvinces}
          activeRecruitCity={activeRecruitCity}
          setRecruitCityId={setRecruitCityId}
          modernizedTier={modernizedTier}
          activeArmyGen={activeArmyGen}
          capitalName={capitalDisplayName}
          equipmentProfile={equipmentProfile}
          hideEquipment={false}
          onOpenIndustryTab={() => setTab('LOGISTICS')}
          onOpenLogisticsInvestment={onOpenPlayerInvestments}
          onSelectTerritory={onSelectTerritory}
          onRecruitUnit={onRecruitUnit}
          onBatchRecruitUnits={onBatchRecruitUnits}
          onHireMercenary={onHireMercenary}
          onHireForeignMercenary={onHireForeignMercenary}
          onModernizeNationalArmy={onModernizeNationalArmy}
        />
      )}

      {tab === 'NAVY' && (
        <NavalDockyardSection
          playerNation={playerNation}
          territories={territories}
          navalFleets={navalFleets}
          selectedNavalFleetId={selectedNavalFleetId}
          gameMode={gameMode}
          onBuildNavalShip={onBuildNavalShip}
          onModernizeNationalNavy={onModernizeNationalNavy}
          onSelectNavalFleet={onSelectNavalFleet}
          onStartNavalFleetOrder={onStartNavalFleetOrder}
          onClose={onClose}
        />
      )}

      {tab === 'LOGISTICS' && (
        <div className="space-y-3">
          {/* Supply Hubs & Network Bar (IMG_0546 #3) */}
          <div className="rounded-md bg-[#121821] border border-slate-700/80 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold uppercase text-amber-200">
                Ulusal İkmal Ağı &amp; Depolar
              </span>
              <span className="font-mono-num font-bold text-sky-300">
                %{supplyHealthPct} Verimlilik
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-900 border border-slate-700 overflow-hidden">
              <div
                className={`h-full ${
                  supplyHealthPct < 60
                    ? 'bg-rose-500'
                    : supplyHealthPct < 85
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${supplyHealthPct}%` }}
              />
            </div>

            {supplyNeedProvinces.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                {supplyNeedProvinces.map((t) => {
                  const depotLvl = t.buildings?.supplyDepot || 0;
                  return (
                    <div
                      key={t.id}
                      className="p-2 rounded bg-[#0d1219] border border-slate-700/70 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-100 truncate">
                          {cleanProvinceName(t.name)} · Depo Sv.{depotLvl}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatTroopsShort(t.garrison)} asker
                          {(t.unsuppliedDays || 0) > 0 ? (
                            <span className="text-rose-400 font-bold">
                              {' '}
                              · {t.unsuppliedDays}g ikmal kesik
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          sound.playBuild();
                          onUpgradeBuilding(t.id, 'supplyDepot');
                        }}
                        className="px-2 py-1 rounded bg-sky-800 hover:bg-sky-700 border border-sky-400/60 text-[10px] font-bold text-white shrink-0 cursor-pointer"
                      >
                        + Depo
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <MilitaryIndustryEquipmentSection
            playerNation={playerNation}
            ownedProvinces={ownedProvinces}
            wars={wars}
            gameMode={gameMode}
            energyProductionMult={playerEconomy.energyProfile?.productionMultiplier ?? 1.0}
            profile={equipmentProfile}
            onUpdateMilitaryFactoryShare={onUpdateMilitaryFactoryShare}
            onOpenRecruitTab={() => setTab('RECRUIT')}
            onOpenConstruction={onSetActiveTab ? () => onSetActiveTab('CONSTRUCTION') : undefined}
          />
        </div>
      )}

      {tab === 'FORCES' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7">
            <ForcesFrontSection
              playerNation={playerNation}
              territories={territories}
              selectedTerritory={selectedTerritory}
              seaArmies={seaArmies}
              selectedSeaArmyId={selectedSeaArmyId}
              allPlayerArmies={allPlayerArmies}
              playerSeaArmies={playerSeaArmies}
              relevantBattles={relevantBattles}
              relevantMovements={relevantMovements}
              totalStandingArmy={totalStandingArmy}
              nationalSupply={nationalSupply}
              capitalName={capitalDisplayName}
              onOpenLogisticsInvestment={onOpenPlayerInvestments}
              aiCommanderEnabled={aiCommanderEnabled}
              aiCommanderStance={aiCommanderStance}
              aiCommanderScope={aiCommanderScope}
              onSelectTerritory={onSelectTerritory}
              onSelectSeaArmy={onSelectSeaArmy}
              onStartArmyOrderMode={onStartArmyOrderMode}
              onStartSeaArmyOrder={onStartSeaArmyOrder}
              onStartBatchMarch={onStartBatchMarch}
              onGatherAllArmies={onGatherAllArmies}
              onToggleAiCommander={onToggleAiCommander}
              onSetAiCommanderStance={onSetAiCommanderStance}
              onSetAiCommanderScope={onSetAiCommanderScope}
              onOpenRecruitTab={() => setTab('RECRUIT')}
              onClose={onClose}
            />
          </div>
          <div className="lg:col-span-5">
            <CommandersSection
              playerNation={playerNation}
              gameMode={gameMode}
              activeArmyGen={activeArmyGen}
              onRecruitOrAssignGeneral={onRecruitOrAssignGeneral}
            />
          </div>
        </div>
      )}
    </div>
  );
};
