// The bot's local copy: the real code of functions/pay with Telegram and Object Storage made of memory (fakes.cjs).
//   node functions/dev/bot.mjs   → http://localhost:4396 — a chat with the bot; the panel: http://localhost:4395/app/admin/ (astro dev)
// People are made up, nothing leaves this computer. The timer runs here every few seconds instead of every minute.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { storage, telegram, initData } = require('./fakes.cjs');
const OWNER = 100, ME = 7, PORT = 4396;
Object.assign(process.env, { SITE_URL: 'https://relyzgo.ru', ALLOWED_ORIGINS: 'http://localhost:4395,http://localhost:4396', PROMO_SECRET: 'local-secret', PROMO_BUCKET: 'local', TG_BOT_TOKEN: 'local-token', TG_WEBHOOK_SECRET: 'local', TG_CHANNEL: '@relyzgo', TG_ADMIN_ID: String(OWNER) });
const s3 = storage(), tg = telegram();
tg.members.add(ME);
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith('https://storage.yandexcloud.net/local/')) return s3.fetch(u, init);
  if (u.startsWith('https://api.telegram.org/botlocal-token/')) return tg.fetch(u, init);
  throw new Error('the local copy does not go to the internet');
};
const { handler, _test } = require('../pay/index.js'), ctx = { token: { access_token: 'local' } };

// made-up people: two weeks of visits from several sources
const DAY = 86400e3, now = Date.now(), names = ['Артём', 'Лиза', 'Макс', 'Ника', 'Тимур', 'Соня', 'Глеб', 'Ева', 'Марк', 'Яна'];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < 180; i++) {
  const id = 5000 + i, at = now - Math.floor(rnd() ** 1.5 * 15 * DAY), x = rnd(), src = ['site', 'site', 'vk_ads', 'vk_ads', 'youtube', '', 'blog'][Math.floor(rnd() * 7)];
  s3.set(`crm/p/${id}`, { id, at, src, last: src || undefined, n: 1, name: names[i % 10], ...(i % 3 ? { nick: `artist_${id}` } : {}), seen: at, taps: { [['release', 'promotion', 'guide', 'calc', 'blog', 'promo'][Math.floor(rnd() * 6)]]: 1 },
    ...(x < .6 ? { sub: { on: true, at: at + 60e3, first: at + 60e3, via: 'menu' } } : x < .68 ? { sub: { on: false, at: at + 60e3, first: at + 60e3, off: at + DAY, left: 'menu' } } : {}), ...(rnd() < .05 ? { block: now } : {}) });
  if (rnd() < .08) s3.objects.set(`used/${_test.codeFor(id)}`, `inv-${i}`);
  if (rnd() < .06) tg.blocked.add(id);
}

const hook = (update) => handler({ httpMethod: 'POST', queryStringParameters: { r: 'tg' }, headers: { 'X-Telegram-Bot-Api-Secret-Token': 'local' }, body: JSON.stringify(update) }, ctx);
let n = 1;
const user = { id: ME, first_name: 'Вы', username: 'you' }, chat = { id: ME, type: 'private' };
const timer = async () => { await handler({ messages: [{ event_metadata: { event_type: 'yandex.cloud.events.serverless.triggers.TimerMessage' }, details: { payload: 'bot' } }] }, ctx).catch((e) => console.error(e)); setTimeout(timer, 5000); };
timer();

const PAGE = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>relyzgo: чат с ботом</title><style>
*{box-sizing:border-box}body{margin:0;background:#0e1621;color:#fff;font:15px/21px system-ui,'Segoe UI',sans-serif}header{position:sticky;top:0;z-index:1;padding:12px 16px;background:#17212b;font-weight:600}header small{display:block;color:#7f91a4;font-weight:400;font-size:13px;line-height:18px}
main{display:flex;flex-direction:column;gap:12px;max-width:520px;margin:0 auto;padding:16px 12px 92px}.m{max-width:min(420px,100%);align-self:flex-start;width:fit-content}.m.me{align-self:flex-end}.t{padding:9px 13px;border-radius:14px;background:#182533;white-space:pre-line;overflow-wrap:anywhere}.me .t{background:#2b5278}.m.kb{width:420px}.t a{color:#6ab3f3}.t code{color:#8fd3ff}.t img{display:block;width:calc(100% + 26px);margin:-9px -13px 9px;border-radius:14px 14px 0 0}
.r{display:flex;gap:4px;margin-top:4px}.r button,.r a{position:relative;flex:1 1 0;min-width:0;min-height:42px;padding:10px 6px;border:0;border-radius:8px;background:#1f2c3a;color:#fff;font:600 14px/20px inherit;font-family:inherit;text-align:center;text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}.r .primary{background:#2f6ea5}.r a::after{content:'↗';position:absolute;top:2px;right:6px;font-size:11px;line-height:14px}.r a.w::after{content:'▢'}
form{position:fixed;inset:auto 0 0;display:flex;gap:8px;max-width:520px;margin:0 auto;padding:12px;background:#0e1621}input{flex:1;min-width:0;height:44px;padding:0 14px;border:0;border-radius:12px;background:#17212b;color:#fff;font:16px/20px inherit;font-family:inherit;outline:0}form button{height:44px;padding:0 16px;border:0;border-radius:12px;background:#2b5278;color:#fff;font:600 15px/20px inherit;font-family:inherit}form .open{display:flex;align-items:center;flex:none;height:44px;padding:0 14px;border-radius:12px;background:#2f6ea5;color:#fff;font:600 15px/20px inherit;font-family:inherit;text-decoration:none}form button{flex:none}@media(max-width:340px){form{gap:6px;padding:12px 8px}form .open,form button{padding:0 10px;font-size:14px}input{padding:0 10px}}</style></head><body>
<header>relyzgo<small>копия на этом компьютере, сообщения никуда не уходят</small></header><main></main><form><a class="open" href="http://localhost:4395/app/?demo=code&owner" target="_blank">Открыть</a><input placeholder="Сообщение" aria-label="Сообщение"><button>Отправить</button></form><script>
const main=document.querySelector('main'),seen=new Map();let last=0;
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
function show(m){let box=seen.get(m.message_id);const fresh=!box;if(fresh){box=el('div','m');seen.set(m.message_id,box);main.append(box)}
 const k=m.reply_markup&&m.reply_markup.inline_keyboard;box.className='m'+(k?' kb':'');const t=el('div','t');t.innerHTML=m.text||m.caption||'';if(m.photo){const i=el('img');i.src=m.photo;i.alt='';t.prepend(i)}box.replaceChildren(t);
 (k||[]).forEach(r=>{const row=el('div','r');r.forEach(b=>{let e;if(b.url||b.web_app){e=el('a',(b.web_app?'w ':'')+(b.style||''),b.text);const u=b.url||b.web_app.url;e.href=b.web_app?u.replace('https://relyzgo.ru','http://localhost:4395')+'?demo=code&owner':u;e.target='_blank'}else{e=el('button',b.style||'',b.text);e.onclick=()=>post({press:b.callback_data,id:m.message_id})}row.append(e)});box.append(row)});if(fresh)scrollTo(0,document.body.scrollHeight)}
async function post(b){await fetch('/say',{method:'POST',body:JSON.stringify(b)});await pull()}
async function pull(){const a=await fetch('/new?from='+last).then(r=>r.json()).catch(()=>[]);a.forEach(([i,m])=>{last=i;show(m)})}
document.querySelector('form').onsubmit=e=>{e.preventDefault();const i=document.querySelector('input'),t=i.value.trim();if(!t)return;i.value='';const b=el('div','m me');b.append(el('div','t',t));main.append(b);post({text:t})};
post({text:'/start'});setInterval(pull,1500)</script></body></html>`;

createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost'), chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks).toString('utf8'), send = (status, text, type = 'application/json; charset=utf-8', headers = {}) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers }); res.end(text); };
  if (u.searchParams.has('r')) { const r = await handler({ httpMethod: req.method, queryStringParameters: { r: u.searchParams.get('r') }, headers: req.headers, body }, ctx); res.writeHead(r.statusCode, r.headers); return res.end(r.body); }
  if (u.pathname === '/owner') return send(200, initData({ id: OWNER, first_name: 'Владелец' }, 'local-token'), 'text/plain; charset=utf-8', { 'Access-Control-Allow-Origin': 'http://localhost:4395' });
  if (u.pathname === '/say') { const b = JSON.parse(body); await hook(b.press ? { update_id: ++n, callback_query: { id: 'x', data: b.press, from: user, message: { message_id: b.id, chat } } } : { update_id: ++n, message: { message_id: ++n, text: b.text, from: user, chat } }); return send(200, '{}'); }
  if (u.pathname === '/new') { const from = Number(u.searchParams.get('from')); return send(200, JSON.stringify(tg.sent.map((m, i) => [i + 1, m]).filter(([i, m]) => i > from && m.chat_id === ME))); }
  if (u.pathname === '/') return send(200, PAGE, 'text/html; charset=utf-8');
  send(404, '{}');
}).listen(PORT, () => console.log(`чат с ботом: http://localhost:${PORT}`));
