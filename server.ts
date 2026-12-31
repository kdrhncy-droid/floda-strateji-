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
import {
  handleGeminiDiplomaticDecision,
  handleGeminiNationalDecree,
} from './src/server/geminiDiplomacyController';
import { handleGeminiVoiceTranscribe } from './src/server/voiceTranscribeController';
import { adminLabAuth, requireAdminLabAuth } from './src/server/adminLabAuth';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD =
  process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
const MAX_WS_PAYLOAD_BYTES = 64 * 1024;
const MAX_HTTP_CONNECTIONS = 128;
const HEARTBEAT_INTERVAL_MS = 45_000;

function isAllowedWebSocketOrigin(req: http.IncomingMessage): boolean {
  const originHeader = req.headers.origin;
  if (!originHeader || originHeader === 'null') {
    return true;
  }
  let originUrl: URL;
  try {
    originUrl = new URL(originHeader);
  } catch {
    return false;
  }
  const originHost = originUrl.host.toLowerCase();
  const originHostname = originUrl.hostname.toLowerCase();

  // Always allow local development and cloud preview / container proxy origins
  if (
    originHostname === 'localhost' ||
    originHostname === '127.0.0.1' ||
    originHostname === '0.0.0.0' ||
    originHostname.endsWith('.e2b.app') ||
    originHostname.endsWith('.vercel.app') ||
    originHostname.endsWith('.railway.app') ||
    originHostname.endsWith('.up.railway.app') ||
    originHostname.endsWith('.onrender.com') ||
    originHostname.endsWith('.render.com') ||
    originHostname.endsWith('.fly.dev') ||
    originHostname.endsWith('.koyeb.app') ||
    originHostname.endsWith('.run.app') ||
    originHostname.endsWith('.googleusercontent.com') ||
    originHostname.endsWith('.google.com') ||
    originHostname.endsWith('.aistudio.google.com') ||
    originHostname.endsWith('.github.dev') ||
    originHostname.endsWith('.app.github.dev')
  ) {
    return true;
  }

  const candidateHosts = new Set<string>();
  const candidateHostnames = new Set<string>();
  const addCandidate = (raw: string) => {
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned) return;
    candidateHosts.add(cleaned);
    candidateHostnames.add(cleaned.split(':')[0]);
  };

  const rawHost = req.headers.host;
  if (typeof rawHost === 'string') {
    addCandidate(rawHost);
  }
  // If reverse proxy rewrote Host to localhost/127.0.0.1, accept the browser's Origin
  if (
    candidateHostnames.has('localhost') ||
    candidateHostnames.has('127.0.0.1') ||
    candidateHostnames.has('0.0.0.0')
  ) {
    return true;
  }

  const forwardedHost = req.headers['x-forwarded-host'];
  if (typeof forwardedHost === 'string') {
    for (const part of forwardedHost.split(',')) {
      addCandidate(part);
    }
  }
  if (candidateHosts.size === 0) return true;
  return (
    candidateHosts.has(originHost) || candidateHostnames.has(originHostname)
  );
}

interface HttpVirtualConnection {
  conn: ClientConnection;
  outbox: ServerToClientMessage[];
  lastSeenAt: number;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  const roomManager = new MultiplayerRoomManager({ autoTickEnabled: true });
  const httpConnections = new Map<string, HttpVirtualConnection>();

  const pruneHttpConnections = setInterval(() => {
    const now = Date.now();
    for (const [id, entry] of httpConnections.entries()) {
      if (now - entry.lastSeenAt > 45_000) {
        httpConnections.delete(id);
        roomManager.handleDisconnect(entry.conn);
      }
    }
  }, 15_000);
  pruneHttpConnections.unref?.();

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

  app.post(
    '/api/diplomacy/voice-transcribe',
    requireAdminLabAuth,
    express.json({ limit: '4mb' }),
    (req, res) => {
      void handleGeminiVoiceTranscribe(req, res).catch((err) => {
        console.error('[Floda Server] voice-transcribe error:', err);
        if (!res.headersSent) res.status(500).json({ ok: false, error: 'Sunucu hatası.' });
      });
    }
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/admin-lab/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...adminLabAuth.getStatus(req.headers.authorization),
    });
  });

  app.post('/api/admin-lab/claim', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { passcode?: unknown };
    const result = adminLabAuth.claimFirstRunPasscode(body.passcode);
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    res.status(200).json(result);
  });

  app.post('/api/admin-lab/unlock', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as { passcode?: unknown };
    const xff = typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    // Use rightmost proxy-appended IP in production so clients cannot spoof rate limits via leftmost X-Forwarded-For
    const clientIp =
      (IS_PROD && xff.length > 0 ? xff[xff.length - 1] : req.socket.remoteAddress) ||
      'unknown';
    const result = adminLabAuth.unlockWithPasscode(body.passcode, clientIp);
    if (!result.ok) {
      res.status(result.status).json(result);
      return;
    }
    res.status(200).json(result);
  });

  app.post('/api/admin-lab/lock', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    adminLabAuth.revokeAuthorizationHeader(req.headers.authorization);
    res.status(200).json({ ok: true, unlocked: false });
  });

  app.post('/api/diplomacy/ai-decide', requireAdminLabAuth, (req, res) => {
    void handleGeminiDiplomaticDecision(req, res).catch((err) => {
      console.error('[Floda Server] ai-decide error:', err);
      if (!res.headersSent) res.status(500).json({ ok: false, error: 'Sunucu hatası.' });
    });
  });

  app.post('/api/diplomacy/ai-decree', requireAdminLabAuth, (req, res) => {
    void handleGeminiNationalDecree(req, res).catch((err) => {
      console.error('[Floda Server] ai-decree error:', err);
      if (!res.headersSent) res.status(500).json({ ok: false, error: 'Sunucu hatası.' });
    });
  });

  app.post('/api/multiplayer/rpc', (req, res) => {
    const body = (req.body || {}) as {
      connId?: unknown;
      messages?: unknown;
      disconnect?: unknown;
    };
    const suppliedId =
      typeof body.connId === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(body.connId)
        ? body.connId
        : null;
    // Only reuse an existing server-issued connId; never allow clients to pick arbitrary IDs
    let entry = suppliedId ? httpConnections.get(suppliedId) : undefined;
    let activeId = entry && suppliedId ? suppliedId : `http_${crypto.randomBytes(16).toString('hex')}`;

    if (body.disconnect === true) {
      if (entry && suppliedId) {
        httpConnections.delete(suppliedId);
        roomManager.handleDisconnect(entry.conn);
      }
      res.json({ ok: true, connId: activeId, messages: [] });
      return;
    }

    if (!entry) {
      if (httpConnections.size >= MAX_HTTP_CONNECTIONS) {
        const now = Date.now();
        for (const [id, item] of httpConnections.entries()) {
          if (now - item.lastSeenAt > 45_000) {
            httpConnections.delete(id);
            roomManager.handleDisconnect(item.conn);
          }
        }
        if (httpConnections.size >= MAX_HTTP_CONNECTIONS) {
          res.status(503).json({ ok: false, error: 'Sunucu bağlantı kapasitesi dolu.' });
          return;
        }
      }
      const outbox: ServerToClientMessage[] = [];
      const conn: ClientConnection = {
        id: activeId,
        send(msg: ServerToClientMessage) {
          outbox.push(msg);
          if (outbox.length > 120) {
            outbox.splice(0, outbox.length - 120);
          }
        },
      };
      entry = { conn, outbox, lastSeenAt: Date.now() };
      httpConnections.set(activeId, entry);
    } else {
      entry.lastSeenAt = Date.now();
    }

    const incoming = Array.isArray(body.messages) ? body.messages : [];
    for (const rawMsg of incoming) {
      if (
        rawMsg &&
        typeof rawMsg === 'object' &&
        typeof (rawMsg as { type?: unknown }).type === 'string'
      ) {
        try {
          roomManager.handleMessage(entry.conn, rawMsg as ClientToServerMessage);
        } catch (err) {
          console.error('[Floda Server] HTTP RPC message handler error:', err);
          entry.conn.send({
            type: 'error',
            code: 'INTERNAL_ERROR',
            message: 'İstek işlenirken sunucu hatası oluştu.',
          });
        }
      }
    }

    const drained = entry.outbox.splice(0, entry.outbox.length);
    res.json({
      ok: true,
      connId: activeId,
      messages: drained,
    });
  });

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

      try {
        roomManager.handleMessage(clientConn, parsed as ClientToServerMessage);
      } catch (err) {
        console.error('[Floda Server] WS message handler error:', err);
        clientConn.send({
          type: 'error',
          code: 'INTERNAL_ERROR',
          message: 'İstek işlenirken sunucu hatası oluştu.',
        });
      }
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
    const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
    if (!enableHmr) {
      const noHmrViteClientModule = `
const sheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {}) {}
`;
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(noHmrViteClientModule);
      });
    }
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server } : false,
      },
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
    clearInterval(pruneHttpConnections);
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
