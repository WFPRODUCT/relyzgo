'use strict';
// Object Storage and Telegram made of memory, for the bot's tests and its local copy (bot.mjs). Nothing here goes to the internet.
const crypto = require('node:crypto');

/** Object Storage: GET, PUT with If-Match / If-None-Match, DELETE and the list in pages, as in the S3 API. */
function storage({ page = 1000 } = {}) {
  const objects = new Map(), s = { objects, down: false, puts: 0, beforePut: null };
  const etag = (body) => `"${crypto.createHash('md5').update(body).digest('hex')}"`;
  const res = (status, body = '', headers = {}) => new Response(status === 204 ? null : body, { status, headers });
  s.get = (key) => (objects.has(key) ? JSON.parse(objects.get(key)) : null);
  s.set = (key, v) => objects.set(key, JSON.stringify(v));
  s.fetch = async (url, init = {}) => {
    const u = new URL(url), key = decodeURIComponent(u.pathname.split('/').slice(2).join('/')), h = new Headers(init.headers);
    if (s.down) return res(500, 'down');
    if (u.searchParams.get('list-type') === '2') {
      const keys = [...objects.keys()].filter((k) => k.startsWith(u.searchParams.get('prefix') || '')).sort(), from = Number(u.searchParams.get('continuation-token')) || 0, part = keys.slice(from, from + page), more = from + page < keys.length;
      return res(200, `<?xml version="1.0"?><ListBucketResult><IsTruncated>${more}</IsTruncated>${part.map((k) => `<Contents><Key>${k}</Key><ETag>${etag(objects.get(k)).replace(/"/g, '&quot;')}</ETag><Size>1</Size></Contents>`).join('')}${more ? `<NextContinuationToken>${from + page}</NextContinuationToken>` : ''}</ListBucketResult>`);
    }
    const has = objects.has(key);
    if (init.method === 'PUT') {
      await s.beforePut?.(key, init.body);
      if (h.get('if-none-match') === '*' && objects.has(key)) return res(412);
      if (h.get('if-match') && (!objects.has(key) || etag(objects.get(key)) !== h.get('if-match'))) return res(412);
      s.puts++; objects.set(key, String(init.body));
      return res(200, '', { etag: etag(String(init.body)) });
    }
    if (init.method === 'DELETE') { objects.delete(key); return res(204); }
    return has ? res(200, objects.get(key), { etag: etag(objects.get(key)) }) : res(404, 'NoSuchKey');
  };
  return s;
}

/** Telegram: remembers what the bot sent. answer(method, body) may return another answer: {status, body} or throw. */
function telegram() {
  const t = { sent: [], members: new Set(), blocked: new Set(), answer: null, next: 1000 };
  t.fetch = async (url, init) => {
    const method = String(url).split('/').pop(), body = JSON.parse(init.body), ok = (result) => Response.json({ ok: true, result });
    const other = await t.answer?.(method, body);
    if (other) return Response.json(other.body, { status: other.status });
    if (method === 'getChatMember') return ok({ status: t.members.has(body.user_id) ? 'member' : 'left' });
    if (method === 'answerCallbackQuery') return ok(true);
    if (t.blocked.has(body.chat_id)) return Response.json({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }, { status: 403 });
    const m = { method, message_id: body.message_id || ++t.next, ...body };
    t.sent.push(m);
    return ok({ message_id: m.message_id });
  };
  return t;
}

/** Telegram's signed words for a mini app, made with the test bot's token. */
function initData(user, token, at = Math.floor(Date.now() / 1000)) {
  const p = new URLSearchParams({ query_id: 'q1', user: JSON.stringify(user), auth_date: String(at) });
  const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  p.set('hash', crypto.createHmac('sha256', crypto.createHmac('sha256', 'WebAppData').update(token).digest()).update(check).digest('hex'));
  return p.toString();
}

module.exports = { storage, telegram, initData };
