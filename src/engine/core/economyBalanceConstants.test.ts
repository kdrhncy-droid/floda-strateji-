import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEmpireEconomyScale,
  dampenStackedIncomeMultiplier,
} from './economyBalanceConstants';
import { useGameStore } from '../../store/useGameStore';
import { calculateNationEconomy } from '../simulationEngine';
import {
  ORIGINAL_MOD_PROFILE_ID,
  UI_MODS_ENABLED,
  getRuntimeActiveModProfile,
  setActiveModProfile,
} from '../../data/modProfiles';

test('dampenStackedIncomeMultiplier preserves low multipliers and compresses stacked snowballs smoothly', () => {
  assert.equal(dampenStackedIncomeMultiplier(1.0), 1.0);
  assert.equal(dampenStackedIncomeMultiplier(1.65), 1.65);
  const mid = dampenStackedIncomeMultiplier(2.65);
  assert.ok(mid > 1.65 && mid < 2.2, `expected dampened mid multiplier, got ${mid}`);
  const extreme = dampenStackedIncomeMultiplier(10.0);
  assert.equal(extreme, 2.55);
  assert.equal(dampenStackedIncomeMultiplier(0), 0);
  assert.equal(dampenStackedIncomeMultiplier(-2), 0);
});

test('computeEmpireEconomyScale monotonically decreases with empire size above 2 provinces', () => {
  assert.equal(computeEmpireEconomyScale(1), 1);
  assert.equal(computeEmpireEconomyScale(2), 1);
  const s5 = computeEmpireEconomyScale(5);
  const s10 = computeEmpireEconomyScale(10);
  const s25 = computeEmpireEconomyScale(25);
  const s60 = computeEmpireEconomyScale(60);
  const s300 = computeEmpireEconomyScale(300);
  assert.ok(s5 < 1 && s5 > s10 && s10 > s25 && s25 >= s60, 'scale should decrease with larger empires up to mega-empire knee');
  assert.equal(s60, 0.13, 'mid-large empires keep the 0.13 Day-1 calibrated plateau');
  assert.ok(s300 < 0.13 && s300 >= 0.06, `mega-empires (300 provs) must taper below 0.13 down to 0.06 floor (got ${s300})`);
});

test('rebalanced scenarios keep major powers solvent WITH starting fleets while curbing 1934 Turkey early snowball', () => {
  const calcLive = (st: ReturnType<typeof useGameStore.getState>, nationId: string, overrideNation = st.nations[nationId], overrideTerrs = st.territories) =>
    calculateNationEconomy(
      overrideNation,
      overrideTerrs,
      st.nations,
      st.relations,
      st.movements,
      st.wars,
      st.gameMode,
      st.seaArmies,
      {
        navalFleets: st.navalFleets,
        battles: st.battles,
        campaignDifficulty: st.campaignDifficulty,
        isPlayer: true,
        tick: st.tick,
      }
    );

  useGameStore.getState().selectScenarioMode('EMPIRES_1440');
  useGameStore.getState().startNewGame();
  const s1440 = useGameStore.getState();
  const ottMonthly = calcLive(s1440, '792').netDailyGold * 30;
  assert.ok(
    ottMonthly >= 1500 && ottMonthly <= 6500,
    `1440 Ottomans monthly net with fleet should be realistic (got ${ottMonthly})`
  );

  useGameStore.getState().selectScenarioMode('WW2_1934');
  useGameStore.getState().startNewGame();
  const s1934 = useGameStore.getState();
  const turDay1Monthly = calcLive(s1934, '792').netDailyGold * 30;
  assert.ok(
    turDay1Monthly >= 800 && turDay1Monthly <= 4500,
    `1934 Turkey Day-1 monthly net with fleet should stay realistic (got ${turDay1Monthly})`
  );

  for (const majorId of ['826', '250', '276', '643', '840', '392']) {
    const econ = calcLive(s1934, majorId);
    assert.ok(
      econ.netDailyGold >= 0,
      `1934 major power ${majorId} should start solvent with fleet (got ${econ.netDailyGold * 30}/mo)`
    );
  }

  // 6-year heavy development snowball test for 1934 Turkey
  const turSnow = {
    ...s1934.nations['792'],
    unlockedTechs: [
      ...(s1934.nations['792'].unlockedTechs || []),
      'eco_1', 'eco_2', 'eco_3', 'eco_4', 'eco_5',
      'adm_1', 'adm_2', 'adm_3', 'adm_4', 'adm_10',
    ],
  };
  const territoriesSnow = { ...s1934.territories };
  const turProvs = Object.values(territoriesSnow)
    .filter((t) => t.ownerId === '792')
    .slice(0, 18);
  for (const p of turProvs) {
    territoriesSnow[p.id] = {
      ...p,
      buildings: {
        ...(p.buildings || {}),
        factory: (p.buildings?.factory || 0) + 2,
        mint: (p.buildings?.mint || 0) + 1,
        tradeHub: (p.buildings?.tradeHub || 0) + 1,
      },
      economyInvested: (p.economyInvested || 0) + 35,
    };
  }
  const snowMonthly = calcLive(s1934, '792', turSnow, territoriesSnow).netDailyGold * 30;
  assert.ok(
    snowMonthly > turDay1Monthly && snowMonthly < 12000,
    `1934 Turkey 6-year growth should grow meaningfully without exploding to 50k (got ${snowMonthly}/mo)`
  );

  useGameStore.getState().selectScenarioMode('STANDARD_2026');
  useGameStore.getState().startNewGame();
  const s2026 = useGameStore.getState();
  for (const majorId of ['792', '840', '156', '643', '276', '250', '826']) {
    const econ = calcLive(s2026, majorId);
    assert.ok(
      econ.netDailyGold >= 0,
      `2026 major power ${majorId} should start solvent with fleet (got ${econ.netDailyGold * 30}/mo)`
    );
  }
});

test('getRuntimeActiveModProfile locks runtime to FLODA Original while UI_MODS_ENABLED is false', () => {
  if (!UI_MODS_ENABLED) {
    setActiveModProfile('modern-command');
    assert.equal(getRuntimeActiveModProfile().id, ORIGINAL_MOD_PROFILE_ID);
    setActiveModProfile(ORIGINAL_MOD_PROFILE_ID);
  } else {
    assert.equal(getRuntimeActiveModProfile().id, ORIGINAL_MOD_PROFILE_ID);
  }
});
