'use strict';
// Local check of the payment function with lava and Resend (email) replaced by fakes: `node functions/pay/test.js`.
const assert = require('node:assert/strict');

Object.assign(process.env, {
  LAVA_API_KEY: 'test-key', LAVA_OFFER_ID: 'offer-1', LAVA_PRODUCT_ID: 'product-1', LAVA_WEBHOOK_KEY: 'hook-secret',
  RESEND_API_KEY: 'mail-key', MAIL_FROM: 'relyzgo <orders@notify.relyzgo.ru>', ORDER_EMAIL: 'owner@example.com', SITE_URL: 'https://relyzgo.ru', ALLOWED_ORIGINS: 'https://relyzgo.ru,http://localhost:4380',
});

const calls = [];
let lava = { invoice: { status: 201, body: { id: 'inv-1', paymentUrl: 'https://pay.lava/1' } }, get: { status: 200, body: { status: 'COMPLETED', clientUtm: { utm_source: 'relyzgo' } } } };
let mailOk = true;
global.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null, headers: init.headers });
  const res = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  if (String(url).endsWith('/api/v3/invoice')) return res(lava.invoice.status, lava.invoice.body);
  if (String(url).includes('/api/v1/invoices/')) return res(lava.get.status, lava.get.body);
  if (String(url).includes('api.resend.com')) return res(mailOk ? 200 : 500, { id: 'mail-1' });
  throw new Error(`unexpected ${url}`);
};

const { handler } = require('./index.js');
const order = { artist: 'NOVA', release: 'Ночной город', owner: '', audio: 'https://disk.yandex.ru/a', cover: 'https://disk.yandex.ru/c', lyrics: 'ля-ля <b>', explicit: 'Нет', ai: 'Да', email: 'a@b.ru' };
const post = (r, body, headers = {}) => handler({ httpMethod: 'POST', queryStringParameters: { r }, headers: { Origin: 'https://relyzgo.ru', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const json = (r) => JSON.parse(r.body);

(async () => {
  // 1. a good order: invoice for 1690 ₽ by СБП with the relyzgo mark, data by email, payment link back
  let r = await post('order', order);
  assert.equal(r.statusCode, 200);
  assert.equal(json(r).url, 'https://pay.lava/1');
  assert.equal(r.headers['Access-Control-Allow-Origin'], 'https://relyzgo.ru');
  const inv = calls.find((c) => c.url.endsWith('/api/v3/invoice')).body;
  assert.deepEqual([inv.amount, inv.currency, inv.paymentProvider, inv.paymentMethod, inv.offerId, inv.clientUtm.utm_source], [1690, 'RUB', 'PAY2ME', 'SBP', 'offer-1', 'relyzgo']);
  assert.equal(inv.successful_return_url, 'https://relyzgo.ru/order/?pay=ok');
  const m = calls.find((c) => c.url.includes('resend')).body;
  assert.ok(m.html.includes('NOVA') && m.html.includes('inv-1') && m.html.includes('ля-ля &lt;b&gt;'), 'order data, invoice id, escaped lyrics');
  assert.deepEqual([m.to, m.reply_to, m.subject.includes('ждёт оплаты')], [['owner@example.com'], 'a@b.ru', true]);

  // 2. a price sent by the browser is ignored
  calls.length = 0; await post('order', { ...order, amount: 1, price: 1 });
  assert.equal(calls.find((c) => c.url.endsWith('/api/v3/invoice')).body.amount, 1690);

  // 3. bad fields are named, nothing is created
  calls.length = 0;
  for (const [field, patch] of [['artist', { artist: ' ' }], ['audio', { audio: 'не ссылка' }], ['email', { email: 'nope' }]]) {
    r = await post('order', { ...order, ...patch });
    assert.equal(r.statusCode, 400); assert.equal(json(r).field, field);
  }
  assert.equal((await post('order', 'not json')).statusCode, 400);
  assert.equal(calls.length, 0, 'no invoice for a bad order');

  // 4. lava refuses → 502, no email; email down → 502, no payment link
  lava.invoice = { status: 400, body: { error: 'Invalid input fields' } }; calls.length = 0;
  r = await post('order', order); assert.equal(r.statusCode, 502); assert.ok(!calls.some((c) => c.url.includes('resend')));
  lava.invoice = { status: 201, body: { id: 'inv-2', paymentUrl: 'https://pay.lava/2' } }; mailOk = false;
  r = await post('order', order); assert.equal(r.statusCode, 502); assert.equal(json(r).url, undefined);
  mailOk = true;

  // 5. webhook: wrong key → 403
  const hook = { eventType: 'payment.success', product: { id: 'product-1' }, contractId: 'inv-1', amount: 1690, currency: 'RUB', buyer: { email: 'a@b.ru' }, status: 'completed' };
  assert.equal((await post('lava', hook, { 'X-Api-Key': 'wrong' })).statusCode, 403);
  assert.equal((await post('lava', hook)).statusCode, 403);

  // 6. relyzgo payment (mark in the webhook) → «Оплачено», confirmed by lava
  calls.length = 0;
  r = await post('lava', { ...hook, clientUtm: { utm_source: 'relyzgo' } }, { 'x-api-key': 'hook-secret' });
  assert.equal(r.statusCode, 200);
  const paidCall = calls.find((c) => c.url.includes('resend'));
  assert.ok(paidCall.body.subject.startsWith('Оплачено') && paidCall.body.text.includes('подтверждена'));
  assert.equal(paidCall.headers['Idempotency-Key'], 'paid-inv-1', 'a retried webhook sends the email once');

  // 7. mark missing in the webhook: read from the invoice
  calls.length = 0; r = await post('lava', hook, { 'x-api-key': 'hook-secret' });
  assert.equal(r.statusCode, 200); assert.ok(calls.some((c) => c.url.includes('resend')));

  // 8. a coverplace payment on the same product → ignored, no message
  lava.get = { status: 200, body: { status: 'COMPLETED', clientUtm: {} } }; calls.length = 0;
  r = await post('lava', hook, { 'x-api-key': 'hook-secret' });
  assert.equal(json(r).ignored, 'not relyzgo'); assert.ok(!calls.some((c) => c.url.includes('resend')));

  // 9. lava does not answer about the invoice → 503, lava retries later
  lava.get = { status: 500, body: {} };
  assert.equal((await post('lava', hook, { 'x-api-key': 'hook-secret' })).statusCode, 503);

  // 10. email down on a paid relyzgo order → 503, lava retries
  mailOk = false;
  assert.equal((await post('lava', { ...hook, clientUtm: { utm_source: 'relyzgo' } }, { 'x-api-key': 'hook-secret' })).statusCode, 503);
  mailOk = true;

  // 11. a failed relyzgo payment → «Оплата не прошла» with lava's reason, replies go to the buyer
  lava.get = { status: 200, body: { status: 'FAILED', clientUtm: { utm_source: 'relyzgo' } } }; calls.length = 0;
  r = await post('lava', { ...hook, eventType: 'payment.failed', status: 'failed', errorMessage: 'Not sufficient funds' }, { 'x-api-key': 'hook-secret' });
  assert.equal(r.statusCode, 200);
  const failed = calls.find((c) => c.url.includes('resend'));
  assert.ok(failed.body.subject.startsWith('Оплата не прошла') && failed.body.html.includes('Not sufficient funds'));
  assert.deepEqual([failed.body.reply_to, failed.headers['Idempotency-Key']], ['a@b.ru', 'failed-inv-1']);

  // 12. refunds, other products and coverplace failures are answered 200 without an email
  calls.length = 0;
  assert.equal(json(await post('lava', { event_type: 'refund.success', data: {} }, { 'x-api-key': 'hook-secret' })).ignored, 'refund.success');
  assert.equal(json(await post('lava', { ...hook, product: { id: 'other' } }, { 'x-api-key': 'hook-secret' })).ignored, 'other product');
  assert.equal(calls.length, 0);
  lava.get = { status: 200, body: { status: 'FAILED', clientUtm: {} } };
  assert.equal(json(await post('lava', { ...hook, eventType: 'payment.failed' }, { 'x-api-key': 'hook-secret' })).ignored, 'not relyzgo');
  assert.ok(!calls.some((c) => c.url.includes('resend')));

  // 13. CORS preflight and an unknown site
  r = await handler({ httpMethod: 'OPTIONS', headers: { origin: 'http://localhost:4380' } });
  assert.equal(r.statusCode, 204); assert.equal(r.headers['Access-Control-Allow-Origin'], 'http://localhost:4380');
  r = await handler({ httpMethod: 'OPTIONS', headers: { origin: 'https://evil.example' } });
  assert.equal(r.headers['Access-Control-Allow-Origin'], undefined);

  console.log('all payment function checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
