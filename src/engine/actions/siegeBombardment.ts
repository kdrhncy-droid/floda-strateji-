import {
  ActiveWar,
  GameModeId,
  Nation,
  Territory
} from '../../types/game';
import {
  isAtWar
} from '../core/diplomacyHelpers';
import { scaleUnits } from '../core/unitHelpers';
import { EmpireActionPatch } from './empireActionTypes';


export function siegeBombardmentDomain(params: {
  territoryId: string;
  method: 'ARTILLERY' | 'DRONE_RAID';
  territories: Record<string, Territory>;
  nations: Record<string, Nation>;
  wars?: ActiveWar[];
  playerNationId: string;
  gameMode: GameModeId;
}): EmpireActionPatch {
  const {
    territoryId,
    method,
    territories,
    nations,
    wars,
    playerNationId,
    gameMode,
  } = params;
  const t = territories[territoryId];
  const p = nations[playerNationId];
  if (!t || !p || t.ownerId === playerNationId) return {};

  if (wars && !isAtWar(wars, playerNationId, t.ownerId)) {
    return {
      toastMessage: `${t.name} sahibine karşı aktif savaşınız bulunmuyor; barış halinde bombardıman yapılamaz!`,
    };
  }

  const hasAdjacentFrontline = t.neighbors.some(
    (nbId) => territories[nbId]?.ownerId === playerNationId
  );
  if (!hasAdjacentFrontline) {
    return {
      toastMessage: `Kuşatma bombardımanı için ${t.name} eyaletine komşu bir sınır sancağımız olmalıdır!`,
    };
  }

  if ((t.castleWallHp ?? 100) <= 0) {
    return {
      toastMessage: `${t.name} Kalesinin surları zaten tamamen yıkıldı (%0)! Ordunuzu şehre yürüterek muharebeyi başlatın.`,
    };
  }

  if (method === 'ARTILLERY') {
    if (p.treasury < 180) {
      return {
        toastMessage: 'Kuşatma topçu bombardımanı için 180 Altın gerekli.',
      };
    }
    const wallBefore = Math.max(0, Math.min(100, t.castleWallHp ?? 100));
    const wallAfter = Math.max(0, wallBefore - 35);
    const newGarrison = Math.max(0, Math.round(t.garrison * 0.9));
    const garrisonLoss = Math.max(0, t.garrison - newGarrison);
    return {
      nations: {
        ...nations,
        [playerNationId]: { ...p, treasury: p.treasury - 180 },
      },
      territories: {
        ...territories,
        [territoryId]: {
          ...t,
          castleWallHp: wallAfter,
          garrison: newGarrison,
          units: scaleUnits(t.units, newGarrison / Math.max(1, t.garrison)),
          ...(t.siege ? { siege: { ...t.siege, wallIntegrity: wallAfter } } : {}),
        },
      },
      toastMessage: `${t.name} Kalesi topçu ateşine tutuldu: surlar %${wallBefore} → %${wallAfter}; garnizon ${t.garrison.toLocaleString('tr-TR')} → ${newGarrison.toLocaleString('tr-TR')} asker (${garrisonLoss.toLocaleString('tr-TR')} kayıp).`,
      soundCue: 'warHorn',
    };
  }

  if ((p.clanInfluence ?? 0) < 20 || p.treasury < 220) {
    return {
      toastMessage:
        gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683'
          ? 'Şahi Topu & Lağımcı Hücumu için 220 Altın ve 20 Klan Nüfuzu gerekli.'
          : gameMode === 'SICK_MAN_1876'
          ? 'Krupp Topçu & Tabya Hücumu için 220 Altın ve 20 Klan Nüfuzu gerekli.'
          : 'Nokta Kuşatma Baskını için 220 Altın ve 20 Klan Nüfuzu gerekli.',
    };
  }

  const wallBefore = Math.max(0, Math.min(100, t.castleWallHp ?? 100));
  const wallAfter = Math.max(0, wallBefore - 45);
  const newGarrison = Math.max(0, Math.round(t.garrison * 0.82));
  const garrisonLoss = Math.max(0, t.garrison - newGarrison);
  return {
    nations: {
      ...nations,
      [playerNationId]: {
        ...p,
        treasury: p.treasury - 220,
        clanInfluence: Math.max(0, (p.clanInfluence || 0) - 20),
      },
    },
    territories: {
      ...territories,
        [territoryId]: {
          ...t,
          castleWallHp: wallAfter,
          garrison: newGarrison,
          units: scaleUnits(t.units, newGarrison / Math.max(1, t.garrison)),
          ...(t.siege ? { siege: { ...t.siege, wallIntegrity: wallAfter } } : {}),
      },
    },
    toastMessage:
      gameMode === 'EMPIRES_1440' || gameMode === 'EMPIRES_1512' || gameMode === 'EMPIRES_1683'
        ? `${t.name} Kalesine Şahi & Lağımcı hücumu yapıldı: surlar %${wallBefore} → %${wallAfter}; garnizon ${t.garrison.toLocaleString('tr-TR')} → ${newGarrison.toLocaleString('tr-TR')} asker (${garrisonLoss.toLocaleString('tr-TR')} kayıp).`
        : gameMode === 'SICK_MAN_1876'
        ? `${t.name} Tabyasına Krupp kuşatma hücumu yapıldı: surlar %${wallBefore} → %${wallAfter}; garnizon ${t.garrison.toLocaleString('tr-TR')} → ${newGarrison.toLocaleString('tr-TR')} asker (${garrisonLoss.toLocaleString('tr-TR')} kayıp).`
        : `${t.name} Kalesine kuşatma baskını düzenlendi: surlar %${wallBefore} → %${wallAfter}; garnizon ${t.garrison.toLocaleString('tr-TR')} → ${newGarrison.toLocaleString('tr-TR')} asker (${garrisonLoss.toLocaleString('tr-TR')} kayıp).`,
    soundCue: 'warHorn',
  };
}

/**
 * Gathers excess safe reserve troops from adjacent friendly provinces straight into `targetTerritoryId`.
 * Respects active battles and sieges so frontline defenders are never stripped mid-combat.
 */
