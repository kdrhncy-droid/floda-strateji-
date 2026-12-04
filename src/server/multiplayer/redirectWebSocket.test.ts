import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import test from 'node:test';
import WebSocket from 'ws';
import type { ClientToServerMessage, ServerToClientMessage, SyncedWorldSnapshot } from '../../multiplayer/protocol';

class Client {
  private readonly messages: ServerToClientMessage[] = [];
  private readonly listeners = new Set<() => void>();
  constructor(readonly socket: WebSocket) {
    socket.on('message', data => {
      this.messages.push(JSON.parse(data.toString()) as ServerToClientMessage);
      for (const listener of this.listeners) listener();
    });
  }
  send(message: ClientToServerMessage) { this.socket.send(JSON.stringify(message)); }
  waitFor<T extends ServerToClientMessage['type']>(type: T, predicate: (m: Extract<ServerToClientMessage, {type: T}>) => boolean = () => true): Promise<Extract<ServerToClientMessage, {type: T}>> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.listeners.delete(check); reject(new Error(`Timeout waiting for ${type}`)); }, 25000);
      const check = () => {
        const index = this.messages.findIndex(m => m.type === type && predicate(m as Extract<ServerToClientMessage, {type: T}>));
        if (index < 0) return;
        const [message] = this.messages.splice(index, 1);
        clearTimeout(timer); this.listeners.delete(check);
        resolve(message as Extract<ServerToClientMessage, {type: T}>);
      };
      this.listeners.add(check); check();
    });
  }
}

async function availablePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No TCP port');
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return address.port;
}

test('two real WebSocket clients receive the same authorized march redirect', { timeout: 90000 }, async () => {
  const port = await availablePort();
  const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: process.cwd(), env: { ...process.env, NODE_ENV: 'production', PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', data => { output += data.toString(); });
  server.stderr.on('data', data => { output += data.toString(); });
  const sockets: WebSocket[] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error(`Server startup timeout: ${output}`)), 25000);
      const onData = () => { if (/listening|running|localhost|0\.0\.0\.0/i.test(output)) { clearTimeout(deadline); resolve(); } };
      server.stdout.on('data', onData);
      server.on('exit', code => { clearTimeout(deadline); reject(new Error(`Server exited ${code}: ${output}`)); });
    });
    const connect = async () => {
      const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`); sockets.push(socket);
      await new Promise<void>((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
      return new Client(socket);
    };
    const host = await connect(); const guest = await connect();
    host.send({ type: 'room:create', playerName: 'Host', gameMode: 'EMPIRES_1440', nationId: '792', coopAlliedStart: false });
    const joined = await host.waitFor('room:joined');
    guest.send({ type: 'room:join', roomCode: joined.room.roomCode, playerName: 'Guest', nationId: '250' });
    await guest.waitFor('room:joined');
    guest.send({ type: 'room:update_lobby', ready: true });
    await host.waitFor('room:state', m => Boolean(m.room.guest?.ready));
    host.send({ type: 'room:start' });
    const initial = (await host.waitFor('game:init')).snapshot;
    await guest.waitFor('game:init');
    host.send({ type: 'game:action', action: { type: 'SET_SPEED', speed: 0 } });
    await host.waitFor('game:delta', m => m.delta.speed === 0);
    await guest.waitFor('game:delta', m => m.delta.speed === 0);

    const territories: SyncedWorldSnapshot['territories'] = initial.territories;
    const source = Object.values(territories).find(t => t.ownerId === '792' && t.garrison >= 1000 && t.neighbors.some(id => territories[id]?.ownerId === '792'));
    assert.ok(source, 'expected a friendly garrison and neighboring province');
    const destination = source.neighbors.find(id => territories[id]?.ownerId === '792')!;
    host.send({ type: 'game:action', action: { type: 'ARMY_MOVE', fromId: source.id, toId: destination, moveRatio: 0.5 } });
    const marchDelta = await host.waitFor('game:delta', m => Boolean(m.delta.movements?.some(x => x.ownerId === '792' && x.fromTerritoryId === source.id && x.toTerritoryId === destination)));
    const march = marchDelta.delta.movements!.find(m => m.ownerId === '792' && m.fromTerritoryId === source.id && m.toTerritoryId === destination)!;
    await guest.waitFor('game:delta', m => Boolean(m.delta.movements?.some(x => x.id === march.id)));
    guest.send({ type: 'game:action', action: { type: 'REDIRECT_MARCH', movementId: march.id, targetId: source.id } });
    assert.ok((await guest.waitFor('action:feedback', m => Boolean(m.error))).error);
    host.send({ type: 'game:action', action: { type: 'REDIRECT_MARCH', movementId: march.id, targetId: source.id } });
    const matches = (m: Extract<ServerToClientMessage, { type: 'game:delta' }>) => Boolean(m.delta.movements?.some(x => x.id === march.id && x.finalDestinationId === source.id));
    const hostDelta = await host.waitFor('game:delta', matches);
    const guestDelta = await guest.waitFor('game:delta', matches);
    const hm = hostDelta.delta.movements!.find(m => m.id === march.id)!;
    const gm = guestDelta.delta.movements!.find(m => m.id === march.id)!;
    assert.deepEqual(hm, gm);
    assert.equal(hm.troops, march.troops);
    assert.equal(hm.toTerritoryId, source.id);
  } finally {
    for (const socket of sockets) socket.terminate();
    server.kill('SIGTERM');
    await new Promise<void>(resolve => { if (server.exitCode !== null) resolve(); else server.once('exit', () => resolve()); });
  }
});
