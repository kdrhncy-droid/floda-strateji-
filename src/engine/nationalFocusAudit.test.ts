import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeWorld2026 } from './worldBuilder';
import {
  advanceNationDailyNationalFocus,
  canStartNationalFocus,
  computeNationFocusModifiers,
  getNationalFocusCatalogForNation,
  pickAiDesiredNationalFocus,
  startNationalFocusDomain,
} from './nationalFocusEngine';
import { BUILDINGS } from '../data/world2026Data';
import type { ActiveWar, GameModeId } from '../types/game';
import type { NationalFocusDef } from '../data/nationalFocusTypes';

const ALL_SCENARIOS: GameModeId[] = [
  'EMPIRES_1440',
  'EMPIRES_1512',
  'EMPIRES_1683',
  'SICK_MAN_1876',
  'WW2_1934',
  'STANDARD_2026',
];

const AUDIT_NATIONS = [
  '792', // Turkey / Ottoman
  '276', // Germany / Prussia
  '643', // Russia / USSR
  '826', // Britain
  '250', // France
  '840', // USA
  '392', // Japan
  '156', // China
  '380', // Italy
  '724', // Spain
  '040', // Austria
  '364', // Iran
  '818', // Egypt
  '616', // Poland
  '752', // Generic minor (Sweden)
  '076', // Generic minor (Brazil)
];

const VALID_BUILDINGS = new Set<string>(BUILDINGS.map((b) => b.id));

function checkNoCycles(catalog: NationalFocusDef[], label: string): void {
  const byId = new Map(catalog.map((f) => [f.id, f]));
  const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited, 1=visiting, 2=done

  const dfs = (id: string, stack: string[]) => {
    const cur = state.get(id) ?? 0;
    if (cur === 1) {
      assert.fail(`Circular national focus dependency in ${label}: ${[...stack, id].join(' -> ')}`);
    }
    if (cur === 2) return;
    state.set(id, 1);
    const def = byId.get(id);
    if (def) {
      const deps = new Set<string>(def.prerequisites);
      if (def.prerequisiteGroups) {
        for (const grp of def.prerequisiteGroups) {
          for (const pid of grp) deps.add(pid);
        }
      }
      for (const pid of deps) {
        assert.ok(
          byId.has(pid),
          `Broken prerequisite "${pid}" on focus "${id}" in ${label}`
        );
        dfs(pid, [...stack, id]);
      }
    }
    state.set(id, 2);
  };

  for (const f of catalog) {
    dfs(f.id, []);
  }
}

function checkAllNodesReachable(catalog: NationalFocusDef[], label: string): void {
  // Reachability under optimistic choice of mutually exclusive branches:
  // If a node has no prerequisites it is reachable. A node with prerequisiteGroups
  // is reachable if every group has at least one reachable node. A node with prerequisites
  // is reachable if all (or any when OR-rule) are reachable.
  const byId = new Map(catalog.map((f) => [f.id, f]));
  const reachable = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const def of catalog) {
      if (reachable.has(def.id)) continue;
      let ok = false;
      if (def.prerequisiteGroups && def.prerequisiteGroups.length > 0) {
        ok = def.prerequisiteGroups.every(
          (grp) => grp.length === 0 || grp.some((pid) => reachable.has(pid))
        );
      } else if (def.prerequisites.length === 0) {
        ok = true;
      } else {
        const prereqDefs = def.prerequisites
          .map((pid) => byId.get(pid))
          .filter((x): x is NationalFocusDef => Boolean(x));
        const sharesExclusive =
          prereqDefs.length > 1 &&
          prereqDefs.every(
            (p) =>
              p.mutuallyExclusiveGroup &&
              p.mutuallyExclusiveGroup === prereqDefs[0].mutuallyExclusiveGroup
          );
        const useOr = Boolean(def.anyPrerequisite) || sharesExclusive;
        ok = useOr
          ? def.prerequisites.some((pid) => reachable.has(pid))
          : def.prerequisites.every((pid) => reachable.has(pid));
      }
      if (ok) {
        reachable.add(def.id);
        changed = true;
      }
    }
  }
  const unreachable = catalog.filter((f) => !reachable.has(f.id)).map((f) => f.id);
  assert.deepEqual(
    unreachable,
    [],
    `Unreachable focus nodes in ${label}: ${unreachable.join(', ')}`
  );
}

test('National Focus Tree Audit: all 6 scenarios and major/minor nations have acyclic, reachable, balanced catalogs', () => {
  for (const mode of ALL_SCENARIOS) {
    for (const nationId of AUDIT_NATIONS) {
      const label = `${mode}:${nationId}`;
      const catalog = getNationalFocusCatalogForNation(nationId, mode);
      assert.ok(catalog.length >= 12, `${label} must provide a complete focus catalog`);

      const seenIds = new Set<string>();
      for (const f of catalog) {
        assert.ok(!seenIds.has(f.id), `Duplicate focus id "${f.id}" in ${label}`);
        seenIds.add(f.id);
        assert.ok(f.title.trim().length > 0, `Empty title on ${f.id} in ${label}`);
        assert.ok(
          Number.isFinite(f.durationDays) && f.durationDays >= 15 && f.durationDays <= 120,
          `Focus ${f.id} in ${label} has unbalanced durationDays=${f.durationDays}`
        );
        if (f.instantReward.grantBuilding) {
          assert.ok(
            VALID_BUILDINGS.has(f.instantReward.grantBuilding.building),
            `Invalid grantBuilding "${f.instantReward.grantBuilding.building}" on ${f.id}`
          );
          assert.ok(
            f.instantReward.grantBuilding.levels >= 1 &&
              f.instantReward.grantBuilding.levels <= 3,
            `Unbalanced grantBuilding levels on ${f.id}`
          );
        }
        // Passive bonus sanity bounds (no single focus grants > +35% combat power or > +40% production)
        const b = f.passiveBonus;
        assert.ok((b.combatPowerPct ?? 0) <= 20, `Unbalanced combatPowerPct on ${f.id}`);
        assert.ok((b.productionPct ?? 0) <= 30, `Unbalanced productionPct on ${f.id}`);
        assert.ok((b.militaryProdPct ?? 0) <= 30, `Unbalanced militaryProdPct on ${f.id}`);
        assert.ok((b.researchPct ?? 0) <= 25, `Unbalanced researchPct on ${f.id}`);
      }

      checkNoCycles(catalog, label);
      checkAllNodesReachable(catalog, label);
    }
  }
});

test('WW2_1934 historical focus geopolitics reference valid provinces and nations on the 1934 map', () => {
  const world1934 = initializeWorld2026('WW2_1934');
  const major1934 = ['792', '276', '643', '380', '392', '826', '250', '840', '616'];

  for (const nationId of major1934) {
    assert.ok(world1934.nations[nationId], `Major nation ${nationId} must exist in WW2_1934`);
    const catalog = getNationalFocusCatalogForNation(nationId, 'WW2_1934');
    const histFocuses = catalog.filter((f) => f.branch === 'HISTORICAL');
    assert.ok(
      histFocuses.length >= 3,
      `WW2_1934 major nation ${nationId} must have a dedicated historical branch`
    );

    for (const f of histFocuses) {
      const geo = f.geopolitics;
      if (!geo) continue;
      for (const adj of geo.relationAdjustments ?? []) {
        assert.ok(
          world1934.nations[adj.nationId],
          `Focus ${f.id} references unknown relation nation ${adj.nationId}`
        );
      }
      for (const tid of geo.declareWarOnNationIds ?? []) {
        assert.ok(
          world1934.nations[tid],
          `Focus ${f.id} references unknown war target nation ${tid}`
        );
      }
      for (const demand of geo.territorialDemands ?? []) {
        if (demand.targetNationId) {
          assert.ok(
            world1934.nations[demand.targetNationId],
            `Focus ${f.id} references unknown demand target nation ${demand.targetNationId}`
          );
        }
        for (const pid of demand.provinceIds ?? []) {
          assert.ok(
            world1934.territories[pid],
            `Focus ${f.id} references unknown province "${pid}" in WW2_1934`
          );
        }
      }
    }
  }
});

test('Active war and high aggressive expansion do not block starting or completing National Focuses', () => {
  const world = initializeWorld2026('WW2_1934');
  const turkey = {
    ...world.nations['792'],
    treasury: 5000,
    aggressiveExpansion: 96,
    activeNationalFocus: null,
    completedFocusIds: [] as string[],
  };
  const owned = Object.values(world.territories).filter((t) => t.ownerId === '792');
  const activeWar: ActiveWar = {
    id: 'war_focus_test',
    name: 'Test Savaşı',
    attackerId: '792',
    defenderId: '300',
    attackers: ['792'],
    defenders: ['300'],
    startedTick: 1,
    attackerWarScore: 0,
    casualtiesAttacker: 0,
    casualtiesDefender: 0,
  };

  const check = canStartNationalFocus(turkey, 'focus_34_tur_inkilap', 'WW2_1934');
  assert.equal(check.ok, true, `War/AE must not block starting focus: ${check.reason}`);

  const started = startNationalFocusDomain({
    nation: turkey,
    focusId: 'focus_34_tur_inkilap',
    gameMode: 'WW2_1934',
    tick: 10,
  });
  assert.equal(started.ok, true);
  let working = started.nation;
  let completedTitle = '';

  for (let d = 0; d < 40; d++) {
    const step = advanceNationDailyNationalFocus({
      nation: working,
      ownedTerritories: owned,
      wars: [activeWar],
      isHuman: true,
      gameMode: 'WW2_1934',
      tick: 11 + d,
    });
    working = step.nation;
    if (step.completedFocus) {
      completedTitle = step.completedFocus.title;
      break;
    }
  }

  assert.ok(completedTitle.length > 0, 'Focus must complete smoothly during war & high AE');
  assert.ok(working.completedFocusIds?.includes('focus_34_tur_inkilap'));
  const mods = computeNationFocusModifiers(working, 'WW2_1934');
  assert.ok(mods.productionMult > 1, 'Completed focus passive modifiers must apply');
});

test('AI selects and completes focuses continuously without stalling across all 6 scenarios', () => {
  for (const mode of ALL_SCENARIOS) {
    const world = initializeWorld2026(mode);
    const nationId = world.nations['792'] ? '792' : Object.keys(world.nations)[0];
    let nation: typeof world.nations[string] = {
      ...world.nations[nationId],
      treasury: 10000,
      activeNationalFocus: null,
      completedFocusIds: [] as string[],
    };
    const owned = Object.values(world.territories).filter((t) => t.ownerId === nationId);

    // Ensure AI can pick a focus immediately on day 0
    const initialPick = pickAiDesiredNationalFocus({
      nation,
      isAtWar: false,
      readinessPct: 80,
      gameMode: mode,
      tick: 0,
    });
    assert.ok(initialPick, `AI in ${mode} must select an initial focus`);

    for (let day = 1; day <= 365; day++) {
      const step = advanceNationDailyNationalFocus({
        nation,
        ownedTerritories: owned,
        wars: [],
        isHuman: false,
        gameMode: mode,
        tick: day,
      });
      nation = step.nation;
    }

    assert.ok(
      (nation.completedFocusIds?.length ?? 0) >= 5,
      `AI in ${mode} should complete >= 5 focuses in 365 days without stalling (got ${nation.completedFocusIds?.length ?? 0})`
    );
  }
});
