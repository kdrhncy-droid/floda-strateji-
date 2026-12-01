import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientToServerMessage, ServerToClientMessage } from './src/multiplayer/protocol';
import {
  ClientConnection,
  MultiplayerRoomManager,
} from './src/server/multiplayerRoomManager';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_WS_PAYLOAD_BYTES = 64 * 1024;
const HEARTBEAT_INTERVAL_MS = 45_000;

function isAllowedWebSocketOrigin(req: http.IncomingMessage): boolean {
  const originHeader = req.headers.origin;
  if (!originHeader) {
    // Allow non-browser / direct same-host tooling upgrades when Origin is omitted
    return true;
  }
  let originHost = '';
  try {
    originHost = new URL(originHeader).host.toLowerCase();
  } catch {
    return false;
  }

  const candidateHosts = new Set<string>();
  const rawHost = req.headers.host;
  if (typeof rawHost === 'string' && rawHost.trim()) {
    candidateHosts.add(rawHost.trim().toLowerCase());
  }
  const forwardedHost = req.headers['x-forwarded-host'];
  if (typeof forwardedHost === 'string') {
    for (const part of forwardedHost.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) candidateHosts.add(cleaned);
    }
  }
  if (candidateHosts.size === 0) return true;
  return candidateHosts.has(originHost);
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  const roomManager = new MultiplayerRoomManager({ autoTickEnabled: true });

  app.post(
    '/api/multiplayer/prepare-save',
    express.json({ limit: '6mb' }),
    (req, res) => {
      const result = roomManager.registerPreparedSave(req.body);
      if (!result.ok) {
        res.status(400).json(result);
        return;
      }
      res.status(200).json(result);
    }
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: IS_PROD ? 'production' : 'development',
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/api/multiplayer/status', (_req, res) => {
    res.json({
      ok: true,
      ...roomManager.getStats(),
    });
  });

  const server = http.createServer(app);

  // Authoritative 2-Player Multiplayer WebSocket endpoint at /ws
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  const aliveMap = new WeakMap<WebSocket, boolean>();

  server.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/ws') {
      // Let any other upgrade (e.g. Vite HMR if ever enabled) pass through or close cleanly
      return;
    }

    if (!isAllowedWebSocketOrigin(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    aliveMap.set(ws, true);
    const connId = crypto.randomBytes(12).toString('hex');

    const clientConn: ClientConnection = {
      id: connId,
      send(msg: ServerToClientMessage) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(msg));
        }
      },
    };

    ws.on('pong', () => {
      aliveMap.set(ws, true);
    });

    ws.on('message', (rawData) => {
      aliveMap.set(ws, true);
      let parsed: unknown;
      try {
        const text =
          typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        parsed = JSON.parse(text);
      } catch {
        clientConn.send({
          type: 'error',
          code: 'INVALID_JSON',
          message: 'Geçersiz mesaj formatı.',
        });
        return;
      }

      if (!parsed || typeof parsed !== 'object' || typeof (parsed as { type?: unknown }).type !== 'string') {
        clientConn.send({
          type: 'error',
          code: 'INVALID_PAYLOAD',
          message: 'Eksik mesaj tipi.',
        });
        return;
      }

      roomManager.handleMessage(clientConn, parsed as ClientToServerMessage);
    });

    ws.on('close', () => {
      roomManager.handleDisconnect(clientConn);
    });

    ws.on('error', () => {
      roomManager.handleDisconnect(clientConn);
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveMap.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveMap.set(ws, false);
      ws.ping();
    }
  }, HEARTBEAT_INTERVAL_MS);
  heartbeat.unref?.();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/|ws\b).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Floda Server] Listening on http://0.0.0.0:${PORT} (${
        IS_PROD ? 'prod' : 'dev'
      }) · WS /ws ready`
    );
  });

  const shutdown = () => {
    clearInterval(heartbeat);
    roomManager.dispose();
    wss.close();
    server.close();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('[Floda Server] Fatal startup error:', err);
  process.exit(1);
});
