'use strict';
// Local check of the payment function with lava, Resend (email), Object Storage and Telegram replaced by fakes: `node functions/pay/test.js`.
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
  if (String(url).includes('/api/v1/invoices/')) {
    const id = decodeURIComponent(String(url).split('/api/v1/invoices/')[1]);
    if (lava.byId?.[id]) return res(200, lava.byId[id]);
    return res(lava.get.status, lava.get.body);
  }
  if (String(url).includes('/api/v2/invoices?')) return res(200, { items: lava.list || [] });
  if (String(url).includes('api.resend.com')) return res(mailOk === true ? 200 : mailOk || 500, { id: 'mail-1' });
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
  assert.equal(inv.successful_return_url, 'https://relyzgo.ru/order/paid/');
  // the buyer's choice: a card invoice goes through SMART_GLOCAL; an unknown value stays СБП
  calls.length = 0; await post('order', { ...order, method: 'card' });
  const cardInv = calls.find((c) => c.url.endsWith('/api/v3/invoice')).body;
  assert.deepEqual([cardInv.paymentProvider, cardInv.paymentMethod], ['SMART_GLOCAL', 'CARD']);
  assert.ok(calls.find((c) => c.url.includes('resend')).body.text.includes('Способ оплаты: Карта'));
  // Apple Pay: dollars through UNLIMINT, the owner's email names the way and the dollar sum
  calls.length = 0; await post('order', { ...order, method: 'applepay' });
  const apInv = calls.find((c) => c.url.endsWith('/api/v3/invoice')).body;
  assert.deepEqual([apInv.amount, apInv.currency, apInv.paymentProvider, apInv.paymentMethod], [19, 'USD', 'UNLIMINT', 'APPLE_PAY']);
  const apMail = calls.find((c) => c.url.includes('resend')).body.text;
  assert.ok(apMail.includes('Способ оплаты: Apple Pay') && apMail.includes('ждёт оплаты 19 $'));
  calls.length = 0; await post('order', { ...order, method: 'toString' });
  assert.equal(calls.find((c) => c.url.endsWith('/api/v3/invoice')).body.paymentMethod, 'SBP');
  calls.length = 0; await post('order', { ...order, method: 'bitcoin' });
  assert.equal(calls.find((c) => c.url.endsWith('/api/v3/invoice')).body.paymentMethod, 'SBP');
  const m = calls.find((c) => c.url.includes('resend')).body;
  assert.ok(m.html.includes('NOVA') && m.html.includes('inv-1') && m.html.includes('ля-ля &lt;b&gt;'), 'order data, invoice id, escaped lyrics');
  assert.deepEqual([m.to, m.reply_to, m.subject.includes('ждёт оплаты')], [['owner@example.com'], 'a@b.ru', true]);

  // 2. a price sent by the browser is ignored
  calls.length = 0; await post('order', { ...order, amount: 1, price: 1 });
  assert.equal(calls.find((c) => c.url.endsWith('/api/v3/invoice')).body.amount, 1690);

  // 3. bad fields are named, nothing is created
  calls.length = 0;
  for (const [field, patch] of [['artist', { artist: ' ' }], ['audio', { audio: '' }], ['cover', { cover: '' }], ['audio', { audio: 'не ссылка' }], ['cover', { cover: 'не ссылка' }], ['email', { email: 'nope' }]]) {
    r = await post('order', { ...order, ...patch });
    assert.equal(r.statusCode, 400); assert.equal(json(r).field, field);
  }
  assert.equal((await post('order', 'not json')).statusCode, 400);
  assert.equal(calls.length, 0, 'no invoice for a bad order');
  // the track and the cover links are required: an order without them is refused and nothing is created
  calls.length = 0;
  r = await post('order', { ...order, audio: '', cover: '' });
  assert.equal(r.statusCode, 400); assert.equal(json(r).field, 'audio');
  assert.equal(calls.length, 0);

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

  // 14. reminder: one email per buyer for the newest relyzgo invoice unpaid for over an hour, copy to the owner
  const now = Date.parse('2026-12-18T12:00:00Z'), ago = (m) => new Date(now - m * 60000).toISOString();
  const lv = (id, email, status, min, product = 'product-1') => ({ id, status, datetime: ago(min), buyer: { email }, product: { id: product } });
  lava.list = [
    lv('r-old', 'fan@mail.ru', 'NEW', 200), lv('r-new', 'fan@mail.ru', 'IN_PROGRESS', 90),   // two tries → one email, newest
    lv('r-fresh', 'wait@mail.ru', 'NEW', 20),                                                // under an hour → not yet
    lv('r-paid-a', 'paid@mail.ru', 'FAILED', 120), lv('r-paid-b', 'paid@mail.ru', 'COMPLETED', 100), // paid later → nothing
    lv('cp-1', 'cover@mail.ru', 'NEW', 120),                                                 // coverplace order on the shared product
    lv('t-1', 'test@example.com', 'NEW', 120),                                               // test address → never
    lv('x-1', 'other@mail.ru', 'NEW', 120, 'other-product'),                                 // another product → never
  ];
  lava.byId = { 'r-new': { clientUtm: { utm_source: 'relyzgo', utm_term: 'NOVA', utm_content: 'Ночной <город>' } }, 'cp-1': { clientUtm: {} } };
  calls.length = 0;
  const { handleRemind } = require('./index.js')._test;
  let rem = await handleRemind(now);
  assert.deepEqual([rem.sent, rem.skipped, rem.failed], [1, 1, 0]);
  const reminders = calls.filter((c) => c.url.includes('resend'));
  assert.equal(reminders.length, 1);
  const rm = reminders[0];
  assert.deepEqual([rm.body.to, rm.body.bcc], [['fan@mail.ru'], ['owner@example.com']]);
  assert.ok(rm.body.subject.includes('Ночной <город>') && rm.body.html.includes('Ночной &lt;город&gt;') && !rm.body.html.includes('<город>'));
  assert.ok(rm.body.html.includes('https://relyzgo.ru/order/?pay=resume#form') && rm.body.html.includes('t.me/wf_product'));
  assert.ok(rm.body.html.includes('завершите оплату — 1690 ₽.'));
  assert.ok(rm.headers['Idempotency-Key'].startsWith('remind-') && !rm.headers['Idempotency-Key'].includes('fan@'));
  assert.ok(calls.some((c) => c.url.includes('beginDate=') && c.url.includes('invoiceStatuses=COMPLETED')));
  // Resend says the key was used today → counted as already reminded, not an error
  mailOk = 409; rem = await handleRemind(now); assert.deepEqual([rem.sent, rem.already], [0, 1]); mailOk = true;
  // the timer trigger reaches the reminder through the handler
  r = await handler({ messages: [{ event_metadata: { event_type: 'yandex.cloud.events.serverless.triggers.TimerMessage' } }] });
  assert.equal(r.statusCode, 200);
  // the invoice carries artist and release for the reminder
  calls.length = 0; await post('order', order);
  assert.deepEqual(calls.find((c) => c.url.endsWith('/api/v3/invoice')).body.clientUtm, { utm_source: 'relyzgo', utm_medium: 'site', utm_campaign: 'order', utm_term: 'NOVA', utm_content: 'Ночной город' });

  // 12b. a promotion order: closed until the prices are approved, then an invoice for the pack's price and one email
  const promo = { link: 'https://music.yandex.ru/album/1', email: 'a@b.ru', telegram: '@nova', platform: 'VK Музыка', pack: 'l5000', note: 'A <b>', page: 'vk-muzyka', method: 'card' };
  const prices = require('./promo-prices.json'), rost = prices.packs.find((x) => x.id === 'l5000');
  for (const [kind, mark, lo, hi] of [['track', 'l', 1000, 100000], ['presave', 'p', 500, 50000]]) {
    const list = prices.packs.filter((x) => x.kind === kind);
    assert.deepEqual([list[0].qty, list.at(-1).qty], [lo, hi]);
    list.forEach((x, i) => assert.ok(x.id === `${mark}${x.qty}` && (!i || (x.rub > list[i - 1].rub && x.usd > list[i - 1].usd))));
  }
  prices.approved = false; calls.length = 0; r = await post('promo', promo);
  assert.deepEqual([r.statusCode, calls.length], [503, 0]);
  prices.approved = true; calls.length = 0; r = await post('promo', { ...promo, amount: 1, price: 1, rub: 1 });
  assert.deepEqual([r.statusCode, json(r).url], [200, lava.invoice.body.paymentUrl]);
  const pInv = calls.find((c) => c.url.endsWith('/api/v3/invoice')).body;
  assert.deepEqual([pInv.amount, pInv.currency, pInv.paymentMethod, pInv.email], [rost.rub, 'RUB', 'CARD', 'a@b.ru']);
  assert.deepEqual(pInv.clientUtm, { utm_source: 'relyzgo', utm_medium: 'site', utm_campaign: 'promo', utm_term: 'l5000', utm_content: 'vk-muzyka' });
  assert.deepEqual([pInv.successful_return_url, pInv.failure_return_url], ['https://relyzgo.ru/order/paid/?for=promo', 'https://relyzgo.ru/order/prodvizhenie/?pay=fail']);
  const pMail = calls.find((c) => c.url.includes('resend')).body;
  assert.ok(pMail.html.includes('A &lt;b&gt;') && pMail.text.includes('Рассылка: 5000 слушателей') && pMail.text.includes(`${rost.rub} ₽`) && pMail.reply_to === 'a@b.ru');
  calls.length = 0; await post('promo', { ...promo, method: 'applepay', page: '../evil' });
  const pUsd = calls.find((c) => c.url.endsWith('/api/v3/invoice')).body;
  assert.deepEqual([pUsd.amount, pUsd.currency, pUsd.cancel_return_url], [rost.usd, 'USD', 'https://relyzgo.ru/order/prodvizhenie/?pay=cancel']);
  calls.length = 0;
  for (const [field, patch] of [['link', { link: '' }], ['link', { link: 'javascript:alert(1)' }], ['email', { email: '@nova' }], [undefined, { pack: 'l1' }], [undefined, { pack: 'p500' }], [undefined, { platform: 'Пресейв BandLink', pack: 'l1000' }]]) {
    r = await post('promo', { ...promo, ...patch }); assert.deepEqual([r.statusCode, json(r).field], [400, field]);
  }
  assert.equal(calls.length, 0);
  r = await post('promo', { ...promo, platform: 'Пресейв BandLink', pack: 'p500' }); assert.equal(r.statusCode, 200); // the least pre-save order
  // no email about the order → no payment link
  mailOk = false; r = await post('promo', promo); assert.deepEqual([r.statusCode, json(r).url], [502, undefined]); mailOk = true;
  // the webhook names the promotion order
  calls.length = 0; r = await post('lava', { eventType: 'payment.success', contractId: 'inv-9', product: { id: 'product-1' }, amount: rost.rub, currency: 'RUB', clientUtm: { utm_source: 'relyzgo', utm_campaign: 'promo' }, buyer: { email: 'a@b.ru' } }, { 'X-Api-Key': 'hook-secret' });
  assert.equal(r.statusCode, 200);
  assert.ok(calls.find((c) => c.url.includes('resend')).body.subject.includes('Оплачено: заказ продвижения relyzgo'));
  // the reminder goes back to the promotion order page with the pack's price
  const pm = require('./index.js')._test.promoReminder(rost, '1 ₽');
  assert.ok(pm.html.includes('/order/prodvizhenie/?pay=resume#form') && pm.html.includes('1 ₽') && pm.text.includes('5000 слушателей'));

  // 15. the release price: a single, an album by the number of tracks, pitching — counted here from release-terms.json
  {
    const t = require('./index.js')._test;
    const sum = (kind, tracks, pitching) => t.releaseRub({ kind, tracks, pitching: pitching ? 'Да' : 'Нет' });
    assert.deepEqual([sum('single', 1), sum('single', 1, true)], [1690, 2590]);
    assert.deepEqual([2, 6, 7, 17, 18].map((n) => sum('album', n)), [4900, 4900, 5900, 15900, 16900]);
    assert.equal(sum('album', 18, true), 17800);
    const album = { ...order, kind: 'album', tracks: '18', tracklist: '1. Первый\n2. Второй', pitching: 'Да', stores: 'ru', when: 'date', date: '2027-03-01', terms: '2027-01-01', rights: 'on', sum: '17800', method: 'card' };
    calls.length = 0; r = await post('order', album);
    assert.equal(r.statusCode, 200);
    const inv = calls.find((c) => c.url.endsWith('/api/v3/invoice')).body;
    assert.deepEqual([inv.amount, inv.currency, inv.paymentMethod, inv.clientUtm.utm_source, inv.clientUtm.utm_campaign], [17800, 'RUB', 'CARD', 'relyzgo', 'order']);
    // the owner's email names the release as ordered and carries the snapshot file with its fingerprint
    const m = calls.find((c) => c.url.includes('resend')).body;
    for (const part of ['Тип релиза: Альбом или EP, 18 треков', 'Сумма: 17\u00a0800 ₽', 'Питчинг: Да', 'Площадки: Только российские площадки', 'Дата выхода: 01.03.2027', 'Лейбл: Release Go Label', 'Условия приняты: редакция 2027-01-01', 'Список треков: 1. Первый']) assert.ok(m.text.includes(part), part);
    assert.equal(m.attachments.length, 1);
    const snapText = Buffer.from(m.attachments[0].content, 'base64').toString('utf8'), snap = JSON.parse(snapText);
    assert.deepEqual([snap.kind, snap.tracks, snap.pitching, snap.stores, snap.date, snap.amount, snap.currency, snap.terms, snap.invoice], ['album', 18, true, 'ru', '2027-03-01', 17800, 'RUB', '2027-01-01', lava.invoice.body.id]);
    assert.ok(!Number.isNaN(Date.parse(snap.agreedAt)) && !('lyrics' in snap) && !('audio' in snap), 'the consent time is kept, lyrics and links are not');
    assert.ok(m.text.includes(require('node:crypto').createHash('sha256').update(snapText).digest('hex')), 'the fingerprint of the very file');
    // nothing about the order goes into the address or the UTM marks except the artist and the release
    assert.deepEqual(Object.keys(inv.clientUtm).sort(), ['utm_campaign', 'utm_content', 'utm_medium', 'utm_source', 'utm_term']);

    // a wrong number of tracks: nothing is created
    for (const tracks of ['1', '0', '2.5', 'много', '', '101', '-3']) {
      calls.length = 0; r = await post('order', { ...album, tracks, sum: undefined });
      assert.equal(r.statusCode, 400, `tracks ${tracks}`); assert.equal(json(r).field, 'tracks'); assert.equal(calls.length, 0);
    }
    // an album without its list of tracks
    calls.length = 0; r = await post('order', { ...album, tracklist: ' ' });
    assert.deepEqual([r.statusCode, json(r).field, calls.length], [400, 'tracklist', 0]);
    // the sum the page showed is not the real one (an old page, a changed price, a price typed by hand)
    for (const sum of ['1690', '16900', '1', '17800.5']) {
      calls.length = 0; r = await post('order', { ...album, sum });
      assert.equal(r.statusCode, 400, `sum ${sum}`); assert.ok(json(r).error.includes('Цена на странице устарела')); assert.equal(calls.length, 0);
    }
    // the terms the page showed are not the current ones
    calls.length = 0; r = await post('order', { ...album, terms: '2026-12-31' });
    assert.equal(r.statusCode, 400); assert.ok(json(r).error.includes('Условия на сайте обновились')); assert.equal(calls.length, 0);
    // the form has no rights mark: the terms accepted with the payment hold that confirmation
    calls.length = 0; r = await post('order', { ...album, rights: undefined });
    assert.equal(r.statusCode, 200);
    // dollars: approved only for a single without pitching — an album or pitching cannot be paid by Apple Pay, whatever the page sends
    for (const o of [{ ...album, method: 'applepay', sum: undefined }, { ...order, pitching: 'Да', method: 'applepay' }, { ...album, method: 'applepay', sum: '19', currency: 'USD' }]) {
      calls.length = 0; r = await post('order', o);
      assert.equal(r.statusCode, 400); assert.ok(json(r).error.includes('Apple Pay')); assert.equal(calls.length, 0);
    }
    calls.length = 0; r = await post('order', { ...order, terms: '2027-01-01', rights: 'on', sum: '1690', method: 'applepay' });
    assert.equal(r.statusCode, 200); assert.deepEqual([calls[0].body.amount, calls[0].body.currency], [19, 'USD']);
    // a single with pitching in roubles; the AI parts and the service are named in the email
    calls.length = 0; r = await post('order', { ...order, pitching: 'Да', aiMusic: 'on', aiCover: 'on', aiTool: 'Suno', terms: '2027-01-01', rights: 'on', sum: '2590' });
    assert.equal(r.statusCode, 200); assert.equal(calls[0].body.amount, 2590);
    const sm = calls.find((c) => c.url.includes('resend')).body.text;
    assert.ok(sm.includes('Тип релиза: Сингл') && sm.includes('Сделан с ИИ: Да: музыка, обложка') && sm.includes('Нейросеть: Suno') && sm.includes('Дата выхода: Как можно скорее') && sm.includes('Площадки: Все доступные площадки'));
    // the page opened before the album was added (no type, no terms, no rights mark): the same single as before
    calls.length = 0; r = await post('order', order);
    assert.equal(r.statusCode, 200); assert.equal(calls[0].body.amount, 1690);

    // the buyer's confirmation: only for a release, only when lava itself says «paid», once per invoice
    const paid = { eventType: 'payment.success', product: { id: 'product-1' }, contractId: 'inv-9', amount: 17800, currency: 'RUB', buyer: { email: 'artist@mail.ru' }, clientUtm: { utm_source: 'relyzgo', utm_campaign: 'order' } };
    lava.get = { status: 200, body: { status: 'COMPLETED', clientUtm: { utm_source: 'relyzgo' } } };
    calls.length = 0; r = await post('lava', paid, { 'x-api-key': 'hook-secret' });
    assert.equal(r.statusCode, 200);
    const mails = calls.filter((c) => c.url.includes('resend'));
    assert.equal(mails.length, 2);
    assert.deepEqual([mails[1].body.to, mails[1].headers['Idempotency-Key'], mails[1].body.bcc], [['artist@mail.ru'], 'paid-buyer-inv-9', undefined]);
    assert.ok(mails[1].body.subject.includes('Оплата получена') && mails[1].body.text.includes('INV-9') && mails[1].body.text.includes('17800 ₽') && mails[1].body.text.includes('/usloviya-distribucii/'));
    assert.ok(!/гарант|точно выйдет/i.test(mails[1].body.text), 'no promise of a date');
    lava.get = { status: 200, body: { status: 'NEW', clientUtm: { utm_source: 'relyzgo' } } };
    calls.length = 0; await post('lava', paid, { 'x-api-key': 'hook-secret' });
    assert.equal(calls.filter((c) => c.url.includes('resend')).length, 1, 'lava has not confirmed: the buyer is not told the money came');
    lava.get = { status: 200, body: { status: 'COMPLETED', clientUtm: { utm_source: 'relyzgo' } } };
    calls.length = 0; await post('lava', { ...paid, clientUtm: { utm_source: 'relyzgo', utm_campaign: 'promo' } }, { 'x-api-key': 'hook-secret' });
    assert.equal(calls.filter((c) => c.url.includes('resend')).length, 1, 'a promotion order keeps its own letters');
    // the reminder names the sum of the invoice itself, not the price of a single
    lava.list = [{ id: 'alb-1', status: 'NEW', datetime: new Date(Date.now() - 2 * 3600e3).toISOString(), buyer: { email: 'late@mail.ru' }, product: { id: 'product-1' }, amountTotal: { currency: 'RUB', amount: 17800 } }];
    lava.byId = { 'alb-1': { clientUtm: { utm_source: 'relyzgo', utm_campaign: 'order', utm_term: 'NOVA', utm_content: 'Альбом' } } };
    calls.length = 0; await t.handleRemind();
    assert.ok(calls.find((c) => c.url.includes('resend')).body.html.includes('17\u00a0800 ₽'));
    lava.list = []; lava.byId = undefined;
  }

  // 13. CORS preflight and an unknown site
  r = await handler({ httpMethod: 'OPTIONS', headers: { origin: 'http://localhost:4380' } });
  assert.equal(r.statusCode, 204); assert.equal(r.headers['Access-Control-Allow-Origin'], 'http://localhost:4380');
  r = await handler({ httpMethod: 'OPTIONS', headers: { origin: 'https://evil.example' } });
  assert.equal(r.headers['Access-Control-Allow-Origin'], undefined);

  // 14. promo codes for a Telegram subscription. Without the settings nothing changes: the routes are closed, a code is refused
  {
    const t = require('./index.js')._test;
    r = await post('code', { code: 'ABCD-EFGH-JKLM' }); assert.equal(r.statusCode, 404);
    r = await post('tg', { message: { from: { id: 5 }, chat: { id: 5, type: 'private' } } }); assert.equal(r.statusCode, 403);
    r = await post('order', { ...order, promo: 'ABCD-EFGH-JKLM' });
    assert.deepEqual([r.statusCode, json(r).field], [400, 'promo']);

    Object.assign(process.env, { PROMO_SECRET: 'promo-secret', PROMO_BUCKET: 'relyzgo-promo', TG_BOT_TOKEN: 'bot-token', TG_WEBHOOK_SECRET: 'tg-secret', TG_CHANNEL: '@relyzgo' });
    // Object Storage and Telegram are fakes: a map of objects, the members of the channel, what the bot said
    const objects = new Map(), members = new Set([7]), said = [];
    let storageOk = true, tgOk = true;
    const base = global.fetch;
    global.fetch = async (url, init = {}) => {
      const u = String(url), res = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
      if (u.startsWith('https://storage.yandexcloud.net/relyzgo-promo/')) {
        assert.equal(init.headers.Authorization, 'Bearer iam-1', 'the storage is asked with the function\'s own token');
        if (!storageOk) return res(500, 'down');
        const key = u.split('/relyzgo-promo/')[1];
        if (init.method === 'PUT') { objects.set(key, init.body); return res(200, ''); }
        return objects.has(key) ? res(200, objects.get(key)) : res(404, 'NoSuchKey');
      }
      if (u.startsWith('https://api.telegram.org/botbot-token/')) {
        const method = u.split('/').pop(), body = JSON.parse(init.body);
        if (!tgOk) return res(400, { ok: false, description: 'Bad Request: member list is inaccessible' });
        if (method === 'getChatMember') { assert.equal(body.chat_id, '@relyzgo'); return res(200, { ok: true, result: { status: members.has(body.user_id) ? 'member' : 'left' } }); }
        said.push({ method, ...body });
        return res(200, { ok: true, result: {} });
      }
      return base(url, init);
    };
    const ctx = { token: { access_token: 'iam-1' } };
    const call = (route, body, headers = {}) => handler({ httpMethod: 'POST', queryStringParameters: { r: route }, headers: { Origin: 'https://relyzgo.ru', ...headers }, body: JSON.stringify(body) }, ctx);
    const tgHead = { 'X-Telegram-Bot-Api-Secret-Token': 'tg-secret' };

    // the code: the same for one account, another for another, read back however it was typed, a made-up one is refused
    const code = t.codeFor(7);
    assert.match(code, /^[2-9A-HJ-NP-Z]{12}$/);
    assert.equal(t.codeFor(7), code); assert.notEqual(t.codeFor(8), code);
    assert.equal(t.readCode(` ${t.showCode(code).toLowerCase()} `), code);
    assert.equal(t.readCode(code.slice(0, 11) + (code[11] === '2' ? '3' : '2')), '');
    assert.equal(t.readCode('ABCD-EFGH-JKLM'), '');

    // the bot: nobody but Telegram, only private chats
    r = await call('tg', { message: { from: { id: 7 }, chat: { id: 7, type: 'private' } } }); assert.equal(r.statusCode, 403);
    r = await call('tg', { channel_post: { chat: { id: -100, type: 'channel' } } }, tgHead); assert.deepEqual([r.statusCode, said.length], [200, 0]);
    // not in the channel: the way to subscribe and the button to check; pressed again, still not there
    r = await call('tg', { message: { text: '/start site', from: { id: 9 }, chat: { id: 9, type: 'private' } } }, tgHead);
    assert.equal(r.statusCode, 200);
    assert.deepEqual([said.length, said[0].method, said[0].chat_id], [1, 'sendMessage', 9]);
    assert.ok(said[0].text.includes('1352 ₽ вместо 1690 ₽') && !said[0].text.includes('<code>'));
    assert.ok(said[0].text.includes('<a href="https://t.me/relyzgo">')); assert.deepEqual(said[0].reply_markup.inline_keyboard, [[{ text: 'Проверить подписку', callback_data: 'check' }]]);
    said.length = 0; await call('tg', { callback_query: { id: 'cb-1', from: { id: 9 }, message: { chat: { id: 9, type: 'private' } } } }, tgHead);
    assert.deepEqual(said.map((x) => x.method), ['answerCallbackQuery', 'sendMessage']);
    assert.ok(said[1].text.includes('Пока не видим'));
    // subscribed: the code and the link that puts it into the order form
    members.add(9); said.length = 0; await call('tg', { callback_query: { id: 'cb-2', from: { id: 9 }, message: { chat: { id: 9, type: 'private' } } } }, tgHead);
    const code9 = t.codeFor(9);
    assert.ok(said[1].text.includes(`<code>${t.showCode(code9)}</code>`) && said[1].text.includes('один раз'));
    assert.ok(said[1].text.includes(`<a href="https://relyzgo.ru/order/#promo=${code9}">`));
    // the bot is not an admin of the channel: the person is told, Telegram still gets 200
    tgOk = false; r = await call('tg', { message: { from: { id: 7 }, chat: { id: 7, type: 'private' } } }, tgHead); assert.equal(r.statusCode, 200); tgOk = true;

    // the form asks about a code before paying
    r = await call('code', { code: t.showCode(code) }); assert.deepEqual([r.statusCode, json(r).code, json(r).percent], [200, code, 20]);
    r = await call('code', { code: 'ABCD-EFGH-JKLM' }); assert.equal(r.statusCode, 400);
    storageOk = false; r = await call('code', { code }); assert.equal(r.statusCode, 502); storageOk = true;

    // the order: 20% off the release itself, pitching in full; the code travels with the invoice
    assert.equal(t.releaseRub({ kind: 'single', tracks: 1, pitching: 'Нет', promo: code }), 1352);
    assert.equal(t.releaseRub({ kind: 'single', tracks: 1, pitching: 'Да', promo: code }), 2252);
    assert.equal(t.releaseRub({ kind: 'album', tracks: 8, pitching: 'Да', promo: code }), 6420);
    calls.length = 0; r = await call('order', { ...order, promo: t.showCode(code).toLowerCase(), pitching: 'Да', terms: '2027-01-01', sum: '2252' });
    assert.equal(r.statusCode, 200);
    const pInv = calls.find((c) => c.url.endsWith('/api/v3/invoice')).body;
    assert.deepEqual([pInv.amount, pInv.currency, pInv.clientUtm.utm_medium, pInv.clientUtm.utm_source], [2252, 'RUB', `tg-${code}`, 'relyzgo']);
    const pMail = calls.find((c) => c.url.includes('resend')).body;
    assert.ok(pMail.text.includes(`Промокод: ${t.showCode(code)}, скидка 338 ₽`) && pMail.text.includes('ждёт оплаты 2252 ₽'));
    const snap = JSON.parse(Buffer.from(pMail.attachments[0].content, 'base64').toString('utf8'));
    assert.deepEqual([snap.amount, snap.promo], [2252, { code, percent: 20, discount: 338 }]);
    // the page showed the full price, the code is made up, or the buyer pays in dollars: no invoice
    for (const [extra, field] of [[{ promo: code, sum: '1690' }, undefined], [{ promo: 'ABCD-EFGH-JKLM' }, 'promo'], [{ promo: code, method: 'applepay' }, 'promo']]) {
      calls.length = 0; r = await call('order', { ...order, ...extra });
      assert.deepEqual([r.statusCode, json(r).field, calls.some((c) => c.url.endsWith('/api/v3/invoice'))], [400, field, false]);
    }
    // the storage is away: the buyer is told, no invoice
    storageOk = false; calls.length = 0; r = await call('order', { ...order, promo: code });
    assert.deepEqual([r.statusCode, calls.length], [502, 0]); storageOk = true;

    // paid: the code is spent, the owner sees it in «Оплачено»; the webhook repeated changes nothing
    const paidWith = (id) => ({ eventType: 'payment.success', product: { id: 'product-1' }, contractId: id, amount: 1352, currency: 'RUB', buyer: { email: 'a@b.ru' }, clientUtm: { utm_source: 'relyzgo', utm_medium: `tg-${code}`, utm_campaign: 'order' } });
    calls.length = 0; r = await call('lava', paidWith('inv-promo-1'), { 'X-Api-Key': 'hook-secret' });
    assert.equal(r.statusCode, 200); assert.equal(objects.get(`used/${code}`), 'inv-promo-1');
    assert.ok(calls.find((c) => c.url.includes('resend')).body.text.includes(`Промокод: ${t.showCode(code)}\n`));
    await call('lava', paidWith('inv-promo-1'), { 'X-Api-Key': 'hook-secret' }); assert.equal(objects.get(`used/${code}`), 'inv-promo-1');
    // spent: the form and the order refuse it, the bot says so; a second paid invoice with it is shown to the owner
    r = await call('code', { code }); assert.deepEqual([r.statusCode, json(r).error.includes('уже использован')], [400, true]);
    calls.length = 0; r = await call('order', { ...order, promo: code });
    assert.deepEqual([r.statusCode, json(r).field, calls.length], [400, 'promo', 0]);
    said.length = 0; await call('tg', { message: { text: '/promo', from: { id: 7 }, chat: { id: 7, type: 'private' } } }, tgHead);
    assert.ok(said[0].text.includes('уже использован') && !said[0].reply_markup);
    calls.length = 0; await call('lava', paidWith('inv-promo-2'), { 'X-Api-Key': 'hook-secret' });
    assert.ok(calls.find((c) => c.url.includes('resend')).body.text.includes('уже был использован в заказе № INV-PROM'));
    assert.equal(objects.get(`used/${code}`), 'inv-promo-1');
    // the storage is away when the order is paid: «Оплачено» still goes out and says the code was not marked
    storageOk = false; calls.length = 0; r = await call('lava', { ...paidWith('inv-promo-3'), clientUtm: { utm_source: 'relyzgo', utm_medium: `tg-${code9}`, utm_campaign: 'order' } }, { 'X-Api-Key': 'hook-secret' });
    assert.equal(r.statusCode, 200); assert.ok(calls.find((c) => c.url.includes('resend')).body.text.includes('не получилось отметить'));
    storageOk = true;
    // an order without a code is as before
    calls.length = 0; r = await call('order', order);
    assert.deepEqual([r.statusCode, calls.find((c) => c.url.endsWith('/api/v3/invoice')).body.amount, calls.find((c) => c.url.endsWith('/api/v3/invoice')).body.clientUtm.utm_medium], [200, 1690, 'site']);
    global.fetch = base;
  }

  // 15. the bot as the way to the site and as the support line (Telegram and Object Storage are fakes, as in 14)
  {
    const objects = new Map(), members = new Set([7]), said = [], blocked = new Set();
    let storageOk = true, nextId = 500;
    const base = global.fetch;
    global.fetch = async (url, init = {}) => {
      const u = String(url), res = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
      if (u.startsWith('https://storage.yandexcloud.net/relyzgo-promo/')) {
        if (!storageOk) return res(500, 'down');
        const key = u.split('/relyzgo-promo/')[1];
        if (init.method === 'PUT') { objects.set(key, init.body); return res(200, ''); }
        return objects.has(key) ? res(200, objects.get(key)) : res(404, 'NoSuchKey');
      }
      if (u.startsWith('https://api.telegram.org/botbot-token/')) {
        const method = u.split('/').pop(), body = JSON.parse(init.body);
        if (method === 'getChatMember') return res(200, { ok: true, result: { status: members.has(body.user_id) ? 'member' : 'left' } });
        if (blocked.has(body.chat_id)) return res(403, { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' });
        const message_id = ++nextId; said.push({ method, sent: message_id, ...body }); // sent: the id of the bot's own message
        return res(200, { ok: true, result: { message_id } });
      }
      return base(url, init);
    };
    const ctx = { token: { access_token: 'iam-1' } }, tgHead = { 'X-Telegram-Bot-Api-Secret-Token': 'tg-secret' };
    const tgSend = async (update) => { said.length = 0; const x = await handler({ httpMethod: 'POST', queryStringParameters: { r: 'tg' }, headers: tgHead, body: JSON.stringify(update) }, ctx); assert.equal(x.statusCode, 200); return said.slice(); };
    const from = (id, extra = {}) => ({ from: { id, first_name: 'Аня', last_name: '<b>Крик</b>', username: 'anya', ...extra }, chat: { id, type: 'private' } });
    const buttons = (m) => m.reply_markup.inline_keyboard.flat();

    // no owner set: the menu leads to the site and to the manager; a plain message gets the menu, nothing is passed on
    let out = await tgSend({ message: { message_id: 1, text: '/start', ...from(9) } });
    assert.deepEqual([out.length, out[0].chat_id], [1, 9]);
    assert.deepEqual(buttons(out[0]).map((b) => b.text), ['Приложение', 'Выпуск', 'Продвижение', 'Инструкция', 'Калькулятор', 'Блог', 'Скидка 20%', 'Советы', 'Менеджер']);
    assert.ok(!out[0].text.includes('поддержка'));
    // only «Приложение» leads out of the chat (Telegram draws an icon on such buttons); short names, two in a row at most
    assert.deepEqual(buttons(out[0])[0], { text: 'Приложение', web_app: { url: 'https://relyzgo.ru/app/' }, style: 'primary' });
    assert.ok(buttons(out[0]).every((b, i) => (i ? b.callback_data && !b.web_app : true) && !b.url && b.text.length <= 12) && out[0].reply_markup.inline_keyboard.every((row) => row.length <= 2));
    // a section opens in the same message: its one link and the way back
    const press = (data, id = 9) => tgSend({ callback_query: { id: 'p', data, from: from(id).from, message: { message_id: 50, chat: from(id).chat } } });
    for (const [name, url] of [['release', 'https://relyzgo.ru/order/?utm_source=telegram&utm_medium=bot#form'], ['promotion', 'https://relyzgo.ru/prodvizhenie-muzyki/?utm_source=telegram&utm_medium=bot'], ['guide', 'https://relyzgo.ru/kak-vypustit-pesnyu/?utm_source=telegram&utm_medium=bot'], ['calc', 'https://relyzgo.ru/kalkulyator-royalti/?utm_source=telegram&utm_medium=bot'], ['blog', 'https://relyzgo.ru/blog/?utm_source=telegram&utm_medium=bot']]) {
      out = await press(`s:${name}`);
      assert.deepEqual([out[1].method, out[1].message_id, out[1].text.includes(`<a href="${url.replace('&', '&amp;')}">`), buttons(out[1]).map((b) => b.callback_data)], ['editMessageText', 50, true, ['menu']]);
    }
    out = await press('app'); assert.deepEqual([out.at(-1).method, buttons(out.at(-1)).length > 5], ['editMessageText', true]); // a menu sent before
    out = await press('menu'); assert.deepEqual([out[1].method, buttons(out[1]).length], ['editMessageText', 9]);
    out = await press('manager'); assert.ok(out[1].text.includes('https://t.me/'));
    out = await tgSend({ message: { message_id: 2, text: 'Сколько ждать релиз?', ...from(9) } });
    assert.deepEqual([out.length, out[0].chat_id, !!out[0].reply_markup], [1, 9, true]);

    process.env.TG_ADMIN_ID = '100';
    // the menu with the owner set: a question button; the window's link and /promo still give the code
    out = await tgSend({ message: { message_id: 3, text: '/start', ...from(9) } });
    assert.deepEqual(buttons(out[0]).at(-1), { text: 'Вопрос', callback_data: 'ask' });
    assert.ok(out[0].text.includes('ответит поддержка') && !out[0].text.includes('администратор'));
    out = await tgSend({ message: { message_id: 4, text: '/start site', ...from(7) } }); assert.ok(out[0].text.includes('<code>'));
    out = await tgSend({ message: { message_id: 5, text: '/promo@relyzgo_bot', ...from(9) } }); assert.ok(out[0].text.includes('Подпишитесь на канал'));
    out = await tgSend({ callback_query: { id: 'c1', data: 'promo', from: from(9).from, message: { chat: from(9).chat } } });
    assert.deepEqual([out[0].method, out[1].text.includes('Здравствуйте! Подпишитесь')], ['answerCallbackQuery', true]);
    out = await tgSend({ callback_query: { id: 'c2', data: 'ask', from: from(9).from, message: { chat: from(9).chat } } });
    assert.ok(out[1].text.startsWith('Напишите вопрос прямо сюда'));
    out = await tgSend({ message: { message_id: 6, text: '/help', ...from(9) } }); assert.ok(out[0].text.startsWith('Напишите вопрос'));

    // a question: the owner gets it with the name and the way to answer; the person is told once, not after every message
    out = await tgSend({ message: { message_id: 10, text: 'Сколько ждать <релиз>? #id555', ...from(9) } });
    assert.deepEqual(out.map((m) => [m.method, m.chat_id]), [['sendMessage', 100], ['sendMessage', 9]]);
    assert.ok(out[0].text.startsWith('<b>Вопрос от Аня &lt;b&gt;Крик&lt;/b&gt; · @anya</b>\n\nСколько ждать &lt;релиз&gt;? #id555\n\n'));
    assert.ok(out[0].text.endsWith('Чтобы ответить, ответьте на это сообщение. #id9'));
    assert.equal(out[1].text, 'Вопрос передан поддержке. Ответ придёт сюда, в этот чат.');
    const asked = out[0];
    assert.equal(objects.get(`support/${asked.sent}`), '9');
    out = await tgSend({ message: { message_id: 11, text: 'И ещё вопрос', ...from(9) } });
    assert.deepEqual(out.map((m) => m.chat_id), [100], 'the second message goes to the owner without a second «передан»');
    // Telegram repeats an update: the owner does not get the question twice
    out = await tgSend({ message: { message_id: 11, text: 'И ещё вопрос', ...from(9) } }); assert.equal(out.length, 0);
    // a photo or a voice message: a line about who it is from, then the message itself; a reply to either finds the person
    out = await tgSend({ message: { message_id: 12, voice: { file_id: 'v' }, ...from(9, { username: undefined }) } });
    assert.deepEqual(out.map((m) => m.method), ['sendMessage', 'copyMessage']);
    assert.deepEqual([out[1].chat_id, out[1].from_chat_id, out[1].message_id], [100, 9, 12]);
    assert.ok(out[0].text.startsWith('<b>Сообщение от Аня &lt;b&gt;Крик&lt;/b&gt;</b>'));
    const voice = out[1];
    assert.equal(objects.get(`support/${voice.sent}`), '9');

    // the owner answers with Reply: the person gets it from the support, the owner is told it went
    const owner = { from: { id: 100, first_name: 'Влад' }, chat: { id: 100, type: 'private' } };
    out = await tgSend({ message: { message_id: 20, text: 'Обычно <3 дней', reply_to_message: { message_id: asked.sent, from: { is_bot: true }, text: 'x' }, ...owner } });
    assert.deepEqual(out.map((m) => [m.chat_id, m.text]), [[9, '<b>Поддержка relyzgo</b>\n\nОбычно &lt;3 дней'], [100, 'Ответ отправлен.']]);
    assert.deepEqual(out[1].reply_parameters, { message_id: 20 });
    // a reply with a file, to the copied voice message
    out = await tgSend({ message: { message_id: 21, document: { file_id: 'd' }, reply_to_message: { message_id: voice.sent, from: { is_bot: true } }, ...owner } });
    assert.deepEqual([out[0].method, out[0].chat_id, out[0].from_chat_id, out[0].message_id, out[1].text], ['copyMessage', 9, 100, 21, 'Ответ отправлен.']);
    // the storage is away: the tag at the end of the bot's message still finds the person, a tag typed by a person does not
    storageOk = false;
    out = await tgSend({ message: { message_id: 22, text: 'Да', reply_to_message: { message_id: 999, from: { is_bot: true }, text: 'Вопрос от X\n\n#id555 текст\n\nЧтобы ответить, ответьте на это сообщение. #id9' }, ...owner } });
    assert.deepEqual([out[0].chat_id, out[1].text], [9, 'Ответ отправлен.']);
    out = await tgSend({ message: { message_id: 23, text: 'Да', reply_to_message: { message_id: 998, from: { is_bot: true }, text: 'ответ про #id555 в середине' }, ...owner } });
    assert.deepEqual(out.map((m) => [m.chat_id, m.text]), [[100, 'Не нашёл, кому ответить. Ответьте на сообщение с вопросом клиента.']]);
    out = await tgSend({ message: { message_id: 24, text: 'Да', reply_to_message: { message_id: 997, from: { id: 100 }, text: 'моё сообщение #id555' }, ...owner } });
    assert.equal(out[0].text.startsWith('Не нашёл'), true);
    // a question still reaches the owner without the storage, and the person is told
    out = await tgSend({ message: { message_id: 13, text: 'Ау', ...from(9) } });
    assert.deepEqual(out.map((m) => m.chat_id), [100, 9]);
    storageOk = true;
    // the person stopped the bot: the owner is told the reply did not go
    blocked.add(9);
    out = await tgSend({ message: { message_id: 25, text: 'Да', reply_to_message: { message_id: asked.sent, from: { is_bot: true } }, ...owner } });
    assert.deepEqual(out.map((m) => [m.chat_id, m.text]), [[100, 'Не доставлено: человек остановил бота.']]);
    blocked.delete(9);
    // the owner writes without Reply: told how to answer; the owner's menu says where questions come
    out = await tgSend({ message: { message_id: 26, text: 'Привет', ...owner } });
    assert.deepEqual([out.length, out[0].chat_id, out[0].text.startsWith('Чтобы ответить клиенту')], [1, 100, true]);
    out = await tgSend({ message: { message_id: 27, text: '/start', ...owner } });
    assert.ok(out[0].text.includes('Вы администратор'));
    // «Вопрос» is the clients' button: the owner has the panel in its place, and nobody else sees it
    assert.deepEqual(buttons(out[0]).at(-1), { text: 'Админка', callback_data: 'admin' });
    out = await press('admin', 100); assert.ok(out.at(-1).text.startsWith('<b>Админка</b>'));
    out = await press('admin', 9); assert.ok(!out.some((m) => m.text?.includes('Админка')));
    // the owner has not opened the bot: the person is sent to the manager, nothing is lost silently
    blocked.add(100); objects.delete('support/ack/9');
    out = await tgSend({ message: { message_id: 14, text: 'Есть кто?', ...from(9) } });
    assert.deepEqual(out.map((m) => [m.chat_id, m.text.startsWith('Не получилось передать вопрос. Напишите менеджеру: https://t.me/')]), [[9, true]]);
    blocked.delete(100);
    // groups and other bots are not answered
    out = await tgSend({ message: { message_id: 30, text: 'Вопрос', from: { id: 9 }, chat: { id: -5, type: 'group' } } }); assert.equal(out.length, 0);
    out = await tgSend({ message: { message_id: 31, text: 'Вопрос', from: { id: 77, is_bot: true }, chat: { id: 77, type: 'private' } } }); assert.equal(out.length, 0);
    // the mini app (?r=app): Telegram signs its words with the bot's token, only they are believed
    const crypto = require('node:crypto'), index = require('./index.js');
    const signed = (user, at = Math.floor(Date.now() / 1000), token = 'bot-token') => {
      const p = new URLSearchParams({ query_id: 'q1', user: JSON.stringify(user), auth_date: String(at), signature: 'sig' });
      const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
      p.set('hash', crypto.createHmac('sha256', crypto.createHmac('sha256', 'WebAppData').update(token).digest()).update(check).digest('hex'));
      return p.toString();
    };
    const app = async (body) => { said.length = 0; const x = await handler({ httpMethod: 'POST', queryStringParameters: { r: 'app' }, headers: { origin: 'https://relyzgo.ru' }, body: JSON.stringify(body) }, ctx); return [x.statusCode, JSON.parse(x.body)]; };
    // not Telegram's words: another bot's token, a changed name, old words, no words at all
    for (const bad of [signed({ id: 7 }, undefined, 'other-token'), signed({ id: 7 }).replace('q1', 'q2'), signed({ id: 7 }, Math.floor(Date.now() / 1000) - 2 * 86400), '', 'hash=', undefined]) {
      r = await app({ initData: bad });
      assert.deepEqual([r[0], !!r[1].code, said.length], [403, false, 0]);
    }
    // in the channel: the person's own code, the same one the bot gives; not in it: the way to the channel, no code
    r = await app({ initData: signed({ id: 7, first_name: 'Аня' }) });
    assert.deepEqual([r[0], r[1].promo, r[1].percent, r[1].now.replace(/\s/g, ' '), r[1].was.replace(/\s/g, ' ')], [200, 'code', 20, '1352 ₽', '1690 ₽']);
    assert.equal(r[1].code, index._test.showCode(index._test.codeFor(7)));
    r = await app({ initData: signed({ id: 9 }) });
    assert.deepEqual([r[0], r[1].promo, r[1].channel, r[1].code], [200, 'join', 'https://t.me/relyzgo', undefined]);
    // only the owner's app gets the way to the panel
    assert.equal(r[1].owner, undefined); r = await app({ initData: signed({ id: 100 }) }); assert.equal(r[1].owner, true);
    // a spent code is not shown again
    objects.set(`used/${index._test.codeFor(7)}`, 'inv-1');
    r = await app({ initData: signed({ id: 7 }) });
    assert.deepEqual([r[0], r[1].promo, r[1].code], [200, 'used', undefined]);
    objects.delete(`used/${index._test.codeFor(7)}`);
    // Telegram does not answer: the screen is told to try again, no code is guessed
    blocked.add(7); members.delete(7);
    const tgFetch = global.fetch;
    global.fetch = async (url, init) => (String(url).endsWith('/getChatMember') ? { ok: false, status: 500, json: async () => ({ ok: false, error_code: 500 }) } : tgFetch(url, init));
    r = await app({ initData: signed({ id: 7 }) });
    assert.deepEqual([r[0], !!r[1].error, r[1].code], [502, true, undefined]);
    global.fetch = tgFetch; blocked.delete(7); members.add(7);
    // «Задать вопрос» in the mini app: the bot writes to that person's chat that it waits for the question
    r = await app({ initData: signed({ id: 9 }), action: 'ask' });
    assert.deepEqual([r[0], r[1].ok, said.map((m) => [m.chat_id, m.text.startsWith('Напишите вопрос прямо сюда')])], [200, true, [[9, true]]]);
    r = await app({ initData: signed({ id: 100 }), action: 'ask' });
    assert.ok(said[0].text.startsWith('Чтобы ответить клиенту'));
    r = await app({ initData: signed({ id: 7 }, undefined, 'other-token'), action: 'ask' });
    assert.deepEqual([r[0], said.length], [403, 0]);
    delete process.env.TG_ADMIN_ID;
    global.fetch = base;
  }

  console.log('all payment function checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
