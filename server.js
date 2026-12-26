// CITY o'yini uchun multiplayer server
const http = require('http');
const { WebSocketServer } = require('ws');
const MAX = 8;               // bitta xonadagi o'yinchilar soni
const rooms = new Map();     // kod -> Set(ulanishlar)

const web = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('CITY server ishlayapti');
});
const wss = new WebSocketServer({ server: web, maxPayload: 2048 });
// sekin internetli o'yinchida xabarlar to'planib qolmasin ('bye' va 'hello' doim yuboriladi)
const send = (ws, d) => ws.readyState === 1 && (d.x === undefined || ws.bufferedAmount < 16000) && ws.send(JSON.stringify(d));
const yangiKod = () => {
  let k;
  do k = String(1000 + Math.floor(Math.random() * 9000)); while (rooms.has(k));
  return k;
};

wss.on('connection', (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  let kod = q.get('room');
  if (q.has('new')) {
    // o'yinchi avvalgi kodini so'rasa va u bo'sh bo'lsa, o'sha kod beriladi
    const want = q.get('want');
    kod = /^\d{4}$/.test(want) && !rooms.has(want) ? want : yangiKod();
    rooms.set(kod, new Set());
  }
  const room = rooms.get(kod);
  if (!room) return ws.close(4004);
  if (room.size >= MAX) return ws.close(4008);
  ws.id = Math.random().toString(36).slice(2, 10);
  ws.alive = true;
  room.add(ws);
  send(ws, { hello: ws.id, room: kod });

  ws.on('pong', () => (ws.alive = true));
  ws.on('error', () => {});
  ws.on('message', m => {
    let d;
    try { d = JSON.parse(m); } catch { return; }
    if (!d || ![d.x, d.z, d.a].every(Number.isFinite)) return;
    const out = { id: ws.id, n: String(d.n || '').slice(0, 14), x: d.x, z: d.z, a: d.a,
      g: d.g === 'woman' ? 'woman' : 'man', t: d.t ? 1 : 0 };
    room.forEach(o => o !== ws && send(o, out));
  });
  ws.on('close', () => {
    room.delete(ws);
    room.forEach(o => send(o, { bye: 1, id: ws.id }));
    if (!room.size) rooms.delete(kod);
  });
});

// uzilib qolgan ulanishlarni tozalash
setInterval(() => wss.clients.forEach(ws => {
  if (!ws.alive) return ws.terminate();
  ws.alive = false;
  ws.ping();
}), 30000);

web.listen(process.env.PORT || 3000, () => console.log('CITY server ishga tushdi'));
