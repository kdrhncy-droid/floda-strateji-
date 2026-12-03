import type { GameModeId } from '../types/game';
import type {
  ClientToServerMessage,
  OnlineCampaignSaveFile,
  OnlineGameAction,
  ServerToClientMessage,
  SyncedWorldDelta,
  SyncedWorldSnapshot,
} from './protocol';
import { registerOnlineActionSender } from './multiplayerBridge';
import { useMultiplayerStore } from '../store/useMultiplayerStore';
import { useGameStore } from '../store/useGameStore';
import {
  GeoCountryFeature,
  initializeWorld2026,
} from '../engine/worldBuilder';
import { createInitialTimelapse } from '../engine/timelapseEngine';
import { detectPlayerSupplyOverflowTransition } from '../engine/supplyOverflowAlert';
import { sound } from '../utils/soundEngine';

const STATIC_FEATURES_CACHE = new Map<GameModeId, GeoCountryFeature[]>();

function getCachedFeaturesForMode(gameMode: GameModeId): GeoCountryFeature[] {
  const existing = STATIC_FEATURES_CACHE.get(gameMode);
  if (existing) return existing;
  const current = useGameStore.getState();
  if (current.gameMode === gameMode && current.features.length > 0) {
    STATIC_FEATURES_CACHE.set(gameMode, current.features);
    return current.features;
  }
  const bundle = initializeWorld2026(gameMode);
  STATIC_FEATURES_CACHE.set(gameMode, bundle.features);
  return bundle.features;
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private pendingQueue: ClientToServerMessage[] = [];
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private wsConnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private intentionalClose = false;

  // Automatic HTTP RPC fallback when proxy/firewall blocks WebSocket upgrades
  private useHttpTransport = false;
  private httpConnId: string | null = null;
  private httpPollTimer: ReturnType<typeof setInterval> | null = null;
  private httpInFlight = false;

  constructor() {
    registerOnlineActionSender((action: OnlineGameAction) => {
      this.send({ type: 'game:action', action });
    });
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  private clearWsConnectTimeout(): void {
    if (this.wsConnectTimeout) {
      clearTimeout(this.wsConnectTimeout);
      this.wsConnectTimeout = null;
    }
  }

  private activateHttpFallback(): void {
    this.clearWsConnectTimeout();
    this.stopPingLoop();
    if (this.ws) {
      const stale = this.ws;
      this.ws = null;
      try {
        stale.close();
      } catch {
        // ignore
      }
    }
    this.useHttpTransport = true;
    if (!this.httpConnId) {
      this.httpConnId = `http_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
    if (!this.httpPollTimer) {
      this.httpPollTimer = setInterval(() => {
        const mp = useMultiplayerStore.getState();
        if (
          this.pendingQueue.length > 0 ||
          Boolean(mp.room) ||
          mp.isLobbyModalOpen
        ) {
          void this.flushHttpRpc();
        }
      }, 550);
    }
    void this.flushHttpRpc();
  }

  private async flushHttpRpc(disconnect = false): Promise<void> {
    if (this.httpInFlight && !disconnect) return;
    this.httpInFlight = true;
    const batch = disconnect
      ? []
      : this.pendingQueue.splice(0, this.pendingQueue.length);
    try {
      const res = await fetch('/api/multiplayer/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connId: this.httpConnId,
          messages: batch,
          ...(disconnect ? { disconnect: true } : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        ok?: boolean;
        connId?: string;
        messages?: ServerToClientMessage[];
      };
      if (typeof data.connId === 'string') {
        this.httpConnId = data.connId;
      }
      if (!disconnect) {
        useMultiplayerStore.setState({
          connectionStatus: 'CONNECTED',
          errorMessage: null,
        });
      }
      if (Array.isArray(data.messages)) {
        for (const srvMsg of data.messages) {
          this.handleServerMessage(srvMsg);
        }
      }
    } catch {
      if (!disconnect) {
        // Put unsent auth/action messages back at the head of queue
        if (batch.length > 0) {
          this.pendingQueue.unshift(...batch);
        }
        useMultiplayerStore.setState({
          connectionStatus: 'ERROR',
          errorMessage:
            'Sunucuyla bağlantı kurulamadı. Lütfen tekrar deneyin.',
        });
      }
    } finally {
      this.httpInFlight = false;
    }
  }

  private ensureConnected(): void {
    if (this.useHttpTransport) {
      void this.flushHttpRpc();
      return;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.intentionalClose = false;
    useMultiplayerStore.setState((s) => ({
      connectionStatus:
        s.connectionStatus === 'RECONNECTING' ? 'RECONNECTING' : 'CONNECTING',
      errorMessage: null,
    }));

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.getWsUrl());
    } catch {
      this.activateHttpFallback();
      return;
    }
    this.ws = ws;

    this.clearWsConnectTimeout();
    this.wsConnectTimeout = setTimeout(() => {
      this.wsConnectTimeout = null;
      if (this.ws === ws && ws.readyState !== WebSocket.OPEN) {
        this.activateHttpFallback();
      }
    }, 1800);

    ws.onopen = () => {
      this.clearWsConnectTimeout();
      this.reconnectAttempts = 0;
      useMultiplayerStore.setState({
        connectionStatus: 'CONNECTED',
        errorMessage: null,
      });

      // If we have an active room & in-memory sessionToken, ALWAYS re-authenticate
      // before flushing queued chat/ping/game actions (unless queue already holds an auth message).
      const mp = useMultiplayerStore.getState();
      const hasAuthInQueue = this.pendingQueue.some(
        (m) =>
          m.type === 'room:create' ||
          m.type === 'room:join' ||
          m.type === 'room:reconnect'
      );
      if (mp.room?.roomCode && mp.sessionToken && !hasAuthInQueue) {
        ws.send(
          JSON.stringify({
            type: 'room:reconnect',
            roomCode: mp.room.roomCode,
            sessionToken: mp.sessionToken,
          } satisfies ClientToServerMessage)
        );
      }

      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const nextMsg = this.pendingQueue.shift()!;
        ws.send(JSON.stringify(nextMsg));
      }

      this.startPingLoop();
    };

    ws.onmessage = (event) => {
      let parsed: ServerToClientMessage;
      try {
        parsed = JSON.parse(String(event.data)) as ServerToClientMessage;
      } catch {
        return;
      }
      this.handleServerMessage(parsed);
    };

    ws.onclose = () => {
      this.clearWsConnectTimeout();
      this.stopPingLoop();
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.intentionalClose) return;

      // If WebSocket closed while messages (like room:create / room:join) are still waiting, switch to HTTP RPC fallback immediately!
      if (this.pendingQueue.length > 0) {
        this.activateHttpFallback();
        return;
      }

      const mp = useMultiplayerStore.getState();
      if (mp.room?.roomCode && mp.sessionToken && this.reconnectAttempts < 8) {
        const delayMs = Math.min(8000, 1000 * Math.pow(2, this.reconnectAttempts));
        this.reconnectAttempts += 1;
        useMultiplayerStore.setState({ connectionStatus: 'RECONNECTING' });
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          this.ensureConnected();
        }, delayMs);
      } else {
        useMultiplayerStore.setState({
          connectionStatus: mp.room ? 'ERROR' : 'IDLE',
          errorMessage: mp.room
            ? 'Sunucu bağlantısı kesildi. Yeniden bağlanılamadı.'
            : null,
        });
      }
    };

    ws.onerror = () => {
      // onclose / wsConnectTimeout handles fallback or reconnect cleanly
    };
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'ping',
            clientTime: Date.now(),
          } satisfies ClientToServerMessage)
        );
      }
    }, 12_000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(msg: ClientToServerMessage): void {
    if (this.useHttpTransport) {
      this.pendingQueue.push(msg);
      void this.flushHttpRpc();
      return;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return;
    }
    this.pendingQueue.push(msg);
    this.ensureConnected();
  }

  private applyFullSnapshot(
    snapshot: SyncedWorldSnapshot,
    yourNationId?: string
  ): void {
    const features = getCachedFeaturesForMode(snapshot.gameMode);
    const current = useGameStore.getState();
    const activeNationId = yourNationId || current.playerNationId;
    const playerNation = snapshot.nations[activeNationId];
    const capitalId =
      playerNation?.capitalTerritoryId ||
      Object.values(snapshot.territories).find((t) => t.ownerId === activeNationId)
        ?.id ||
      null;

    useGameStore.setState({
      screenState: 'PLAYING',
      gameMode: snapshot.gameMode,
      playerNationId: activeNationId,
      worldSeed: snapshot.worldSeed,
      features,
      nations: snapshot.nations,
      territories: snapshot.territories,
      relations: snapshot.relations,
      wars: snapshot.wars,
      battles: snapshot.battles,
      movements: snapshot.movements,
      seaArmies: snapshot.seaArmies,
      navalFleets: snapshot.navalFleets,
      navalBattles: snapshot.navalBattles,
      newsEvents: snapshot.newsEvents,
      diplomaticEnvoys: snapshot.diplomaticEnvoys,
      warJustifications: snapshot.warJustifications,
      tick: snapshot.tick,
      hour: snapshot.hour,
      speed: snapshot.speed,
      pendingWarMove: null,
      pendingWarDeclarationTargetId: null,
      activeCrisis: null,
      activeSuccession: null,
      activeTacticalBattle: null,
      incomingDiplomaticOffer: null,
      incomingDiplomaticOffers: [],
      pendingEnemyPeaceDictate: null,
      activeSupplyOverflowAlert: null,
      activeEnemyWarJustificationAlert: null,
      campaignOutcome: null,
      ...(yourNationId
        ? {
            selectedTerritoryId: capitalId,
            selectedSeaArmyId: null,
            selectedNavalFleetId: null,
            armyOrderSourceId: null,
            seaArmyOrderSourceId: null,
            navalFleetOrderSourceId: null,
            timelapse: createInitialTimelapse({
              gameMode: snapshot.gameMode,
              playerNationId: activeNationId,
              nations: snapshot.nations,
              territories: snapshot.territories,
              tick: snapshot.tick,
            }),
          }
        : {}),
    });
  }

  private applyWorldDelta(delta: SyncedWorldDelta): void {
    const current = useGameStore.getState();
    const patch: Partial<ReturnType<typeof useGameStore.getState>> = {
      tick: delta.tick,
      hour: delta.hour,
      speed: delta.speed,
    };

    if (delta.nations) {
      patch.nations = { ...current.nations, ...delta.nations };
    }
    if (delta.territories) {
      patch.territories = { ...current.territories, ...delta.territories };
      const overflowAlert = detectPlayerSupplyOverflowTransition({
        prevTerritories: current.territories,
        nextTerritories: patch.territories,
        playerNationId: current.playerNationId,
        nations: patch.nations || current.nations,
        tick: delta.tick,
        gameMode: current.gameMode,
      });
      if (overflowAlert) {
        patch.activeSupplyOverflowAlert = overflowAlert;
      }
    }
    if (delta.relations) {
      patch.relations = { ...current.relations, ...delta.relations };
    }
    if (delta.wars !== undefined) patch.wars = delta.wars;
    if (delta.battles !== undefined) patch.battles = delta.battles;
    if (delta.movements !== undefined) patch.movements = delta.movements;
    if (delta.seaArmies !== undefined) patch.seaArmies = delta.seaArmies;
    if (delta.navalFleets !== undefined) patch.navalFleets = delta.navalFleets;
    if (delta.navalBattles !== undefined) patch.navalBattles = delta.navalBattles;
    if (delta.newsEvents !== undefined) patch.newsEvents = delta.newsEvents;
    if (delta.diplomaticEnvoys !== undefined) {
      patch.diplomaticEnvoys = delta.diplomaticEnvoys;
    }
    if (delta.warJustifications !== undefined) {
      patch.warJustifications = delta.warJustifications;
      const prevIds = new Set((current.warJustifications || []).map((j) => j.id));
      const newEnemyThreat = delta.warJustifications.find(
        (j) =>
          j.targetNationId === current.playerNationId && !prevIds.has(j.id)
      );
      if (newEnemyThreat) {
        const nationsMap = patch.nations || current.nations;
        const attNat = nationsMap[newEnemyThreat.attackerId];
        if (attNat) {
          sound.playWarHorn();
          patch.activeEnemyWarJustificationAlert = {
            id: `enemy_wj_alert_${newEnemyThreat.id}`,
            justificationId: newEnemyThreat.id,
            attackerNationId: attNat.id,
            attackerNationName: attNat.name,
            attackerFlagCode: attNat.flagCode || attNat.id,
            attackerColor: attNat.color,
            targetNationId: newEnemyThreat.targetNationId,
            startedTick: newEnemyThreat.startedTick,
            readyTick: newEnemyThreat.readyTick,
            durationDays: newEnemyThreat.durationDays,
            createdAtMs: Date.now(),
          };
        }
      }
    }

    useGameStore.setState(patch);
    useMultiplayerStore.setState((s) =>
      s.room
        ? {
            room: {
              ...s.room,
              tick: delta.tick,
              hour: delta.hour,
              speed: delta.speed,
              pausedReason: delta.pausedReason,
            },
          }
        : {}
    );
  }

  private handleServerMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'pong': {
        const rtt = Math.max(1, Date.now() - msg.clientTime);
        useMultiplayerStore.setState({ latencyMs: rtt });
        return;
      }

      case 'room:joined': {
        useMultiplayerStore.setState({
          seat: msg.seat,
          sessionToken: msg.sessionToken,
          room: msg.room,
          chatMessages: msg.chatHistory,
          errorMessage: null,
          roomClosedNotice: null,
        });
        return;
      }

      case 'room:state': {
        useMultiplayerStore.setState({
          room: msg.room,
        });
        return;
      }

      case 'room:closed': {
        const wasPlaying = useMultiplayerStore.getState().isInOnlineMatch;
        this.disconnectCleanly();
        useMultiplayerStore.getState().resetSession(msg.reason);
        if (wasPlaying) {
          useGameStore.setState({
            screenState: 'TITLE_MENU',
            speed: 0,
            toastMessage: msg.reason,
          });
        }
        return;
      }

      case 'game:init': {
        const wasAlreadyInMatch = useMultiplayerStore.getState().isInOnlineMatch;
        if (!wasAlreadyInMatch) {
          sound.playTreaty();
        }
        useMultiplayerStore.setState({
          room: msg.room,
          isInOnlineMatch: true,
          isLobbyModalOpen: false,
          yourNationId: msg.yourNationId,
          partnerNationId: msg.partnerNationId,
          errorMessage: null,
        });
        this.applyFullSnapshot(
          msg.snapshot,
          wasAlreadyInMatch ? undefined : msg.yourNationId
        );
        if (!wasAlreadyInMatch) {
          // Focus camera onto the player's capital right away on initial match start
          const capId = msg.snapshot.nations[msg.yourNationId]?.capitalTerritoryId;
          const capTerr = capId ? msg.snapshot.territories[capId] : undefined;
          if (capTerr?.centroid) {
            useMultiplayerStore.getState().triggerFocusCoords(capTerr.centroid);
          }
        }
        return;
      }

      case 'game:snapshot': {
        useMultiplayerStore.setState({ room: msg.room });
        this.applyFullSnapshot(msg.snapshot);
        return;
      }

      case 'game:delta': {
        this.applyWorldDelta(msg.delta);
        return;
      }

      case 'action:feedback': {
        if (msg.toast || msg.error) {
          useGameStore.setState({ toastMessage: msg.error || msg.toast || null });
        }
        return;
      }

      case 'partner:offer': {
        sound.playDiplomaticAlert();
        useMultiplayerStore.setState({ pendingPartnerOffer: msg.offer });
        return;
      }

      case 'partner:offer_resolved': {
        sound.playTreaty();
        useMultiplayerStore.setState((s) => ({
          pendingPartnerOffer:
            s.pendingPartnerOffer?.id === msg.offerId
              ? null
              : s.pendingPartnerOffer,
        }));
        useGameStore.setState({ toastMessage: msg.summary });
        return;
      }

      case 'chat:message': {
        const mp = useMultiplayerStore.getState();
        const isFromPartner = msg.message.seat !== mp.seat;
        if (isFromPartner) {
          sound.playClick();
        }
        useMultiplayerStore.setState((s) => ({
          chatMessages: [...s.chatMessages.slice(-49), msg.message],
          unreadChatCount:
            isFromPartner && !s.isChatOpen
              ? s.unreadChatCount + 1
              : s.unreadChatCount,
        }));
        return;
      }

      case 'map:ping': {
        sound.playSelectTerritory();
        useMultiplayerStore.setState({ activeMapPing: msg.ping });
        const labelPart = msg.ping.label ? ` (${msg.ping.label})` : '';
        useGameStore.setState({
          toastMessage: `${msg.ping.senderName} haritada bir nokta işaretledi${labelPart}.`,
        });
        // Clear map ping highlight after 8 seconds
        const pingId = msg.ping.id;
        setTimeout(() => {
          useMultiplayerStore.setState((s) =>
            s.activeMapPing?.id === pingId ? { activeMapPing: null } : {}
          );
        }, 8000);
        return;
      }

      case 'error': {
        useMultiplayerStore.setState({ errorMessage: msg.message });
        if (useMultiplayerStore.getState().isInOnlineMatch) {
          useGameStore.setState({ toastMessage: msg.message });
        }
        return;
      }
    }
  }

  public async prepareSavedOnlineCampaign(
    save: OnlineCampaignSaveFile
  ): Promise<{ ok: true; saveId: string } | { ok: false; error: string }> {
    try {
      const res = await fetch('/api/multiplayer/prepare-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(save),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        saveId?: string;
        error?: string;
      };
      if (!res.ok || !data?.ok || typeof data.saveId !== 'string') {
        return {
          ok: false,
          error: data?.error || 'Kayıtlı sefer sunucuya yüklenemedi.',
        };
      }
      return { ok: true, saveId: data.saveId };
    } catch {
      return {
        ok: false,
        error: 'Sunucuya bağlanırken kayıtlı sefer yüklenemedi.',
      };
    }
  }

  public createRoom(params: {
    playerName: string;
    gameMode: GameModeId;
    nationId: string;
    coopAlliedStart: boolean;
    hostOnlySpeedControl?: boolean;
    resumeSaveId?: string;
  }): void {
    this.send({
      type: 'room:create',
      playerName: params.playerName,
      gameMode: params.gameMode,
      nationId: params.nationId,
      coopAlliedStart: params.coopAlliedStart,
      hostOnlySpeedControl: params.hostOnlySpeedControl,
      resumeSaveId: params.resumeSaveId,
    });
  }

  public joinRoom(params: {
    roomCode: string;
    playerName: string;
    nationId?: string;
  }): void {
    this.send({
      type: 'room:join',
      roomCode: params.roomCode,
      playerName: params.playerName,
      nationId: params.nationId,
    });
  }

  public updateLobby(params: {
    gameMode?: GameModeId;
    coopAlliedStart?: boolean;
    hostOnlySpeedControl?: boolean;
    nationId?: string;
    ready?: boolean;
    playerName?: string;
  }): void {
    this.send({
      type: 'room:update_lobby',
      ...params,
    });
  }

  public sendPartnerGift(goldAmount: number): void {
    this.send({
      type: 'game:action',
      action: { type: 'SEND_PARTNER_GIFT', goldAmount },
    });
  }

  public startMatch(): void {
    this.send({ type: 'room:start' });
  }

  public leaveRoom(): void {
    if (this.useHttpTransport && this.httpConnId) {
      void this.flushHttpRpc(true);
    } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' } satisfies ClientToServerMessage));
    }
    const wasPlaying = useMultiplayerStore.getState().isInOnlineMatch;
    this.disconnectCleanly();
    useMultiplayerStore.getState().resetSession(null);
    if (wasPlaying) {
      useGameStore.setState({
        screenState: 'TITLE_MENU',
        speed: 0,
      });
    }
  }

  public sendChat(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.send({ type: 'chat:send', text: trimmed });
  }

  public sendMapPing(coords: [number, number], label?: string): void {
    this.send({ type: 'map:ping', coords, label });
  }

  public respondPartnerOffer(offerId: string, accept: boolean): void {
    this.send({ type: 'partner:offer_respond', offerId, accept });
    useMultiplayerStore.setState({ pendingPartnerOffer: null });
  }

  public requestSnapshot(): void {
    this.send({ type: 'game:request_snapshot' });
  }

  private disconnectCleanly(): void {
    this.intentionalClose = true;
    this.pendingQueue = [];
    this.clearWsConnectTimeout();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.httpPollTimer) {
      clearInterval(this.httpPollTimer);
      this.httpPollTimer = null;
    }
    this.httpConnId = null;
    this.stopPingLoop();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

export const multiplayerClient = new MultiplayerClient();
