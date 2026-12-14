import type { GameModeId } from '../../types/game';
import type { GameTickInput } from '../../engine/tickEngine';
import { getCampaignDifficultyProfile } from '../../engine/campaignDifficulty';
import type { CampaignDifficulty } from '../../types/game';
import type { GameStoreState } from '../storeTypes';

export function canAdvanceSimulationState(s: GameStoreState): boolean {
  return !(
    s.screenState !== 'PLAYING' ||
    s.speed === 0 ||
    s.activeCrisis ||
    s.activeSuccession ||
    s.activeTacticalBattle ||
    s.showAnnualNewspaperModal ||
    s.pendingWarMove ||
    s.pendingEnemyPeaceDictate ||
    s.pendingMilitaryAidOffers.length > 0
  );
}

export function buildTickInputFromStoreState(
  s: GameStoreState,
  hoursStep: number
): GameTickInput {
  return {
    tick: s.tick,
    hour: s.hour,
    hoursStep,
    speed: s.speed,
    gameMode: s.gameMode,
    playerNationId: s.isSpectatorMode ? '__SPECTATOR__' : s.playerNationId,
    nations: s.nations,
    territories: s.territories,
    relations: s.relations,
    wars: s.wars,
    battles: s.battles,
    movements: s.movements,
    seaArmies: s.seaArmies,
    navalFleets: s.navalFleets,
    navalBattles: s.navalBattles,
    newsEvents: s.newsEvents,
    settings: s.settings,
    aiCommanderEnabled: s.isSpectatorMode ? false : s.aiCommanderEnabled,
    aiCommanderStance: s.aiCommanderStance,
    aiCommanderScope: s.aiCommanderScope,
    ...(s.isSpectatorMode ? { spectatorMode: true, humanNationIds: [] } : {}),
    activeIncomingOffer: s.isSpectatorMode ? null : s.incomingDiplomaticOffer,
    activeIncomingOffers: s.isSpectatorMode ? [] : s.incomingDiplomaticOffers,
    activeEnemyPeaceDictate: s.isSpectatorMode
      ? null
      : s.pendingEnemyPeaceDictate,
    diplomaticEnvoys: s.diplomaticEnvoys,
    warJustifications: s.warJustifications,
    previousAnnualNewspaper: s.latestAnnualNewspaper,
    worldSeed: s.worldSeed,
    campaignDifficulty: s.campaignDifficulty,
  };
}

export function hasStoreMutatedDuringWorkerTick(
  initial: GameStoreState,
  latest: GameStoreState
): boolean {
  return (
    latest.tick !== initial.tick ||
    latest.hour !== initial.hour ||
    latest.gameMode !== initial.gameMode ||
    latest.worldSeed !== initial.worldSeed ||
    latest.playerNationId !== initial.playerNationId ||
    latest.nations !== initial.nations ||
    latest.territories !== initial.territories ||
    latest.relations !== initial.relations ||
    latest.wars !== initial.wars ||
    latest.battles !== initial.battles ||
    latest.movements !== initial.movements ||
    latest.seaArmies !== initial.seaArmies ||
    latest.navalFleets !== initial.navalFleets ||
    latest.navalBattles !== initial.navalBattles ||
    latest.diplomaticEnvoys !== initial.diplomaticEnvoys ||
    latest.warJustifications !== initial.warJustifications
  );
}

export function buildScenarioIntroDescription(
  gameMode: GameModeId,
  difficulty: CampaignDifficulty
): string {
  const diffLabel = getCampaignDifficultyProfile(difficulty).label;
  switch (gameMode) {
    case 'EMPIRES_1440':
      return `1440 İmparatorluklar Çağı senaryosu (${diffLabel} zorluk) aktif: Yatırım Tabanlı Araştırma, Teknoloji Avantajları ve Tımar Paşaları.`;
    case 'EMPIRES_1512':
      return `1512 Yavuz Selim & Cihan İhtişamı senaryosu (${diffLabel} zorluk) aktif: Çaldıran ve Mısır seferleri arifesinde barut imparatorlukları ve keşifler.`;
    case 'EMPIRES_1683':
      return `1683 Viyana & Kutsal İttifak senaryosu (${diffLabel} zorluk) aktif: II. Viyana Kuşatması eşiğinde Osmanlı, Habsburg, Lehistan ve Cihan devletleri.`;
    case 'SICK_MAN_1876':
      return `1876 Osmanlı’nın Hasta Adamı Yılları senaryosu (${diffLabel} zorluk) aktif: 93 Harbi ve Düyûn-ı Umûmiye buhranında sanayi, demiryolu ve diplomasi mücadelesi.`;
    case 'WW2_1934':
      return `1 Ocak 1934 Fırtına Öncesi Sessizlik senaryosu (${diffLabel} zorluk) aktif: II. Dünya Savaşı arifesinde küresel sanayileşme, zırhlı doktrinler ve diplomasi.`;
    default:
      return `2026 Çoklu Eyalet Strateji Haritası (${diffLabel} zorluk) aktif: Yatırım Tabanlı Araştırma, Teknoloji Avantajları ve Sancak Komutanları.`;
  }
}

export function buildAnnualNewspaperTickPatch(
  s: GameStoreState,
  out: {
    nextTick: number;
    triggeredAnnualNewspaper?: GameTickInput['previousAnnualNewspaper'] | null;
    triggeredCrisis?: unknown;
    triggeredSuccession?: unknown;
    triggeredEnemyPeaceDictate?: unknown;
  },
  playNewspaperSound: () => void
): Partial<GameStoreState> {
  const activeUnread = s.unreadAnnualNewspapers.filter(
    (ed) => ed.expiresAtTick === undefined || out.nextTick < ed.expiresAtTick
  );
  if (!out.triggeredAnnualNewspaper) {
    return activeUnread.length !== s.unreadAnnualNewspapers.length
      ? { unreadAnnualNewspapers: activeUnread }
      : {};
  }
  playNewspaperSound();
  const stampedEdition = {
    ...out.triggeredAnnualNewspaper,
    issuedTick: out.nextTick,
    expiresAtTick: out.nextTick + 75,
  };
  const shouldAutoOpen =
    !s.isSpectatorMode &&
    (s.settings.autoOpenAnnualNewspaper ?? false) &&
    !out.triggeredCrisis &&
    !out.triggeredSuccession &&
    !out.triggeredEnemyPeaceDictate;
  if (shouldAutoOpen) {
    return {
      latestAnnualNewspaper: stampedEdition,
      viewingAnnualNewspapers: [...activeUnread, stampedEdition],
      unreadAnnualNewspapers: [],
      showAnnualNewspaperModal: true,
      speed: 0,
    };
  }
  return {
    latestAnnualNewspaper: stampedEdition,
    unreadAnnualNewspapers: [...activeUnread, stampedEdition],
  };
}

