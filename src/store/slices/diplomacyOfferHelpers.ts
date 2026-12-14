import { SpeedLevel } from '../../types/game';
import { respondToDiplomaticOfferDomain } from '../../engine/diplomacyAndWarActions';
import { acceptMilitaryAidOfferDomain } from '../../engine/actions/militaryAidActions';
import { sound } from '../../utils/soundEngine';
import { playEmpireSoundCue as playDomainSoundCue } from '../playDomainSoundCue';
import { GameStoreState } from '../storeTypes';

export function buildDiplomaticOfferResponsePatch(
  s: GameStoreState,
  accept: boolean,
  offerId?: string
): Partial<GameStoreState> | null {
  const queue =
    s.incomingDiplomaticOffers.length > 0
      ? s.incomingDiplomaticOffers
      : s.incomingDiplomaticOffer
      ? [s.incomingDiplomaticOffer]
      : [];
  const targetOffer = offerId
    ? queue.find((o) => o.id === offerId)
    : queue[0] ?? s.incomingDiplomaticOffer;
  if (!targetOffer) return null;

  const patch = respondToDiplomaticOfferDomain({
    offer: targetOffer,
    accept,
    playerNationId: s.playerNationId,
    tick: s.tick,
    gameMode: s.gameMode,
    nations: s.nations,
    territories: s.territories,
    relations: s.relations,
    wars: s.wars,
    newsEvents: s.newsEvents,
  });
  playDomainSoundCue(patch.soundCue);
  const remaining = queue.filter((o) => o.id !== targetOffer.id);
  return {
    incomingDiplomaticOffers: remaining,
    incomingDiplomaticOffer: remaining[0] ?? null,
    ...(patch.nations ? { nations: patch.nations } : {}),
    ...(patch.territories ? { territories: patch.territories } : {}),
    ...(patch.relations ? { relations: patch.relations } : {}),
    ...(patch.wars ? { wars: patch.wars } : {}),
    ...(patch.newsEvents ? { newsEvents: patch.newsEvents } : {}),
    ...(patch.toast ? { toastMessage: patch.toast } : {}),
  };
}

export function buildMilitaryAidOfferResponsePatch(
  s: GameStoreState,
  offerId: string,
  accept: boolean
): Partial<GameStoreState> | null {
  const targetOffer =
    s.pendingMilitaryAidOffers.find((o) => o.id === offerId) ||
    s.pendingMilitaryAidOffers[0];
  if (!targetOffer) return null;

  const remaining = s.pendingMilitaryAidOffers.filter(
    (o) => o.id !== targetOffer.id
  );
  const shouldResume = remaining.length === 0 && s.speed === 0;

  if (!accept) {
    sound.playClick();
    return {
      pendingMilitaryAidOffers: remaining,
      ...(shouldResume ? { speed: 1 as SpeedLevel } : {}),
      toastMessage: `${targetOffer.senderNationName} askerî destek teklifi geri çevrildi.`,
    };
  }

  const res = acceptMilitaryAidOfferDomain({
    offer: targetOffer,
    nations: s.nations,
    territories: s.territories,
    relations: s.relations,
    wars: s.wars,
    battles: s.battles,
    newsEvents: s.newsEvents,
    tick: s.tick,
    gameMode: s.gameMode,
  });
  if (!res.ok) {
    sound.playClick();
    return {
      pendingMilitaryAidOffers: remaining,
      ...(shouldResume ? { speed: 1 as SpeedLevel } : {}),
      toastMessage: res.toastMessage,
    };
  }

  sound.playTreaty();
  return {
    pendingMilitaryAidOffers: remaining,
    ...(shouldResume ? { speed: 1 as SpeedLevel } : {}),
    ...(res.nations ? { nations: res.nations } : {}),
    ...(res.territories ? { territories: res.territories } : {}),
    ...(res.relations ? { relations: res.relations } : {}),
    ...(res.newsEvents ? { newsEvents: res.newsEvents } : {}),
    toastMessage: `ASKERÎ DESTEK KABUL EDİLDİ: ${targetOffer.senderNationName} birlikleri (${targetOffer.troops.toLocaleString('tr-TR')}) ${targetOffer.destinationTerritoryName} garnizonuna konuşlandı!`,
  };
}
