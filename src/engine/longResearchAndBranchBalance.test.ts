import test from 'node:test';
import assert from 'node:assert/strict';
import type { Nation, Territory } from '../types/game';
import { getTechTreeForMode } from '../data/world2026Data';
import {
  AI_SINGLE_BRANCH_MAX_LEAD_TIERS,
  SINGLE_BRANCH_FREE_LEAD_TIERS,
  SINGLE_BRANCH_SURCHARGE_MAX,
  TECH_RESEARCH_LENGTHEN_MULT,
  calculateAheadOfTimePenalty,
  computeSingleBranchSurcharge,
  computeTechResearchCost,
  isTechTooFarAheadForAi,
} from './researchAndAdvantagesEngine';
import { pickNextAutoResearchTech, startResearchDomain } from './actions/techAndReformActions';
import { evaluateAiTechAndModernization } from './ai/aiDomesticAndEconomy';
import { computeGameTick } from './tickEngine';
import { DEFAULT_GAME_SETTINGS } from './gameSettings';
import { mkFaz3Nation, mkFaz3Territory } from '../testHelpers/mockWorldFactories';

const TREE = getTechTreeForMode('EMPIRES_1440');
const byId = (id: string) => TREE.find((t) => t.id === id)!;
const mil = (tier: number) => byId(`mil_${tier}`);
/** unlocked ids for a column of a branch up to `tier` (e.g. mil_1..mil_4) */
const col = (prefix: string, tier: number) =>
  Array.from({ length: tier }, (_, i) => `${prefix}_${i + 1}`);

test('Uzun Araştırma: every technology costs TECH_RESEARCH_LENGTHEN_MULT × its tree cost when on time and balanced', () => {
  const t1 = mil(1);
  const info = computeTechResearchCost({ tech: t1, tick: 0, gameMode: 'EMPIRES_1440', unlockedTechs: [], techTree: TREE });
  assert.equal(info.penaltyPct, 0, 'tier 1 is never ahead of time');
  assert.equal(info.singleBranchMultiplier, 1, 'no imbalance at tier 1');
  assert.equal(info.finalCost, Math.round(t1.cost * TECH_RESEARCH_LENGTHEN_MULT));
  assert.ok(TECH_RESEARCH_LENGTHEN_MULT >= 1.3, 'research is meaningfully longer');
  // The legacy AoT helper is untouched (keeps its contract for callers that pass only tier/cost)
  const legacy = calculateAheadOfTimePenalty({ tech: { tier: 1, cost: 220 }, tick: 0, gameMode: 'EMPIRES_1440' });
  assert.equal(legacy.effectiveCost, 220);
});

test('Tek-Dal Önlemi: a balanced research profile pays no surcharge', () => {
  const balanced = [...col('mil', 4), ...col('eco', 3), ...col('adm', 3), ...col('sci', 2)];
  const info = computeSingleBranchSurcharge({ tech: mil(5), unlockedTechs: balanced, techTree: TREE });
  assert.equal(info.multiplier, 1);
  assert.equal(info.lead, 2);
  assert.deepEqual(info.otherBranchMaxTiers, { ECONOMY: 3, ADMINISTRATION: 3, SCIENCE: 2 });
  assert.equal(
    computeTechResearchCost({ tech: mil(5), tick: 365 * 200, gameMode: 'EMPIRES_1440', unlockedTechs: balanced, techTree: TREE })
      .singleBranchMultiplier,
    1
  );
});

test('Tek-Dal Önlemi: a pure army rush pays a growing surcharge (mil_5 → mil_9 with all other branches empty)', () => {
  const empty: string[] = [];
  const r3 = computeSingleBranchSurcharge({ tech: mil(3), unlockedTechs: empty, techTree: TREE });
  const r5 = computeSingleBranchSurcharge({ tech: mil(5), unlockedTechs: empty, techTree: TREE });
  const r7 = computeSingleBranchSurcharge({ tech: mil(7), unlockedTechs: empty, techTree: TREE });
  const r9 = computeSingleBranchSurcharge({ tech: mil(9), unlockedTechs: empty, techTree: TREE });
  assert.equal(r3.lead, 3);
  assert.equal(r3.multiplier, 1 + (3 - SINGLE_BRANCH_FREE_LEAD_TIERS) * 0.4);
  assert.ok(r5.multiplier > r3.multiplier && r7.multiplier > r5.multiplier, 'surcharge grows with lead');
  assert.equal(r9.multiplier, SINGLE_BRANCH_SURCHARGE_MAX, 'surcharge is capped');
  assert.equal(r9.lead, 9);
  // Only *other* branches count: having mil_1..mil_4 unlocked does not make mil_5 "balanced"
  const rush = col('mil', 4);
  assert.equal(computeSingleBranchSurcharge({ tech: mil(5), unlockedTechs: rush, techTree: TREE }).lead, 5);
  // Any other branch at tier 3 removes the surcharge for mil_5
  const withEco = [...rush, ...col('eco', 3)];
  assert.equal(computeSingleBranchSurcharge({ tech: mil(5), unlockedTechs: withEco, techTree: TREE }).multiplier, 1);
  // Symmetric: a science-only rush is penalised the same way as an army rush
  const sciRush = computeSingleBranchSurcharge({ tech: byId('sci_6'), unlockedTechs: col('sci', 5), techTree: TREE });
  const milRush6 = computeSingleBranchSurcharge({ tech: mil(6), unlockedTechs: col('mil', 5), techTree: TREE });
  assert.equal(sciRush.lead, 6);
  assert.equal(sciRush.multiplier, milRush6.multiplier);
});

test('Tek-Dal Önlemi: final cost multiplies tree × lengthen × era × branch surcharge', () => {
  // mil_5 at tick 0 (far ahead of time) with a pure rush profile
  const far = computeTechResearchCost({ tech: mil(5), tick: 0, gameMode: 'EMPIRES_1440', unlockedTechs: col('mil', 4), techTree: TREE });
  const onTime = computeTechResearchCost({ tech: mil(5), tick: 365 * 200, gameMode: 'EMPIRES_1440', unlockedTechs: col('mil', 4), techTree: TREE });
  assert.ok(far.penaltyPct > 0);
  assert.equal(onTime.penaltyPct, 0);
  assert.ok(far.singleBranchMultiplier > 1 && onTime.singleBranchMultiplier > 1);
  const expected = Math.round(mil(5).cost * TECH_RESEARCH_LENGTHEN_MULT * 1 * onTime.singleBranchMultiplier);
  assert.equal(onTime.finalCost, expected);
  assert.ok(far.finalCost > onTime.finalCost, 'era penalty still stacks on top');
  assert.equal(far.baseCost, mil(5).cost);
  assert.equal(far.lengthenedBaseCost, Math.round(mil(5).cost * TECH_RESEARCH_LENGTHEN_MULT));
});

test('Tek-Dal Önlemi: AI refuses technologies that would push a branch beyond the allowed lead', () => {
  const rush = col('mil', AI_SINGLE_BRANCH_MAX_LEAD_TIERS + 1); // mil_1..mil_4 → mil_5 leads by 5
  assert.equal(isTechTooFarAheadForAi({ tech: mil(5), unlockedTechs: rush, techTree: TREE }), true);
  assert.equal(isTechTooFarAheadForAi({ tech: byId('eco_1'), unlockedTechs: rush, techTree: TREE }), false);
  const balanced = [...col('mil', 3), ...col('eco', 2)];
  assert.equal(isTechTooFarAheadForAi({ tech: mil(4), unlockedTechs: balanced, techTree: TREE }), false);
});

test('Tek-Dal Önlemi: auto-research keeps branches balanced instead of rushing the cheapest column', () => {
  const nation = mkFaz3Nation('PLR', { unlockedTechs: col('mil', AI_SINGLE_BRANCH_MAX_LEAD_TIERS + 1) });
  const pick = pickNextAutoResearchTech(nation, 'EMPIRES_1440');
  assert.ok(pick, 'something is still picked');
  assert.notEqual(pick!.branch, 'MILITARY', `auto-research must leave the over-led branch (picked ${pick!.id})`);
  // With everything else exhausted it still returns a tech (never deadlocks)
  const onlyMilLeft = mkFaz3Nation('PLR', {
    unlockedTechs: TREE.filter((t) => t.branch !== 'MILITARY').map((t) => t.id),
  });
  assert.ok(pickNextAutoResearchTech(onlyMilLeft, 'EMPIRES_1440'));
});

test('Uzun Araştırma: starting a research project charges the lengthened cost and names the tek-dal surcharge', () => {
  const p = mkFaz3Nation('PLR', { unlockedTechs: [...col('mil', 5), 'sci_5'] });
  const res = startResearchDomain({
    techId: 'mil_6',
    nations: { PLR: p },
    playerNationId: 'PLR',
    gameMode: 'EMPIRES_1440',
    tick: 365 * 200,
  });
  const active = res.nations?.PLR.activeResearch;
  assert.ok(active, 'project started');
  const info = computeTechResearchCost({ tech: mil(6), tick: 365 * 200, gameMode: 'EMPIRES_1440', unlockedTechs: p.unlockedTechs, techTree: TREE });
  assert.equal(active!.totalCost, info.finalCost);
  assert.ok(active!.totalCost > mil(6).cost, 'cost is longer than the raw tree cost');
  assert.match(res.toastMessage ?? '', /Çağ Ötesi|Tek-Dal Yükü/);
});

test('Tek-Dal Önlemi: the AI direct purchase pays the full effective cost and never buys an over-led branch tech', () => {
  const tree = TREE;
  const rush = col('mil', 4);
  const richRusher = mkFaz3Nation('AI', { unlockedTechs: rush, researchPoints: 1_000_000 });
  const res = evaluateAiTechAndModernization({
    actorId: 'AI',
    actorNation: richRusher,
    nations: { AI: richRusher },
    wars: [],
    gameMode: 'EMPIRES_1440',
    aiAggressiveness: 'NORMAL',
    actorPersonality: 'CONQUEROR',
    tick: 365 * 200,
  });
  const bought = res.actorNation.unlockedTechs.filter((id) => !rush.includes(id));
  assert.equal(bought.length, 1, 'exactly one tech bought');
  assert.ok(
    byId(bought[0]).tier <= rush.length,
    `CONQUEROR AI does not deepen the army rush (mil_5 is affordable but refused; bought ${bought[0]})`
  );
  assert.ok(
    !isTechTooFarAheadForAi({ tech: byId(bought[0]), unlockedTechs: rush, techTree: TREE }),
    'the bought tech respects the branch-lead rule'
  );
  const spent = 1_000_000 - res.actorNation.researchPoints;
  const expected = computeTechResearchCost({
    tech: byId(bought[0]),
    tick: 365 * 200,
    gameMode: 'EMPIRES_1440',
    unlockedTechs: rush,
    techTree: tree,
  }).finalCost;
  assert.ok(Math.abs(spent - expected) <= 1.5, `AI paid ${spent}, expected ${expected} (lengthened, era & branch aware)`);
  assert.ok(spent > byId(bought[0]).cost, 'AI no longer pays the raw tree cost');
});

test('Uzun Araştırma: a human nation needs at least 1.3× as many days to finish a technology as under the legacy base cost', () => {
  const mkWorld = () => {
    const base = mkFaz3Nation('PLR', {
      capitalTerritoryId: 'P0',
      unlockedTechs: ['mil_1', 'eco_1', 'adm_1', 'sci_1'],
      budget: { military: 10, economy: 20, research: 70, welfare: 0 },
      stability: 90,
    });
    // Start the project exactly as the UI does — the lengthened cost is charged up front.
    const started = startResearchDomain({
      techId: 'mil_2',
      nations: { PLR: base },
      playerNationId: 'PLR',
      gameMode: 'EMPIRES_1440',
      tick: 365 * 60, // year 1500: mil_2 is on time, no era penalty
    }).nations!.PLR;
    const P0 = mkFaz3Territory('P0', { ownerId: 'PLR', coreOwnerId: 'PLR', garrison: 1000, isCapital: true, neighbors: [] });
    P0.units = { infantry: 1000, armor: 0, airDrone: 0 };
    return { nation: started, territories: { P0 } as Record<string, Territory> };
  };
  const runDays = (days: number) => {
    const { nation, territories } = mkWorld();
    let n: Nation = nation;
    let t = territories;
    for (let d = 0; d < days; d++) {
      const out = computeGameTick({
        tick: 365 * 60 + d,
        hour: 8,
        hoursStep: 24,
        speed: 1,
        gameMode: 'EMPIRES_1440',
        playerNationId: 'PLR',
        nations: { PLR: n },
        territories: t,
        relations: {},
        wars: [],
        battles: [],
        movements: [],
        seaArmies: [],
        newsEvents: [],
        settings: { ...DEFAULT_GAME_SETTINGS, crisisFrequencyDays: 0 as const },
      });
      n = out.nations.PLR;
      t = out.territories;
    }
    return n;
  };
  const n10 = runDays(10);
  const active = n10.activeResearch;
  assert.ok(active && active.techId === 'mil_2', `project still running (${JSON.stringify(active)})`);
  const info = computeTechResearchCost({ tech: mil(2), tick: 365 * 60, gameMode: 'EMPIRES_1440', unlockedTechs: ['mil_1', 'eco_1', 'adm_1', 'sci_1'], techTree: TREE });
  assert.equal(active!.totalCost, info.finalCost, 'project carries the lengthened, branch-aware cost');
  assert.equal(info.singleBranchMultiplier, 1, 'balanced profile → no surcharge');
  assert.ok(active!.totalCost > mil(2).cost, `longer than the legacy base cost (${active!.totalCost} > ${mil(2).cost})`);
  // Daily RP investment is unchanged; only the cost grew → days to completion grows proportionally.
  const dailyRp = active!.progress / 10;
  assert.ok(dailyRp > 0, 'research progressed');
  const n11 = runDays(11);
  assert.ok(Math.abs(n11.activeResearch!.progress - active!.progress - dailyRp) < 1.5, 'daily RP investment is unchanged');
  const newDays = active!.totalCost / dailyRp;
  const legacyDays = mil(2).cost / dailyRp;
  assert.ok(newDays >= legacyDays * 1.3, `research takes ≥1.3× longer (${newDays.toFixed(0)} vs ${legacyDays.toFixed(0)} days)`);
});
