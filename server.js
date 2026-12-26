// CITY multiplayer server — shared room state + join snapshots
const http = require('http');
const { Server } = require('socket.io');

const MAX_PLAYERS = 8;
const MAX_ROOM_STATES = 500;
const rooms = new Map(); // room code -> { clients: Set<socket>, states: Map<socketId, state> }

const web = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end('CITY multiplayer server ishlayapti');
});

const io = new Server(web, {
  cors: { origin: '*' },
  maxHttpBufferSize: 64 * 1024,
  pingInterval: 25000,
  pingTimeout: 20000,
  transports: ['websocket', 'polling']
});

function newCode() {
  let code;
  do code = String(1000 + Math.floor(Math.random() * 9000));
  while (rooms.has(code));
  return code;
}

function cleanState(d, id) {
  if (!d || typeof d !== 'object') return null;
  if (![d.x, d.z, d.a].every(Number.isFinite)) return null;
  const state = {
    id,
    n: String(d.n || 'O‘yinchi').slice(0, 14),
    x: Math.max(-100000, Math.min(100000, d.x)),
    z: Math.max(-100000, Math.min(100000, d.z)),
    a: d.a,
    g: d.g === 'woman' ? 'woman' : 'man',
    t: d.t ? 1 : 0,
    c: Number.isInteger(d.c) && d.c >= 0 && d.c <= 3 ? d.c : -1,
    k: Array.isArray(d.k) ? d.k.slice(0, 3).map(v => Number(v) || 0) : null,
    q: Number(d.q) || 0,
    e: Array.isArray(d.e) ? d.e.slice(0, 60) : [],
    h: Number.isFinite(d.h) ? d.h : null,
    updatedAt: Date.now()
  };
  return state;
}

io.on('connection', socket => {
  const q = socket.handshake.query || {};
  const requested = String(q.room || '');
  let code = requested;

  if (q.new === '1' || q.new === 1 || !code || (code === '4826' && !rooms.has(code))) {
    const want = code === '4826' ? '4826' : String(q.want || '');
    code = /^\d{4}$/.test(want) && !rooms.has(want) ? want : newCode();
    rooms.set(code, { clients: new Set(), states: new Map() });
  }

  const room = rooms.get(code);
  const reject = reason => {
    socket.emit('xato', reason);
    socket.disconnect(true);
  };

  if (!room) return reject(4004);
  if (room.clients.size >= MAX_PLAYERS) return reject(4008);

  room.clients.add(socket);
  socket.join(code);

  // Send the join acknowledgement first, then a snapshot of everyone already present.
  socket.emit('m', { hello: socket.id, room: code });
  for (const [id, state] of room.states) {
    if (id !== socket.id) socket.emit('m', state);
  }

  socket.on('m', data => {
    const state = cleanState(data, socket.id);
    if (!state) return;

    // Keep the latest state so new arrivals see existing players immediately.
    room.states.set(socket.id, state);
    if (room.states.size > MAX_ROOM_STATES) {
      const oldest = [...room.states.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt)[0];
      if (oldest) room.states.delete(oldest[0]);
    }

    // Reliable room broadcast: clients need the latest state, not lossy volatile packets.
    socket.to(code).emit('m', state);
  });

  socket.on('disconnect', () => {
    room.clients.delete(socket);
    room.states.delete(socket.id);
    socket.to(code).emit('m', { bye: 1, id: socket.id });
    if (room.clients.size === 0) rooms.delete(code);
  });
});

const PORT = Number(process.env.PORT) || 3000;
web.listen(PORT, () => console.log(`CITY server listening on ${PORT}`));
