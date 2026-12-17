import test from "node:test";
import assert from "node:assert/strict";
import type { Nation, Territory, TerritoryBuildings } from "../../types/game";
import {
  BUILDING_INCOME_SCALE,
  DOMESTIC_TRADE_COEFF,
  INVESTED_GDP_EXPONENT,
  INVESTED_GDP_FACTOR,
} from "./economyBalanceConstants";
import {
  computeNationEconomySummary,
  computeNationTotalEconomyFast,
  DEFAULT_ECONOMY_SUMMARY_COEFFS,
} from "./economySourcesSummary";

const EMPTY_BUILDINGS: TerritoryBuildings = {
  factory: 0,
  barracks: 0,
  fortress: 0,
  university: 0,
  tradeHub: 0,
  supplyDepot: 0,
  shipyard: 0,
  mint: 0,
  granary: 0,
  school: 0,
  highSchool: 0,
  capitalPalace: 0,
  monument: 0,
  nationalMuseum: 0,
};

function mkNation(overrides: Partial<Nation> = {}): Nation {
  return {
    id: "792",
    name: "Test Cumhuriyeti",
    unlockedTechs: [],
    enactedReforms: [],
    budget: { military: 25, economy: 35, research: 20, welfare: 20 },
    civilizationLegacies: {},
    ...overrides,
  } as unknown as Nation;
}

function mkTerritory(
  id: string,
  overrides: Omit<Partial<Territory>, "buildings"> & {
    buildings?: Partial<TerritoryBuildings>;
  } = {}
): Territory {
  const { buildings, ...rest } = overrides;
  return {
    id,
    name: `İl ${id}`,
    ownerId: "792",
    coreOwnerId: "792",
    assimilation: 100,
    unrest: 0,
    resource: "DEMIR_CELIK",
    population: 400_000,
    baseGdp: 60,
    economyInvested: 0,
    ...rest,
    buildings: {
      ...EMPTY_BUILDINGS,
      ...buildings,
    },
  } as unknown as Territory;
}

test("DEFAULT_ECONOMY_SUMMARY_COEFFS stays bound to canonical economyBalanceConstants", () => {
  assert.equal(DEFAULT_ECONOMY_SUMMARY_COEFFS.investedGdpExponent, INVESTED_GDP_EXPONENT);
  assert.equal(DEFAULT_ECONOMY_SUMMARY_COEFFS.investedGdpFactor, INVESTED_GDP_FACTOR);
  assert.equal(DEFAULT_ECONOMY_SUMMARY_COEFFS.domesticTradeCoeff, DOMESTIC_TRADE_COEFF);
  assert.equal(DEFAULT_ECONOMY_SUMMARY_COEFFS.buildingIncomeScale, BUILDING_INCOME_SCALE);
});

test("economyInvested reports damped 0.51 * inv^0.78 contribution in its own line even without factories", () => {
  const nation = mkNation();
  const territories: Record<string, Territory> = {
    P1: mkTerritory("P1", {
      baseGdp: 220,
      economyInvested: 160,
      buildings: { factory: 0, tradeHub: 0, shipyard: 0, mint: 0, granary: 0 },
    }),
  };

  const summary = computeNationEconomySummary(nation, territories);
  const invLine = summary.investments.find((l) => l.id === "economy_investment");
  assert.ok(invLine, "economy_investment line must appear when economyInvested > 0 even at 0 factories");
  assert.equal(invLine.totalLevels, 1);
  assert.ok(
    invLine.boostSummary.includes(INVESTED_GDP_FACTOR.toFixed(2)),
    `boostSummary should disclose live factor (${INVESTED_GDP_FACTOR.toFixed(2)}), got: ${invLine.boostSummary}`
  );
  // Pre-fix bug added raw linear 160; damped 0.51 * 160^0.78 ≈ 26.73 (× resGdpMult ~ 1.18 ≈ 32)
  assert.ok(
    invLine.estimatedEconomyValue < 80,
    `invested GDP contribution must be damped (not raw linear 160), got ${invLine.estimatedEconomyValue}`
  );

  // Coefficient sensitivity: reverting 0.51 → 0.56 must strictly increase estimatedEconomyValue
  const preNerfSummary = computeNationEconomySummary(nation, territories, {
    investedGdpFactor: 0.56,
  });
  const preNerfLine = preNerfSummary.investments.find((l) => l.id === "economy_investment");
  assert.ok(preNerfLine);
  assert.ok(
    invLine.estimatedEconomyValue < preNerfLine.estimatedEconomyValue,
    `0.51 factor (${invLine.estimatedEconomyValue}) must yield less than 0.56 (${preNerfLine.estimatedEconomyValue})`
  );
});

test("building income nerf (0.9) and domestic trade coeff (0.08) directly scale investment breakdown lines", () => {
  const nation = mkNation();
  const territories: Record<string, Territory> = {
    P1: mkTerritory("P1", {
      baseGdp: 120,
      buildings: {
        factory: 3,
        tradeHub: 3,
        shipyard: 2,
        mint: 2,
        granary: 2,
        highSchool: 2,
        university: 2,
        capitalPalace: 1,
      },
    }),
  };

  const current = computeNationEconomySummary(nation, territories);
  const unnerfedBuildings = computeNationEconomySummary(nation, territories, {
    buildingIncomeScale: 1.0,
  });
  const higherTrade = computeNationEconomySummary(nation, territories, {
    domesticTradeCoeff: 0.14,
  });
  const preNerfTaxWeights = computeNationEconomySummary(nation, territories, {
    mintTaxFrac: 0.15,
    palaceTaxFrac: 0.13,
  });

  const getVal = (s: ReturnType<typeof computeNationEconomySummary>, id: string) =>
    s.investments.find((l) => l.id === id)?.estimatedEconomyValue ?? 0;

  assert.ok(
    getVal(current, "factory") < getVal(unnerfedBuildings, "factory"),
    "factory contribution must reflect 0.9 building income nerf"
  );
  assert.ok(
    getVal(current, "edu_palace") < getVal(unnerfedBuildings, "edu_palace"),
    "edu_palace contribution must reflect 0.9 building income nerf"
  );
  assert.ok(
    getVal(current, "trade") < getVal(higherTrade, "trade"),
    "trade contribution must scale directly with DOMESTIC_TRADE_COEFF (0.08 vs 0.14)"
  );
  assert.ok(
    getVal(current, "mint_granary") < getVal(preNerfTaxWeights, "mint_granary"),
    "mint_granary contribution must reflect nerfed MINT_TAX_FRAC (0.13 vs 0.15)"
  );
  assert.ok(
    getVal(current, "edu_palace") < getVal(preNerfTaxWeights, "edu_palace"),
    "edu_palace contribution must reflect nerfed PALACE_TAX_FRAC (0.11 vs 0.13)"
  );

  // Verify boostSummary reflects nerfed per-level rate (+%9/sv, not stale +%25)
  const factoryLine = current.investments.find((l) => l.id === "factory");
  assert.ok(factoryLine);
  assert.ok(
    !factoryLine.boostSummary.includes("+%75") && !factoryLine.boostSummary.includes("+%25"),
    `factory boostSummary must not use stale 25%/level copy, got: ${factoryLine.boostSummary}`
  );
  assert.ok(
    factoryLine.boostSummary.includes(`+%${Math.round(10 * BUILDING_INCOME_SCALE)}`),
    `factory boostSummary must display nerfed per-level % (${Math.round(10 * BUILDING_INCOME_SCALE)}%), got: ${factoryLine.boostSummary}`
  );
});

test("advanced modern buildings (industrialComplex, centralBankBranch, roadNetwork, researchCenter) are included and scaled by assimilation/unrest", () => {
  const nation = mkNation();
  const peacefulTerritories: Record<string, Territory> = {
    P1: mkTerritory("P1", {
      baseGdp: 100,
      assimilation: 100,
      unrest: 0,
      buildings: {
        industrialComplex: 2,
        roadNetwork: 2,
        centralBankBranch: 2,
        researchCenter: 2,
      },
    }),
  };
  const unrestTerritories: Record<string, Territory> = {
    P1: mkTerritory("P1", {
      baseGdp: 100,
      coreOwnerId: "999",
      assimilation: 30,
      unrest: 55,
      buildings: {
        industrialComplex: 2,
        roadNetwork: 2,
        centralBankBranch: 2,
        researchCenter: 2,
      },
    }),
  };

  const peaceful = computeNationEconomySummary(nation, peacefulTerritories);
  const unsettled = computeNationEconomySummary(nation, unrestTerritories);

  for (const id of ["factory", "trade", "mint_granary", "edu_palace"] as const) {
    const pLine = peaceful.investments.find((l) => l.id === id);
    const uLine = unsettled.investments.find((l) => l.id === id);
    assert.ok(pLine && pLine.totalLevels === 2, `Expected ${id} totalLevels=2`);
    assert.ok(uLine && pLine.estimatedEconomyValue > uLine.estimatedEconomyValue,
      `Assimilation/unrest must reduce ${id} contribution (${pLine.estimatedEconomyValue} vs ${uLine?.estimatedEconomyValue})`
    );
  }
});

test("computeNationTotalEconomyFast matches computeNationEconomySummary bit-for-bit with stacked legacies", () => {
  const nation = mkNation({
    civilizationLegacies: {
      EFFICIENT_TAXATION: 5,
      MERCHANT_COUNCIL: 5,
      ECONOMIC_BOOM: 5,
    },
  });
  const owned = Array.from({ length: 30 }, (_, idx) =>
    mkTerritory(`P${idx}`, {
      baseGdp: 45 + (idx % 5) * 15,
      economyInvested: idx % 3 === 0 ? 40 : 0,
      isDenseSubDistrict: idx % 7 === 0,
      buildings: {
        factory: idx % 4,
        tradeHub: idx % 3,
        mint: idx % 2,
      },
    })
  );
  const record = Object.fromEntries(owned.map((t) => [t.id, t]));

  const full = computeNationEconomySummary(nation, record).totalEconomy;
  const fast = computeNationTotalEconomyFast(nation, owned);
  assert.equal(fast, full);
});
