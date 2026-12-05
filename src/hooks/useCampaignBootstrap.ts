import { useEffect, useState } from 'react';
import { initSaveStorage } from '../services/saveManager';
import { initTimelapseArchiveStorage } from '../services/timelapseArchive';
import { normalizeRoomCode } from '../multiplayer/protocol';
import { useGameStore } from '../store/useGameStore';

/** Initialize local storage and honor deep links after mounting. */
export function useCampaignBootstrap(openMultiplayerLobby: (roomCode?: string) => void) {
  const [idbReadyVersion, setIdbReadyVersion] = useState(0);
  useEffect(() => {
    Promise.all([initSaveStorage(), initTimelapseArchiveStorage()]).then(() => {
      setIdbReadyVersion((v) => v + 1);
    });
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      const normalized = normalizeRoomCode(roomParam);
      openMultiplayerLobby(normalized || roomParam.trim().toUpperCase());
    } else if (params.get('autostart') === '1') {
      const modeParam = params.get('mode');
      if (
        modeParam === 'EMPIRES_1440' ||
        modeParam === 'EMPIRES_1512' ||
        modeParam === 'EMPIRES_1683' ||
        modeParam === 'SICK_MAN_1876' ||
        modeParam === 'WW2_1934' ||
        modeParam === 'STANDARD_2026'
      ) {
        if (useGameStore.getState().gameMode !== modeParam) {
          useGameStore.getState().selectScenarioMode(modeParam);
        }
      }
      const nationParam = params.get('nation');
      if (nationParam && useGameStore.getState().nations[nationParam]) {
        useGameStore.getState().selectPlayerNation(nationParam);
      }
      useGameStore.getState().startNewGame();
      if (params.get('paused') === '1') {
        useGameStore.getState().setSpeed(0);
      }
    }
  }, [openMultiplayerLobby]);

  return { idbReadyVersion, setIdbReadyVersion };
}
