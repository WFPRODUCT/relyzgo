'use strict';
/*
 * The bot's people and what it sends them: who came and from where, the subscription to tips and offers, automatic chains,
 * mailings (at once or at a set time) and their numbers. Lives beside the payments in the same function and never touches them.
 *
 * Kept in the private bucket under crm/ (Object Storage, JSON):
 *   crm/p/<id>         a person: source, first and last visit, the subscription with the time of consent, block, steps of chains
 *   crm/b/<id>.json    a mailing as the owner wrote it
 *   crm/b/<id>.aud     the people it goes to, fixed when it starts
 *   crm/b/<id>.run     how far it went (only the timer writes it once it exists)
 *   crm/chains.json    the chains
 *   crm/lock.json      one sender at a time, and the time of the last run
 *   crm/index.json     a copy of all people for counting; rebuilt from crm/p/ by what changed, may be deleted at any time
 *
 * Nobody gets a message twice. Every write is conditional (If-Match / If-None-Match), so two runs cannot both take one step, and a
 * message is marked as taken BEFORE it goes to Telegram. If the function dies between the mark and the answer, or Telegram does
 * not answer in time, the message counts as «не подтверждено» and is not sent again: a lost message is better than a double one.
 * Only an answer that surely means «not sent» (429, no connection) puts it back in the queue.
 *
 * Only people who pressed «Подписаться» get mailings and chains. The subscription is read again right before each message.
 */

const PEOPLE = 'crm/p/', MAIL = 'crm/b/', CHAINS = 'crm/chains.json', LOCK = 'crm/lock.json', INDEX = 'crm/index.json';
const BATCH = 20; // messages a second: Telegram allows about 30 for the whole bot, the rest is left for its answers
const LOCK_MS = 90e3; // longer than the function may live (60 s)
const MIN = 60e3, DAY = 86400e3, MSK = 3 * 3600e3;
const CONSENT = '2027-01-03'; // the version of the words above «Подписаться»

module.exports = ({ env, tg, objectUrl, auth, adminId, siteUrl, esc, codeFor, promoOn }) => {
  // replaced in the tests
  const clock = { now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };
  const on = () => !!(env('PROMO_BUCKET') && env('TG_BOT_TOKEN'));

  // ---------- storage ----------

  const fail = (name) => Object.assign(new Error(name), { name });
  const bare = (tag) => String(tag || '').replace(/&quot;|&#34;|"|^W\//g, '');
  async function ask(key, init = {}) {
    const res = await fetch(objectUrl(key), { ...init, headers: { Authorization: auth(), ...init.headers }, signal: AbortSignal.timeout(8000) });
    if (res.status === 412 || res.status === 409) throw fail('conflict');
    if (!res.ok && res.status !== 404) { console.error('crm storage failed', init.method || 'GET', res.status); throw fail('storage'); }
    return res;
  }
  /** → { v, tag } or null. The tag goes back with the next write: it fails if somebody wrote in between. */
  async function read(key) {
    const res = await ask(key);
    if (res.status === 404) return null;
    const tag = bare(res.headers?.get?.('etag'));
    if (!tag) throw fail('storage');
    return { v: JSON.parse(await res.text()), tag };
  }
  /** tag: only over that version; no tag: only if there is no such object yet; 'any': over whatever is there. */
  async function write(key, v, tag) {
    const res = await ask(key, { method: 'PUT', body: JSON.stringify(v), headers: { 'Content-Type': 'application/json; charset=utf-8', ...(tag === 'any' ? {} : tag ? { 'If-Match': `"${tag}"` } : { 'If-None-Match': '*' }) } });
    if (res.status === 404) throw fail('conflict'); // If-Match on an object that is gone
    return bare(res.headers?.get?.('etag'));
  }
  const drop = (key) => ask(key, { method: 'DELETE' });
  async function list(prefix) {
    const out = [];
    for (let next = ''; ;) {
      const xml = await (await ask(`?list-type=2&prefix=${encodeURIComponent(prefix)}${next ? `&continuation-token=${encodeURIComponent(next)}` : ''}`)).text();
      for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) out.push({ key: /<Key>([^<]*)<\/Key>/.exec(m[1])?.[1] || '', tag: bare(/<ETag>([^<]*)<\/ETag>/.exec(m[1])?.[1]) });
      next = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? (/<NextContinuationToken>([^<]*)</.exec(xml)?.[1] || '').replace(/&amp;/g, '&') : '';
      if (!next) return out;
    }
  }
  /** Read, change, write; again if somebody was faster. change() returns false when there is nothing to write. */
  async function edit(key, change, tries = 6) {
    for (let i = 0; ; i++) {
      const was = await read(key), v = was ? was.v : {};
      if (change(v, !was) === false) return v;
      try { await write(key, v, was?.tag); return v; } catch (e) {
        if (e.name !== 'conflict' || i + 1 >= tries) throw e;
        await clock.sleep(20 + Math.random() * 60 * (i + 1));
      }
    }
  }
  /** fn over the items, n at a time, in order of the answers. */
  async function pool(items, n, fn) {
    const out = new Array(items.length);
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
    return out;
  }

  // ---------- people ----------

  const personKey = (id) => `${PEOPLE}${id}`;
  const reachable = (p) => !p.block;
  const active = (p) => !!p.sub?.on && reachable(p);

  /**
   * A person wrote to the bot or pressed something. start: the word after /start (the source of the visit; '' without one).
   * The first source stays for good, the last one is kept beside it. A repeated update is not counted twice.
   */
  function seen(user, { start, tap, update } = {}) {
    const now = clock.now();
    return edit(personKey(user.id), (p, fresh) => {
      if (!fresh && update && p.upd === update) return false;
      if (fresh) Object.assign(p, { id: user.id, at: now, src: '', n: 0 });
      p.name = String(user.first_name || '').slice(0, 64);
      if (user.username) p.nick = String(user.username).slice(0, 40); else delete p.nick;
      p.seen = now;
      if (update) p.upd = update;
      delete p.block; // they are here, so the bot is not blocked
      if (start !== undefined) {
        const src = /^[\w-]{1,64}$/.test(start) ? start.toLowerCase() : '';
        p.n = (p.n || 0) + 1;
        if (src) { if (!p.src && p.n === 1) p.src = src; p.last = src; }
      }
      if (tap) { p.taps = p.taps || {}; p.taps[tap] = (p.taps[tap] || 0) + 1; }
      return true;
    });
  }
  /** Blocked or unblocked the bot (Telegram tells it in my_chat_member, or refuses a message with 403). */
  const block = (id, yes) => edit(personKey(id), (p, fresh) => {
    if (fresh || !!p.block === yes) return false;
    if (yes) p.block = clock.now(); else delete p.block;
    return true;
  });
  /** via: where the person pressed: the menu, or the mailing or chain they left from. */
  const subscribe = (user, yes, via) => edit(personKey(user.id), (p, fresh) => {
    const now = clock.now();
    if (fresh) Object.assign(p, { id: user.id, at: now, src: '', n: 0, name: String(user.first_name || '').slice(0, 64) });
    if (!!p.sub?.on === yes) return fresh;
    p.sub = yes ? { on: true, at: now, via, v: CONSENT, first: p.sub?.first || now } : { ...p.sub, on: false, off: now, left: via };
    return true;
  });

  // all people for counting: only what changed since the last time is read again
  let memory = null;
  async function everybody() {
    const objects = await list(PEOPLE);
    if (!memory) memory = (await read(INDEX).catch(() => null))?.v || {};
    const next = {}, changed = [];
    for (const o of objects) { const id = o.key.slice(PEOPLE.length), had = memory[id]; if (had && had[0] === o.tag) next[id] = had; else changed.push(id); }
    await pool(changed, 30, async (id) => { const p = await read(personKey(id)); if (p) next[id] = [p.tag, p.v]; });
    const moved = changed.length || Object.keys(memory).length !== objects.length;
    memory = next;
    if (moved) await write(INDEX, next, 'any').catch(() => {});
    return Object.values(next).map((x) => x[1]);
  }
  const spent = async () => (promoOn() ? new Set((await list('used/')).map((o) => o.key.slice(5))) : new Set());

  // ---------- a message ----------

  const MARK = /\*\*([^*\n][^*]*?)\*\*/g; // **bold**
  const plain = (s) => String(s).replace(MARK, '$1');
  /** What the owner typed → a clean message, or the words of what is wrong. */
  function checkMessage(m) {
    const s = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, n);
    const out = { text: s(m?.text, 6000), photo: s(m?.photo, 600), button: s(m?.button, 60), url: s(m?.url, 600) };
    const max = out.photo ? 1024 : 4096, link = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };
    if (!out.text) return { error: 'Напишите текст сообщения.' };
    if (plain(out.text).length + (out.button ? out.button.length + 4 : 0) > max) return { error: out.photo ? 'С картинкой помещается до 1024 знаков. Сократите текст.' : 'Помещается до 4096 знаков. Сократите текст.' };
    if (out.photo && !link(out.photo)) return { error: 'Ссылка на картинку должна начинаться с https://' };
    if (!!out.button !== !!out.url) return { error: out.button ? 'Добавьте адрес ссылки.' : 'Добавьте текст ссылки.' };
    if (out.button.length > 40) return { error: 'Текст ссылки до 40 знаков.' };
    if (out.url && !link(out.url)) return { error: 'Адрес ссылки должен начинаться с https://' };
    return { msg: out };
  }
  /** Links to the site carry the message's name, so Metrika shows what people came from. */
  function tagged(url, tag) {
    const u = new URL(url);
    if (u.origin !== siteUrl || u.searchParams.has('utm_source')) return url;
    u.searchParams.set('utm_source', 'telegram'); u.searchParams.set('utm_medium', 'bot'); u.searchParams.set('utm_campaign', tag);
    return u.href;
  }
  function payload(chat, m, tag) {
    // the link is a line of the text: on a link button Telegram draws an icon in the corner
    const html = esc(m.text).replace(MARK, '<b>$1</b>') + (m.button ? `\n\n<a href="${esc(tagged(m.url, tag))}"><b>${esc(m.button)} →</b></a>` : '');
    const rows = [[{ text: 'Отписаться', callback_data: `off:${tag}` }]];
    return [m.photo ? 'sendPhoto' : 'sendMessage', { chat_id: chat, parse_mode: 'HTML', ...(m.photo ? { photo: m.photo, caption: html } : { text: html, link_preview_options: { is_disabled: true } }), reply_markup: { inline_keyboard: rows } }];
  }
  const NOT_SENT = /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT|ENETUNREACH|EHOSTUNREACH/;
  /** → ok | blocked | bad | again (surely not sent) | lost (nobody knows) | off (the bot's token is refused) */
  async function deliver(chat, m, tag) {
    try { await tg(...payload(chat, m, tag)); return { r: 'ok' }; } catch (e) {
      const why = String(e.why || '');
      if (e.code === 429) return { r: 'again', wait: Math.max(1, Number(e.after) || 5) * 1000 };
      if (e.code === 403 || (e.code === 400 && /chat not found|deactivated|PEER_ID_INVALID/i.test(why))) return { r: 'blocked' };
      if (e.code === 400) return { r: 'bad', why };
      if (e.code === 401 || e.code === 404) return { r: 'off', why };
      if (!e.code && NOT_SENT.test(`${e.cause?.code || ''} ${e.code || ''}`)) return { r: 'again', wait: 30e3 };
      return { r: 'lost' };
    }
  }

  // ---------- chains ----------

  /** Not at night: a step that waits an hour or more goes between 10:00 and 21:00 Moscow time. */
  function daytime(at, delay) {
    if (delay < 60) return at;
    const day = Math.floor((at + MSK) / DAY) * DAY - MSK, h = (at - day) / 3600e3;
    return h < 10 ? day + 10 * 3600e3 : h >= 21 ? day + 34 * 3600e3 : at;
  }
  /** The next step of a chain for a person: { step, due } or null. A chain is for those who subscribed after it was first turned on. */
  function nextStep(chain, p) {
    const mine = p.ch?.[chain.id];
    if (!chain.on || !active(p) || (!mine && !(p.sub.at >= chain.from))) return null;
    const done = mine?.d || {};
    let from = 0;
    chain.steps.forEach((s, i) => { if (s.id in done) from = i + 1; });
    const step = chain.steps[from];
    if (!step) return null;
    return { step, due: daytime(Math.max(mine?.at || 0, p.sub.at) + step.delay * MIN, step.delay) };
  }

  // ---------- the timer: one run a minute ----------

  /** Sends what is due for at most `budget` ms. Two runs at once are impossible: the second one sees the lock and leaves. */
  async function tick(budget = 40e3) {
    if (!on()) return { off: true };
    const begin = clock.now(), left = () => budget - (clock.now() - begin), me = `${begin}-${Math.random().toString(36).slice(2, 8)}`;
    const lock = await read(LOCK);
    if (lock && lock.v.until > begin) return { busy: true };
    let tag;
    try { tag = await write(LOCK, { ...lock?.v, until: begin + LOCK_MS, me }, lock?.tag); } catch (e) { if (e.name === 'conflict') return { busy: true }; throw e; }
    const sum = { chains: 0, mail: 0 };
    let hold = lock?.v.hold > begin ? lock.v.hold : 0;
    try {
      // the list of people is read only when there is something to send
      let all = null;
      const people = () => (all ??= everybody());
      // one pace for everything that goes out in this run
      let last = 0;
      const pace = async () => { const wait = last + 1000 - clock.now(); if (wait > 0) await clock.sleep(wait); last = clock.now(); };
      const pause = (ms) => { hold = Math.max(hold, clock.now() + ms); };
      const go = () => left() > 9000 && hold <= clock.now(); // a batch may take the whole 7 s of a hanging request
      await runChains(people, { pace, pause, go, sum });
      await runMail(people, { pace, pause, go, sum });
    } finally {
      await write(LOCK, { until: 0, last: clock.now(), hold }, tag).catch(() => {});
    }
    if (sum.chains || sum.mail) console.log('bot sender', JSON.stringify(sum));
    return sum;
  }

  async function runChains(people, { pace, pause, go, sum }) {
    const chains = ((await read(CHAINS))?.v.items || []).filter((c) => c.on);
    if (!chains.length) return;
    const now = clock.now(), due = [];
    for (const p of await people()) {
      // one message to a person in a run, even when two chains meet
      const best = chains.map((c) => ({ c, n: nextStep(c, p) })).filter((x) => x.n && x.n.due <= now).sort((a, b) => a.n.due - b.n.due)[0];
      if (best) due.push({ id: p.id, c: best.c, due: best.n.due });
    }
    due.sort((a, b) => a.due - b.due);
    while (due.length && go()) {
      await pace();
      await pool(due.splice(0, BATCH), BATCH, async ({ id, c }) => {
        let step = null, before;
        try {
          // taken before it is sent; the person is read again here, so one who has just left gets nothing
          await edit(personKey(id), (p, fresh) => {
            step = null;
            const n = fresh ? null : nextStep(c, p);
            if (!n || n.due > clock.now()) return false;
            step = n.step; before = p.ch?.[c.id]?.at;
            p.ch = p.ch || {};
            p.ch[c.id] = { at: clock.now(), d: { ...p.ch[c.id]?.d, [step.id]: 'lost' } };
            return true;
          });
        } catch { return; } // the storage is away: nothing was sent, the next run takes it
        if (!step) return;
        const res = await deliver(id, step, `${c.id}-${step.id}`);
        if (res.wait) pause(res.wait);
        if (res.r === 'off') pause(5 * MIN);
        if (res.r === 'lost') pause(MIN);
        if (res.r === 'ok') sum.chains++;
        if (res.r === 'lost') return;
        await edit(personKey(id), (p) => {
          const mine = p.ch[c.id];
          if (res.r === 'again' || res.r === 'off') { delete mine.d[step.id]; if (before) mine.at = before; else delete mine.at; } else mine.d[step.id] = res.r;
          if (res.r === 'blocked') p.block = clock.now();
          return true;
        }).catch(() => {}); // stays «не подтверждено»
      });
    }
  }

  const state = (b, run, now) => (run?.done ? (run.error ? 'error' : run.stop ? 'stopped' : 'done') : b.stop ? 'stopped' : run ? 'sending' : !b.at ? 'draft' : b.at > now ? 'planned' : 'queue');

  async function runMail(people, { pace, pause, go, sum }) {
    const ids = [...new Set((await list(MAIL)).filter((o) => o.key.endsWith('.json')).map((o) => o.key.slice(MAIL.length, -5)))];
    const ends = new Set((await list(`${MAIL}done/`)).map((o) => o.key.slice(MAIL.length + 5)));
    for (const id of ids.filter((x) => !ends.has(x))) {
      if (!go()) return;
      const def = await read(`${MAIL}${id}.json`);
      if (!def || !def.v.at || def.v.at > clock.now()) continue;
      let run = await read(`${MAIL}${id}.run`);
      if (!run) {
        if (def.v.stop) { await write(`${MAIL}done/${id}`, 1, 'any'); continue; } // stopped before it began
        // the people and the words are fixed here; later changes do not reach a mailing that has started
        const used = def.v.who?.promo === 'free' ? await spent() : null;
        const audience = (await people()).filter((p) => fits(p, def.v.who, used)).map((p) => p.id).sort((a, b) => a - b);
        await write(`${MAIL}${id}.aud`, audience, 'any');
        const v = { msg: def.v.msg, start: clock.now(), total: audience.length, i: 0, ok: 0, blocked: 0, bad: 0, skip: 0, lost: 0, again: [], fly: [], strikes: 0 };
        run = { v, tag: await write(`${MAIL}${id}.run`, v) };
      }
      await sendMail(id, run, { pace, pause, go, sum });
    }
  }

  async function sendMail(id, run, { pace, pause, go, sum }) {
    const r = run.v, key = `${MAIL}${id}.run`, save = async () => { run.tag = await write(key, r, run.tag); };
    // the last run died with these in the air: nobody knows if they arrived, so they are not sent again
    if (r.fly.length) { r.lost += r.fly.length; r.fly = []; }
    const audience = r.done ? [] : (await read(`${MAIL}${id}.aud`))?.v || [];
    while (!r.done) {
      if ((await read(`${MAIL}${id}.json`))?.v.stop) { r.stop = r.done = clock.now(); break; }
      if (r.i >= audience.length && !r.again.length) { r.done = clock.now(); break; }
      if (!go()) break;
      const batch = [...r.again.splice(0, BATCH)];
      while (batch.length < BATCH && r.i < audience.length) batch.push(audience[r.i++]);
      r.fly = batch;
      await pace();
      await save(); // from here these people are taken; a second sender fails on this write
      const results = await pool(batch, BATCH, async (who) => {
        let p;
        try { p = await read(personKey(who)); } catch { return { who, r: 'again', wait: 10e3 }; }
        return { who, ...(p && active(p.v) ? await deliver(who, r.msg, id) : { r: 'skip' }) };
      });
      const count = (x) => results.filter((y) => y.r === x).length;
      r.ok += count('ok'); r.blocked += count('blocked'); r.skip += count('skip'); r.bad += count('bad'); r.lost += count('lost');
      r.again.push(...results.filter((x) => x.r === 'again' || x.r === 'off').map((x) => x.who));
      r.fly = [];
      sum.mail += count('ok');
      await pool(results.filter((x) => x.r === 'blocked'), 10, (x) => block(x.who, true).catch(() => {}));
      const wait = Math.max(0, ...results.map((x) => x.wait || 0));
      if (wait) pause(wait);
      if (count('off')) pause(5 * MIN);
      // Telegram is down: one batch is at risk, not the whole list; each next pause is twice as long
      if (count('lost') && !count('ok')) pause(Math.min(30, 2 ** r.strikes++) * MIN); else if (count('ok')) r.strikes = 0;
      // Telegram refuses the message itself: no point in trying it on everybody
      if (!r.ok && count('bad') && count('bad') + count('skip') === batch.length) { r.error = results.find((x) => x.r === 'bad').why.slice(0, 200); r.done = clock.now(); }
      await save();
    }
    await save();
    if (r.done) await write(`${MAIL}done/${id}`, 1, 'any');
  }

  // ---------- the owner's panel ----------

  const ID = /^[a-z0-9]{6,24}$/;
  const fits = (p, who, used) => active(p) && (!who?.src || (p.src || '-') === who.src) && (who?.promo !== 'free' || !used.has(codeFor(p.id)));

  async function overview() {
    const now = clock.now();
    const [people, used, lock, chains, mail] = await Promise.all([everybody(), spent(), read(LOCK), read(CHAINS), list(MAIL)]);
    const bought = (p) => promoOn() && used.has(codeFor(p.id));
    const tally = (items) => ({ people: items.length, subs: items.filter(active).length, paid: items.filter(bought).length });
    const bySource = new Map();
    for (const p of people) { const k = p.src || '-'; if (!bySource.has(k)) bySource.set(k, []); bySource.get(k).push(p); }
    const dayOf = (t) => Math.floor((t + MSK) / DAY), today = dayOf(now);
    const days = Array.from({ length: 14 }, (_, i) => ({ day: (today - 13 + i) * DAY, people: 0, subs: 0 }));
    for (const p of people) {
      const a = dayOf(p.at) - today + 13, s = p.sub?.first ? dayOf(p.sub.first) - today + 13 : -1;
      if (a >= 0) days[a].people++;
      if (s >= 0) days[s].subs++;
    }
    const taps = {};
    for (const p of people) for (const [k, n] of Object.entries(p.taps || {})) taps[k] = (taps[k] || 0) + (n ? 1 : 0);
    const leftBy = {};
    for (const p of people) if (p.sub && !p.sub.on) leftBy[p.sub.left] = (leftBy[p.sub.left] || 0) + 1;
    const ids = mail.filter((o) => o.key.endsWith('.json')).map((o) => o.key.slice(MAIL.length, -5)).sort().slice(-60);
    const mails = (await pool(ids, 15, async (id) => {
      const [b, run] = await Promise.all([read(`${MAIL}${id}.json`), read(`${MAIL}${id}.run`)]);
      if (!b) return null;
      const r = run?.v;
      return { id, ...b.v, msg: r?.msg || b.v.msg, state: state(b.v, r, now), run: r && { start: r.start, done: r.done, total: r.total, ok: r.ok, blocked: r.blocked, bad: r.bad, skip: r.skip, lost: r.lost, left: r.total - r.ok - r.blocked - r.bad - r.skip - r.lost, error: r.error }, left: leftBy[id] || 0 };
    })).filter(Boolean).reverse();
    return {
      total: { ...tally(people), blocked: people.filter((p) => !reachable(p)).length, left: people.filter((p) => p.sub && !p.sub.on).length },
      sources: [...bySource].map(([src, items]) => ({ src, ...tally(items) })).sort((a, b) => b.people - a.people),
      days, taps, promo: promoOn(),
      recent: [...people].sort((a, b) => b.at - a.at).slice(0, 30).map((p) => ({ name: p.name, nick: p.nick, src: p.src || '-', at: p.at, state: !reachable(p) ? 'block' : p.sub?.on ? 'sub' : p.sub ? 'left' : 'new' })),
      chains: (chains?.v.items || []).map((c) => ({ ...c, steps: c.steps.map((s) => {
        const got = people.map((p) => p.ch?.[c.id]?.d?.[s.id]).filter(Boolean), n = (x) => got.filter((y) => y === x).length;
        return { ...s, stat: { ok: n('ok'), blocked: n('blocked'), bad: n('bad'), lost: n('lost'), left: leftBy[`${c.id}-${s.id}`] || 0 } };
      }), inside: people.filter((p) => nextStep(c, p)).length })),
      mails, last: lock?.v.last || 0, hold: lock?.v.hold > now ? lock.v.hold : 0, now,
    };
  }

  /** The panel's requests: → { status, body }. Who asks is checked by the caller. */
  async function admin(body) {
    const no = (error, status = 400) => ({ status, body: { error } }), now = clock.now();
    const act = body.action || 'state';
    if (act === 'state') return { status: 200, body: { ok: true, ...(await overview()) } };
    if (act === 'count') {
      const who = { src: String(body.who?.src || ''), promo: body.who?.promo === 'free' ? 'free' : '' };
      const [people, used] = await Promise.all([everybody(), who.promo ? spent() : null]);
      return { status: 200, body: { ok: true, n: people.filter((p) => fits(p, who, used)).length } };
    }
    if (act === 'test') {
      const { msg, error } = checkMessage(body.msg);
      if (error) return no(error);
      const res = await deliver(adminId(), msg, 'test');
      return res.r === 'ok' ? { status: 200, body: { ok: true } } : no(res.r === 'bad' ? `Telegram не принял сообщение: ${res.why}` : res.r === 'blocked' ? 'Сначала откройте бота и нажмите «Старт».' : 'Telegram не ответил. Попробуйте ещё раз.', 502);
    }
    if (act === 'mail') {
      // the page makes the id, so a second press on a slow connection is the same mailing, not another one
      if (!ID.test(body.id || '')) return no('Обновите страницу и попробуйте ещё раз.');
      const { msg, error } = checkMessage(body.msg);
      if (error) return no(error);
      const at = body.draft ? 0 : Number(body.at) || now;
      if (at && at < now - 2 * MIN) return no('Это время уже прошло. Выберите другое.');
      if (at > now + 366 * DAY) return no('Выберите дату в пределах года.');
      if (await read(`${MAIL}${body.id}.run`)) return no('Рассылка уже началась, изменить её нельзя.', 409);
      const b = await edit(`${MAIL}${body.id}.json`, (v) => {
        if (v.stop) return false;
        Object.assign(v, { msg, at, made: v.made || now, who: { src: String(body.who?.src || '').slice(0, 64), promo: body.who?.promo === 'free' ? 'free' : '' } });
        return true;
      });
      if (b.stop) return no('Рассылка остановлена. Повторите её как новую.', 409);
      // the timer may have started it while the page was saving: then the earlier words have gone
      const began = await read(`${MAIL}${body.id}.run`);
      if (began && JSON.stringify(began.v.msg) !== JSON.stringify(msg)) return no('Рассылка уже началась с прежним текстом.', 409);
      return { status: 200, body: { ok: true, at } };
    }
    if (act === 'stop') {
      if (!ID.test(body.id || '') || !(await read(`${MAIL}${body.id}.json`))) return no('Такой рассылки нет.', 404);
      await edit(`${MAIL}${body.id}.json`, (v) => { if (v.stop) return false; v.stop = now; return true; });
      return { status: 200, body: { ok: true } };
    }
    if (act === 'drop') {
      if (!ID.test(body.id || '')) return no('Такой рассылки нет.', 404);
      const b = await read(`${MAIL}${body.id}.json`);
      if (b?.v.at && !b.v.stop) return no('Удалить можно только черновик.', 409);
      if (await read(`${MAIL}${body.id}.run`)) return no('Удалить можно только черновик.', 409);
      await drop(`${MAIL}${body.id}.json`);
      return { status: 200, body: { ok: true } };
    }
    if (act === 'chain') {
      const c = body.chain || {}, name = String(c.name || '').trim().slice(0, 40), steps = [];
      if (!ID.test(c.id || '')) return no('Обновите страницу и попробуйте ещё раз.');
      if (!name) return no('Назовите цепочку.');
      if (!Array.isArray(c.steps) || !c.steps.length) return no('Добавьте хотя бы одно сообщение.');
      if (c.steps.length > 15) return no('В цепочке может быть до 15 сообщений.');
      for (const [i, s] of c.steps.entries()) {
        const { msg, error } = checkMessage(s), delay = Math.round(Number(s.delay));
        if (error) return no(`Сообщение ${i + 1}. ${error}`);
        if (!(delay >= 0 && delay <= 90 * 1440)) return no(`Сообщение ${i + 1}. Пауза может быть до 90 дней.`);
        if (!ID.test(s.id || '') || steps.some((x) => x.id === s.id)) return no('Обновите страницу и попробуйте ещё раз.');
        steps.push({ id: s.id, delay, ...msg });
      }
      let full = false;
      await edit(CHAINS, (v) => {
        v.items = v.items || [];
        const had = v.items.find((x) => x.id === c.id);
        if (!had && v.items.length >= 10) { full = true; return false; }
        if (had) Object.assign(had, { name, steps }); else v.items.push({ id: c.id, name, steps, on: false });
        return true;
      });
      return full ? no('Можно создать до 10 цепочек.') : { status: 200, body: { ok: true } };
    }
    if (act === 'chain-on' || act === 'chain-drop') {
      let found = false;
      await edit(CHAINS, (v) => {
        const c = (v.items || []).find((x) => x.id === body.id);
        found = !!c;
        if (!c) return false;
        if (act === 'chain-drop') v.items = v.items.filter((x) => x !== c);
        else { c.on = body.on === true; if (c.on && !c.from) c.from = now; }
        return true;
      });
      return found ? { status: 200, body: { ok: true } } : no('Такой цепочки нет.', 404);
    }
    return no('not found', 404);
  }

  return { on, seen, block, subscribe, active, tick, admin, clock, reset: () => { memory = null; } };
};
