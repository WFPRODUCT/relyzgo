'use strict';
// Local check of the bot's people, subscription, chains and mailings: `node functions/pay/crm.test.js`.
// Object Storage, Telegram and the clock are fakes: nothing is sent to anybody.
const assert = require('node:assert/strict');
const { storage, telegram, initData } = require('../dev/fakes.cjs');

Object.assign(process.env, { SITE_URL: 'https://relyzgo.ru', ALLOWED_ORIGINS: 'https://relyzgo.ru', PROMO_SECRET: 'promo-secret', PROMO_BUCKET: 'test-bucket', TG_BOT_TOKEN: 'bot-token', TG_WEBHOOK_SECRET: 'tg-secret', TG_CHANNEL: '@relyzgo', TG_ADMIN_ID: '100' });
const quiet = console.error; console.error = () => {}; console.log = ((log) => (...a) => (/^bot sender/.test(a[0]) ? null : log(...a)))(console.log);

let s3, tg, now;
global.fetch = async (url, init) => {
  const u = String(url);
  if (u.startsWith('https://storage.yandexcloud.net/test-bucket/')) return s3.fetch(u, init);
  if (u.startsWith('https://api.telegram.org/botbot-token/')) return tg.fetch(u, init);
  throw new Error(`the test went to the internet: ${u}`);
};
const { handler, _test: t } = require('./index.js');
const { crm } = t, ctx = { token: { access_token: 'iam' } };
crm.clock.now = () => now;
crm.clock.sleep = async (ms) => { now += ms; };
const MIN = 60e3, DAY = 86400e3, NOON = Date.UTC(2027, 0, 10, 9); // 12:00 in Moscow

let upd = 0;
const send = async (update) => { tg.sent.length = 0; const r = await handler({ httpMethod: 'POST', queryStringParameters: { r: 'tg' }, headers: { 'X-Telegram-Bot-Api-Secret-Token': 'tg-secret' }, body: JSON.stringify({ update_id: ++upd, ...update }) }, ctx); assert.equal(r.statusCode, 200); return tg.sent.slice(); };
const who = (id) => ({ from: { id, first_name: `Имя ${id}`, username: `user${id}` }, chat: { id, type: 'private' } });
const say = (id, text, more = {}) => send({ message: { message_id: ++upd, text, ...who(id) }, ...more });
const press = (id, data) => send({ callback_query: { id: 'c', data, from: who(id).from, message: { message_id: 5, chat: who(id).chat } } });
const person = (id) => s3.get(`crm/p/${id}`);
const timer = async () => { const r = await handler({ messages: [{ event_metadata: { event_type: 'yandex.cloud.events.serverless.triggers.TimerMessage' }, details: { trigger_id: 't', payload: 'bot' } }] }, ctx); return JSON.parse(r.body); };
/** Runs the timer every minute for a while and returns everything that went out. */
const run = async (minutes) => { tg.sent.length = 0; for (let i = 0; i < minutes; i++) { const next = now + MIN; await timer(); now = Math.max(now, next); } return tg.sent.slice(); };
const panel = async (body, id = 100, token = 'bot-token') => { const r = await handler({ httpMethod: 'POST', queryStringParameters: { r: 'admin' }, headers: { origin: 'https://relyzgo.ru' }, body: JSON.stringify({ initData: initData({ id }, token), ...body }) }, ctx); return [r.statusCode, JSON.parse(r.body)]; };
const fresh = (opts) => { s3 = storage(opts); tg = telegram(); now = NOON; crm.reset(); };
const people = (n, from = 1000, sub = {}) => { for (let i = 0; i < n; i++) { const id = from + i; s3.set(`crm/p/${id}`, { id, at: now - DAY, src: '', n: 1, name: `Имя ${id}`, seen: now - DAY, sub: { on: true, at: now - DAY, first: now - DAY, via: 'menu', ...sub } }); } };
const msg = { text: 'Новый совет: **обложка** <3000', button: 'Читать', url: 'https://relyzgo.ru/blog/' };
const mail = (id, more = {}) => panel({ action: 'mail', id, msg, ...more });
const result = (id) => s3.get(`crm/b/${id}.run`);
const twice = (sent) => { const seen = sent.map((m) => `${m.chat_id}|${m.text || m.caption}`); return seen.length - new Set(seen).size; };

const tests = {
  async 'people and where they came from'() {
    await say(1, '/start vk_ads'); await say(1, '/start site'); await say(2, '/start'); await say(3, 'Вопрос');
    assert.deepEqual([person(1).src, person(1).last, person(1).n, person(1).nick], ['vk_ads', 'site', 2, 'user1'], 'the first source stays, the last one is kept beside it');
    assert.deepEqual([person(2).src, person(2).n, person(3).n], ['', 1, 0]);
    await say(2, '/start youtube'); assert.deepEqual([person(2).src, person(2).last], ['', 'youtube'], 'who came without a mark is not moved to a later source');
    await say(3, '/start tiktok'); assert.equal(person(3).src, 'tiktok', 'the first /start counts even after a message');
    // Telegram repeats an update: counted once
    await say(1, '/start x', { update_id: 777 }); await say(1, '/start x', { update_id: 777 }); assert.equal(person(1).n, 3);
    await say(4, '/start <script>'); assert.equal(person(4).src, '', 'a strange mark is not kept');
    await press(1, 's:release'); await press(1, 's:release'); assert.equal(person(1).taps.release, 2);
    assert.equal(person(1).sub, undefined, '/start subscribes nobody');
  },
  async 'many updates of one person at once lose nothing'() {
    await Promise.all([say(1, '/start vk'), press(1, 's:blog'), press(1, 's:calc'), press(1, 'sub'), press(1, 's:guide')]);
    assert.deepEqual([person(1).n, Object.keys(person(1).taps).sort(), person(1).sub.on], [1, ['blog', 'calc', 'guide'], true]);
  },
  async 'subscribe and unsubscribe'() {
    let out = await press(1, 'tips');
    assert.equal(out[0].method, 'editMessageText'); assert.ok(out[0].text.includes('рекламные предложения') && out[0].text.includes('/soglasie/'));
    out = await press(1, 'sub'); assert.ok(out[0].text.startsWith('Готово, вы подписаны')); assert.deepEqual([person(1).sub.on, person(1).sub.at, !!person(1).sub.v], [true, now, true]);
    const at = now; now += MIN; await press(1, 'sub'); assert.equal(person(1).sub.at, at, 'a second press changes nothing');
    out = await press(1, 'tips'); assert.ok(out[0].text.includes('Вы подписаны'));
    out = await press(1, 'off:abc123'); assert.deepEqual([out[0].method, person(1).sub.on, person(1).sub.left], ['sendMessage', false, 'abc123']);
    out = await press(1, 'off:abc123'); assert.ok(out[0].text.startsWith('Вы отписались'));
    await press(1, 'sub'); out = await say(1, '/stop'); assert.ok(out[0].text.startsWith('Вы отписались')); assert.equal(person(1).sub.on, false);
    out = await say(9, '/stop'); assert.ok(out[0].text.startsWith('Вы отписались'));
    // the storage is away: never «готово» for what was not saved, the menu still answers
    s3.down = true;
    out = await press(1, 'sub'); assert.ok(out[0].text.startsWith('Не получилось сохранить'));
    out = await say(1, '/stop'); assert.ok(out[0].text.startsWith('Не получилось отписать'));
    out = await say(5, '/start'); assert.ok(out[0].text.startsWith('Здравствуйте'));
  },
  async 'the offer under a promo code only for those who are not subscribed'() {
    tg.members.add(1);
    let out = await say(1, '/start site'); assert.equal(out[0].reply_markup.inline_keyboard[0][0].callback_data, 'tips'); assert.equal(person(1).src, 'site');
    await press(1, 'sub'); out = await say(1, '/promo'); assert.equal(out[0].reply_markup, undefined);
  },
  async 'only «Приложение» has an icon: no other button leads out of the chat'() {
    tg.members.add(1); let all = [];
    for (const id of [1, 2, 100]) { for (const c of ['/start', '/start site', '/promo', '/tips', '/help', '/admin', '/stop']) all.push(...await say(id, c)); for (const d of ['menu', 'app', 'admin', 'tips', 'sub', 'off:menu', 'promo', 'check', 'ask', 'manager', 's:release', 's:promotion', 's:guide', 's:calc', 's:blog']) all.push(...await press(id, d)); }
    const buttons = all.flatMap((m) => m.reply_markup?.inline_keyboard.flat() || []);
    assert.ok(buttons.length > 50); for (const b of buttons) if (b.web_app) assert.deepEqual([b.text, b.web_app.url], ['Приложение', 'https://relyzgo.ru/app/']); else assert.deepEqual(Object.keys(b).filter((k) => !['text', 'callback_data', 'style'].includes(k)), [], b.text);
  },
  async 'opening the app is counted as a visit'() {
    const open = async (id, token) => (await handler({ httpMethod: 'POST', queryStringParameters: { r: 'app' }, headers: {}, body: JSON.stringify({ initData: initData({ id, first_name: 'Ан' }, token) }) }, ctx)).statusCode;
    assert.equal(await open(1, 'bot-token'), 200); assert.equal(person(1).taps.app, 1); assert.equal(await open(2, 'other-token'), 403); assert.ok(!person(2));
  },
  async 'the panel is only for the owner'() {
    for (const [id, token] of [[1, 'bot-token'], [100, 'other-token']]) assert.deepEqual(await panel({ action: 'state' }, id, token), [404, { error: 'not found' }]);
    assert.equal((await panel({ action: 'state' }))[0], 200);
    assert.deepEqual((await panel({ action: 'mail', id: 'aaaaaa', msg }, 1))[0], 404); assert.equal(s3.get('crm/b/aaaaaa.json'), null);
    s3.down = true; const r = await panel({ action: 'state' }); assert.deepEqual([r[0], !!r[1].error], [502, true]);
  },
  async 'wrong messages are refused with words'() {
    for (const bad of [{ text: '' }, { text: 'я'.repeat(4097) }, { text: 'я'.repeat(1025), photo: 'https://relyzgo.ru/og.png' }, { text: 'a', button: 'Да' }, { text: 'a', url: 'https://x.ru' }, { text: 'a', button: 'Да', url: 'http://x.ru' }, { text: 'a', button: 'Да', url: 'javascript:alert(1)' }, { text: 'a', button: 'Очень длинный текст ссылки, который не поместится в строку', url: 'https://x.ru' }]) {
      const r = await panel({ action: 'mail', id: 'aaaaaa', msg: bad }); assert.deepEqual([r[0], typeof r[1].error], [400, 'string'], JSON.stringify(bad).slice(0, 60));
    }
    assert.equal((await mail('../used'))[0], 400); assert.equal((await mail('aaaaaa', { at: now - DAY }))[0], 400);
    assert.equal(s3.get('crm/b/aaaaaa.json'), null);
  },
  async 'a mailing goes once to every subscriber and to nobody else'() {
    people(45); people(3, 2000, { on: false }); s3.set('crm/p/3000', { id: 3000, at: now, n: 1, src: '' }); people(1, 4000); s3.set('crm/p/4000', { ...person(4000), block: 1 });
    await mail('mail01'); await mail('mail01'); // a double press
    const out = await run(3);
    assert.equal(out.length, 45); assert.equal(twice(out), 0); assert.ok(out.every((m) => m.chat_id >= 1000 && m.chat_id < 1045));
    assert.equal(out[0].text, 'Новый совет: <b>обложка</b> &lt;3000\n\n<a href="https://relyzgo.ru/blog/?utm_source=telegram&amp;utm_medium=bot&amp;utm_campaign=mail01"><b>Читать →</b></a>');
    assert.deepEqual(out[0].reply_markup.inline_keyboard, [[{ text: 'Отписаться', callback_data: 'off:mail01' }]]);
    assert.deepEqual([result('mail01').ok, result('mail01').total, !!result('mail01').done], [45, 45, true]);
    assert.equal((await run(5)).length, 0, 'a finished mailing stays finished');
    assert.equal((await mail('mail01'))[0], 409, 'a mailing that went cannot be changed');
  },
  async 'not faster than Telegram allows'() {
    people(200); await mail('mail01');
    const at = []; tg.answer = (m) => { if (m === 'sendMessage') at.push(now); };
    await run(4);
    assert.equal(at.length, 200);
    for (const x of at) assert.ok(at.filter((y) => y >= x && y < x + 1000).length <= 20);
  },
  async 'set for later, moved, stopped before the start'() {
    people(5); await mail('mail01', { at: now + 60 * MIN });
    assert.equal((await run(30)).length, 0);
    await mail('mail01', { at: now + 60 * MIN, msg: { text: 'Другой текст' } });
    assert.equal((await run(50)).length, 0);
    const out = await run(15); assert.deepEqual([out.length, out[0].text], [5, 'Другой текст']);
    await mail('mail02', { at: now + 10 * MIN }); await panel({ action: 'stop', id: 'mail02' });
    assert.equal((await run(20)).length, 0);
    await mail('mail03', { draft: true }); assert.equal((await run(5)).length, 0, 'a draft waits');
    assert.equal((await panel({ action: 'drop', id: 'mail03' }))[0], 200); assert.equal(s3.get('crm/b/mail03.json'), null);
    assert.equal((await panel({ action: 'drop', id: 'mail01' }))[0], 409);
  },
  async 'stopped halfway'() {
    people(100); await mail('mail01'); let n = 0;
    tg.answer = async (m) => { if (m === 'sendMessage' && ++n === 30) await panel({ action: 'stop', id: 'mail01' }); };
    await run(5); assert.equal(n, 40, 'the batch in the air ends, the next one does not begin');
    assert.ok(result('mail01').stop);
  },
  async 'who unsubscribes during a mailing gets nothing more'() {
    people(60); await mail('mail01'); let left = false;
    tg.answer = async (m) => { if (m === 'sendMessage' && !left) { left = true; await crm.subscribe({ id: 1055 }, false, 'stop'); } };
    const out = await run(3); assert.ok(!out.some((m) => m.chat_id === 1055)); assert.deepEqual([result('mail01').ok, result('mail01').skip], [59, 1]);
  },
  async 'who blocked the bot is marked and left alone until they return'() {
    people(3); tg.blocked.add(1001); await mail('mail01'); await run(2);
    assert.deepEqual([result('mail01').ok, result('mail01').blocked, !!person(1001).block], [2, 1, true]);
    await mail('mail02'); tg.sent.length = 0; let tried = 0; tg.answer = (m, b) => { if (b.chat_id === 1001) tried++; }; await run(2); assert.equal(tried, 0);
    tg.blocked.clear(); await say(1001, '/start'); assert.equal(person(1001).block, undefined); await mail('mail03'); assert.equal((await run(2)).length, 3);
    // Telegram tells it at once
    await send({ my_chat_member: { chat: { id: 1002, type: 'private' }, from: { id: 1002 }, new_chat_member: { status: 'kicked' } } }); assert.ok(person(1002).block);
    await send({ my_chat_member: { chat: { id: 1002, type: 'private' }, from: { id: 1002 }, new_chat_member: { status: 'member' } } }); assert.equal(person(1002).block, undefined);
  },
  async '429: waits as long as Telegram says and sends to everybody once'() {
    people(50); await mail('mail01'); let n = 0, until = 0; const early = [];
    tg.answer = (m) => { if (m !== 'sendMessage') return null; if (now < until) early.push(now); if (++n > 25 && n <= 32) { until = now + 90e3; return { status: 429, body: { ok: false, error_code: 429, description: 'Too Many Requests: retry after 90', parameters: { retry_after: 90 } } }; } return null; };
    const out = await run(8);
    assert.deepEqual([out.length, twice(out), result('mail01').ok, result('mail01').lost], [50, 0, 50, 0]);
    assert.ok(early.every((x) => x === until - 90e3), 'only the batch that was already in the air goes on');
  },
  async 'no connection: sent later; no answer: not sent twice'() {
    people(20); await mail('mail01'); let n = 0;
    tg.answer = (m) => { if (m === 'sendMessage' && ++n <= 20) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }); };
    let out = await run(4); assert.deepEqual([out.length, result('mail01').ok], [20, 20]);
    // the message may have arrived, only the answer is lost
    await mail('mail02'); n = 0; tg.answer = (m) => { if (m === 'sendMessage' && ++n === 7) throw Object.assign(new Error('timeout'), { name: 'TimeoutError', code: 23 }); };
    await run(6); assert.deepEqual([n, result('mail02').ok, result('mail02').lost], [20, 19, 1]);
  },
  async 'Telegram is down: one batch at a time is at risk, not the whole list'() {
    people(200); await mail('mail01'); tg.answer = (m) => (m === 'sendMessage' ? { status: 502, body: { ok: false, error_code: 502, description: 'Bad Gateway' } } : null);
    await run(20); assert.ok(result('mail01').lost <= 100, `lost ${result('mail01').lost}`); tg.answer = null;
    await run(60); const r = result('mail01'); assert.equal(r.ok + r.lost, 200); assert.ok(r.done);
  },
  async 'a message Telegram refuses stops the mailing at once'() {
    people(200); await mail('mail01'); let n = 0; tg.answer = (m) => (m === 'sendMessage' && ++n ? { status: 400, body: { ok: false, error_code: 400, description: 'Bad Request: wrong file identifier' } } : null);
    await run(3); assert.equal(n, 20); assert.ok(result('mail01').error.includes('wrong file'));
    const m = (await panel({}))[1].mails[0]; assert.deepEqual([m.state, m.run.left], ['error', 180]);
  },
  async 'two timers at once: nobody gets it twice'() {
    people(120); await mail('mail01'); tg.sent.length = 0;
    const r = await Promise.all([timer(), timer(), timer()]); assert.equal(r.filter((x) => x.busy).length, 2);
    for (let i = 0; i < 4; i++) { now += MIN; await timer(); }
    assert.deepEqual([tg.sent.length, twice(tg.sent)], [120, 0]);
  },
  async 'the function dies in the middle: the batch in the air is not repeated'() {
    people(60); await mail('mail01'); let n = 0, dead = false;
    tg.answer = (m) => { if (m === 'sendMessage' && ++n === 25) { dead = true; s3.down = true; } };
    tg.sent.length = 0; await timer().catch(() => {}); assert.ok(dead);
    s3.down = false; tg.answer = null; now += 2 * MIN; for (let i = 0; i < 4; i++) { await timer(); now += MIN; }
    const r = result('mail01'); assert.equal(twice(tg.sent), 0); assert.deepEqual([r.ok, r.lost, !!r.done], [40, 20, true]);
  },
  async 'a mailing for one source and for those who have not used the code'() {
    people(4); s3.set('crm/p/1000', { ...person(1000), src: 'vk' }); s3.set('crm/p/1001', { ...person(1001), src: 'vk' }); s3.objects.set(`used/${t.codeFor(1001)}`, 'inv-1');
    assert.equal((await panel({ action: 'count', who: {} }))[1].n, 4); assert.equal((await panel({ action: 'count', who: { src: 'vk' } }))[1].n, 2);
    assert.equal((await panel({ action: 'count', who: { src: '-' } }))[1].n, 2);
    await mail('mail01', { who: { src: 'vk', promo: 'free' } }); assert.deepEqual((await run(2)).map((m) => m.chat_id), [1000]);
  },
  async 'a chain: each step once, in order, in the daytime'() {
    people(2); // subscribed before the chain
    const steps = [{ id: 'step01', delay: 0, text: 'Первое' }, { id: 'step02', delay: 1440, text: 'Второе' }, { id: 'step03', delay: 600, text: 'Третье' }];
    assert.equal((await panel({ action: 'chain', chain: { id: 'chain1', name: 'Знакомство', steps } }))[0], 200);
    await press(1, 'sub'); assert.equal((await run(5)).length, 0, 'a chain that is off sends nothing');
    await panel({ action: 'chain-on', id: 'chain1', on: true }); now += MIN; await press(2, 'sub');
    const sent = []; tg.answer = (m, b) => { if (m === 'sendMessage') sent.push([b.chat_id, b.text, new Date(now + 3 * 3600e3).getUTCHours()]); };
    await run(3 * 1440);
    assert.deepEqual(sent.map((x) => x.slice(0, 2)), [[2, 'Первое'], [2, 'Второе'], [2, 'Третье']]);
    assert.ok(sent[2][2] >= 10 && sent[2][2] < 21, `hour ${sent[2][2]}`);
    // left and came back: what was sent does not start again
    await press(2, 'off:menu'); await press(2, 'sub'); sent.length = 0; await run(10); assert.equal(sent.length, 0);
    const c = (await panel({}))[1].chains[0]; assert.deepEqual([c.steps.map((s) => s.stat.ok), c.inside], [[1, 1, 1], 0]);
  },
  async 'a chain: left, blocked, 429, no answer, changed on the way'() {
    const steps = [{ id: 'step01', delay: 0, text: 'Первое' }, { id: 'step02', delay: 30, text: 'Второе' }];
    await panel({ action: 'chain', chain: { id: 'chain1', name: 'Ц', steps } }); await panel({ action: 'chain-on', id: 'chain1', on: true }); now += 1000;
    for (const id of [1, 2, 3, 4]) await press(id, 'sub');
    let n = 0; tg.blocked.add(3);
    tg.answer = (m, b) => { if (m !== 'sendMessage') return null; if (b.chat_id === 2 && ++n === 1) return { status: 429, body: { ok: false, error_code: 429, parameters: { retry_after: 3 } } }; if (b.chat_id === 4) throw new Error('timeout'); return null; };
    let out = await run(5); assert.deepEqual(out.map((m) => m.chat_id).sort(), [1, 2]);
    assert.ok(person(3).block); assert.deepEqual(person(4).ch.chain1.d, { step01: 'lost' });
    tg.answer = null; await press(1, 'off:chain1-step01');
    // a new step between the two reaches those who are before it
    await panel({ action: 'chain', chain: { id: 'chain1', name: 'Ц', steps: [steps[0], { id: 'stepxx', delay: 10, text: 'Между' }, steps[1]] } });
    out = await run(60); assert.deepEqual([2, 4].map((id) => out.filter((m) => m.chat_id === id).map((m) => m.text)), [['Между', 'Второе'], ['Между', 'Второе']]); assert.equal(out.length, 4);
    assert.equal((await panel({}))[1].chains[0].steps[0].stat.left, 1);
  },
  async 'a chain step is not doubled by two timers or a broken storage'() {
    await panel({ action: 'chain', chain: { id: 'chain1', name: 'Ц', steps: [{ id: 'step01', delay: 0, text: 'Первое' }] } }); await panel({ action: 'chain-on', id: 'chain1', on: true }); now += 1000; await press(1, 'sub');
    // the storage falls right after the message has gone
    tg.answer = (m) => { if (m === 'sendMessage') s3.down = true; }; tg.sent.length = 0;
    await timer().catch(() => {}); s3.down = false; tg.answer = null; now += 3 * MIN; await timer(); now += MIN; await timer();
    assert.equal(tg.sent.length, 1);
  },
  async 'the numbers, with lists longer than a page'() {
    fresh({ page: 7 }); people(20); await say(1, '/start vk'); await press(1, 'sub'); await say(2, '/start vk'); await press(2, 's:blog'); s3.objects.set(`used/${t.codeFor(1)}`, 'inv');
    const a = (await panel({}))[1];
    assert.deepEqual([a.total.people, a.total.subs, a.total.paid], [22, 21, 1]);
    assert.deepEqual(a.sources, [{ src: '-', people: 20, subs: 20, paid: 0 }, { src: 'vk', people: 2, subs: 1, paid: 1 }]);
    assert.deepEqual([a.days.length, a.days[13].people, a.days[12].people, a.days[13].subs, a.taps.blog], [14, 2, 20, 1, 1]);
    // the copy for counting follows changes and is not needed to begin with
    await press(1, 'off:menu'); assert.equal((await panel({}))[1].total.subs, 20); crm.reset(); s3.objects.delete('crm/index.json'); assert.equal((await panel({}))[1].total.subs, 20);
  },
  async 'a try goes only to the owner'() {
    people(3); tg.sent.length = 0; const r = await panel({ action: 'test', msg }); assert.equal(r[0], 200); assert.deepEqual(tg.sent.map((m) => m.chat_id), [100]);
    const out = await press(100, 'off:test'); assert.ok(out[0].text.startsWith('Это проверка'));
  },
  async 'the reminders of payments keep their own timer'() {
    let asked = 0; const f = global.fetch; global.fetch = async (u, i) => { if (String(u).includes('gate.lava.top')) { asked++; return Response.json({ items: [] }); } return f(u, i); };
    const ev = (details) => ({ messages: [{ event_metadata: { event_type: 'yandex.cloud.events.serverless.triggers.TimerMessage' }, details }] });
    await handler(ev({ trigger_id: 'r' }), ctx); await handler({ messages: [{ event_metadata: { event_type: 'yandex.cloud.events.serverless.triggers.TimerMessage' } }] }, ctx); assert.equal(asked, 2);
    await handler(ev({ trigger_id: 'b', payload: 'bot' }), ctx); assert.equal(asked, 2); global.fetch = f;
  },
};

(async () => {
  let bad = 0;
  for (const [name, fn] of Object.entries(tests)) { fresh(); try { await fn(); console.log(`ok   ${name}`); } catch (e) { bad++; console.log(`FAIL ${name}\n     ${String(e.stack).split('\n').slice(0, 14).join('\n     ')}`); } }
  console.error = quiet;
  console.log(bad ? `${bad} of ${Object.keys(tests).length} failed` : `all ${Object.keys(tests).length} bot checks passed`);
  process.exit(bad ? 1 : 0);
})();
