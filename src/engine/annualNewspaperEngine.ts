import {
  ActiveWar,
  AnnualNewspaperEdition,
  AnnualNewspaperLocalStory,
  AnnualNewspaperTopPower,
  AnnualNewspaperWorldStory,
  ArmyMovement,
  DiplomaticRelation,
  GameModeId,
  Nation,
  Territory,
  WorldNewsEvent,
} from '../types/game';
import { cleanNationName, formatTroopsShort } from '../utils/formatters';
import { getOrCreateRelation, isAtWar } from './core/diplomacyHelpers';
import { formatGameDate } from './simulationEngine';
import { isTerritoryCoastal } from './worldBuilder';
import { computeWorldPowerRankings } from './worldRankings';
import {
  buildNeighborConstructionStories,
  buildSuperpowerConstructionStories,
} from './annualConstructionReporter';

export interface CalendarDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export function getGameCalendarParts(
  tick: number,
  gameMode: GameModeId = 'EMPIRES_1440'
): CalendarDateParts {
  const startYear =
    gameMode === 'EMPIRES_1440'
      ? 1440
      : gameMode === 'EMPIRES_1512'
      ? 1512
      : gameMode === 'EMPIRES_1683'
      ? 1683
      : gameMode === 'SICK_MAN_1876'
      ? 1876
      : gameMode === 'WW2_1934'
      ? 1934
      : 2026;
  const safeTick = Number.isFinite(tick) ? Math.max(0, Math.floor(tick)) : 0;
  const d = new Date(Date.UTC(startYear, 0, 1));
  d.setUTCDate(d.getUTCDate() + safeTick);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

/**
 * Returns true strictly on January 1st of a new year after campaign start (`tick > 0`).
 */
export function isNewYearDayTick(
  tick: number,
  gameMode: GameModeId = 'EMPIRES_1440'
): boolean {
  if (!Number.isFinite(tick) || tick <= 0) return false;
  const parts = getGameCalendarParts(tick, gameMode);
  return parts.month === 1 && parts.day === 1;
}

/**
 * Collects direct land neighbors + nearby maritime neighbors (coastal provinces within 7.5°) of `playerNationId`.
 */
export function collectPlayerNeighborNationIds(params: {
  playerNationId: string;
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
}): string[] {
  const { playerNationId, territories, nations } = params;
  const landNeighbors = new Set<string>();
  const playerCoastalCentroids: Array<[number, number]> = [];

  for (const t of Object.values(territories)) {
    if (!t || t.ownerId !== playerNationId) continue;
    if (t.isCoastal || isTerritoryCoastal(t)) {
      playerCoastalCentroids.push(t.centroid);
    }
    for (const nbId of t.neighbors) {
      const nb = territories[nbId];
      if (nb && nb.ownerId && nb.ownerId !== playerNationId) {
        if (!nations[nb.ownerId]?.isEliminated) {
          landNeighbors.add(nb.ownerId);
        }
      }
    }
  }

  const seaNeighbors = new Set<string>();
  if (playerCoastalCentroids.length > 0) {
    for (const t of Object.values(territories)) {
      if (
        !t ||
        !t.ownerId ||
        t.ownerId === playerNationId ||
        landNeighbors.has(t.ownerId)
      ) {
        continue;
      }
      if (nations[t.ownerId]?.isEliminated) continue;
      if (!(t.isCoastal || isTerritoryCoastal(t))) continue;

      for (const pPt of playerCoastalCentroids) {
        const dx = pPt[0] - t.centroid[0];
        const dy = pPt[1] - t.centroid[1];
        if (dx * dx + dy * dy <= 7.5 * 7.5) {
          seaNeighbors.add(t.ownerId);
          break;
        }
      }
    }
  }

  return [...Array.from(landNeighbors), ...Array.from(seaNeighbors)];
}

/**
 * Generates the two-column Conquerors 3.1 Annual World & Local Newspaper edition:
 * - Left Column (`topPowers` + `worldHeadlines`): Top 10 Global Superpowers with year-over-year rank delta + Global Affairs.
 * - Right Column (`localHeadlines`): Land & Sea Neighbor wars, alliances, AE threats, and military balance.
 */
export function generateAnnualNewspaperEdition(params: {
  tick: number;
  gameMode: GameModeId;
  playerNationId: string;
  nations: Record<string, Nation>;
  territories: Record<string, Territory>;
  relations: Record<string, DiplomaticRelation>;
  wars: ActiveWar[];
  movements: ArmyMovement[];
  newsEvents: WorldNewsEvent[];
  previousEdition?: AnnualNewspaperEdition | null;
}): AnnualNewspaperEdition {
  const {
    tick,
    gameMode,
    playerNationId,
    nations,
    territories,
    relations,
    wars,
    movements,
    newsEvents,
    previousEdition = null,
  } = params;

  const { year } = getGameCalendarParts(tick, gameMode);
  const dateStr = formatGameDate(tick, gameMode);
  const is1440 =
    gameMode === 'EMPIRES_1440' ||
    gameMode === 'EMPIRES_1512' ||
    gameMode === 'EMPIRES_1683' ||
    gameMode === 'SICK_MAN_1876';

  const prevRankByNation = new Map<string, number>();
  if (previousEdition?.topPowers) {
    for (const p of previousEdition.topPowers) {
      prevRankByNation.set(p.nationId, p.rank);
    }
  }

  const rankings = computeWorldPowerRankings(
    nations,
    territories,
    movements,
    gameMode,
    'SCORE'
  );

  const topPowers: AnnualNewspaperTopPower[] = rankings
    .slice(0, 10)
    .map((entry, idx) => {
      const rank = idx + 1;
      const prevRank = prevRankByNation.get(entry.nation.id) ?? null;
      const rankDelta = prevRank !== null ? prevRank - rank : 0;
      return {
        rank,
        prevRank,
        rankDelta,
        nationId: entry.nation.id,
        nationName: cleanNationName(entry.nation.name),
        flagCode: entry.nation.flagCode,
        color: entry.nation.color,
        score: entry.score,
        army: entry.army,
        provinces: entry.ownedCount,
        gdp: Math.round(entry.totalEconomy),
      };
    });

  // --- LEFT COLUMN: WORLD PRESS HEADLINES ---
  const worldHeadlines: AnnualNewspaperWorldStory[] = [];

  if (topPowers.length > 0) {
    const leader = topPowers[0];
    const runnerUp = topPowers[1];
    worldHeadlines.push({
      id: `wp_hegemon_${year}`,
      category: 'SUPERPOWER',
      title: is1440
        ? `${year} Cihan Zirvesi: ${leader.nationName} Liderliğini Koruyor`
        : `${year} Küresel Güç Dengesi: ${leader.nationName} Zirvede`,
      body: runnerUp
        ? `${leader.nationName}, ${leader.provinces} eyalet ve ${formatTroopsShort(
            leader.army
          )} mevcutlu ordusuyla (${leader.score.toLocaleString(
            'tr-TR'
          )} puan) dünya liderliğini sürdürüyor. En yakın rakibi ${
            runnerUp.nationName
          } ise ${runnerUp.score.toLocaleString('tr-TR')} puanla ikinci sırada yer alıyor.`
        : `${leader.nationName}, ${leader.provinces} eyalet ve ${formatTroopsShort(
            leader.army
          )} mevcutlu ordusuyla cihan siyasetine yön veriyor.`,
      focusNationId: leader.nationId,
    });
  }

  // Bloodiest / Largest Active Global Wars
  if (wars.length > 0) {
    const sortedWars = [...wars].sort(
      (a, b) =>
        b.casualtiesAttacker +
        b.casualtiesDefender +
        (b.attackers.length + b.defenders.length) * 8000 -
        (a.casualtiesAttacker +
          a.casualtiesDefender +
          (a.attackers.length + a.defenders.length) * 8000)
    );
    const majorWar = sortedWars[0];
    const attName = cleanNationName(
      nations[majorWar.attackerId]?.name || majorWar.attackerId
    );
    const defName = cleanNationName(
      nations[majorWar.defenderId]?.name || majorWar.defenderId
    );
    const totalCasualties =
      majorWar.casualtiesAttacker + majorWar.casualtiesDefender;
    const totalBelligerents =
      majorWar.attackers.length + majorWar.defenders.length;

    worldHeadlines.push({
      id: `wp_war_${year}_${majorWar.id}`,
      category: 'WORLD_WAR',
      title: `Cephelerde Ateş Dinmiyor: ${majorWar.name}`,
      body: `${attName} ile ${defName} blokları arasındaki savaşta toplam ${totalBelligerents} devlet çarpışıyor.${
        totalCasualties > 0
          ? ` Kayıplar şimdiden ${formatTroopsShort(totalCasualties)} askeri aştı.`
          : ' Ordular sınır boylarında kesin sonuçlu taarruz için mevzileniyor.'
      }`,
      focusNationId: majorWar.attackerId,
    });
  }

  // Recent Major Treaties / Conquests in the past 365 ticks
  const recentPeaceOrCoalition = newsEvents.find(
    (ev) =>
      tick - ev.tick <= 370 &&
      (ev.type === 'PEACE' || ev.type === 'COALITION') &&
      ev.id !== 'init_1'
  );
  if (recentPeaceOrCoalition) {
    worldHeadlines.push({
      id: `wp_recent_${year}_${recentPeaceOrCoalition.id}`,
      category: 'CONQUEST',
      title: recentPeaceOrCoalition.title,
      body: recentPeaceOrCoalition.description,
    });
  }

  // Richest Economic Powerhouse
  if (rankings.length > 0) {
    const richest = [...rankings].sort(
      (a, b) => b.totalEconomy - a.totalEconomy
    )[0];
    if (richest) {
      worldHeadlines.push({
        id: `wp_econ_${year}`,
        category: 'ECONOMY',
        title: is1440
          ? `Ticaret ve Hazine İhtişamı: ${cleanNationName(richest.nation.name)}`
          : `Küresel Ekonomi Lokomotifi: ${cleanNationName(richest.nation.name)}`,
        body: `${cleanNationName(
          richest.nation.name
        )} günlük ${Math.round(richest.totalEconomy).toLocaleString(
          'tr-TR'
        )} ekonomik hacim ve ${Math.round(
          richest.nation.treasury
        ).toLocaleString('tr-TR')} altın hazine rezerviyle dünya ticaretinin merkezinde bulunuyor.`,
        focusNationId: richest.nation.id,
      });
    }
  }

  // Superpower Bulk Construction Waves (detailed multi-building reports)
  const superpowerBuildStories = buildSuperpowerConstructionStories({
    topNationIds: topPowers.map((p) => p.nationId),
    playerNationId,
    nations,
    territories,
    gameMode,
    year,
    limit: 2,
  });
  worldHeadlines.push(...superpowerBuildStories);

  // --- RIGHT COLUMN: LOCAL PRESS (LAND & SEA NEIGHBORS) ---
  const localHeadlines: AnnualNewspaperLocalStory[] = [];
  const neighborIds = collectPlayerNeighborNationIds({
    playerNationId,
    territories,
    nations,
  });

  const armyByNation = new Map<string, number>();
  for (const r of rankings) {
    armyByNation.set(r.nation.id, r.army);
  }
  const playerArmy = armyByNation.get(playerNationId) || 1;

  // 1. Active wars involving neighbors
  for (const nbId of neighborIds) {
    const nb = nations[nbId];
    if (!nb) continue;
    const nbWar = wars.find(
      (w) => w.attackers.includes(nbId) || w.defenders.includes(nbId)
    );
    if (nbWar) {
      const againstPlayer = isAtWar(wars, playerNationId, nbId);
      localHeadlines.push({
        id: `lp_war_${year}_${nbId}`,
        category: 'BORDER_WAR',
        title: againstPlayer
          ? `Sınırımızda Sıcak Cephe: ${cleanNationName(nb.name)} Savaşı`
          : `Komşuda Savaş Çanları: ${cleanNationName(nb.name)} Cephede`,
        body: againstPlayer
          ? `${cleanNationName(
              nb.name
            )} orduları ile sınır hatlarımızda aktif çatışmalar sürüyor (${nbWar.name}). İkmal hatlarımızı açık tutmak hayati önem taşıyor.`
          : `Sınır komşumuz ${cleanNationName(nb.name)}, "${
              nbWar.name
            }" kapsamında savaşıyor. Sınır boylarındaki güç boşluğu bölgesel dengeleri değiştirebilir.`,
        neighborNationId: nbId,
      });
      if (localHeadlines.length >= 2) break;
    }
  }

  // 2. High Aggressive Expansion (AE) threat among neighbors
  const highAeNeighbor = neighborIds
    .map((id) => nations[id])
    .filter((n): n is Nation => Boolean(n && (n.aggressiveExpansion || 0) >= 45))
    .sort((a, b) => (b.aggressiveExpansion || 0) - (a.aggressiveExpansion || 0))[0];

  if (highAeNeighbor) {
    localHeadlines.push({
      id: `lp_ae_${year}_${highAeNeighbor.id}`,
      category: 'THREAT_AE',
      title: `Yayılmacı Tehdit: ${cleanNationName(highAeNeighbor.name)} Endişe Yaratıyor`,
      body: `Komşumuz ${cleanNationName(
        highAeNeighbor.name
      )}, son fetihleriyle Agresif Genişleme puanını ${Math.round(
        highAeNeighbor.aggressiveExpansion || 0
      )} seviyesine çıkardı. Bölge başkentlerinde olası bir koalisyon konuşuluyor.`,
      neighborNationId: highAeNeighbor.id,
    });
  }

  // 3. Strongest Military Neighbor on our Frontier
  const strongestNeighbor = neighborIds
    .map((id) => ({
      nation: nations[id],
      army: armyByNation.get(id) || 0,
    }))
    .filter((x): x is { nation: Nation; army: number } => Boolean(x.nation))
    .sort((a, b) => b.army - a.army)[0];

  if (strongestNeighbor && strongestNeighbor.army > 0) {
    const ratio = strongestNeighbor.army / Math.max(1000, playerArmy);
    const nbName = cleanNationName(strongestNeighbor.nation.name);
    localHeadlines.push({
      id: `lp_mil_${year}_${strongestNeighbor.nation.id}`,
      category: 'MILITARY_BUILDUP',
      title:
        ratio >= 1.15
          ? `Sınırda Askeri Yığınak: ${nbName} Ordusunu Büyütüyor`
          : `Bölgesel Caydırıcılık: ${nbName} Garnizon Raporu`,
      body:
        ratio >= 1.15
          ? `Komşumuz ${nbName}, toplam ${formatTroopsShort(
              strongestNeighbor.army
            )} mevcutlu ordusuyla sınırlarımızda dikkat çekici bir askeri ağırlık oluşturuyor.`
          : `En güçlü komşumuz ${nbName} ${formatTroopsShort(
              strongestNeighbor.army
            )} askere sahip; ordumuz bölgedeki caydırıcı dengesini koruyor.`,
      neighborNationId: strongestNeighbor.nation.id,
    });
  }

  // 4. Allied / Friendly Neighbor Pact or Diplomatic Opportunity
  const alliedOrFriendlyNb = neighborIds
    .map((id) => ({
      nation: nations[id],
      rel: getOrCreateRelation(relations, playerNationId, id),
    }))
    .filter((x): x is { nation: Nation; rel: DiplomaticRelation } =>
      Boolean(x.nation)
    )
    .sort((a, b) => b.rel.score - a.rel.score)[0];

  if (alliedOrFriendlyNb) {
    const nbName = cleanNationName(alliedOrFriendlyNb.nation.name);
    const isAllied =
      alliedOrFriendlyNb.rel.isAllied ||
      Boolean(alliedOrFriendlyNb.rel.allianceType);
    localHeadlines.push({
      id: `lp_diplo_${year}_${alliedOrFriendlyNb.nation.id}`,
      category: isAllied ? 'ALLIANCE' : 'PROSPERITY',
      title: isAllied
        ? `Sarsılmaz İttifak: ${nbName} ile Ortak Cephe`
        : `Komşuluk Diplomasisi: ${nbName} ile İlişkiler (${Math.round(
            alliedOrFriendlyNb.rel.score
          )})`,
      body: isAllied
        ? `${nbName} ile yürürlükteki ittifakımız hem sınır güvenliğimizi hem de ortak ikmal koridorlarımızı güvence altına alıyor.`
        : `${nbName} ile diplomatik temaslar yeni yılda ticaret antlaşması ve geçiş koridoru fırsatları sunuyor.`,
      neighborNationId: alliedOrFriendlyNb.nation.id,
    });
  }

  // Neighbor Bulk Construction Waves
  const neighborBuildStories = buildNeighborConstructionStories({
    neighborIds,
    nations,
    territories,
    gameMode,
    year,
    limit: 2,
  });
  localHeadlines.unshift(...neighborBuildStories.slice(0, 1));
  if (neighborBuildStories[1]) {
    localHeadlines.push(neighborBuildStories[1]);
  }

  if (localHeadlines.length === 0) {
    localHeadlines.push({
      id: `lp_calm_${year}`,
      category: 'PROSPERITY',
      title: `${year} Yılına Girerken Sınırlarımızda Sükûnet`,
      body: 'Yakın kara ve deniz havzamızda doğrudan bir sınır çatışması bulunmuyor; hazine ve imar yatırımları için elverişli bir yıl başlıyor.',
    });
  }

  return {
    id: `newspaper_${year}_${tick}`,
    year,
    tick,
    dateStr,
    gameMode,
    topPowers,
    worldHeadlines: worldHeadlines.slice(0, 6),
    localHeadlines: localHeadlines.slice(0, 6),
  };
}
