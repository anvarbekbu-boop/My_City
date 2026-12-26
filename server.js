// CITY o'yini uchun multiplayer server
const http = require('http');
const { Server } = require('socket.io');   // WebSocket to'silsa, HTTP orqali ham ishlaydi
const MAX = 8;               // bitta xonadagi o'yinchilar soni
const rooms = new Map();     // kod -> Set(ulanishlar)

const web = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('CITY server ishlayapti');
});
const io = new Server(web, { cors: { origin: '*' }, maxHttpBufferSize: 8192 });
const yangiKod = () => {
  let k;
  do k = String(1000 + Math.floor(Math.random() * 9000)); while (rooms.has(k));
  return k;
};

io.on('connection', ws => {
  const q = ws.handshake.query;
  let kod = String(q.room || '');
  if (q.new) {
    const want = String(q.want || '');
    kod = /^\d{4}$/.test(want) && !rooms.has(want) ? want : yangiKod();
    rooms.set(kod, new Set());
  }
  const room = rooms.get(kod);
  const rad = c => { ws.emit('xato', c); ws.disconnect(true); };
  if (!room) return rad(4004);
  if (room.size >= MAX) return rad(4008);
  room.add(ws);
  ws.emit('m', { hello: ws.id, room: kod });

  ws.on('m', d => {
    if (!d || ![d.x, d.z, d.a].every(Number.isFinite)) return;
    const out = { id: ws.id, n: String(d.n || '').slice(0, 14), x: d.x, z: d.z, a: d.a,
      g: d.g === 'woman' ? 'woman' : 'man', t: d.t ? 1 : 0,
      c: [0, 1, 2, 3].includes(d.c) ? d.c : -1, k: Array.isArray(d.k) ? d.k.slice(0, 3).map(Number) : null,
      q: Number(d.q) || 0, e: Array.isArray(d.e) ? d.e.slice(0, 60) : [] };
    room.forEach(o => o !== ws && o.volatile.emit('m', out));
  });
  ws.on('disconnect', () => {
    room.delete(ws);
    room.forEach(o => o.emit('m', { bye: 1, id: ws.id }));
    if (!room.size) rooms.delete(kod);
  });
});

web.listen(process.env.PORT || 3000, () => console.log('CITY server ishga tushdi'));
