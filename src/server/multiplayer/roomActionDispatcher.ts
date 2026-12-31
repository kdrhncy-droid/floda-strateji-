import { redirectMarchingArmy } from '../../engine/actions/redirectMarchingArmy';
import { withPlayerNationColor } from '../../engine/core/playerNationColor';
import { captureAnnexedPortFleets } from '../../engine/annexedNavalSpoils';
import crypto from 'node:crypto';
import {
  ActiveBattle,
  ActiveWar,
  ArmyMovement,
  DiplomaticRelation,
  Nation,
  NavalFleet,
  SeaArmy,
  Territory,
  WorldNewsEvent,
} from '../../types/game';
import {
  OnlineGameAction,
  SyncedWorldDelta,
} from '../../multiplayer/protocol';
import { formatGameDate } from '../../engine/simulationEngine';
import {
  assimilateTerritoryDomain,
  batchAssimilateDomain,
  batchBorderMobilizationDomain,
  batchRecruitUnitsDomain,
  batchStabilityFestivalDomain,
  batchUpgradeBuildingDomain,
  cancelResearchDomain,
  changeIdeologyDomain,
  clearResearchQueueDomain,
  disbandArmyDomain,
  disbandSeaArmyDomain,
  enactReformDomain,
  executeArmyMoveDomain,
  executeBatchArmyMoveDomain,
  executeDisembarkFromSeaDomain,
  executeEmbarkToSeaDomain,
  formEmpireDomain,
  gatherAllArmiesToTerritoryDomain,
  hireMercenaryDomain,
  investInCapitalDevelopmentDomain,
  investInJusticePalaceDomain,
  investInConstructionOfficeDomain,
  investInLogisticsMobilizationDomain,
  investInMilitaryAcademyDomain,
  investInProvinceManpowerMultiDomain,
  investInProvincePopGrowthMultiDomain,
  investInProvinceTaxEfficiencyMultiDomain,
  investInResearchAcademyDomain,
  investSpecialtyProductionDomain,
  launchNuclearStrikeDomain,
  mergeNeighborArmiesDomain,
  modernizeNationalArmyDomain,
  recruitUnitDomain,
  siegeBombardmentDomain,
  startMissionaryDomain,
  startResearchDomain,
  startResearchRouteDomain,
  toggleAutoResearchDomain,
  unlockCivilizationLegacyDomain,
  unlockTechDomain,
  upgradeBuildingDomain,
  upgradeNationalTaxInfrastructureDomain,
  upgradeTechAdvantageDomain,
} from '../../engine/empireAndArmyActions';
import { investInProvinceEconomyMultiDomain } from '../../engine/actions/economyInvestmentBatchActions';
import {
  buildNavalShipDomain,
  disbandNavalFleetDomain,
  modernizeNationalNavyDomain,
  orderNavalFleetMoveDomain,
  returnNavalFleetToHomePortDomain,
} from '../../engine/actions/navalFleetActions';
import {
  callAllyToWarDomain,
  evaluateLandPurchaseDomain,
  executeDiplomaticActionDomain,
  issueProvinceUltimatumDomain,
  resolvePeaceConferenceDomain,
  resolvePeaceDealDomain,
} from '../../engine/diplomacyAndWarActions';
import { executeWartimeTradeRaidDomain } from '../../engine/straitsAndTradeEngine';
import { executeTacticalOrderDomain } from '../../engine/actions/tacticalOrderActions';
import {
  changeStateReligionDomain,
  dismissCourtAdvisorDomain,
  promoteCourtAdvisorDomain,
  setBattleDoctrineDomain,
} from '../../engine/courtAdvisorsEngine';
import { RoomRecord, diffRecord } from './roomTypes';
import { handleStrategyAndOilOnlineAction } from './strategyAndOilActionHandler';
export interface OnlineActionDispatchResult {
  toast?: string;
  error?: string;
  delta?: SyncedWorldDelta;
}
/**
 * Executes a single authoritative gameplay command against the room's world state
 * and returns any user-facing feedback toast/error plus a minimal SyncedWorldDelta.
 */
export function dispatchOnlineGameAction(params: {
  room: RoomRecord;
  playerNationId: string;
  action: OnlineGameAction;
}): OnlineActionDispatchResult {
  const { room, playerNationId, action } = params;
  const w = room.world;
  if (!w) return {};

  // Snapshot references before applying domain patch
  const prevNations = w.nations;
  const prevTerritories = w.territories;
  const prevRelations = w.relations;
  const prevWars = w.wars;
  const prevBattles = w.battles;
  const prevMovements = w.movements;
  const prevSeaArmies = w.seaArmies;
  const prevNavalFleets = w.navalFleets;
  const prevNews = w.newsEvents;
  let toast: string | undefined;
  const applyPatch = (patch: {
    nations?: Record<string, Nation>;
    territories?: Record<string, Territory>;
    relations?: Record<string, DiplomaticRelation>;
    wars?: ActiveWar[];
    battles?: ActiveBattle[];
    movements?: ArmyMovement[];
    seaArmies?: SeaArmy[];
    navalFleets?: NavalFleet[];
    newsEvents?: WorldNewsEvent[];
    toastMessage?: string;
    toast?: string;
  }) => {
    if (patch.nations) w.nations = patch.nations;
    if (patch.territories) w.territories = patch.territories;
    if (patch.relations) w.relations = patch.relations;
    if (patch.wars) w.wars = patch.wars;
    if (patch.battles) w.battles = patch.battles;
    if (patch.movements) w.movements = patch.movements;
    if (patch.seaArmies) w.seaArmies = patch.seaArmies;
    if (patch.navalFleets) w.navalFleets = patch.navalFleets;
    if (patch.newsEvents) w.newsEvents = patch.newsEvents;
    toast = patch.toastMessage ?? patch.toast ?? toast;
  };

  try {
    const ext = handleStrategyAndOilOnlineAction({ room, playerNationId, action, applyPatch });
    if (ext.handled) { if (ext.error) return { error: ext.error }; }
    else switch (action.type) {
      case 'SET_PLAYER_COLOR': {
        const nation = w.nations[playerNationId];
        if (nation) w.nations = { ...w.nations, [playerNationId]: withPlayerNationColor(nation, action.color) };
        break;
      }
      case 'REDIRECT_MARCH': {
        const movement = w.movements.find(m => m.id === action.movementId);
        if (!movement) return { error: 'Ordu artık hareket halinde değil.' };
        const result = redirectMarchingArmy({ movement, ownerId: playerNationId, targetId: action.targetId, territories: w.territories, nations: w.nations, relations: w.relations, wars: w.wars, navalFleets: w.navalFleets });
        if (!result.movement) return { error: result.error };
        applyPatch({ movements: w.movements.map(m => m.id === movement.id ? result.movement! : m), toast: movement.isNaval ? 'Yeni rota çıkarma sonrasında uygulanacak.' : 'Orduya yeni rota verildi.' });
        break;
      }
      case 'ARMY_MOVE': {
        applyPatch(
          executeArmyMoveDomain({
            fromId: action.fromId,
            toId: action.toId,
            territories: w.territories,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            movements: w.movements,
            navalFleets: w.navalFleets,
            playerNationId,
            moveRatio: action.moveRatio,
            tick: w.tick,
            gameMode: room.gameMode,
            newsEvents: w.newsEvents,
            speed: w.speed,
            forceDeclareWar: Boolean(action.forceDeclareWar),
          })
        );
        break;
      }
      case 'BATCH_ARMY_MOVE': {
        applyPatch(
          executeBatchArmyMoveDomain({
            sourceIds: Array.isArray(action.sourceIds)
              ? action.sourceIds.slice(0, 40)
              : [],
            toId: action.toId,
            territories: w.territories,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            movements: w.movements,
            navalFleets: w.navalFleets,
            playerNationId,
            moveRatio: action.moveRatio,
            tick: w.tick,
            gameMode: room.gameMode,
            newsEvents: w.newsEvents,
            speed: w.speed,
            forceDeclareWar: Boolean(action.forceDeclareWar),
          })
        );
        break;
      }
      case 'EMBARK_TO_SEA': {
        applyPatch(
          executeEmbarkToSeaDomain({
            sourceTerritoryId: action.sourceTerritoryId,
            sourceSeaArmyId: action.sourceSeaArmyId,
            targetCoords: action.targetCoords,
            targetSeaArmyId: action.targetSeaArmyId,
            territories: w.territories,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            movements: w.movements,
            seaArmies: w.seaArmies,
            navalFleets: w.navalFleets,
            playerNationId,
            moveRatio: action.moveRatio,
            speed: w.speed,
          })
        );
        break;
      }
      case 'DISEMBARK_FROM_SEA': {
        applyPatch(
          executeDisembarkFromSeaDomain({
            sourceSeaArmyId: action.sourceSeaArmyId,
            toTerritoryId: action.toTerritoryId,
            territories: w.territories,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            movements: w.movements,
            seaArmies: w.seaArmies,
            navalFleets: w.navalFleets,
            playerNationId,
            moveRatio: action.moveRatio,
            tick: w.tick,
            gameMode: room.gameMode,
            newsEvents: w.newsEvents,
            speed: w.speed,
            forceDeclareWar: Boolean(action.forceDeclareWar),
          })
        );
        break;
      }
      case 'DISBAND_SEA_ARMY': {
        applyPatch(
          disbandSeaArmyDomain({
            seaArmyId: action.seaArmyId,
            ratio: action.ratio === 0.5 ? 0.5 : 1,
            seaArmies: w.seaArmies,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'BUILD_NAVAL_SHIP': {
        applyPatch(
          buildNavalShipDomain({
            territoryId: action.territoryId,
            shipClass: action.shipClass,
            count: action.count,
            territories: w.territories,
            nations: w.nations,
            navalFleets: w.navalFleets,
            playerNationId,
            gameMode: room.gameMode,
          })
        );
        break;
      }
      case 'ORDER_NAVAL_FLEET_MOVE': {
        applyPatch(
          orderNavalFleetMoveDomain({
            fleetId: action.fleetId,
            targetCoords: action.targetCoords,
            isTargetLand: Boolean(action.isTargetLand),
            targetTerritoryId: action.targetTerritoryId ?? null,
            territories: w.territories,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            navalFleets: w.navalFleets,
            playerNationId,
            speed: w.speed,
          })
        );
        break;
      }
      case 'RETURN_NAVAL_FLEET': {
        applyPatch(
          returnNavalFleetToHomePortDomain({
            fleetId: action.fleetId,
            territories: w.territories,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            navalFleets: w.navalFleets,
            playerNationId,
            speed: w.speed,
          })
        );
        break;
      }
      case 'DISBAND_NAVAL_FLEET': {
        applyPatch(
          disbandNavalFleetDomain({
            fleetId: action.fleetId,
            ratio: action.ratio === 0.5 ? 0.5 : 1,
            navalFleets: w.navalFleets,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'MODERNIZE_NAVY': {
        applyPatch(
          modernizeNationalNavyDomain({
            nations: w.nations,
            navalFleets: w.navalFleets,
            playerNationId,
            gameMode: room.gameMode,
          })
        );
        break;
      }
      case 'RECRUIT_UNIT': {
        applyPatch(
          recruitUnitDomain({
            territoryId: action.territoryId,
            unitType: action.unitType,
            amount: action.amount,
            baseGoldCost: action.baseGoldCost,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
          })
        );
        break;
      }
      case 'BATCH_RECRUIT': {
        applyPatch(
          batchRecruitUnitsDomain({
            territories: w.territories,
            nations: w.nations,
            playerNationId,
            scope: action.scope,
            unitMode: action.unitMode ?? 'MIXED',
            territoryId: action.territoryId,
            roundsPerCity: action.roundsPerCity ?? 1,
            spawnTerritoryId: action.spawnTerritoryId,
            customUnitCounts: action.customUnitCounts,
            gameMode: room.gameMode,
            tick: w.tick,
          })
        );
        break;
      }
      case 'BATCH_BORDER_MOBILIZATION': {
        applyPatch(
          batchBorderMobilizationDomain({
            territories: w.territories,
            nations: w.nations,
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
          })
        );
        break;
      }
      case 'HIRE_MERCENARY': {
        applyPatch(
          hireMercenaryDomain({
            territoryId: action.territoryId,
            companyId: action.companyId,
            customTroops: action.customTroops,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
          })
        );
        break;
      }
      case 'MODERNIZE_ARMY': {
        applyPatch(
          modernizeNationalArmyDomain({
            nations: w.nations,
            territories: w.territories,
            relations: w.relations,
            movements: w.movements,
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
            newsEvents: w.newsEvents,
          })
        );
        break;
      }
      case 'MERGE_NEIGHBOR_ARMIES': {
        applyPatch(
          mergeNeighborArmiesDomain({
            targetTerritoryId: action.targetTerritoryId,
            territories: w.territories,
            wars: w.wars,
            battles: w.battles,
            movements: w.movements,
            playerNationId,
            speed: w.speed,
          })
        );
        break;
      }
      case 'GATHER_ALL_ARMIES': {
        applyPatch(
          gatherAllArmiesToTerritoryDomain({
            targetTerritoryId: action.targetTerritoryId,
            territories: w.territories,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            battles: w.battles,
            movements: w.movements,
            navalFleets: w.navalFleets,
            playerNationId,
            speed: w.speed,
            moveRatio: action.moveRatio ?? 1,
          })
        );
        break;
      }
      case 'DISBAND_ARMY': {
        applyPatch(
          disbandArmyDomain({
            territoryId: action.territoryId,
            ratio: action.ratio === 0.5 ? 0.5 : 1,
            territories: w.territories,
            nations: w.nations,
            battles: w.battles,
            playerNationId,
          })
        );
        break;
      }
      case 'SIEGE_BOMBARDMENT': {
        applyPatch(
          siegeBombardmentDomain({
            territoryId: action.territoryId,
            method: action.method,
            territories: w.territories,
            nations: w.nations,
            wars: w.wars,
            playerNationId,
            gameMode: room.gameMode,
          })
        );
        break;
      }
      case 'UPGRADE_BUILDING': {
        applyPatch(
          upgradeBuildingDomain({
            territoryId: action.territoryId,
            building: action.building,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
            gameMode: room.gameMode,
          })
        );
        break;
      }
      case 'BATCH_UPGRADE_BUILDING': {
        applyPatch(
          batchUpgradeBuildingDomain({
            territories: w.territories,
            nations: w.nations,
            playerNationId,
            building: action.building,
            territoryIds: action.territoryIds,
            gameMode: room.gameMode,
          })
        );
        break;
      }
      case 'INVEST_SPECIALTY': {
        applyPatch(
          investSpecialtyProductionDomain({
            territoryIds: action.territoryIds,
            specialtyId: action.specialtyId,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'ASSIMILATE_TERRITORY': {
        applyPatch(
          assimilateTerritoryDomain({
            territoryId: action.territoryId,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'BATCH_ASSIMILATE': {
        applyPatch(
          batchAssimilateDomain({
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'BATCH_STABILITY_FESTIVAL': {
        applyPatch(
          batchStabilityFestivalDomain({
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'START_MISSIONARY': {
        applyPatch(
          startMissionaryDomain({
            territoryId: action.territoryId,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_PROVINCE_ECONOMY': {
        applyPatch(
          investInProvinceEconomyMultiDomain({
            territoryId: action.territoryId,
            times: action.times,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_PROVINCE_MANPOWER': {
        applyPatch(
          investInProvinceManpowerMultiDomain({
            territoryId: action.territoryId,
            times: action.times,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_PROVINCE_POP_GROWTH': {
        applyPatch(
          investInProvincePopGrowthMultiDomain({
            territoryId: action.territoryId,
            times: action.times,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_PROVINCE_TAX_EFFICIENCY': {
        applyPatch(
          investInProvinceTaxEfficiencyMultiDomain({
            territoryId: action.territoryId,
            times: action.times,
            territories: w.territories,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'UPGRADE_TAX_INFRA': {
        applyPatch(
          upgradeNationalTaxInfrastructureDomain({
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_RESEARCH_ACADEMY': {
        applyPatch(
          investInResearchAcademyDomain({
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_MILITARY_ACADEMY': {
        applyPatch(
          investInMilitaryAcademyDomain({
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_LOGISTICS': {
        applyPatch(
          investInLogisticsMobilizationDomain({
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_CAPITAL': {
        applyPatch(
          investInCapitalDevelopmentDomain({
            nations: w.nations,
            territories: w.territories,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_JUSTICE': {
        applyPatch(
          investInJusticePalaceDomain({
            nations: w.nations,
            territories: w.territories,
            playerNationId,
          })
        );
        break;
      }
      case 'INVEST_CONSTRUCTION_OFFICE': {
        applyPatch(
          investInConstructionOfficeDomain({
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'UPDATE_TAX_RATE': {
        const p = w.nations[playerNationId];
        if (p && Number.isFinite(action.rate)) {
          const clamped = Math.max(5, Math.min(65, Math.round(action.rate)));
          w.nations = {
            ...w.nations,
            [playerNationId]: { ...p, taxRate: clamped },
          };
        }
        break;
      }
      case 'UPDATE_BUDGET': {
        const p = w.nations[playerNationId];
        if (p && Number.isFinite(action.value)) {
          const clamped = Math.max(0, Math.min(100, Math.round(action.value)));
          w.nations = {
            ...w.nations,
            [playerNationId]: {
              ...p,
              budget: { ...p.budget, [action.key]: clamped },
            },
          };
        }
        break;
      }
      case 'CENTRAL_BANK_INTERVENTION': {
        const p = w.nations[playerNationId];
        if (!p) break;
        if (p.inflation < 3.5) {
          toast = 'Enflasyon zaten kontrol altında (%3.5 altı)!';
        } else if (p.treasury < 800) {
          toast = 'Enflasyon müdahalesi için 800 Altın gerekli.';
        } else {
          w.nations = {
            ...w.nations,
            [playerNationId]: {
              ...p,
              treasury: p.treasury - 800,
              inflation: Math.max(0.5, Number((p.inflation - 2.5).toFixed(2))),
              stability: Math.min(100, p.stability + 2),
            },
          };
          toast = 'Para Reformu uygulandı: Enflasyon -%2.5 düşürüldü.';
        }
        break;
      }
      case 'ISSUE_WAR_BONDS': {
        const p = w.nations[playerNationId];
        if (!p) break;
        if (p.inflation >= 24) {
          toast = 'Yüksek enflasyon (%24+) nedeniyle yeni tahvil ihraç edilemez!';
        } else if (p.stability < 35) {
          toast = 'Düşük istikrar (%35 altı) nedeniyle borçlanma yapılamaz!';
        } else {
          w.nations = {
            ...w.nations,
            [playerNationId]: {
              ...p,
              treasury: p.treasury + 850,
              inflation: Math.min(60, Number((p.inflation + 4.5).toFixed(2))),
              stability: Math.max(0, p.stability - 6),
            },
          };
          toast = 'Tahvil ihraç edildi: +850 Altın hazineye eklendi.';
        }
        break;
      }
      case 'CHANGE_IDEOLOGY': {
        applyPatch(
          changeIdeologyDomain({
            newIdeology: action.ideologyId,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'START_RESEARCH': {
        applyPatch(
          startResearchDomain({
            techId: action.techId,
            nations: w.nations,
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
          })
        );
        break;
      }
      case 'START_RESEARCH_ROUTE': {
        applyPatch(
          startResearchRouteDomain({
            techId: action.techId,
            nations: w.nations,
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
          })
        );
        break;
      }
      case 'CLEAR_RESEARCH_QUEUE': {
        applyPatch(
          clearResearchQueueDomain({
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'CANCEL_RESEARCH': {
        applyPatch(
          cancelResearchDomain({
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'TOGGLE_AUTO_RESEARCH': {
        applyPatch(
          toggleAutoResearchDomain({
            nations: w.nations,
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
          })
        );
        break;
      }
      case 'UNLOCK_TECH': {
        applyPatch(
          unlockTechDomain({
            techId: action.techId,
            nations: w.nations,
            playerNationId,
            gameMode: room.gameMode,
            tick: w.tick,
          })
        );
        break;
      }
      case 'UPGRADE_TECH_ADVANTAGE': {
        applyPatch(
          upgradeTechAdvantageDomain({
            advantageId: action.advantageId,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'UNLOCK_LEGACY': {
        applyPatch(
          unlockCivilizationLegacyDomain({
            legacyId: action.legacyId,
            nations: w.nations,
            playerNationId,
          })
        );
        break;
      }
      case 'ENACT_REFORM': {
        applyPatch(
          enactReformDomain({
            reformId: action.reformId,
            nations: w.nations,
            relations: w.relations,
            playerNationId,
            gameMode: room.gameMode,
          })
        );
        break;
      }
      case 'FORM_EMPIRE': {
        applyPatch(
          formEmpireDomain({
            empireId: action.empireId,
            nations: w.nations,
            territories: w.territories,
            playerNationId,
            tick: w.tick,
            gameMode: room.gameMode,
            newsEvents: w.newsEvents,
          })
        );
        break;
      }
      case 'PROMOTE_ADVISOR': {
        applyPatch(
          promoteCourtAdvisorDomain({
            nations: w.nations,
            playerNationId,
            slot: action.slot,
          })
        );
        break;
      }
      case 'DISMISS_ADVISOR': {
        applyPatch(
          dismissCourtAdvisorDomain({
            nations: w.nations,
            playerNationId,
            slot: action.slot,
          })
        );
        break;
      }
      case 'SET_BATTLE_DOCTRINE': {
        applyPatch(
          setBattleDoctrineDomain({
            nations: w.nations,
            playerNationId,
            doctrineId: action.doctrineId,
          })
        );
        break;
      }
      case 'CHANGE_STATE_RELIGION': {
        applyPatch(
          changeStateReligionDomain({
            nations: w.nations,
            territories: w.territories,
            playerNationId,
            newReligion: action.religionId,
          })
        );
        break;
      }
      case 'CONFIRM_WAR_DECLARATION':
      case 'DIPLOMATIC_ACTION': {
        const totalPlayerGarrison = Object.values(w.territories)
          .filter((t) => t && t.ownerId === playerNationId)
          .reduce((sum, t) => sum + (t.garrison || 0), 0);
        applyPatch(
          executeDiplomaticActionDomain({
            targetNationId: action.targetNationId,
            action:
              action.type === 'CONFIRM_WAR_DECLARATION'
                ? 'DECLARE_WAR'
                : action.action,
            playerNationId,
            totalPlayerGarrison,
            tick: w.tick,
            gameMode: room.gameMode,
            nations: w.nations,
            territories: w.territories,
            relations: w.relations,
            wars: w.wars,
            movements: w.movements,
            newsEvents: w.newsEvents,
            calledAllyIds: action.calledAllyIds,
          })
        );
        break;
      }
      case 'PEACE_DEAL': {
        const beforeNations = w.nations;
        const beforeTerritories = w.territories;
        applyPatch(
          resolvePeaceDealDomain({
            warId: action.warId,
            dealType: action.dealType,
            playerNationId,
            tick: w.tick,
            gameMode: room.gameMode,
            nations: w.nations,
            territories: w.territories,
            relations: w.relations,
            wars: w.wars,
            movements: w.movements,
            battles: w.battles,
            newsEvents: w.newsEvents,
          })
        );
        w.navalFleets = captureAnnexedPortFleets({ beforeNations, afterNations: w.nations, beforeTerritories, afterTerritories: w.territories, fleets: w.navalFleets, battles: w.navalBattles });
        break;
      }
      case 'PEACE_CONFERENCE': {
        const beforeNations = w.nations;
        const beforeTerritories = w.territories;
        applyPatch(
          resolvePeaceConferenceDomain({
            request: action.request,
            playerNationId,
            tick: w.tick,
            gameMode: room.gameMode,
            nations: w.nations,
            territories: w.territories,
            relations: w.relations,
            wars: w.wars,
            movements: w.movements,
            battles: w.battles,
            newsEvents: w.newsEvents,
          })
        );
        w.navalFleets = captureAnnexedPortFleets({ beforeNations, afterNations: w.nations, beforeTerritories, afterTerritories: w.territories, fleets: w.navalFleets, battles: w.navalBattles });
        break;
      }
      case 'CALL_ALLY_TO_WAR': {
        applyPatch(
          callAllyToWarDomain({
            warId: action.warId,
            allyNationId: action.allyId,
            playerNationId,
            tick: w.tick,
            gameMode: room.gameMode,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            newsEvents: w.newsEvents,
          })
        );
        break;
      }
      case 'OFFER_LAND_PURCHASE': {
        applyPatch(
          evaluateLandPurchaseDomain({
            territoryId: action.territoryId,
            playerNationId,
            tick: w.tick,
            gameMode: room.gameMode,
            nations: w.nations,
            territories: w.territories,
            relations: w.relations,
            wars: w.wars,
            newsEvents: w.newsEvents,
          })
        );
        break;
      }
      case 'ISSUE_ULTIMATUM': {
        applyPatch(
          issueProvinceUltimatumDomain({
            territoryId: action.territoryId,
            playerNationId,
            tick: w.tick,
            gameMode: room.gameMode,
            nations: w.nations,
            territories: w.territories,
            relations: w.relations,
            wars: w.wars,
            newsEvents: w.newsEvents,
          })
        );
        break;
      }
      case 'LAUNCH_NUCLEAR_STRIKE': {
        applyPatch(
          launchNuclearStrikeDomain({
            territoryId: action.territoryId,
            territories: w.territories,
            nations: w.nations,
            relations: w.relations,
            wars: w.wars,
            playerNationId,
            tick: w.tick,
            gameMode: room.gameMode,
            newsEvents: w.newsEvents,
          })
        );
        break;
      }
      case 'RAID_ENEMY_TRADE_ROUTES': {
        const raidRes = executeWartimeTradeRaidDomain({
          playerNationId,
          gameMode: room.gameMode,
          tick: w.tick,
          nations: w.nations,
          territories: w.territories,
          wars: w.wars,
        });
        if (!raidRes.ok) {
          toast = raidRes.toastMessage;
        } else {
          const raidNews: WorldNewsEvent = {
            id: `raid_${w.tick}_${crypto.randomBytes(3).toString('hex')}`,
            tick: w.tick,
            dateStr: formatGameDate(w.tick, room.gameMode),
            title: `Ticaret Hattı Baskını (+${raidRes.plunderedGold} Altın)`,
            description: `Akıncı ve donanma müfrezeleri ${raidRes.targetNationName} kontrolündeki (${raidRes.corridorName}) hattını vurarak +${raidRes.plunderedGold} Altın ganimet ele geçirdi!`,
            type: 'WAR',
          };
          applyPatch({
            nations: raidRes.nations,
            territories: raidRes.territories,
            newsEvents: [raidNews, ...w.newsEvents.slice(0, 39)],
            toastMessage: raidRes.toastMessage,
          });
        }
        break;
      }
      case 'APPLY_TACTICAL_ORDER': {
        if (
          action.tactic !== 'TURAN' &&
          action.tactic !== 'BOMBARD' &&
          action.tactic !== 'RETREAT'
        ) {
          break;
        }
        const tacticRes = executeTacticalOrderDomain({
          territoryId: action.territoryId,
          tactic: action.tactic,
          playerNationId,
          tick: w.tick,
          gameMode: room.gameMode,
          nations: w.nations,
          territories: w.territories,
          wars: w.wars,
          battles: w.battles,
        });
        applyPatch({
          battles: tacticRes.battles,
          wars: tacticRes.wars,
          nations: tacticRes.nations,
          territories: tacticRes.territories,
          toastMessage: tacticRes.toastMessage,
        });
        break;
      }
      default:
        break;
    }
  } catch {
    return { error: 'Komut işlenirken bir sorun oluştu.' };
  }
  const delta: SyncedWorldDelta = {
    tick: w.tick,
    hour: w.hour,
    speed: w.speed,
    pausedReason: w.pausedReason,
    nations: diffRecord(prevNations, w.nations),
    territories: diffRecord(prevTerritories, w.territories),
    relations: diffRecord(prevRelations, w.relations),
    wars: w.wars !== prevWars ? w.wars : undefined,
    battles: w.battles !== prevBattles ? w.battles : undefined,
    movements: w.movements !== prevMovements ? w.movements : undefined,
    seaArmies: w.seaArmies !== prevSeaArmies ? w.seaArmies : undefined,
    navalFleets: w.navalFleets !== prevNavalFleets ? w.navalFleets : undefined,
    newsEvents: w.newsEvents !== prevNews ? w.newsEvents : undefined,
  };
  return { toast, delta };
}