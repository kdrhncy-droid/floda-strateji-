import {
  ActiveBattle,
  Territory,
  UnitComposition,
} from '../../../types/game';
import { COMMANDERS } from '../../../data/world2026Data';
import type { TickContext } from '../tickContext';

export interface CreateOnMapBattleArgs {
  terr: Territory;
  attackerId: string;
  attackerTroops: number;
  attackerUnits: UnitComposition;
  attackerTechMultiplierOverride?: number;
  fromTerritoryId?: string;
  defenderId: string;
  defenderTroops: number;
  defenderUnits: UnitComposition;
  defenderTechMultiplierOverride?: number;
  continueRouteQueue?: string[];
  continueFinalDestinationId?: string;
}

export function createOnMapBattle(
  ctx: TickContext,
  args: CreateOnMapBattleArgs
): ActiveBattle {
  const attNation = ctx.nextNations[args.attackerId];
  const defNation = ctx.nextNations[args.defenderId];
  const attCmd = attNation?.activeGeneralId
    ? COMMANDERS.find((c) => c.id === attNation.activeGeneralId)
    : null;
  const defCmd = defNation?.activeGeneralId
    ? COMMANDERS.find((c) => c.id === defNation.activeGeneralId)
    : null;
  const terrWidth =
    args.terr.terrain === 'DAGLIK'
      ? 12000
      : args.terr.terrain === 'METROPOL'
      ? 18000
      : args.terr.terrain === 'ORMAN'
      ? 20000
      : args.terr.terrain === 'COL'
      ? 25000
      : 35000;
  const attU = args.attackerUnits || {
    infantry: args.attackerTroops,
    armor: 0,
    airDrone: 0,
  };
  const defU = args.defenderUnits || {
    infantry: args.defenderTroops,
    armor: 0,
    airDrone: 0,
  };
  const recoveringTroops = (args.terr.ownArmies || []).reduce(
    (sum, st) => sum + ((st.recoverTargetTroops ?? 0) > st.troops ? st.troops : 0),
    0
  );
  const defenderRecoveringFraction =
    args.defenderTroops > 0
      ? Math.min(1, recoveringTroops / args.defenderTroops)
      : 0;

  return {
    id: `btl_${ctx.nextTick}_${args.terr.id}`,
    territoryId: args.terr.id,
    fromTerritoryId: args.fromTerritoryId,
    attackerId: args.attackerId,
    defenderId: args.defenderId,
    attackerTroops: args.attackerTroops,
    attackerInitialTroops: args.attackerTroops,
    attackerUnits: attU,
    attackerFrontline: attU.infantry + attU.armor,
    attackerBackline: attU.airDrone,
    defenderTroops: args.defenderTroops,
    defenderInitialTroops: args.defenderTroops,
    defenderUnits: defU,
    defenderFrontline: defU.infantry + defU.armor,
    defenderBackline: defU.airDrone,
    round: 0,
    combatWidth: terrWidth,
    attackerMorale: 100,
    defenderMorale: 100,
    attackerCommanderName: attCmd?.name,
    defenderCommanderName: defCmd?.name,
    ...(defenderRecoveringFraction > 0
      ? { defenderRecoveringFraction }
      : {}),
    ...(args.continueRouteQueue?.length
      ? {
          continueRouteQueue: args.continueRouteQueue,
          continueFinalDestinationId: args.continueFinalDestinationId,
        }
      : {}),
    ...(args.attackerTechMultiplierOverride
      ? { attackerTechMultiplierOverride: args.attackerTechMultiplierOverride }
      : {}),
    ...(args.defenderTechMultiplierOverride
      ? { defenderTechMultiplierOverride: args.defenderTechMultiplierOverride }
      : {}),
  };
}
