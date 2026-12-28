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
//
// Página privada do dono (com PRIVATE_CODE definida no ambiente, ex.:
// Environment Variables do Render): mesmo jogo/online já com a ROM, pra
// TV sem carregar arquivo. A ROM é ENVIADA pelo dono uma vez e fica só
// em MEMÓRIA (nunca em disco/repo); se o servidor dormir/reiniciar, a
// página pede o envio de novo. Sem PRIVATE_CODE, a rota responde 404.
// O código nunca fica no código-fonte nem no repositório.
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


/* ---------- página privada do dono (PRIVATE_CODE no ambiente) ---------- */
const PRIV_CODE = process.env.PRIVATE_CODE || '';
const PRIV_ON = PRIV_CODE.length >= 8; // sem código forte definido: desligada (404)
let privRom = null; // {buf,name,at} — SÓ em memória, nunca em disco/repo
const privTokens = new Set();
const loginFails = new Map(); // ip -> [timestamps] (anti força-bruta simples)
const ROM_MAX = 8 * 1024 * 1024;
function sha256(x){return crypto.createHash('sha256').update(String(x)).digest()}
function codeOk(c){return PRIV_ON && !!c &&
  crypto.timingSafeEqual(sha256(c), sha256(PRIV_CODE))}
function cookieVal(req, name){const m = (req.headers.cookie || '')
  .match(new RegExp('(?:^|;\\s*)' + name + '=([a-f0-9]+)'));return m && m[1]}
function privAuthed(req, url){
  if (!PRIV_ON) return false;
  const k = url.searchParams.get('k');
  if (k && codeOk(k)) return 'code';
  const t = cookieVal(req, 'bm5priv');
  if (t && privTokens.has(t)) return 'cookie';
  if (codeOk(req.headers['x-private-code'])) return 'header';
  return false;
}
function grantPriv(req, res){
  const t = crypto.randomBytes(32).toString('hex');
  privTokens.add(t);
  if (privTokens.size > 50) privTokens.delete(privTokens.values().next().value);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', 'bm5priv=' + t +
    '; Path=/privado; HttpOnly; SameSite=Lax; Max-Age=2592000' + secure);
}
function clientIp(req){return String(req.headers['x-forwarded-for'] || '')
  .split(',')[0].trim() || req.socket.remoteAddress || '?'}
function noteFail(req){const ip = clientIp(req), now = Date.now();
  const arr = (loginFails.get(ip) || []).filter(t => now - t < 600000);
  arr.push(now);loginFails.set(ip, arr);return arr.length}
function tooManyFails(req){const now = Date.now();
  return (loginFails.get(clientIp(req)) || []).filter(t => now - t < 600000).length >= 20}
function escHtml(x){return String(x || '').replace(/&/g,'&amp;').replace(/</g,'&lt;')
  .replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
const PRIV_HEADERS = {'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow',
  'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
function privPage(title, body){return `<!doctype html><html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>${title}</title><style>
*{box-sizing:border-box}body{margin:0;background:#0b0b18;color:#fff;font-family:system-ui,sans-serif;
display:grid;place-items:center;min-height:100dvh;text-align:center;padding:4vh 5vw}
.card{max-width:760px;width:100%}h1{color:#ffd23f;font-size:40px}
p{font-size:19px;line-height:1.6}.small{font-size:16px;color:#bbb}
input,button{font-size:24px;padding:16px 20px;border-radius:12px;margin:8px 0;width:100%}
input{background:#16162b;color:#fff;border:2px solid #44447a;text-align:center}
button{background:#23234a;color:#fff;border:1px solid #44447a;cursor:pointer}
button:focus,input:focus{outline:5px solid #ffd23f;outline-offset:2px}
button:focus{background:#ffd23f;color:#111;font-weight:700}
#msg{color:#ffd23f;min-height:1.6em}
</style></head><body><div class="card">${body}</div>
<script>
// D-pad da TV: setas movem o foco, OK/Enter confirma (nativo)
addEventListener('keydown',function(e){
  if(!/^Arrow/.test(e.key))return;
  var els=[].slice.call(document.querySelectorAll('button,input'))
    .filter(function(el){return el.getClientRects().length});
  var i=els.indexOf(document.activeElement);
  var n=(e.key==='ArrowDown'||e.key==='ArrowRight')?i+1:i-1;
  if(els[n]){e.preventDefault();els[n].focus()}});
</script></body></html>`}
function loginPage(err){return privPage('🔐 Área privada', `
<div style="font-size:64px">💣</div><h1>Área privada</h1>
<p>Digite o <b>código privado</b> (8 ou mais letras/números — não é o código da sala, que tem 6) pra entrar no jogo já com a ROM.</p>
${err ? '<p id="msg">Código errado 😕 confere e tenta de novo.</p>' : ''}
<form method="POST" action="/privado/login">
<input name="code" type="password" autocomplete="current-password"
 placeholder="CÓDIGO PRIVADO (8+)" autofocus>
<button type="submit">▶️ Entrar</button></form>
<p class="small">Dica pra TV: salve esta página nos favoritos já com o código
no endereço (?k=SEU-CÓDIGO) pra entrar direto pelo controle.</p>`)}
function uploadPage(){const cur = privRom ?
  `<p>ROM guardada agora: <b>${escHtml(privRom.name)}</b>
   (${(privRom.buf.length/1048576).toFixed(1)} MB). Enviar outra troca a atual.</p>` : '';
  return privPage('📂 Enviar a ROM', `
<div style="font-size:64px">💣</div><h1>Enviar a ROM uma vez</h1>
<p>O navegador <b>não consegue procurar os arquivos da TV sozinho</b> —
é só tocar no botão grande aqui embaixo e escolher o arquivo
(.smc, .sfc ou .zip, até 8 MB). 📁</p>
<p class="small">🔎 No seletor de arquivos, procure por <b>Bomberman</b>,
<b>Super Bomberman 5</b> ou <b>rom</b>.</p>
<p class="small">📱 <b>Jeito mais fácil:</b> abra esta mesma página privada
no <b>celular</b> e envie a ROM por lá — a TV percebe sozinha e abre o
jogo pronta, sem você tocar em nada nela. Depois do primeiro envio, a
ROM fica guardada no navegador da TV e abre direto nas próximas vezes,
mesmo se o servidor dormir. 🎉</p>
${cur}
<label id="pick" tabindex="0" role="button" style="display:block;background:#ffd23f;color:#111;font-weight:700;font-size:30px;padding:26px 20px;border-radius:16px;cursor:pointer;margin:14px 0">
📁 Enviar a ROM do jogo
<input type="file" id="f" accept=".smc,.sfc,.zip" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">
</label>
<p id="chosen" class="small"></p>
<button id="go" style="font-size:28px;padding:22px">📤 Enviar e jogar</button>
${privRom ? '<button id="del">🗑️ Apagar a ROM da memória</button>' : ''}
<p id="msg"></p>
<script>
var k=new URLSearchParams(location.search).get('k');
var suffix=k?'?k='+encodeURIComponent(k):'';
var msg=document.getElementById('msg'),fileEl=document.getElementById('f');
var pick=document.getElementById('pick');
pick.addEventListener('keydown',function(e){
  if(e.key==='Enter'||e.key===' '){e.preventDefault();fileEl.click()}});
fileEl.addEventListener('change',function(){
  var f=fileEl.files[0];
  document.getElementById('chosen').textContent=f?
    ('Arquivo escolhido: '+f.name+' — agora toque em 📤 Enviar e jogar'):'';
  if(f)document.getElementById('go').focus()});
function idbSave(blob,name){return new Promise(function(res){
  try{var rq=indexedDB.open('bm5-privado',1);
    rq.onupgradeneeded=function(){rq.result.createObjectStore('rom')};
    rq.onsuccess=function(){try{var tx=rq.result.transaction('rom','readwrite');
      tx.objectStore('rom').put({blob:blob,name:name,at:Date.now()},'atual');
      tx.oncomplete=function(){res(true)};tx.onerror=function(){res(false)}}
      catch(e){res(false)}};
    rq.onerror=function(){res(false)}}catch(e){res(false)}})}
document.getElementById('go').onclick=async function(){
  var f=fileEl.files[0];
  if(!f){msg.textContent='Toque no botão amarelo 📁 e escolha o arquivo primeiro';pick.focus();return}
  if(!/\.(smc|sfc|zip)$/i.test(f.name)){msg.textContent='Só aceito .smc, .sfc ou .zip 😕';return}
  if(f.size>8*1024*1024){msg.textContent='Arquivo grande demais (máximo 8 MB) 😕';return}
  msg.textContent='Enviando '+(f.size/1048576).toFixed(1)+' MB… ⏳';
  try{
    var r=await fetch('/privado/rom'+suffix,{method:'POST',credentials:'same-origin',
      headers:{'Content-Type':'application/octet-stream',
        'X-Rom-Name':encodeURIComponent(f.name)},body:f});
    var d=await r.json().catch(function(){return{}});
    if(r.ok&&d.ok){await idbSave(f,f.name);
      msg.textContent='ROM guardada! Abrindo o jogo… 🎉';
      location.href='/privado'+suffix}
    else msg.textContent='Não consegui guardar: '+(d.error||('erro '+r.status))+' 😕';
  }catch(e){msg.textContent='Falhou o envio, confere a internet e tenta de novo 😕'}
};
var del=document.getElementById('del');
if(del)del.onclick=async function(){
  await fetch('/privado/apagar'+suffix,{method:'POST',credentials:'same-origin'});
  location.reload()};
// se enviar pelo celular, esta tela (TV) percebe e abre o jogo sozinha
var tinhaRom=${privRom ? 'true' : 'false'};
if(!tinhaRom)setInterval(async function(){
  try{var r=await fetch('/privado/status'+suffix,{credentials:'same-origin',cache:'no-store'});
    var d=await r.json();if(d&&d.hasRom)location.href='/privado'+suffix}catch(e){}
},4000);
pick.focus();
</script>`)}
function handlePrivate(req, res, url){
  const p = url.pathname.replace(/\/+$/, '') || '/privado';
  const notFound = () => {res.writeHead(404,
    {...PRIV_HEADERS, 'Content-Type':'text/plain; charset=utf-8'});
    res.end('não achei')};
  const json = (code, obj) => {res.writeHead(code,
    {...PRIV_HEADERS, 'Content-Type':'application/json'});
    res.end(JSON.stringify(obj))};
  if (!PRIV_ON) return notFound(); // desligada: nem parece que existe
  if (tooManyFails(req)) return notFound();
  const auth = privAuthed(req, url);
  if (p === '/privado/login' && req.method === 'POST') {
    let b = '';
    req.on('data', d => {b += d; if (b.length > 4096) req.destroy()});
    req.on('end', () => {
      let code = '';
      try{code = JSON.parse(b).code || ''}catch(e){
        code = new URLSearchParams(b).get('code') || ''}
      if (codeOk(code)) {grantPriv(req, res);
        res.writeHead(303, {...PRIV_HEADERS, Location:'/privado'});res.end();}
      else {noteFail(req);
        res.writeHead(401, {...PRIV_HEADERS,
          'Content-Type':'text/html; charset=utf-8'});
        res.end(loginPage(true));}});
    return;
  }
  if (p === '/privado/status' && req.method === 'GET') {
    if (!auth) return notFound();
    return json(200, {ok:true, hasRom:!!privRom, romName:privRom?privRom.name:null});
  }
  if (p === '/privado/rom' && req.method === 'GET') {
    if (!auth || !privRom) return notFound();
    if (auth === 'code') grantPriv(req, res);
    res.writeHead(200, {...PRIV_HEADERS,
      'Content-Type':'application/octet-stream',
      'Content-Length':privRom.buf.length,
      'Content-Disposition':'inline; filename="' +
        privRom.name.replace(/[^\w.\- ]/g, '_') + '"'});
    res.end(privRom.buf);
    return;
  }
  if (p === '/privado/rom' && req.method === 'POST') {
    if (!auth) return notFound();
    let name = '';
    try{name = decodeURIComponent(req.headers['x-rom-name'] ||
      url.searchParams.get('name') || '')}catch(e){}
    name = name.split(/[\\/]/).pop().replace(/[<>"']/g, '').slice(0, 80);
    if (!/\.(smc|sfc|zip)$/i.test(name))
      return json(400, {ok:false, error:'só aceito .smc, .sfc ou .zip'});
    const chunks = [];let total = 0, refused = false;
    req.on('data', d => {total += d.length;
      if (total > ROM_MAX && !refused) {refused = true;
        json(413, {ok:false, error:'arquivo grande demais (máximo 8 MB)'});
        req.destroy();}
      else if (!refused) chunks.push(d);});
    req.on('end', () => {if (refused) return;
      const buf = Buffer.concat(chunks);
      if (!buf.length) return json(400, {ok:false, error:'arquivo vazio'});
      if (/\.zip$/i.test(name) && !(buf[0] === 0x50 && buf[1] === 0x4b))
        return json(400, {ok:false, error:'esse .zip não parece um zip de verdade'});
      privRom = {buf, name, at:Date.now()}; // só memória!
      json(200, {ok:true, size:buf.length, name});});
    return;
  }
  if (p === '/privado/apagar' && req.method === 'POST') {
    if (!auth) return notFound();
    privRom = null;
    return json(200, {ok:true});
  }
  if (p === '/privado/sw.js' && req.method === 'GET') {
    fs.readFile(path.join(ROOT, 'sw.js'), (e, d) => {
      if (e) return notFound();
      res.writeHead(200, {'Content-Type':'text/javascript',
        'Service-Worker-Allowed':'/privado','Cache-Control':'no-cache'});
      res.end(d);});
    return;}
  if (p !== '/privado' || req.method !== 'GET') return notFound();
  if (!auth) {
    if (url.searchParams.has('k')) {noteFail(req);return notFound()}
    res.writeHead(401, {...PRIV_HEADERS,
      'Content-Type':'text/html; charset=utf-8'});
    res.end(loginPage(false));
    return;
  }
  if (auth === 'code') grantPriv(req, res);
  if (url.searchParams.get('trocar') === '1') {
    res.writeHead(200, {...PRIV_HEADERS,
      'Content-Type':'text/html; charset=utf-8'});
    res.end(uploadPage());
    return;
  }
  // mesmo index.html do site público, com a ROM vindo da rota protegida
  fs.readFile(path.join(ROOT, 'index.html'), 'utf8', (e, html) => {
    if (e) {res.writeHead(500, PRIV_HEADERS);res.end('erro');return;}
    const inject = '<meta name="referrer" content="no-referrer"><script>' +
      'window.__BM5_PRIVATE__=' + JSON.stringify({
        romUrl:privRom?'/privado/rom':null, uploadUrl:'/privado?trocar=1',
        romName:privRom?privRom.name:null}) + ';</script>';
    html = html.includes('</head>') ?
      html.replace('</head>', inject + '</head>') : inject + html;
    res.writeHead(200, {...PRIV_HEADERS,
      'Content-Type':'text/html; charset=utf-8'});
    res.end(html);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  // Health check / acordar o Render: responde sempre, com CORS pro site do Pages.
  if (url.pathname === '/healthz' || url.pathname === '/api/ping') {
    res.writeHead(200, {'Content-Type':'application/json',
      'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
    res.end(JSON.stringify({ok:true, service:'bomberman5-salas', version:'3.2', rooms:rooms.size}));
    return;
  }
  // Lobby: lista das salas PÚBLICAS (privadas nunca aparecem aqui).
  if (url.pathname === '/api/rooms') {
    res.writeHead(200, {'Content-Type':'application/json',
      'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
    res.end(JSON.stringify({ok:true, version:'3.2', rooms:publicRooms()}));
    return;
  }
  if (url.pathname === '/privado' || url.pathname.startsWith('/privado/')) {
    handlePrivate(req, res, url);return;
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
// input vai como máscara completa (mask+seq, sincronização de 100ms do cliente; bit 12 = pausa) e o
// estado do dono (autoritativo, gzip em pedaços gz/i/n) é retransmitido
// pra sala; wantState pede o estado ao dono. Até 5 jogadores; do 6º em
// diante, fila de espectadores que assume quando alguém sai.
const rooms = new Map(); // code -> {code,name,public,members:[{id,name,ws,player}]} player 0..4 ou -1
function publicRooms(){return [...rooms.values()].filter(r => r.public).map(r => ({
  code:r.code, name:r.name, host:r.members[0] ? r.members[0].name : '',
  players:r.members.filter(m => m.player >= 0).length,
  total:r.members.length}))}
let nextId = 1;
/* 📺 Modo TV (espelho): TV sem ROM recebe a tela do celular.
   Sessão por código de 6 caracteres: tv + phone. O servidor só
   sinaliza (WebRTC) e repassa quadros/input — nunca guarda nada. */
const mirrors = new Map(); // code -> {code,tv,phone,lastFrameAt}
function mirrorPeer(me){const s=me.mirror;if(!s)return null;
  return s.tv===me?s.phone:s.tv}
function mirrorLeave(me,notify){
  const s=me.mirror;if(!s)return;me.mirror=null;me.mirrorRole=null;
  const peer=s.tv===me?s.phone:s.tv;
  if(s.tv===me)s.tv=null;if(s.phone===me)s.phone=null;
  if(!s.tv&&!s.phone)mirrors.delete(s.code);
  if(notify&&peer)wsSend(peer.ws,{t:'mirrorPeerLeft'});}
const MAX_PAYLOAD = 4 * 1024 * 1024; // estado do jogo em base64 cabe folgado
/* ⏱️ Anti-delay (v2.8): writableLength = bytes ainda não escoados pra
   aquele aparelho. Acima do limiar, o dado já chegaria velho: descarta
   em vez de enfileirar (máscara/quadro/som têm substituto mais novo a
   caminho — heartbeat de 300ms e quadro seguinte). Limiares antigos
   (256KB quadro / 128KB som) guardavam ~10 quadros e ~2s de som velho
   na frente da TV fraca. */
const BACKLOG_FRAME = 16384;  // v12: ~1 quadro pequeno, resto descarta  // ~1 quadro em trânsito, o resto descarta
const BACKLOG_AUDIO = 8192;   // v12: ~256ms de PCM no máximo  // som velho não espera na fila
const BACKLOG_INPUT = 8192;   // v12: máscara nova substitui  // máscara completa: a próxima substitui
const BACKLOG_STATE = 65536;  // v12: estado atrasado pula inteiro // estado periódico (1,5s): pula o inteiro
const PONG_STALE_MS = 800;    // v12: fila denunciada mais cedo   // pong mais velho que isso = fila na frente
function backedUp(member, maxBytes){
  return member.ws.writableLength > maxBytes ||
    Date.now() - (member.lastPongAt || 0) > PONG_STALE_MS;}
function wsFrame(op, data){
  let head;if (data.length < 126) head = Buffer.from([0x80|op, data.length]);
  else if (data.length < 65536) {head = Buffer.alloc(4);head[0] = 0x80|op;head[1] = 126;
    head.writeUInt16BE(data.length, 2);}
  else {head = Buffer.alloc(10);head[0] = 0x80|op;head[1] = 127;
    head.writeBigUInt64BE(BigInt(data.length), 2);}
  return Buffer.concat([head, data]);}
function wsSend(ws, obj){if (ws.destroyed) return;
  try{ws.write(wsFrame(1, Buffer.from(JSON.stringify(obj))))}catch(e){}}
function wsSendBinary(ws, buf){if (ws.destroyed) return;
  try{ws.write(wsFrame(2, buf))}catch(e){}}
/* 📤 ROM do celular pra TV (offline): TV mostra código, celular envia o
   arquivo em pedaços com confirmação; servidor só repassa, nada guardado. */
const romTransfers = new Map(); // code -> {code,tv,phone,bytes}
function romPeer(me){const t=me.romT;if(!t)return null;
  return t.tv===me?t.phone:t.tv}
function romLeave(me,notify){
  const t=me.romT;if(!t)return;me.romT=null;me.romRole=null;
  const peer=t.tv===me?t.phone:t.tv;
  if(t.tv===me)t.tv=null;if(t.phone===me)t.phone=null;
  if(!t.tv&&!t.phone)romTransfers.delete(t.code);
  if(notify&&peer)wsSend(peer.ws,{t:'romPeerLeft'});}
function roster(room){return room.members.map(m => ({id:m.id, name:m.name, player:m.player}))}
function broadcast(room, obj, exceptId){
  const frame = wsFrame(1, Buffer.from(JSON.stringify(obj)));
  for (const m of room.members)
    if (m.id !== exceptId && !m.ws.destroyed) try{m.ws.write(frame)}catch(e){}}
/* Broadcast descartável: quem está atrasado além do limiar pula ESTA
   mensagem (a próxima, mais nova, substitui). Só pra máscara completa. */
function broadcastDroppable(room, obj, exceptId, maxBacklog){
  const frame = wsFrame(1, Buffer.from(JSON.stringify(obj)));
  for (const m of room.members)
    if (m.id !== exceptId && !m.ws.destroyed && !backedUp(m, maxBacklog))
      try{m.ws.write(frame)}catch(e){}}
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
  let buf = Buffer.alloc(0), frags = [], fragBytes = 0, fragOp = 1;
  const me = {id:nextId++, name:'Jogador', ws:socket, player:-1, room:null,
    lastPongAt:Date.now() + 2000}; // carência inicial pro 1º pong
  // keepalive + medidor de fila: ping a cada 1s mantém a conexão (e o
  // Render acordado) e o pong atrasado denuncia fila velha (backedUp)
  const ping = setInterval(() => {try{socket.write(Buffer.from([0x89, 0]))}catch(e){}}, 500);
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
      const payload = buf.subarray(off, off + len);
      if (masked) {const m32 = buf.readUInt32BE(maskOff);
        let i = 0;for (;i + 4 <= payload.length;i += 4)
          payload.writeUInt32BE((payload.readUInt32BE(i) ^ m32) >>> 0, i);
        for (;i < payload.length;i++) payload[i] ^= buf[maskOff + (i % 4)];}
      buf = buf.subarray(off + len);
      if (op === 8) {socket.end();return;}
      if (op === 9) {try{socket.write(Buffer.from([0x8a, 0]))}catch(e){}continue;}
      if (op === 10) {me.lastPongAt = Date.now();continue;} // pong = fila escoou
      if (op === 0 || op === 1 || op === 2) { // texto (aceita fragmentado)
        if (op !== 0) fragOp = op;
        frags.push(payload);fragBytes += payload.length;
        if (fragBytes > MAX_PAYLOAD) {socket.destroy();return;}
        if (!fin) continue;
        const full = Buffer.concat(frags);frags = [];fragBytes = 0;
        if (fragOp === 2 && full.length && (full[0] === 1 || full[0] === 2 || full[0] === 3)) {
          handleBinary(me, full);continue;}
        let msg;try{msg = JSON.parse(full.toString())}catch(e){continue}
        handle(me, msg);
      }
    }});
  let cleaned = false;
  const cleanup = () => {if (cleaned) return;cleaned = true;clearInterval(ping);
    mirrorLeave(me,true);romLeave(me,true);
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
  if (msg.t.startsWith('mirror')) return handleMirror(me, msg);
  if (msg.t.startsWith('rom')) return handleRom(me, msg);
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
  if (msg.t === 'chat') { // bate-papo: jogador E fila conversam
    const text = String(msg.text || '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120);
    if (!text) return;
    const now = Date.now();
    me.chatTimes = (me.chatTimes || []).filter(t => now - t < 10000);
    if ((me.chatTimes.length && now - me.chatTimes[me.chatTimes.length - 1] < 600) ||
        me.chatTimes.length >= 6) { // anti-flood: 1 a cada 0,6s, máx 6 em 10s
      wsSend(me.ws, {t:'chatFlood'});return;}
    me.chatTimes.push(now);
    // repassa pra sala TODA (inclusive quem mandou) com nome e papel
    broadcast(me.room, {t:'chat', text, name:me.name, player:me.player,
      from:me.id, ts:now});
    return;}
  if (msg.t === 'input') { // só jogador (0..4) manda input, e só do seu boneco
    if (me.player < 0 || msg.player !== me.player) return;
    if (Number.isInteger(msg.mask) && msg.mask >= 0 && msg.mask <= 0x1fff) { // 12 botoes + bit 12 = pausa compartilhada (sync 100ms)
      // máscara completa dos 12 botões + sequência (formato novo, APK v2)
      broadcastDroppable(me.room, {t:'input', player:msg.player, mask:msg.mask,
        seq:Number.isInteger(msg.seq) ? msg.seq : undefined}, me.id, BACKLOG_INPUT);
      return;}
    if (!Number.isInteger(msg.id) || msg.id < 0 || msg.id > 11) return;
    broadcast(me.room, {t:'input', player:msg.player, id:msg.id, down:!!msg.down}, me.id);
    return;}
  if (msg.t === 'state' || msg.t === 'resync') { // estado autoritativo: só o dono manda
    if (me.room.members[0] !== me) return;
    if (typeof msg.data !== 'string' || msg.data.length > 512 * 1024) return;
    const out = {t:'state', data:msg.data};
    if (msg.gz) out.gz = 1;
    if (Number.isInteger(msg.i) && Number.isInteger(msg.n) &&
        msg.n > 0 && msg.n <= 200 && msg.i >= 0 && msg.i < msg.n) {
      out.i = msg.i; out.n = msg.n;}
    if (msg.to) {const dest = me.room.members.find(m => m.id === msg.to);
      if (dest) wsSend(dest.ws, out);}
    else {
      const first = !Number.isInteger(msg.i) || msg.i === 0;
      const frame = wsFrame(1, Buffer.from(JSON.stringify(out)));
      for (const m of me.room.members) {
        if (m.id === me.id || m.ws.destroyed) continue;
        if (first) m.skipState = backedUp(m, BACKLOG_STATE);
        if (!m.skipState) try{m.ws.write(frame)}catch(e){}
      }
    }
    return;}
  if (msg.t === 'wantState') { // repassa o pedido ao dono da sala
    const host = me.room.members[0];
    if (host && host !== me) wsSend(host.ws, {t:'wantState', to:me.id});
    return;}
  if (msg.t === 'announce') {
    broadcast(me.room, {t:'announce', phrase:String(msg.phrase || '').slice(0, 200)}, me.id);
    return;}
}

/* Som sem ack próprio: se o quadro parou de ser confirmado há >700ms,
   a TV/link está congestionado e PCM novo só enfileiraria atrás do velho
   (e travaria o quadro atrás dele no mesmo TCP). Descarta até o ack voltar.
   Sem nenhum ack (vídeo via WebRTC), o gate fica desligado. */
function audioStale(me){
  const s = me.mirror;
  return !!(s && s.lastAckAt && Date.now() - s.lastAckAt > 350);}
function handleMirror(me, msg){
  if (msg.t === 'mirrorCreate') { // TV: gera (ou retoma) o código
    mirrorLeave(me,true);
    let code=String(msg.code||'').toUpperCase().trim();
    let s=/^[A-Z0-9]{6}$/.test(code)?mirrors.get(code):null;
    // TV reconectando retoma o MESMO código (quem tem o código é a dona
    // da sessão); sem isso ela ganhava código novo e o celular ficava
    // preso na sessão antiga, sem controle nem som.
    if (s&&s.tv&&s.tv!==me) mirrorLeave(s.tv,false);
    if (!s){code=genCode();while(mirrors.has(code))code=genCode();
      s={code,tv:null,phone:null,lastFrameAt:0};mirrors.set(code,s);}
    s.tv=me;me.mirror=s;me.mirrorRole='tv';me.mirrorV2=msg.v===2;s.lastAckAt=0;
    if(msg.mode==='speed'||msg.mode==='quality')s.mode=msg.mode;
    wsSend(me.ws,{t:'mirrorCode',code:s.code,v:2});
    if (s.phone){wsSend(me.ws,{t:'mirrorPeer'});
      wsSend(s.phone.ws,{t:'mirrorJoined',code:s.code});} // celular reenvia tela+som
    return;}
  if (msg.t === 'mirrorJoin') { // celular: entra com o código da TV
    mirrorLeave(me,true);
    const code=String(msg.code||'').toUpperCase().trim();
    const s=mirrors.get(code);
    if (!s||!s.tv){wsSend(me.ws,{t:'mirrorBad'});return;}
    if (s.phone&&s.phone!==me) mirrorLeave(s.phone,true);
    s.phone=me;me.mirror=s;me.mirrorRole='phone';me.mirrorV2=msg.v===2;s.lastAckAt=0;
    wsSend(me.ws,{t:'mirrorJoined',code:s.code,v:2,mode:s.mode});
    wsSend(s.tv.ws,{t:'mirrorPeer'});
    return;}
  const peer=mirrorPeer(me);
  if (!me.mirror) return;
  if (msg.t === 'mirrorStop') {
    if (peer) wsSend(peer.ws,{t:'mirrorStopped'});
    mirrorLeave(me,false);return;}
  if (!peer) return;
  if (msg.t === 'mirrorSignal') { // sinalização WebRTC (SDP/ICE)
    const d=JSON.stringify(msg.data||{});
    if (d.length>65536) return;
    wsSend(peer.ws,{t:'mirrorSignal',data:msg.data});return;}
  if (msg.t === 'mirrorFrame') { // fallback: quadro JPEG celular -> TV
    if (me.mirrorRole!=='phone') return;
    if (typeof msg.data!=='string'||msg.data.length>350000) return;
    const now=Date.now();
    if (now-me.mirror.lastFrameAt<16) return; // teto ~60fps no relay
    if (backedUp(peer,BACKLOG_FRAME)) return; // TV atrasada: descarta o velho
    me.mirror.lastFrameAt=now;
    wsSend(peer.ws,{t:'mirrorFrame',data:msg.data,
      w:Math.min(1920,msg.w|0),h:Math.min(1080,msg.h|0),
      seq:msg.seq|0,ts:msg.ts|0});return;}
  if (msg.t === 'mirrorAudio') { // som do jogo celular -> TV (PCM base64)
    if (me.mirrorRole!=='phone') return;
    if (typeof msg.data!=='string'||msg.data.length>40000) return;
    if (backedUp(peer,BACKLOG_AUDIO)||audioStale(me)) return; // som velho não enfileira
    const rate=Math.min(48000,Math.max(8000,msg.rate|0||22050));
    wsSend(peer.ws,{t:'mirrorAudio',rate,data:msg.data});return;}
  if (msg.t === 'mirrorAck') {
    me.mirror.lastAckAt = Date.now();
    wsSend(peer.ws,{t:'mirrorAck',seq:msg.seq|0,ts:msg.ts|0});return;}
  if (msg.t === 'mirrorPref') {
    if (msg.mode!=='speed'&&msg.mode!=='quality') return;
    me.mirror.mode=msg.mode;
    wsSend(peer.ws,{t:'mirrorPref',mode:msg.mode});return;}
  if (msg.t === 'mirrorStat') {
    wsSend(peer.ws,{t:'mirrorStat',rtt:Math.min(5000,msg.rtt|0),
      jitter:Math.min(5000,msg.jitter|0),
      path:['host','srflx','relay'].includes(msg.path)?msg.path:undefined});return;}
  if (msg.t === 'mirrorInput') { // controle da TV -> celular
    if (me.mirrorRole!=='tv') return;
    if (!Number.isInteger(msg.mask)||msg.mask<0||msg.mask>0xfff) return;
    if (backedUp(peer,BACKLOG_INPUT)) return; // heartbeat repõe a máscara
    wsSend(peer.ws,{t:'mirrorInput',mask:msg.mask});return;}
}
/* Mídia binária do espelho (tipo 1=quadro, 2=áudio) e da ROM (3=pedaço):
   repassa cru pra quem é v2; cliente antigo recebe convertido em JSON. */
function handleBinary(me, buf){
  const type=buf[0];
  if (type===3) { // pedaço da ROM celular -> TV
    if (me.romRole!=='phone'||!me.romT) return;
    const peer=romPeer(me);if(!peer) return;
    if (buf.length>262144) return;
    me.romT.bytes+=buf.length-16;
    if (me.romT.bytes>8*1024*1024) {romLeave(me,true);return;}
    wsSendBinary(peer.ws, buf);return;}
  if (me.mirrorRole!=='phone'||!me.mirror) return;
  const peer=mirrorPeer(me);if(!peer) return;
  if (type===1) {
    if (buf.length>350000) return;
    const now=Date.now();
    if (now-me.mirror.lastFrameAt<16) return;
    if (backedUp(peer,BACKLOG_FRAME)) return; // descarta quadro velho
    me.mirror.lastFrameAt=now;
  } else if (type===2) {
    if (buf.length>40000||backedUp(peer,BACKLOG_AUDIO)||audioStale(me)) return;
  } else return;
  if (peer.mirrorV2) {wsSendBinary(peer.ws, buf);return;}
  // TV antiga: converte pra JSON/base64
  const seq=buf.readUInt32BE(1),ts=buf.readUInt32BE(5),
        w=buf.readUInt16BE(9),h=buf.readUInt16BE(11),rate=buf.readUInt16BE(13);
  const data=buf.slice(16).toString('base64');
  if (type===1) wsSend(peer.ws,{t:'mirrorFrame',data,w,h,seq,ts});
  else wsSend(peer.ws,{t:'mirrorAudio',rate:rate||22050,data});
}
function handleRom(me, msg){
  if (msg.t === 'romCreate') { // TV: gera código e espera a ROM
    romLeave(me,true);
    let code=genCode();while(romTransfers.has(code))code=genCode();
    const t={code,tv:me,phone:null,bytes:0};
    romTransfers.set(code,t);me.romT=t;me.romRole='tv';
    wsSend(me.ws,{t:'romCode',code});return;}
  if (msg.t === 'romJoin') { // celular: entra com o código da TV
    romLeave(me,true);
    const code=String(msg.code||'').toUpperCase().trim();
    const t=romTransfers.get(code);
    if (!t||!t.tv){wsSend(me.ws,{t:'romBad'});return;}
    if (t.phone&&t.phone!==me) romLeave(t.phone,true);
    t.phone=me;me.romT=t;me.romRole='phone';t.bytes=0;
    wsSend(me.ws,{t:'romJoined',code:t.code});
    wsSend(t.tv.ws,{t:'romPeer'});return;}
  const peer=romPeer(me);
  if (!me.romT) return;
  if (msg.t === 'romStop') {
    if (peer) wsSend(peer.ws,{t:'romStopped'});
    romLeave(me,false);return;}
  if (!peer) return;
  if (msg.t === 'romMeta' && me.romRole==='phone') {
    const size=msg.size|0;
    if (size<=0||size>8*1024*1024) return;
    wsSend(peer.ws,{t:'romMeta',name:String(msg.name||'rom.smc').slice(0,80),size});
    return;}
  if (msg.t === 'romAck' && me.romRole==='tv') {
    wsSend(peer.ws,{t:'romAck',got:msg.got|0});return;}
  if (msg.t === 'romDone' && me.romRole==='phone') {
    wsSend(peer.ws,{t:'romDone'});return;}
  if (msg.t === 'romSaved' && me.romRole==='tv') {
    wsSend(peer.ws,{t:'romSaved',size:msg.size|0});return;}
  if (msg.t === 'romSaveError' && me.romRole==='tv') {
    wsSend(peer.ws,{t:'romSaveError'});return;}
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
    if (PRIV_ON) console.log('   🔐 Página privada ligada (PRIVATE_CODE definida)');
    else if (PRIV_CODE) console.log('   ⚠️ PRIVATE_CODE curta demais (mín. 8): página privada DESLIGADA');
    console.log('   Status: /  •  Health check: /healthz  •  Salas: WebSocket');
  }
});
