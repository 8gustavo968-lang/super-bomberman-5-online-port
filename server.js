// Super Bomberman 5 — servidor das salas online (Render grátis ou PC).
// Sem dependências: só Node.js >= 18.
//
// Modo Render (padrão, sem SITE_CODE): página de status na raiz, /healthz
// pra acordar/health check e WebSocket das salas. NÃO serve arquivo nenhum
// (nem ROM, nem zip) — o site fica no GitHub Pages e cada jogador carrega
// a própria ROM no aparelho.
//   PORT é a porta que o Render manda em process.env.PORT.
//
// Modo PC privado (com SITE_CODE definido, ex.: LIGAR-NO-PC.bat): mantém o
// comportamento antigo — site local atrás do código de entrada.
const http = require('http'), fs = require('fs'), path = require('path'),
      crypto = require('crypto'), os = require('os');
const PORT = process.env.PORT || 8080;
const PRIVATE = !!process.env.SITE_CODE;
const SITE_CODE = (process.env.SITE_CODE || '').toUpperCase();
const ROOT = __dirname;
const MIME = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css',
  '.json':'application/json','.wasm':'application/wasm','.data':'application/octet-stream',
  '.smc':'application/octet-stream','.png':'image/png','.md':'text/plain; charset=utf-8'};
const tokens = new Set();
function authed(req){const c = req.headers.cookie || '';const m = c.match(/bm5=([a-f0-9]+)/);
  return m && tokens.has(m[1])}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  // Health check / acordar o Render: responde sempre, com CORS pro site do Pages.
  if (url.pathname === '/healthz' || url.pathname === '/api/ping') {
    res.writeHead(200, {'Content-Type':'application/json',
      'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
    res.end(JSON.stringify({ok:true, service:'bomberman5-salas', rooms:rooms.size}));
    return;
  }
  // Lobby: lista das salas PÚBLICAS (privadas nunca aparecem aqui).
  if (url.pathname === '/api/rooms') {
    res.writeHead(200, {'Content-Type':'application/json',
      'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
    res.end(JSON.stringify({ok:true, rooms:publicRooms()}));
    return;
  }
  if (!PRIVATE) {
    // Render: só a página de status. Nenhum arquivo do repositório é servido.
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    res.end(statusPage());
    return;
  }
  /* ----- modo PC privado (comportamento antigo) ----- */
  if (url.pathname === '/api/check' && req.method === 'POST') {let b = '';
    req.on('data', d => b += d);req.on('end', () => {
      let code = '';try{code = (JSON.parse(b).code || '').toUpperCase().trim()}catch(e){}
      if (code === SITE_CODE) {const t = crypto.randomBytes(16).toString('hex');tokens.add(t);
        res.writeHead(200, {'Content-Type':'application/json',
          'Set-Cookie':'bm5=' + t + '; Path=/; HttpOnly; SameSite=Lax'});
        res.end('{"ok":true}');}
      else {res.writeHead(403, {'Content-Type':'application/json'});res.end('{"ok":false}');}});
    return;}
  if (!authed(req)) {res.writeHead(401, {'Content-Type':'text/html; charset=utf-8'});
    res.end(gatePage());return;}
  let p = decodeURIComponent(url.pathname);if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || p.startsWith('/testes')) {res.writeHead(403);res.end();return;}
  fs.readFile(file, (e, d) => {if (e) {res.writeHead(404);res.end('não achei');return;}
    res.writeHead(200, {'Content-Type':MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control':'no-cache'});res.end(d);});
});

function statusPage(){return `<!doctype html><html lang="pt-BR">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>💣 Servidor das salas — Super Bomberman 5</title>
<body style="margin:0;background:#0b0b18;color:#fff;font-family:system-ui;display:grid;place-items:center;min-height:100dvh;text-align:center;padding:20px">
<div><div style="font-size:64px">💣</div>
<h1>Servidor das salas no ar! 🎉</h1>
<p>Este é só o servidor das salas online (até 5 jogadores + fila).<br>
O jogo fica no site do GitHub Pages — cada jogador carrega a própria ROM.</p>
<p style="color:#ffd23f">Se você acabou de abrir esta página, o servidor acordou. ✅<br>
Agora volta pro site do jogo, cola este endereço no campo do servidor e cria a sala.</p>
<p style="opacity:.7" class="small">Salas abertas agora: ${rooms.size}</p>
</div></body></html>`}

function gatePage(){return `<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>💣 Área privada</title><body style="margin:0;background:#0b0b18;color:#fff;font-family:system-ui;display:grid;place-items:center;min-height:100dvh;text-align:center">
<div><div style="font-size:64px">💣</div><h1>Site privado</h1><p>Digite o código de entrada que o dono te passou.</p>
<input id="c" placeholder="CÓDIGO" style="font-size:22px;text-align:center;text-transform:uppercase;padding:12px;border-radius:12px;border:2px solid #ffd23f;background:#16162b;color:#fff">
<br><br><button onclick="go()" style="font-size:20px;padding:12px 28px;border-radius:12px;border:0;background:#ffd23f;font-weight:700">Entrar</button>
<p id="e" style="color:#ff6b6b"></p></div><script>
async function go(){const r=await fetch('/api/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:document.getElementById('c').value})});
if(r.ok)location.reload();else document.getElementById('e').textContent='Código errado 😕'}
document.getElementById('c').addEventListener('keydown',e=>{if(e.key==='Enter')go()});
const q=new URLSearchParams(location.search).get('code');if(q){document.getElementById('c').value=q;go()}
</script></body></html>`}

/* ---------- WebSocket mínimo (sem dependências) ---------- */
// Protocolo (mesmo do site): create/join -> created/joined/badCode/roster;
// input/state/announce são retransmitidos pra sala; wantState pede o estado
// ao dono da sala. Até 5 jogadores; do 6º em diante, fila de espectadores
// que assume automaticamente quando alguém sai.
const rooms = new Map(); // code -> {code,name,public,members:[{id,name,ws,player}]} player 0..4 ou -1
function publicRooms(){return [...rooms.values()].filter(r => r.public).map(r => ({
  code:r.code, name:r.name, host:r.members[0] ? r.members[0].name : '',
  players:r.members.filter(m => m.player >= 0).length,
  total:r.members.length}))}
let nextId = 1;
const MAX_PAYLOAD = 4 * 1024 * 1024; // estado do jogo em base64 cabe folgado
function wsSend(ws, obj){if (ws.destroyed) return;const data = Buffer.from(JSON.stringify(obj));
  let head;if (data.length < 126) head = Buffer.from([0x81, data.length]);
  else if (data.length < 65536) {head = Buffer.alloc(4);head[0] = 0x81;head[1] = 126;
    head.writeUInt16BE(data.length, 2);}
  else {head = Buffer.alloc(10);head[0] = 0x81;head[1] = 127;
    head.writeBigUInt64BE(BigInt(data.length), 2);}
  try{ws.write(Buffer.concat([head, data]))}catch(e){}}
function roster(room){return room.members.map(m => ({id:m.id, name:m.name, player:m.player}))}
function broadcast(room, obj, exceptId){
  for (const m of room.members) if (m.id !== exceptId) wsSend(m.ws, obj);}
function recompute(room){let p = 0;
  for (const m of room.members) m.player = p < 5 ? p++ : -1;
  broadcast(room, {t:'roster', members:roster(room)});}

server.on('upgrade', (req, socket) => {
  if (PRIVATE && !authed(req)) {socket.destroy();return;}
  const key = req.headers['sec-websocket-key'];if (!key) {socket.destroy();return;}
  const accept = crypto.createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n' +
    'Connection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  let buf = Buffer.alloc(0), frags = [], fragBytes = 0;
  const me = {id:nextId++, name:'Jogador', ws:socket, player:-1, room:null};
  // keepalive: ping a cada 30s mantém a conexão (e o Render acordado na partida)
  const ping = setInterval(() => {try{socket.write(Buffer.from([0x89, 0]))}catch(e){}}, 30000);
  socket.on('data', chunk => {buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const fin = !!(buf[0] & 0x80), op = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) {if (buf.length < 4) return;len = buf.readUInt16BE(2);off = 4;}
      else if (len === 127) {if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));off = 10;}
      if (len > MAX_PAYLOAD) {socket.destroy();return;}
      const maskOff = off;if (masked) off += 4;
      if (buf.length < off + len) return;
      let payload = Buffer.from(buf.slice(off, off + len));
      if (masked) {const mask = buf.slice(maskOff, maskOff + 4);
        for (let i = 0;i < payload.length;i++) payload[i] ^= mask[i % 4];}
      buf = buf.slice(off + len);
      if (op === 8) {socket.end();return;}
      if (op === 9) {try{socket.write(Buffer.from([0x8a, 0]))}catch(e){}continue;}
      if (op === 10) continue; // pong
      if (op === 0 || op === 1 || op === 2) { // texto (aceita fragmentado)
        frags.push(payload);fragBytes += payload.length;
        if (fragBytes > MAX_PAYLOAD) {socket.destroy();return;}
        if (!fin) continue;
        const full = Buffer.concat(frags);frags = [];fragBytes = 0;
        let msg;try{msg = JSON.parse(full.toString())}catch(e){continue}
        handle(me, msg);
      }
    }});
  let cleaned = false;
  const cleanup = () => {if (cleaned) return;cleaned = true;clearInterval(ping);
    if (me.room) {const room = me.room;me.room = null;
      room.members = room.members.filter(m => m !== me);
      if (!room.members.length) rooms.delete(room.code);
      else {recompute(room);broadcast(room, {t:'left', name:me.name});}}};
  socket.on('close', cleanup);socket.on('error', cleanup);
  socket.on('end', () => {cleanup();socket.destroy()});
});

function genCode(){const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';let c = '';
  for (let i = 0;i < 6;i++) c += A[Math.floor(Math.random() * A.length)];return c}
function leaveRoom(me){if (!me.room) return;const room = me.room;me.room = null;
  room.members = room.members.filter(m => m !== me);
  if (!room.members.length) rooms.delete(room.code);
  else {recompute(room);broadcast(room, {t:'left', name:me.name});}}
function handle(me, msg){
  if (!msg || typeof msg.t !== 'string') return;
  if (msg.t === 'list') { // lobby das salas públicas (sem entrar em nenhuma)
    wsSend(me.ws, {t:'rooms', rooms:publicRooms()});return;}
  if (msg.t === 'create') {leaveRoom(me);
    let code = genCode();while (rooms.has(code)) code = genCode();
    const isPublic = !!msg.public;
    const room = {code, public:isPublic, members:[me],
      name:String(msg.roomName || '').trim().slice(0, 30) ||
        (isPublic ? 'Sala de ' + String(msg.name || 'Jogador').slice(0, 20) : 'Sala privada')};
    me.room = room;me.name = String(msg.name || 'Dono da sala').slice(0, 20);
    rooms.set(code, room);recompute(room);
    wsSend(me.ws, {t:'created', code, public:isPublic, roomName:room.name,
      myId:me.id, members:roster(room)});return;}
  if (msg.t === 'join') {leaveRoom(me);
    const code = String(msg.code || '').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) {wsSend(me.ws, {t:'badCode'});return;}
    me.room = room;me.name = String(msg.name || 'Jogador').slice(0, 20);
    room.members.push(me);recompute(room);
    wsSend(me.ws, {t:'joined', code, public:room.public, roomName:room.name,
      myId:me.id, members:roster(room)});
    broadcast(room, {t:'entered', name:me.name}, me.id);
    // pede o estado atual pro dono (primeiro da sala) sincronizar quem chegou
    if (room.members[0] && room.members[0] !== me)
      wsSend(room.members[0].ws, {t:'wantState', to:me.id});
    return;}
  if (!me.room) return;
  if (msg.t === 'leave') {leaveRoom(me);return;}
  if (msg.t === 'input') { // só jogador (0..4) manda input, e só do seu boneco
    if (me.player < 0 || msg.player !== me.player) return;
    if (!Number.isInteger(msg.id) || msg.id < 0 || msg.id > 11) return;
    broadcast(me.room, {t:'input', player:msg.player, id:msg.id, down:!!msg.down}, me.id);
    return;}
  if (msg.t === 'state' || msg.t === 'resync') { // estado do host: pra um ou pra todos
    if (typeof msg.data !== 'string') return;
    const out = {t:'state', data:msg.data};
    if (msg.to) {const dest = me.room.members.find(m => m.id === msg.to);
      if (dest) wsSend(dest.ws, out);}
    else broadcast(me.room, out, me.id);
    return;}
  if (msg.t === 'wantState') { // repassa o pedido ao dono da sala
    const host = me.room.members[0];
    if (host && host !== me) wsSend(host.ws, {t:'wantState', to:me.id});
    return;}
  if (msg.t === 'announce') {
    broadcast(me.room, {t:'announce', phrase:String(msg.phrase || '').slice(0, 200)}, me.id);
    return;}
}

server.listen(PORT, () => {
  if (PRIVATE) {
    console.log('💣 Bomberman 5 privado no ar!  (código do site: ' + SITE_CODE + ')');
    console.log('   Neste PC:        http://localhost:' + PORT);
    for (const list of Object.values(os.networkInterfaces()))
      for (const n of list || [])
        if (n.family === 'IPv4' && !n.internal)
          console.log('   Celular/iPhone/TV (mesmo Wi-Fi):  http://' + n.address + ':' + PORT);
    console.log('   Pra desligar: feche esta janela ou aperte Ctrl+C.');
  } else {
    console.log('💣 Servidor das salas do Bomberman 5 no ar na porta ' + PORT);
    console.log('   Status: /  •  Health check: /healthz  •  Salas: WebSocket');
  }
});
