import type { GameModeId } from '../types/game';
import type { NationalFocusDef } from '../data/nationalFocusTypes';

export interface FormattedFocusEffectItem {
  label: string;
  value: string;
  tone: 'gold' | 'emerald' | 'sky' | 'amber' | 'danger';
}

/**
 * Formats a NationalFocusDef into crisp structured instant, passive, and cost/trade-off
 * result items tailored to the current era's vocabulary.
 */
export function formatFocusRewardDetails(
  def: NationalFocusDef,
  gameMode: GameModeId = 'STANDARD_2026'
): {
  instantItems: FormattedFocusEffectItem[];
  passiveItems: FormattedFocusEffectItem[];
  costItems: FormattedFocusEffectItem[];
} {
  const preInd =
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683';
  const earlyModern = preInd || gameMode === 'SICK_MAN_1876';
  const lightLabel = earlyModern ? 'Tüfek' : 'Hafif Teçhizat';
  const heavyLabel = earlyModern ? 'Topçu' : 'Ağır Teçhizat';
  const buildingLabels: Record<string, string> = {
    factory: preInd ? 'İmalathane' : 'Fabrika',
    artilleryFoundry: preInd ? 'Tophâne & Cebehane' : 'Silah Fabrikası',
    supplyDepot: 'İkmal Deposu',
    university: preInd ? 'Medrese / Akademi' : 'Üniversite',
    shipyard: 'Tersane',
    fortress: 'Kale & Tahkimat',
    barracks: 'Kışla',
    tradeHub: 'Ticaret Merkezi',
    mint: preInd ? 'Darphane' : 'Merkezî Darphane',
    courthouse: preInd ? 'Kadı Divanı' : 'Adliye',
  };

  const instantItems: FormattedFocusEffectItem[] = [];
  const passiveItems: FormattedFocusEffectItem[] = [];
  const costItems: FormattedFocusEffectItem[] = [];

  if (def.upfrontTreasuryCost && def.upfrontTreasuryCost > 0) {
    costItems.push({
      label: 'Başlatma Maliyeti',
      value: `-${def.upfrontTreasuryCost} Altın`,
      tone: 'danger',
    });
  }

  const r = def.instantReward;
  if (r.treasuryGold) {
    if (r.treasuryGold > 0) {
      instantItems.push({ label: 'Hazine', value: `+${r.treasuryGold} Altın`, tone: 'gold' });
    } else {
      costItems.push({ label: 'Hazine Bedeli', value: `${r.treasuryGold} Altın`, tone: 'danger' });
    }
  }
  if (r.equipmentLight) {
    instantItems.push({ label: lightLabel, value: `+${r.equipmentLight}`, tone: 'amber' });
  }
  if (r.equipmentHeavy) {
    instantItems.push({ label: heavyLabel, value: `+${r.equipmentHeavy}`, tone: 'amber' });
  }
  if (r.manpower) {
    if (r.manpower > 0) {
      instantItems.push({
        label: 'İnsan Gücü',
        value: `+${r.manpower.toLocaleString('tr-TR')}`,
        tone: 'emerald',
      });
    } else {
      costItems.push({
        label: 'İnsan Gücü',
        value: `${r.manpower.toLocaleString('tr-TR')}`,
        tone: 'danger',
      });
    }
  }
  if (r.grantBuilding) {
    const bName = buildingLabels[r.grantBuilding.building] ?? r.grantBuilding.building;
    instantItems.push({
      label: 'Başkent Yapısı',
      value: `+${r.grantBuilding.levels} ${bName}`,
      tone: 'gold',
    });
  }
  if (r.stability) {
    if (r.stability > 0) {
      instantItems.push({ label: 'İstikrar', value: `+${r.stability}`, tone: 'emerald' });
    } else {
      costItems.push({ label: 'İstikrar', value: `${r.stability}`, tone: 'danger' });
    }
  }
  if (r.legacyPoints) {
    instantItems.push({ label: 'Medeniyet Mirası', value: `+${r.legacyPoints}`, tone: 'sky' });
  }
  if (r.techAdvantagePoints) {
    instantItems.push({ label: 'Avantaj Puanı', value: `+${r.techAdvantagePoints}`, tone: 'sky' });
  }
  if (r.diplomaticPoints) {
    if (r.diplomaticPoints > 0) {
      instantItems.push({ label: 'Diplomasi', value: `+${r.diplomaticPoints}`, tone: 'sky' });
    } else {
      costItems.push({ label: 'Diplomasi', value: `${r.diplomaticPoints}`, tone: 'danger' });
    }
  }
  if (r.militaryAcademyTierDelta) {
    instantItems.push({
      label: 'Harp Akademisi',
      value: `+${r.militaryAcademyTierDelta} Kademe`,
      tone: 'amber',
    });
  }
  if (r.inflationDelta) {
    if (r.inflationDelta < 0) {
      instantItems.push({ label: 'Enflasyon', value: `${r.inflationDelta}`, tone: 'emerald' });
    } else {
      costItems.push({ label: 'Enflasyon', value: `+${r.inflationDelta}`, tone: 'danger' });
    }
  }
  if (r.aggressiveExpansionDelta) {
    if (r.aggressiveExpansionDelta < 0) {
      instantItems.push({ label: 'Saldırganlık', value: `${r.aggressiveExpansionDelta}`, tone: 'emerald' });
    } else {
      costItems.push({ label: 'Saldırganlık', value: `+${r.aggressiveExpansionDelta}`, tone: 'danger' });
    }
  }
  if (r.warExhaustionDelta) {
    if (r.warExhaustionDelta < 0) {
      instantItems.push({ label: 'Savaş Yorg.', value: `${r.warExhaustionDelta}`, tone: 'emerald' });
    } else {
      costItems.push({ label: 'Savaş Yorg.', value: `+${r.warExhaustionDelta}`, tone: 'danger' });
    }
  }

  const p = def.passiveBonus;
  const pushPct = (
    val: number | undefined,
    label: string,
    posTone: FormattedFocusEffectItem['tone']
  ) => {
    if (!val) return;
    if (val > 0) {
      passiveItems.push({ label, value: `+%${val}`, tone: posTone });
    } else {
      costItems.push({ label, value: `-%${Math.abs(val)}`, tone: 'danger' });
    }
  };

  pushPct(p.productionPct, 'Sivil Üretim', 'emerald');
  pushPct(p.militaryProdPct, 'Askerî Sanayi', 'amber');
  pushPct(p.constructionSpeedPct, 'İnşaat Hızı', 'gold');
  pushPct(p.taxPct, 'Vergi Geliri', 'gold');
  pushPct(p.tradePct, 'Ticaret Geliri', 'gold');
  pushPct(p.combatPowerPct, 'Savaş Gücü', 'amber');
  pushPct(p.supplyCapPct, 'İkmal Kapasitesi', 'emerald');
  pushPct(p.manpowerCapPct, 'İG Rezerv Tavanı', 'emerald');
  pushPct(p.researchPct, 'Araştırma Hızı', 'sky');
  if (p.armyUpkeepReductionPct) {
    if (p.armyUpkeepReductionPct > 0) {
      passiveItems.push({
        label: 'Ordu Bakımı',
        value: `-%${p.armyUpkeepReductionPct}`,
        tone: 'emerald',
      });
    } else {
      costItems.push({
        label: 'Ordu Bakımı',
        value: `+%${Math.abs(p.armyUpkeepReductionPct)}`,
        tone: 'danger',
      });
    }
  }

  return { instantItems, passiveItems, costItems };
}
