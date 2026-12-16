import test from 'node:test';
import assert from 'node:assert/strict';
import { isPortraitViewport } from '../../utils/landscapeViewport';
import {
  INVESTMENT_DRAWER_TABS,
  isInvestmentDrawerTab,
} from '../../components/drawers/InvestmentModeSwitcher';
import { buildNationBudgetLedger } from './menuStatsLedger';
import { calculateNationEconomy } from '../simulationEngine';
import { useGameStore } from '../../store/useGameStore';
import type { NavalFleet } from '../../types/game';

test('isPortraitViewport strictly flags portrait screens and allows landscape screens', () => {
  assert.equal(isPortraitViewport(390, 844), true);
  assert.equal(isPortraitViewport(430, 932), true);
  assert.equal(isPortraitViewport(768, 1024), true);

  assert.equal(isPortraitViewport(844, 390), false);
  assert.equal(isPortraitViewport(932, 430), false);
  assert.equal(isPortraitViewport(1440, 900), false);
  assert.equal(isPortraitViewport(800, 800), false);
  assert.equal(isPortraitViewport(0, 800), false);
  assert.equal(isPortraitViewport(Number.NaN, 800), false);
});

test('unified Investment Hub covers all 4 investment tabs and excludes non-investment tabs', () => {
  assert.equal(INVESTMENT_DRAWER_TABS.length, 4);
  for (const tab of INVESTMENT_DRAWER_TABS) {
    assert.equal(isInvestmentDrawerTab(tab.id), true);
  }
  for (const other of ['NONE', 'TERRITORY', 'ECONOMY', 'CONSTRUCTION', 'DIPLOMACY', 'GOVERNMENT', 'MILITARY'] as const) {
    assert.equal(isInvestmentDrawerTab(other), false);
  }
});

test('buildNationBudgetLedger reflects both naval fleet upkeep and active bank loans identically across all menus', () => {
  const store = useGameStore.getState();
  store.selectScenarioMode('WW2_1934');
  store.selectPlayerNation('792');
  store.startNewGame();
  const state = useGameStore.getState();
  const baseNation = state.nations['792'];
  assert.ok(baseNation, '1934 Turkey must exist');

  const sampleFleet: NavalFleet = {
    id: 'test-fleet-1',
    name: '1. Akdeniz Filosu',
    ownerId: baseNation.id,
    coords: [29.0, 36.2],
    homePortTerritoryId: baseNation.capitalTerritoryId || '792',
    eraTier: 3,
    ships: { heavy: 2, ranged: 3, fast: 4 },
    morale: 100,
    hpPct: 100,
  };

  const econWithoutFleet = calculateNationEconomy(
    baseNation,
    state.territories,
    state.nations,
    state.relations,
    state.movements,
    state.wars,
    state.gameMode,
    state.seaArmies,
    {
      tick: state.tick,
      campaignDifficulty: state.campaignDifficulty,
      isPlayer: true,
      battles: state.battles,
      navalFleets: [],
    }
  );

  const econWithFleet = calculateNationEconomy(
    baseNation,
    state.territories,
    state.nations,
    state.relations,
    state.movements,
    state.wars,
    state.gameMode,
    state.seaArmies,
    {
      tick: state.tick,
      campaignDifficulty: state.campaignDifficulty,
      isPlayer: true,
      battles: state.battles,
      navalFleets: [sampleFleet],
    }
  );

  const ledgerWithoutFleet = buildNationBudgetLedger(econWithoutFleet, baseNation);
  const ledgerWithFleet = buildNationBudgetLedger(econWithFleet, baseNation);

  assert.ok(
    ledgerWithFleet.monthly.militaryUpkeep > ledgerWithoutFleet.monthly.militaryUpkeep,
    'Monthly military upkeep must increase when naval fleets are active'
  );
  assert.ok(
    ledgerWithFleet.monthly.netCashflow < ledgerWithoutFleet.monthly.netCashflow,
    'Monthly net cashflow must decrease when naval fleets are active'
  );

  const nationWithLoan = {
    ...baseNation,
    loans: [
      {
        id: 'loan-1',
        principal: 1000,
        outstanding: 1000,
        dailyRatePct: 0.1,
        dailyInstallment: 20,
        takenTick: state.tick,
        missedDays: 0,
      },
    ],
  };

  const ledgerWithLoan = buildNationBudgetLedger(econWithoutFleet, nationWithLoan);
  assert.equal(ledgerWithLoan.monthly.loanInstallment, 600);
  assert.equal(
    ledgerWithLoan.monthly.netCashflow,
    ledgerWithoutFleet.monthly.netCashflow - 600,
    'Monthly net cashflow must subtract monthly loan installment so Top HUD, EconomyDrawer, Council, and Diplomacy match'
  );
});
