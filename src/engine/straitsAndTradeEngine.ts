import {
  ActiveWar,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
} from '../types/game';
import {
  getOrCreateRelation,
  isAtWar,
  isNationEmbargoed,
} from './core/diplomacyHelpers';
import { type CrossedNavalStraitGate, formatStraitBlockMessage, resolveNationStraitAccess } from './straitTransitToll';

export interface StrategicStraitDef {
  id: string;
  name: string;
  eraNote1440: string;
  eraNote1934: string;
  eraNote2026: string;
  shoreIds: string[];
  crossingEdges: [string, string][];
  baseDailyToll: number;
  anchorCoord: [number, number]; // [lon, lat]
}

export interface TradeCorridorDef {
  id: string;
  name1440: string;
  name1934: string;
  name2026: string;
  hubIds: string[];
  linkedStraitIds: string[];
  baseDailyValue: number;
  color: string;
}

export function getStraitEraNote(
  strait: StrategicStraitDef,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): string {
  if (gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683') {
    return strait.eraNote1440;
  }
  if (gameMode === 'SICK_MAN_1876' || gameMode === 'WW2_1934') {
    return strait.eraNote1934;
  }
  return strait.eraNote2026;
}

export function getTradeCorridorName(
  corridor: TradeCorridorDef,
  gameMode: GameModeId | string = 'EMPIRES_1440'
): string {
  if (gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683') {
    return corridor.name1440;
  }
  if (gameMode === 'SICK_MAN_1876' || gameMode === 'WW2_1934') {
    return corridor.name1934;
  }
  return corridor.name2026;
}

export const STRATEGIC_STRAITS: StrategicStraitDef[] = [
  {
    id: 'strait_bosporus',
    name: 'İstanbul Boğazı',
    eraNote1440: 'Karadeniz – Marmara İpek & Kürk Kilidi',
    eraNote1934: 'Türk Boğazları Kuzey Tahıl & İkmal Kilidi',
    eraNote2026: 'Karadeniz – Marmara Enerji & Tahıl Kilidi',
    shoreIds: ['792_IST', '792_KOC'],
    crossingEdges: [
      ['792_IST', '792_KOC'],
      ['792_IST', '100_VAR'],
      ['792_IST', '804_ODS'],
    ],
    baseDailyToll: 76,
    anchorCoord: [29.07, 41.12],
  },
  {
    id: 'strait_dardanelles',
    name: 'Çanakkale Boğazı',
    eraNote1440: 'Ege – Marmara Osmanlı Donanma Kapısı',
    eraNote1934: 'Gelibolu – Ege Savunma & Geçiş Kilidi',
    eraNote2026: 'Ege – Marmara Stratejik Deniz Geçidi',
    shoreIds: ['792_GLB', '792_BUR'],
    crossingEdges: [
      ['792_GLB', '792_BUR'],
      ['792_GLB', '300_LMN'],
      ['792_BUR', '300_SKG'],
    ],
    baseDailyToll: 72,
    anchorCoord: [26.42, 40.20],
  },
  {
    id: 'strait_gibraltar',
    name: 'Cebelitarık Boğazı',
    eraNote1440: 'Endülüs – Mağrip & Atlantik Kapısı',
    eraNote1934: 'Akdeniz – Atlantik Kraliyet Donanma Kilidi',
    eraNote2026: 'Akdeniz – Atlantik Küresel Deniz Kilidi',
    shoreIds: ['724_SEV', '504'],
    crossingEdges: [['724_SEV', '504']],
    baseDailyToll: 64,
    anchorCoord: [-5.55, 35.92],
  },
  {
    id: 'strait_suez_redsea',
    name: 'Süveyş Kanalı',
    eraNote1440: 'Memlük Baharat & Kızıldeniz Geçidi',
    eraNote1934: 'Süveyş Kanalı & İmparatorluk İkmal Hattı',
    eraNote2026: 'Süveyş Kanalı & Akdeniz–Kızıldeniz Hattı',
    shoreIds: ['818_SUZ', '682_JED'],
    crossingEdges: [['818_SUZ', '682_JED']],
    baseDailyToll: 78,
    anchorCoord: [32.55, 30.35],
  },
  {
    id: 'strait_bab_el_mandeb',
    name: "Bâbü'l-Mendeb Boğazı",
    eraNote1440: 'Kızıldeniz – Hint Okyanusu Baharat Kilidi',
    eraNote1934: 'Aden – Kızıldeniz Donanma Geçidi',
    eraNote2026: 'Kızıldeniz – Aden Küresel Tanker Kilidi',
    shoreIds: ['262', '887_ADE'],
    crossingEdges: [['262', '887_ADE']],
    baseDailyToll: 68,
    anchorCoord: [43.35, 12.65],
  },
  {
    id: 'strait_hormuz',
    name: 'Hürmüz Boğazı',
    eraNote1440: 'Basra – Hint İpek ve İnci Geçidi',
    eraNote1934: 'Basra Körfezi Petrol & Buharlı Hat Geçidi',
    eraNote2026: 'Küresel Petrol ve LNG Enerji Boğazı',
    shoreIds: ['364_BND', '512_KHS', '682_DMM'],
    crossingEdges: [
      ['364_BND', '682_DMM'],
      ['364_BND', '512_KHS'],
    ],
    baseDailyToll: 72,
    anchorCoord: [56.45, 26.4],
  },
  {
    id: 'strait_kerch',
    name: 'Kerç Boğazı',
    eraNote1440: 'Kırım – Azak Ceneviz & Tatar Geçidi',
    eraNote1934: 'Karadeniz – Azak Deniz İkmal Boğazı',
    eraNote2026: 'Kırım – Azak Stratejik Deniz Geçidi',
    shoreIds: ['804_KRC', '643_KRR'],
    crossingEdges: [['804_KRC', '643_KRR']],
    baseDailyToll: 42,
    anchorCoord: [36.6, 45.28],
  },
  {
    id: 'strait_sicily_otranto',
    name: 'Sicilya & Otranto Boğazı',
    eraNote1440: 'Venedik – Tunus Orta Akdeniz Kilidi',
    eraNote1934: 'Orta Akdeniz Donanma & Konvoy Geçidi',
    eraNote2026: 'Orta Akdeniz Deniz Ticaret Kavşağı',
    shoreIds: ['380_NAP', '788', '300'],
    crossingEdges: [
      ['380_NAP', '788'],
      ['380_NAP', '300'],
    ],
    baseDailyToll: 56,
    anchorCoord: [12.45, 37.35],
  },
  {
    id: 'strait_messina',
    name: 'Messina Boğazı',
    eraNote1440: 'Sicilya – İtalya Kısa Deniz Geçidi',
    eraNote1934: 'Tiren – İyon Askerî Deniz Geçidi',
    eraNote2026: 'Güney İtalya İç Deniz Boğazı',
    shoreIds: ['380_CTA', '380_REG'],
    crossingEdges: [['380_CTA', '380_REG']],
    baseDailyToll: 44,
    anchorCoord: [15.63, 38.22],
  },
  {
    id: 'strait_danish_sund',
    name: 'Danimarka Sund & Baltık Boğazı',
    eraNote1440: 'Kalmar Sund Gümrüğü & Hansa Kilidi',
    eraNote1934: 'Baltık – Kuzey Denizi Demir Cevheri Geçidi',
    eraNote2026: 'Baltık – Kuzey Denizi Deniz Geçidi',
    shoreIds: ['208', '752_GOT', '276_HAM'],
    crossingEdges: [
      ['208', '752_GOT'],
      ['208', '276_HAM'],
    ],
    baseDailyToll: 54,
    anchorCoord: [12.68, 55.82],
  },
  {
    id: 'strait_english_channel',
    name: 'Manş Denizi (Dover Geçidi)',
    eraNote1440: 'İngiltere – Fransa Yün & Donanma Boğazı',
    eraNote1934: 'Manş Denizi & Kuzey Atlantik Konvoy Kilidi',
    eraNote2026: 'Kuzey Avrupa Finans & Lojistik Koridoru',
    shoreIds: ['826', '250'],
    crossingEdges: [['826', '250']],
    baseDailyToll: 60,
    anchorCoord: [1.45, 50.82],
  },
  {
    id: 'strait_korea_tsushima',
    name: 'Kore & Tsuşima Boğazı',
    eraNote1440: 'Joseon – Ashikaga Doğu Denizi Geçidi',
    eraNote1934: 'Doğu Asya Kömür & Donanma Deniz Geçidi',
    eraNote2026: 'Kuzeydoğu Asya Yarı İletken Deniz Hattı',
    shoreIds: ['410_PUS', '392_OSA'],
    crossingEdges: [
      ['410_PUS', '392_OSA'],
      ['410', '392_OSA'],
    ],
    baseDailyToll: 58,
    anchorCoord: [129.68, 34.45],
  },
  {
    id: 'strait_taiwan',
    name: 'Tayvan (Formoza) Boğazı',
    eraNote1440: 'Ming Kıyısı – Formoza Deniz Geçidi',
    eraNote1934: 'Doğu Çin Denizi – Pasifik Donanma Geçidi',
    eraNote2026: 'Küresel Yarı İletken & Deniz Ticaret Boğazı',
    shoreIds: ['158', '156_XMN'],
    crossingEdges: [['158', '156_XMN']],
    baseDailyToll: 62,
    anchorCoord: [119.65, 24.15],
  },
  {
    id: 'strait_malacca',
    name: 'Malakka Boğazı',
    eraNote1440: 'Güney Deniz Baharat Kapısı',
    eraNote1934: 'Hint – Pasifik Kauçuk & Kalay Deniz Geçidi',
    eraNote2026: 'Hint – Pasifik Süper Tanker Boğazı',
    shoreIds: ['360_MES', '458', '702'],
    crossingEdges: [
      ['360_MES', '458'],
      ['360_MES', '356_CCU'],
    ],
    baseDailyToll: 80,
    anchorCoord: [100.65, 3.15],
  },
  {
    id: 'strait_sunda',
    name: 'Sunda Boğazı',
    eraNote1440: 'Cava – Sumatra Baharat Geçidi',
    eraNote1934: 'Hint Okyanusu – Cava Denizi Geçidi',
    eraNote2026: 'Güneydoğu Asya Alternatif Tanker Boğazı',
    shoreIds: ['360', '360_BDL'],
    crossingEdges: [['360', '360_BDL']],
    baseDailyToll: 54,
    anchorCoord: [105.78, -5.95],
  },
  {
    id: 'strait_panama',
    name: 'Panama Kanalı',
    eraNote1440: 'İstmus Kara & Kıyı Aktarma Geçidi',
    eraNote1934: 'Atlantik – Pasifik Stratejik Kanal Kilidi',
    eraNote2026: 'Küresel Kıtalararası Konteyner Kanalı',
    shoreIds: ['591', '591_ONX'],
    crossingEdges: [['591', '591_ONX']],
    baseDailyToll: 86,
    anchorCoord: [-79.75, 9.1],
  },
  {
    id: 'strait_magellan',
    name: 'Macellan Boğazı',
    eraNote1440: 'Patagonya Güney Okyanus Geçidi',
    eraNote1934: 'Güney Amerika Atlantik – Pasifik Boğazı',
    eraNote2026: 'Güney Koni Deniz Ticaret Geçidi',
    shoreIds: ['152_PNT', '032_RGL'],
    crossingEdges: [['152_PNT', '032_RGL']],
    baseDailyToll: 46,
    anchorCoord: [-70.25, -52.85],
  },
  {
    id: 'strait_bering',
    name: 'Bering Boğazı',
    eraNote1440: 'Kuzey Pasifik – Arktik Buz Geçidi',
    eraNote1934: 'Sibirya – Alaska Kuzey Deniz Geçidi',
    eraNote2026: 'Arktik Kuzey Deniz Rotası Kapısı',
    shoreIds: ['643_AND', '840_OME'],
    crossingEdges: [['643_AND', '840_OME']],
    baseDailyToll: 36,
    anchorCoord: [-168.9, 65.7],
  },
];

export const TRADE_CORRIDORS: TradeCorridorDef[] = [
  {
    id: 'corridor_silk_road',
    name1440: 'Büyük İpek Yolu (Semerkant – Kostantiniyye – Venedik)',
    name1934: 'Avrasya Demiryolu & Kara Ticaret Hattı (Şanghay – Ankara – Milano)',
    name2026: 'Avrasya Orta Koridoru (Pekin – İstanbul – Avrupa)',
    hubIds: [
      '156',
      '156_URC',
      '860',
      '364',
      '364_TBZ',
      '792_ERZ',
      '792',
      '792_IST',
      '380_MIL',
    ],
    linkedStraitIds: ['strait_bosporus'],
    baseDailyValue: 165,
    color: '#F59E0B',
  },
  {
    id: 'corridor_spice_redsea',
    name1440: 'Baharat & Kızıldeniz Yolu (Hindistan – Cidde – Kahire – İtalya)',
    name1934: 'Hint – Süveyş – Akdeniz Buharlı Ticaret & Petrol Hattı',
    name2026: 'Hint – Süveyş – Akdeniz Enerji ve Konteyner Hattı',
    hubIds: [
      '356_CCU',
      '356_BOM',
      '682_DMM',
      '364_ISF',
      '682_JED',
      '818_SUZ',
      '818',
      '380_NAP',
      '250_MRS',
    ],
    linkedStraitIds: [
      'strait_hormuz',
      'strait_suez_redsea',
      'strait_sicily_otranto',
    ],
    baseDailyValue: 175,
    color: '#5EA3B8',
  },
  {
    id: 'corridor_blacksea_steppe',
    name1440: 'Karadeniz & Deşt-i Kıpçak Kürk-Tahıl Hattı',
    name1934: 'Karadeniz – Boğazlar Tahıl, Maden & Kömür Hattı',
    name2026: 'Karadeniz Tahıl ve Kuzey Enerji Koridoru',
    hubIds: ['643', '643_KRR', '804_ODS', '100_VAR', '792_IST', '300'],
    linkedStraitIds: ['strait_bosporus'],
    baseDailyValue: 120,
    color: '#34D399',
  },
  {
    id: 'corridor_western_med',
    name1440: 'Batı Akdeniz & Sahra Altın Kervanı',
    name1934: 'Batı Akdeniz – Cebelitarık Deniz Ticaret Hattı',
    name2026: 'Batı Akdeniz – Atlantik Ticaret Hattı',
    hubIds: ['504_RAK', '504', '012', '788', '724_SEV', '724_BCN', '250_MRS'],
    linkedStraitIds: ['strait_gibraltar', 'strait_sicily_otranto'],
    baseDailyValue: 115,
    color: '#FBBF24',
  },
  {
    id: 'corridor_hanseatic_north',
    name1440: 'Hansa Birliği & Baltık Deniz Ticareti',
    name1934: 'Kuzey Denizi & Baltık Çelik, Kömür ve Sanayi Hattı',
    name2026: 'Kuzey Denizi & Baltık Sanayi-Finans Hattı',
    hubIds: ['643_LED', '616_GDN', '752', '208', '276_HAM', '528', '826'],
    linkedStraitIds: ['strait_danish_sund', 'strait_english_channel'],
    baseDailyValue: 135,
    color: '#A78BFA',
  },
  {
    id: 'corridor_east_asia_sea',
    name1440: 'Doğu Çin Denizi & Gümüş-İpek Donanma Hattı',
    name1934: 'Doğu Asya Deniz Ticareti & Kömür-Kauçuk Konvoy Hattı',
    name2026: 'Pasifik Yarı İletken & Teknoloji Deniz Hattı',
    hubIds: ['392', '392_OSA', '410_PUS', '156_SHA', '156_CAN', '360_MES'],
    linkedStraitIds: ['strait_korea_tsushima', 'strait_malacca'],
    baseDailyValue: 145,
    color: '#FB7185',
  },
];

export interface StraitLiveStatus {
  def: StrategicStraitDef;
  activeShoreIds: string[];
  shoreOwners: { territoryId: string; territoryName: string; ownerId: string }[];
  dominantOwnerId: string | null;
  hasFullMonopoly: boolean;
  isContestedByWar: boolean;
  totalDailyToll: number;
  ownerTollShares: Record<string, number>;
}

export function evaluateActiveStraits(
  territories: Record<string, Territory>,
  wars: ActiveWar[]
): StraitLiveStatus[] {
  const results: StraitLiveStatus[] = [];

  for (const def of STRATEGIC_STRAITS) {
    const activeShoreIds = def.shoreIds.filter((id) => Boolean(territories[id]));
    if (activeShoreIds.length === 0) continue;

    const shoreOwners = activeShoreIds.map((id) => ({
      territoryId: id,
      territoryName: territories[id].name.replace(/^★\s*/, ''),
      ownerId: territories[id].ownerId,
    }));

    const countsByOwner: Record<string, number> = {};
    let totalPortBonus = 0;
    for (const s of shoreOwners) {
      const terr = territories[s.territoryId];
      if (!terr.isOccupied) {
        countsByOwner[s.ownerId] = (countsByOwner[s.ownerId] || 0) + 1;
      }
      totalPortBonus +=
        (terr.buildings?.tradeHub || 0) * 0.14 +
        (terr.buildings?.shipyard || 0) * 0.1;
      if (terr.isOccupied) totalPortBonus -= 0.15;
    }

    const uniqueOwners = Object.keys(countsByOwner);
    const hasFullMonopoly = uniqueOwners.length === 1;
    let dominantOwnerId: string | null = null;
    let maxCount = 0;
    for (const [oId, cnt] of Object.entries(countsByOwner)) {
      if (cnt > maxCount) {
        maxCount = cnt;
        dominantOwnerId = oId;
      }
    }

    let isContestedByWar = false;
    for (let i = 0; i < uniqueOwners.length; i++) {
      for (let j = i + 1; j < uniqueOwners.length; j++) {
        if (isAtWar(wars, uniqueOwners[i], uniqueOwners[j])) {
          isContestedByWar = true;
        }
      }
    }

    const monopolyMult = hasFullMonopoly ? 1.25 : 1.0;
    const warDisruptionMult = isContestedByWar ? 0.72 : 1.0;
    const totalDailyToll = Math.max(
      18,
      Math.round(
        def.baseDailyToll *
          (1 + Math.max(0, totalPortBonus)) *
          monopolyMult *
          warDisruptionMult
      )
    );

    const ownerTollShares: Record<string, number> = {};
    for (const [oId, cnt] of Object.entries(countsByOwner)) {
      const shareRatio = cnt / activeShoreIds.length;
      ownerTollShares[oId] = Math.round(totalDailyToll * shareRatio);
    }

    results.push({
      def,
      activeShoreIds,
      shoreOwners,
      dominantOwnerId,
      hasFullMonopoly,
      isContestedByWar,
      totalDailyToll,
      ownerTollShares,
    });
  }

  return results;
}

export interface NationTradeAndStraitsSummary {
  straitTollIncome: number;
  caravanTradeIncome: number;
  seizedBlockadeIncome: number;
  blockadePenaltyLoss: number;
  controlledStraits: {
    straitId: string;
    name: string;
    dailyToll: number;
    hasFullMonopoly: boolean;
    isContested: boolean;
    policy: 'OPEN' | 'HIGH_TOLL' | 'CLOSED';
    canControlPolicy: boolean;
  }[];
  activeCorridors: {
    corridorId: string;
    name: string;
    ownedHubCount: number;
    totalHubCount: number;
    dailyIncome: number;
    isBlockadedByEnemy: boolean;
  }[];
}

export function calculateBlockadedCorridorIncome(
  rawShareGold: number,
  lossRatio: number
): { dailyIncome: number; blockadePenaltyLoss: number } {
  const gross = Math.max(0, Math.round(rawShareGold));
  const ratio = Math.max(0, Math.min(1, lossRatio));
  const loss = Math.min(gross, Math.max(0, Math.round(gross * ratio)));
  return { dailyIncome: gross - loss, blockadePenaltyLoss: loss };
}

export function calculateNationTradeAndStraits(params: {
  nationId: string;
  gameMode?: GameModeId;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): NationTradeAndStraitsSummary {
  const {
    nationId,
    gameMode = 'EMPIRES_1440',
    territories,
    relations,
    wars,
  } = params;

  const straits = evaluateActiveStraits(territories, wars);
  const straitMap = new Map(straits.map((s) => [s.def.id, s]));

  let straitTollIncome = 0;
  let seizedBlockadeIncome = 0;
  const controlledStraits: NationTradeAndStraitsSummary['controlledStraits'] =
    [];

  for (const st of straits) {
    const rawShare = st.ownerTollShares[nationId] || 0;
    if (rawShare > 0) {
      const ctrlPolicy = (st.dominantOwnerId ? params.nations[st.dominantOwnerId]?.straitPolicies?.[st.def.id] : undefined) || 'OPEN';
      const policyMult = ctrlPolicy === 'HIGH_TOLL' ? 1.45 : ctrlPolicy === 'CLOSED' ? 0.6 : 1.0;
      const myShare = Math.round(rawShare * policyMult);
      straitTollIncome += myShare;
      controlledStraits.push({
        straitId: st.def.id,
        name: st.def.name,
        dailyToll: myShare,
        hasFullMonopoly: st.hasFullMonopoly && st.dominantOwnerId === nationId,
        isContested: st.isContestedByWar,
        policy: ctrlPolicy,
        canControlPolicy: st.dominantOwnerId === nationId,
      });

      const enemyCount = wars.filter((w) => w.attackers.includes(nationId) || w.defenders.includes(nationId)).length;
      if (enemyCount > 0) {
        seizedBlockadeIncome += Math.round(myShare * 0.28 * Math.min(2, enemyCount));
      }
    }
  }

  let caravanTradeIncome = 0;
  let blockadePenaltyLoss = 0;
  const activeCorridors: NationTradeAndStraitsSummary['activeCorridors'] = [];

  for (const corr of TRADE_CORRIDORS) {
    const existingHubs = corr.hubIds.filter((hId) => Boolean(territories[hId]));
    if (existingHubs.length < 2) continue;

    let totalRouteWeight = 0;
    let myRouteWeight = 0;
    let myOwnedHubs = 0;
    let guardProtectionBonus = 0;

    for (const hId of existingHubs) {
      const t = territories[hId];
      const hubWeight =
        12 +
        (t.baseGdp || 25) * 0.35 +
        (t.buildings?.tradeHub || 0) * 16 +
        (t.buildings?.roadNetwork || 0) * 14 +
        (t.buildings?.shipyard || 0) * 12 +
        (t.resource === 'TICARET_BOGAZI' || t.resource === 'FINANS_MERKEZI'
          ? 14
          : 0);
      totalRouteWeight += hubWeight;
      if (t.ownerId === nationId && !t.isOccupied) {
        myOwnedHubs += 1;
        myRouteWeight += hubWeight;
        guardProtectionBonus +=
          (t.buildings?.fortress || 0) * 0.08 +
          (t.buildings?.supplyDepot || 0) * 0.08;
      }
    }

    if (myOwnedHubs === 0 || totalRouteWeight <= 0) continue;

    let isBlockadedByEnemy = false;
    let policyPenaltyRatio = 0;
    for (const stId of corr.linkedStraitIds) {
      const st = straitMap.get(stId);
      if (!st) continue;
      let dominantExplicitAllow = false;
      if (st.dominantOwnerId && st.dominantOwnerId !== nationId) {
        const access = resolveNationStraitAccess({ straitId: st.def.id, moverNationId: nationId, controllerId: st.dominantOwnerId, nations: params.nations, relations, wars });
        dominantExplicitAllow = access.explicitRule === 'ALLOW';
        if (!access.allowed) { isBlockadedByEnemy = true; policyPenaltyRatio = Math.max(policyPenaltyRatio, 0.55); }
        else if (access.policy === 'HIGH_TOLL' && !access.isAllied && !access.isVassalPair && !dominantExplicitAllow) { policyPenaltyRatio = Math.max(policyPenaltyRatio, 0.15); }
      }
      if (!dominantExplicitAllow) {
        for (const shore of st.shoreOwners) {
          if (shore.ownerId === nationId) continue;
          const rel = getOrCreateRelation(relations, nationId, shore.ownerId);
          if (Boolean(isAtWar(wars, nationId, shore.ownerId)) || isNationEmbargoed(rel, nationId)) { isBlockadedByEnemy = true; break; }
        }
      }
      if (isBlockadedByEnemy && policyPenaltyRatio >= 0.55) break;
    }

    const rawShareGold = Math.round(corr.baseDailyValue * (myRouteWeight / totalRouteWeight));
    let finalGold = rawShareGold;

    if (isBlockadedByEnemy || policyPenaltyRatio > 0) {
      const mitigation = Math.min(0.55, guardProtectionBonus);
      const baseRatio = isBlockadedByEnemy ? Math.max(0.42, policyPenaltyRatio) : policyPenaltyRatio;
      const blockadedIncome = calculateBlockadedCorridorIncome(rawShareGold, baseRatio * (1 - mitigation));
      blockadePenaltyLoss += blockadedIncome.blockadePenaltyLoss;
      finalGold = blockadedIncome.dailyIncome;
    }

    caravanTradeIncome += finalGold;
    activeCorridors.push({
      corridorId: corr.id,
      name: getTradeCorridorName(corr, gameMode),
      ownedHubCount: myOwnedHubs,
      totalHubCount: existingHubs.length,
      dailyIncome: finalGold,
      isBlockadedByEnemy,
    });
  }

  return {
    straitTollIncome,
    caravanTradeIncome,
    seizedBlockadeIncome,
    blockadePenaltyLoss,
    controlledStraits,
    activeCorridors,
  };
}

export function getProvinceStraitBadge(
  territoryId: string,
  territories: Record<string, Territory>,
  wars: ActiveWar[]
): {
  straitName: string;
  dailyTollShare: number;
  hasFullMonopoly: boolean;
  isContested: boolean;
} | null {
  const straits = evaluateActiveStraits(territories, wars);
  for (const st of straits) {
    if (st.activeShoreIds.includes(territoryId)) {
      const ownerId = territories[territoryId]?.ownerId;
      const share = ownerId ? st.ownerTollShares[ownerId] || 0 : 0;
      return {
        straitName: st.def.name,
        dailyTollShare: share,
        hasFullMonopoly: st.hasFullMonopoly,
        isContested: st.isContestedByWar,
      };
    }
  }
  return null;
}

export function getProvinceCorridorNames(
  territoryId: string,
  gameMode: string = 'EMPIRES_1440'
): string[] {
  return TRADE_CORRIDORS.filter((c) => c.hubIds.includes(territoryId)).map(
    (c) => getTradeCorridorName(c, gameMode)
  );
}

const STRAIT_CROSSING_EDGE_LOOKUP = new Map<string, StrategicStraitDef>();
for (const strait of STRATEGIC_STRAITS) {
  for (const [a, b] of strait.crossingEdges) {
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    STRAIT_CROSSING_EDGE_LOOKUP.set(key, strait);
  }
}

export function findStraitForCrossingEdge(
  fromId: string,
  toId: string
): StrategicStraitDef | null {
  const key = fromId < toId ? `${fromId}|${toId}` : `${toId}|${fromId}`;
  return STRAIT_CROSSING_EDGE_LOOKUP.get(key) ?? null;
}

/**
 * Evaluates whether a maritime strait crossing (`fromId -> toId`) is blocked by an enemy naval/strait fortress.
 * - Direct amphibious assault onto `toId` from a player/mover-owned shore (`fromId`) is allowed (with coastal defense bonus in combat),
 *   EXCEPT when a hostile third-party strait controller holds the strait chokepoint.
 * - Transit across a strait where neither shore is owned by the mover is blocked if ANY strait shore controller is at war with mover and has >=3,500 garrison.
 */
export function checkStraitMilitaryBlockade(params: {
  fromId: string;
  toId: string;
  moverNationId: string;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
}): { blocked: boolean; reason?: string } {
  const { fromId, toId, moverNationId, territories, wars } = params;
  const strait = findStraitForCrossingEdge(fromId, toId);
  if (!strait) return { blocked: false };

  const fromTerr = territories[fromId];
  const toTerr = territories[toId];
  if (!fromTerr || !toTerr) return { blocked: false };

  const moverOwnsLaunchShore = fromTerr.ownerId === moverNationId;

  for (const shoreId of strait.shoreIds) {
    const shoreTerr = territories[shoreId];
    if (!shoreTerr) continue;
    if (shoreTerr.ownerId === moverNationId) continue;

    const hostileToShoreOwner = Boolean(
      isAtWar(wars, moverNationId, shoreTerr.ownerId)
    );
    if (!hostileToShoreOwner) continue;

    const shoreFortified = (shoreTerr.garrison || 0) >= 3500;
    if (!shoreFortified) continue;

    // Allow direct assault from mover's own shore onto the opposing shore,
    // but block transit through neutral/allied shores or past third-party hostile chokepoints!
    const isDirectShoreAssault =
      moverOwnsLaunchShore && shoreId === toId;
    if (!isDirectShoreAssault) {
      return {
        blocked: true,
        reason: `Boğaz Ablukası (${strait.name}): Düşman sahil tahkimatı deniz geçişini kapatıyor!`,
      };
    }
  }

  return { blocked: false };
}

export const TRADE_RAID_INFLUENCE_COST = 20;
export const TRADE_RAID_MANPOWER_COST = 1200;

/**
 * Active Wartime Action: Raid Enemy Caravans & Maritime Convoys (`🏴‍☠️ Kervan & Konvoy Akını`)
 */
export function executeWartimeTradeRaidDomain(params: {
  playerNationId: string;
  gameMode: GameModeId;
  tick: number;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  wars: ActiveWar[];
}): {
  ok: boolean;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  plunderedGold: number;
  targetNationName?: string;
  corridorName?: string;
  toastMessage: string;
} {
  const { playerNationId, gameMode, nations, territories, wars } = params;
  const player = nations[playerNationId];
  if (!player) {
    return {
      ok: false,
      nations,
      territories,
      plunderedGold: 0,
      toastMessage: 'Devlet verisi bulunamadı.',
    };
  }

  const activePlayerWars = wars.filter(
    (w) =>
      w.attackers.includes(playerNationId) ||
      w.defenders.includes(playerNationId)
  );
  if (activePlayerWars.length === 0) {
    return {
      ok: false,
      nations,
      territories,
      plunderedGold: 0,
      toastMessage:
        'Ticaret kervanlarına / konvoylarına baskın düzenlemek için aktif bir savaşta olmalısınız.',
    };
  }

  const currentInf = player.clanInfluence ?? 120;
  if (currentInf < TRADE_RAID_INFLUENCE_COST) {
    return {
      ok: false,
      nations,
      territories,
      plunderedGold: 0,
      toastMessage: `Kervan akını için en az ${TRADE_RAID_INFLUENCE_COST} Nüfuz gerekiyor.`,
    };
  }
  if (player.manpower < TRADE_RAID_MANPOWER_COST) {
    return {
      ok: false,
      nations,
      territories,
      plunderedGold: 0,
      toastMessage: `Akıncı / Deniz müfrezesi için en az ${TRADE_RAID_MANPOWER_COST} İnsan Gücü gerekiyor.`,
    };
  }

  // Find enemy nations in active wars
  const enemyIds = new Set<string>();
  for (const w of activePlayerWars) {
    const opposing = w.attackers.includes(playerNationId)
      ? w.defenders
      : w.attackers;
    opposing.forEach((id) => {
      if (id !== playerNationId && nations[id] && !nations[id].isEliminated) {
        enemyIds.add(id);
      }
    });
  }

  // Pick richest enemy province on a trade corridor (or richest enemy border/coastal province)
  const is1440 = gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683';
  let targetTerr: Territory | null = null;
  let matchedCorridorName = is1440
    ? 'Büyük Ticaret Kervan Yolu'
    : 'Açık Deniz Ticaret Koridoru';

  for (const corr of TRADE_CORRIDORS) {
    for (const hId of corr.hubIds) {
      const t = territories[hId];
      if (t && enemyIds.has(t.ownerId)) {
        if (!targetTerr || t.baseGdp > targetTerr.baseGdp) {
          targetTerr = t;
          matchedCorridorName = getTradeCorridorName(corr, gameMode);
        }
      }
    }
  }

  if (!targetTerr) {
    const fallbackEnemyProvs = Object.values(territories)
      .filter((t) => enemyIds.has(t.ownerId))
      .sort((a, b) => b.baseGdp - a.baseGdp);
    targetTerr = fallbackEnemyProvs[0] || null;
  }

  if (!targetTerr) {
    return {
      ok: false,
      nations,
      territories,
      plunderedGold: 0,
      toastMessage: 'Hedef alınabilecek düşman ticaret merkezi bulunamadı.',
    };
  }

  const enemyNation = nations[targetTerr.ownerId];
  // Controlling straits boosts raid yield!
  const straits = evaluateActiveStraits(territories, wars);
  const myControlledStraitCount = straits.filter(
    (s) => (s.ownerTollShares[playerNationId] || 0) > 0
  ).length;

  const rawPlunder =
    260 +
    Math.round(targetTerr.baseGdp * 2.8) +
    myControlledStraitCount * 65;
  const enemyGuardMitigation = Math.min(
    0.45,
    (targetTerr.buildings?.fortress || 0) * 0.1
  );
  const plunderedGold = Math.min(
    680,
    Math.max(180, Math.round(rawPlunder * (1 - enemyGuardMitigation)))
  );
  const drainedFromEnemy = Math.min(enemyNation.treasury, Math.round(plunderedGold * 0.75));

  const nextNations: Record<string, Nation> = {
    ...nations,
    [playerNationId]: {
      ...player,
      treasury: player.treasury + plunderedGold,
      clanInfluence: Math.max(0, currentInf - TRADE_RAID_INFLUENCE_COST),
      manpower: Math.max(0, player.manpower - TRADE_RAID_MANPOWER_COST),
    },
    [enemyNation.id]: {
      ...enemyNation,
      treasury: Math.max(0, enemyNation.treasury - drainedFromEnemy),
      stability: Math.max(15, enemyNation.stability - 3),
    },
  };

  const nextTerritories: Record<string, Territory> = {
    ...territories,
    [targetTerr.id]: {
      ...targetTerr,
      unrest: Math.min(100, targetTerr.unrest + 10),
    },
  };

  return {
    ok: true,
    nations: nextNations,
    territories: nextTerritories,
    plunderedGold,
    targetNationName: enemyNation.name,
    corridorName: matchedCorridorName,
    toastMessage: `Ticaret Akını Başarılı! ${enemyNation.name} hattından +${plunderedGold} Altın ganimet ele geçirildi!`,
  };
}

export interface NavalStraitGateDef {
  straitId: string;
  /** Maritime waypoint node pairs that traverse this strait */
  waypointPairs: Array<[string, string]>;
  /** Geometric gate line segment(s) `[lon1, lat1, lon2, lat2]` across the water neck */
  gateSegments: Array<[number, number, number, number]>;
}

export const NAVAL_STRAIT_GATES: NavalStraitGateDef[] = [
  {
    straitId: 'strait_bosporus',
    waypointPairs: [
      ['bosphorus_n', 'bosphorus_strait'],
      ['bosphorus_strait', 'marmara_w'],
    ],
    gateSegments: [[28.45, 41.22, 29.65, 41.05]],
  },
  {
    straitId: 'strait_dardanelles',
    waypointPairs: [
      ['marmara_w', 'dardanelles'],
      ['dardanelles', 'aegean_n'],
    ],
    gateSegments: [[25.85, 40.38, 26.85, 39.75]],
  },
  {
    straitId: 'strait_gibraltar',
    waypointPairs: [
      ['west_med', 'gibraltar'],
      ['alboran', 'gibraltar'],
      ['gibraltar', 'portugal_w'],
      ['gibraltar', 'cadiz_w'],
    ],
    gateSegments: [[-5.62, 36.28, -5.52, 35.65]],
  },
  {
    straitId: 'strait_bab_el_mandeb',
    waypointPairs: [['red_sea_s', 'aden']],
    gateSegments: [[42.95, 12.45, 43.75, 12.85]],
  },
  {
    straitId: 'strait_hormuz',
    waypointPairs: [
      ['hormuz', 'arabian_sea'],
      ['persian_gulf_n', 'hormuz'],
    ],
    gateSegments: [[56.05, 27.25, 56.55, 25.85]],
  },
  {
    straitId: 'strait_danish_sund',
    waypointPairs: [
      ['skagerrak', 'kattegat'],
      ['kattegat', 'baltic_w'],
    ],
    gateSegments: [[9.6, 54.6, 13.15, 56.35]],
  },
  {
    straitId: 'strait_english_channel',
    waypointPairs: [
      ['channel', 'dover'],
      ['dover', 'north_sea'],
    ],
    gateSegments: [[1.15, 51.22, 1.95, 50.82]],
  },
  {
    straitId: 'strait_korea_tsushima',
    waypointPairs: [
      ['east_china', 'korea_strait'],
      ['korea_strait', 'japan_sea'],
    ],
    gateSegments: [[128.8, 35.25, 131.05, 33.85]],
  },
  {
    straitId: 'strait_taiwan',
    waypointPairs: [['south_china', 'east_china']],
    gateSegments: [[118.8, 24.75, 120.4, 23.6]],
  },
  {
    straitId: 'strait_malacca',
    waypointPairs: [
      ['bengal', 'malacca'],
      ['malacca', 'singapore_strait'],
      ['singapore_strait', 'south_china'],
      ['singapore_strait', 'java_sea'],
    ],
    gateSegments: [[100.85, 1.05, 104.25, 1.55]],
  },
  {
    straitId: 'strait_sunda',
    waypointPairs: [
      ['indian_ocean', 'sunda_sw'],
      ['sunda_sw', 'java_sea'],
    ],
    gateSegments: [[105.45, -6.25, 106.05, -5.65]],
  },
  {
    straitId: 'strait_magellan',
    waypointPairs: [
      ['chile_w', 'magellan_w'],
      ['magellan_w', 'cape_horn'],
    ],
    gateSegments: [[-71.2, -52.5, -69.2, -53.2]],
  },
];

function segmentsProperlyIntersect2D(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  // Reject huge antimeridian-wrapping segments here
  if (Math.abs(bx - ax) > 170) return false;
  const orient = (
    px: number,
    py: number,
    qx: number,
    qy: number,
    rx: number,
    ry: number
  ) => (qx - px) * (ry - py) - (qy - py) * (rx - px);

  const o1 = orient(ax, ay, bx, by, cx, cy);
  const o2 = orient(ax, ay, bx, by, dx, dy);
  const o3 = orient(cx, cy, dx, dy, ax, ay);
  const o4 = orient(cx, cy, dx, dy, bx, by);

  if (o1 * o2 < 0 && o3 * o4 < 0) return true;
  const eps = 1e-7;
  const onSeg = (
    px: number,
    py: number,
    qx: number,
    qy: number,
    rx: number,
    ry: number
  ) =>
    qx <= Math.max(px, rx) + eps &&
    qx >= Math.min(px, rx) - eps &&
    qy <= Math.max(py, ry) + eps &&
    qy >= Math.min(py, ry) - eps;

  if (Math.abs(o1) <= eps && onSeg(ax, ay, cx, cy, bx, by)) return true;
  if (Math.abs(o2) <= eps && onSeg(ax, ay, dx, dy, bx, by)) return true;
  if (Math.abs(o3) <= eps && onSeg(cx, cy, ax, ay, dx, dy)) return true;
  if (Math.abs(o4) <= eps && onSeg(cx, cy, bx, by, dx, dy)) return true;
  return false;
}

export interface NavalStraitPassageCheckResult {
  allowed: boolean;
  blockedStraitId?: string;
  blockedStraitName?: string;
  reason?: string;
  crossedGates?: CrossedNavalStraitGate[];
}

/**
 * Enforces naval strait sovereignty (`Boğaz Kontrolü` + per-nation ALLOW/DENY rules + CLOSED policy)
 * for both Player and AI fleets, and returns any foreign-controlled gates crossed for transit tolls.
 */
export function checkNavalStraitPassage(params: {
  fromCoords: [number, number];
  toCoords: [number, number];
  fromNodeId?: string;
  toNodeId?: string;
  moverNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
}): NavalStraitPassageCheckResult {
  const { fromCoords, toCoords, fromNodeId, toNodeId, moverNationId, territories, nations, relations, wars } = params;
  const crossedGates: CrossedNavalStraitGate[] = [];

  for (const gate of NAVAL_STRAIT_GATES) {
    let crossesGate = false;
    if (fromNodeId && toNodeId) {
      crossesGate = gate.waypointPairs.some(
        ([u, v]) => (u === fromNodeId && v === toNodeId) || (u === toNodeId && v === fromNodeId)
      );
    }
    if (!crossesGate) {
      crossesGate = gate.gateSegments.some(([gx1, gy1, gx2, gy2]) =>
        segmentsProperlyIntersect2D(fromCoords[0], fromCoords[1], toCoords[0], toCoords[1], gx1, gy1, gx2, gy2)
      );
    }
    if (!crossesGate) continue;

    const straitDef = STRATEGIC_STRAITS.find((s) => s.id === gate.straitId);
    if (!straitDef) continue;

    const activeShores = straitDef.shoreIds.map((id) => territories[id]).filter((t): t is Territory => Boolean(t));
    if (activeShores.length === 0) continue;

    const effectiveControllers = activeShores.map((t) => (t.isOccupied && t.occupiedById ? t.occupiedById : t.ownerId));
    if (effectiveControllers.includes(moverNationId)) continue;

    const shoreCounts = new Map<string, number>();
    for (const cid of effectiveControllers) {
      if (cid) shoreCounts.set(cid, (shoreCounts.get(cid) || 0) + 1);
    }
    const sorted = [...shoreCounts.entries()].sort((a, b) => b[1] - a[1]);
    const dominantControllerId = sorted.length === 1 || (sorted.length > 1 && sorted[0][1] > sorted[1][1]) ? sorted[0][0] : null;

    if (dominantControllerId) {
      const access = resolveNationStraitAccess({ straitId: straitDef.id, moverNationId, controllerId: dominantControllerId, nations, relations, wars });
      if (!access.allowed) {
        const ctrlName = nations[dominantControllerId]?.name || dominantControllerId;
        return { allowed: false, blockedStraitId: straitDef.id, blockedStraitName: straitDef.name, reason: formatStraitBlockMessage(straitDef.name, ctrlName, access.reasonCode) };
      }
      crossedGates.push({ straitId: straitDef.id, straitName: straitDef.name, controllerId: dominantControllerId, baseDailyToll: straitDef.baseDailyToll });
      continue;
    }

    const uniqueControllers = [...shoreCounts.keys()];
    const resolutions = uniqueControllers.map((cid) => ({
      cid,
      access: resolveNationStraitAccess({ straitId: straitDef.id, moverNationId, controllerId: cid, nations, relations, wars }),
    }));
    const friendlyPass = resolutions.find((r) => r.access.allowed && (r.access.isAllied || r.access.isVassalPair || r.access.hasMilitaryAccess || r.access.explicitRule === 'ALLOW'));
    if (friendlyPass) {
      crossedGates.push({ straitId: straitDef.id, straitName: straitDef.name, controllerId: friendlyPass.cid, baseDailyToll: Math.round(straitDef.baseDailyToll * 0.6) });
      continue;
    }
    const blocker = resolutions.find((r) => !r.access.allowed);
    if (blocker) {
      const ctrlName = nations[blocker.cid]?.name || blocker.cid;
      return { allowed: false, blockedStraitId: straitDef.id, blockedStraitName: straitDef.name, reason: formatStraitBlockMessage(straitDef.name, ctrlName, blocker.access.reasonCode) };
    }
    if (uniqueControllers[0]) {
      crossedGates.push({ straitId: straitDef.id, straitName: straitDef.name, controllerId: uniqueControllers[0], baseDailyToll: Math.round(straitDef.baseDailyToll * 0.6) });
    }
  }

  return crossedGates.length > 0 ? { allowed: true, crossedGates } : { allowed: true };
}
