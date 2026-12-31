'use strict';
/*
 * relyzgo payments: one Yandex Cloud Function, public over HTTPS.
 *
 *   POST ?r=order  — the order form on /order/. Checks the fields, creates a lava.top invoice
 *                    for the fixed price (СБП through PAY2ME or a Russian card through SMART_GLOCAL in roubles,
 *                    or Apple Pay through UNLIMINT in dollars for foreign cards, as the buyer chose), emails the release data with the
 *                    invoice id and answers { url, order } — the lava payment page and the short order number.
 *   POST ?r=lava   — lava.top webhook. Accepts only requests with our X-Api-Key, only for relyzgo
 *                    invoices; on payment.success sends «оплачено», on payment.failed «оплата не прошла»
 *                    (with lava's reason and the buyer's email, so the manager can write to them).
 *   POST ?r=promo  — the order form on /order/prodvizhenie/: the same as ?r=order, the price is the chosen pack's
 *                    (promo-prices.json; closed until "approved" is true there).
 *   timer (every 15 min, Yandex Cloud trigger) — reminds buyers who left the payment page: a relyzgo
 *                    invoice still unpaid an hour after it was made gets one email to the buyer
 *                    («Ваш релиз ждёт оплаты», link back to the order page), with a copy to the owner.
 *
 * The lava product is shared with coverplace (one dynamic-price product, «Cover Art Place — order»),
 * so relyzgo invoices are told apart by their UTM mark: every invoice made here carries
 * utm_source=relyzgo, lava sends it back in the webhook and keeps it on the invoice.
 *
 * Nothing is stored: the two emails are linked by the invoice (contract) id.
 * The order email is sent before the buyer goes to pay; if it cannot be sent, no payment link is
 * given, so a paid order never comes without its data.
 *
 * Email, not Telegram: api.telegram.org cannot be reached from Yandex Cloud (connect timeout,
 * checked 17.12.2026), while Resend answers in ~0.2 s.
 *
 * Settings come from the function's environment (see deploy.mjs); nothing secret is in this file.
 */

const crypto = require('node:crypto');

const env = (name, fallback = '') => (process.env[name] || fallback).trim();
const LAVA_BASE = env('LAVA_BASE_URL', 'https://gate.lava.top').replace(/\/$/, '');
const SITE_URL = env('SITE_URL', 'https://relyzgo.ru').replace(/\/$/, '');
const PRICE_RUB = Number(env('PRICE_RUB', '1690'));
// Apple Pay in lava exists only in USD/EUR through UNLIMINT (foreign cards; Russian cards cannot be added to Apple Pay)
const PRICE_USD = Number(env('PRICE_USD', '19'));
const MARK = 'relyzgo';
// how the buyer pays: the form sends `method`; anything else (an older page) is СБП
const PAY = {
  sbp: { label: 'СБП', paymentProvider: 'PAY2ME', paymentMethod: 'SBP' },
  card: { label: 'Карта', paymentProvider: 'SMART_GLOCAL', paymentMethod: 'CARD' },
  applepay: { label: 'Apple Pay', paymentProvider: 'UNLIMINT', paymentMethod: 'APPLE_PAY', currency: 'USD' },
};
/** What the buyer pays by this way: roubles, or dollars for Apple Pay. */
const priceOf = (method) => (PAY[method].currency === 'USD' ? { currency: 'USD', amount: PRICE_USD, text: `${PRICE_USD} $` } : { currency: 'RUB', amount: PRICE_RUB, text: `${PRICE_RUB} ₽` });
const ORIGINS = env('ALLOWED_ORIGINS', SITE_URL).split(',').map((s) => s.trim()).filter(Boolean);

// ---------- http helpers ----------

function header(event, name) {
  const h = event.headers || {};
  const key = Object.keys(h).find((k) => k.toLowerCase() === name);
  return key ? String(h[key]) : '';
}

function cors(event) {
  const origin = header(event, 'origin');
  if (!origin || !ORIGINS.includes(origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}

function reply(event, statusCode, body) {
  return { statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(event) }, body: JSON.stringify(body) };
}

function readJson(event) {
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : String(event.body || '');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Equal-time comparison, so the webhook key cannot be guessed by timing. */
function sameSecret(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

// ---------- order form ----------

const LIMITS = { artist: 120, release: 160, owner: 160, audio: 1000, cover: 1000, lyrics: 10000, email: 254 };

function text(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function isLink(v) {
  try {
    const u = new URL(v);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

/** Returns { order } or { field, error } for the first bad field. */
function checkOrder(body) {
  if (!body || typeof body !== 'object') return { error: 'Не получилось прочитать заказ. Обновите страницу и попробуйте ещё раз.' };
  const o = {};
  for (const [k, max] of Object.entries(LIMITS)) o[k] = text(body[k], max);
  o.explicit = body.explicit === 'Да' ? 'Да' : 'Нет';
  o.ai = body.ai === 'Да' ? 'Да' : 'Нет';
  o.method = Object.hasOwn(PAY, body.method) ? body.method : 'sbp';
  if (!o.artist) return { field: 'artist', error: 'Укажите исполнителя' };
  if (!o.release) return { field: 'release', error: 'Укажите название релиза' };
  // track and cover links are required: the release cannot go out without them
  if (!o.audio) return { field: 'audio', error: 'Добавьте ссылку на трек' };
  if (!o.cover) return { field: 'cover', error: 'Добавьте ссылку на обложку' };
  if (!isLink(o.audio)) return { field: 'audio', error: 'Проверьте ссылку на трек' };
  if (!isLink(o.cover)) return { field: 'cover', error: 'Проверьте ссылку на обложку' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) return { field: 'email', error: 'Проверьте почту' };
  return { order: o };
}

/** The release order by default; a promotion order brings its own price, marks and return page. */
async function createInvoice({ email, method, price, utm, paid = '/order/paid/', back = '/order/' }) {
  const res = await fetch(`${LAVA_BASE}/api/v3/invoice`, {
    method: 'POST',
    headers: { 'X-Api-Key': env('LAVA_API_KEY'), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      email,
      offerId: env('LAVA_OFFER_ID'),
      currency: price.currency,
      amount: price.amount,
      periodicity: 'ONE_TIME',
      buyerLanguage: 'RU',
      // СБП or a Russian card (the card form on the lava page works since 19.12.2026), or Apple Pay in dollars
      paymentProvider: PAY[method].paymentProvider,
      paymentMethod: PAY[method].paymentMethod,
      // the mark that tells relyzgo invoices from coverplace ones on the shared product
      // utm_term / utm_content carry the artist and the release, so the reminder can name the release
      clientUtm: { utm_source: MARK, utm_medium: 'site', ...utm },
      successful_return_url: `${SITE_URL}${paid}`,
      failure_return_url: `${SITE_URL}${back}?pay=fail`,
      cancel_return_url: `${SITE_URL}${back}?pay=cancel`,
    }),
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.paymentUrl || !data?.id) {
    // lava's answer names the field it did not accept; the API key travels in a header and is never in it
    console.error('lava invoice failed', res.status, JSON.stringify(data)?.slice(0, 1500));
    throw new Error('invoice');
  }
  return { id: data.id, url: data.paymentUrl };
}

// ---------- email (Resend) ----------

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Sends one email to the owner. `key` makes a retried webhook send the same email only once. */
async function mail({ subject, rows, note, replyTo, key }) {
  const html = `<div style="font:15px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111">${note ? `<p>${note}</p>` : ''}`
    + `<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#666;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="white-space:pre-wrap">${/^https?:\/\//.test(v) ? `<a href="${esc(v)}">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}</table></div>`;
  const text = [note?.replace(/<[^>]+>/g, ''), ...rows.map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('\n');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
    body: JSON.stringify({ from: env('MAIL_FROM'), to: env('ORDER_EMAIL').split(',').map((a) => a.trim()), subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    console.error('mail failed', res.status, (await res.text().catch(() => '')).slice(0, 500));
    throw new Error('mail');
  }
}

/** The short order number the buyer sees on the «Заказ оплачен» page and every owner email carries. */
const orderNo = (id) => String(id).slice(0, 8).toUpperCase();

async function sendOrder(o, invoiceId) {
  await mail({
    subject: `Заказ relyzgo № ${orderNo(invoiceId)}: ${o.artist} — ${o.release} (ждёт оплаты)`,
    note: `Новый заказ, ждёт оплаты ${priceOf(o.method).text}. Когда покупатель заплатит, придёт письмо «Оплачено» с тем же номером заказа.`,
    replyTo: o.email,
    rows: [
      ['Исполнитель', o.artist], ['Релиз', o.release], ...(o.owner ? [['ФИО правообладателя', o.owner]] : []),
      ['Трек', o.audio], ['Обложка', o.cover], ['Ненормативная лексика', o.explicit], ['Сделан с ИИ', o.ai],
      ['Почта', o.email], ['Способ оплаты', PAY[o.method].label], ['Счёт lava', invoiceId], ...(o.lyrics ? [['Текст песни', o.lyrics]] : []),
    ],
  });
}

async function handleOrder(event) {
  const checked = checkOrder(readJson(event));
  if (!checked.order) return reply(event, 400, { error: checked.error, field: checked.field });
  let invoice;
  try {
    const o = checked.order;
    invoice = await createInvoice({ email: o.email, method: o.method, price: priceOf(o.method), utm: { utm_campaign: 'order', utm_term: o.artist.slice(0, 100), utm_content: o.release.slice(0, 100) } });
  } catch {
    return reply(event, 502, { error: 'Не получилось создать оплату. Деньги не списаны — попробуйте ещё раз.' });
  }
  try {
    await sendOrder(checked.order, invoice.id);
  } catch {
    return reply(event, 502, { error: 'Не получилось отправить заказ. Деньги не списаны — попробуйте ещё раз.' });
  }
  return reply(event, 200, { url: invoice.url, order: orderNo(invoice.id) });
}

// ---------- promotion order ----------

// The numbers of listeners (people who receive the track, never plays) and their prices: one file for the site (src/promo.ts) and for this function, so the page and the invoice
// cannot show different sums. Orders are not taken until the owner approves the prices ("approved": true).
const PROMO = require('./promo-prices.json');
const PROMO_PAGES = ['muzyki', 'yandeks-muzyka', 'vk-muzyka'];
const PROMO_PRESAVE = 'Пресейв BandLink';
const PROMO_PLATFORMS = ['Яндекс Музыка', 'VK Музыка', 'Spotify', PROMO_PRESAVE];
const promoOpen = () => PROMO.approved === true || env('PROMO_OPEN') === '1';
const packPrice = (pack, method) => (PAY[method].currency === 'USD' ? { currency: 'USD', amount: pack.usd, text: `${pack.usd} $` } : { currency: 'RUB', amount: pack.rub, text: `${pack.rub} ₽` });

/** Returns { promo } or { field, error } for the first bad field. */
function checkPromo(body) {
  if (!body || typeof body !== 'object') return { error: 'Не получилось прочитать заказ. Обновите страницу и попробуйте ещё раз.' };
  const pack = PROMO.packs.find((x) => x.id === body.pack);
  if (!pack) return { error: 'Выберите число слушателей и попробуйте ещё раз.' };
  // a pre-save and a track have their own least and most
  const [lo, hi] = PROMO.ranges[body.platform === PROMO_PRESAVE ? 'presave' : 'track'];
  if (pack.qty < lo || pack.qty > hi) return { error: 'Выберите число слушателей и попробуйте ещё раз.' };
  const p = {
    pack, link: text(body.link, 1000), similar: text(body.similar, 300), note: text(body.note, 2000), telegram: text(body.telegram, 100), email: text(body.email, 254),
    platform: PROMO_PLATFORMS.includes(body.platform) ? body.platform : PROMO_PLATFORMS[0],
    page: PROMO_PAGES.includes(body.page) ? body.page : PROMO_PAGES[0],
    method: Object.hasOwn(PAY, body.method) ? body.method : 'sbp',
  };
  if (!p.link) return { field: 'link', error: 'Добавьте ссылку на трек' };
  if (!isLink(p.link)) return { field: 'link', error: 'Проверьте ссылку на трек' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) return { field: 'email', error: 'Проверьте почту' };
  return { promo: p };
}

async function handlePromo(event) {
  if (!promoOpen()) return reply(event, 503, { error: 'Заказы на продвижение пока не принимаем. Напишите менеджеру в Telegram.' });
  const checked = checkPromo(readJson(event));
  if (!checked.promo) return reply(event, 400, { error: checked.error, field: checked.field });
  const p = checked.promo;
  const price = packPrice(p.pack, p.method);
  let invoice;
  try {
    invoice = await createInvoice({
      email: p.email, method: p.method, price,
      utm: { utm_campaign: 'promo', utm_term: p.pack.id, utm_content: p.page },
      paid: '/order/paid/?for=promo', back: '/order/prodvizhenie/',
    });
  } catch {
    return reply(event, 502, { error: 'Не получилось создать оплату. Деньги не списаны — попробуйте ещё раз.' });
  }
  try {
    await mail({
      subject: `Заказ продвижения relyzgo № ${orderNo(invoice.id)}: ${p.pack.name}, ${p.platform} (ждёт оплаты)`,
      note: `Новый заказ на продвижение, ждёт оплаты ${price.text}. Когда покупатель заплатит, придёт письмо «Оплачено» с тем же номером заказа.`,
      replyTo: p.email,
      rows: [
        ['Рассылка', p.pack.name], ['Сумма', price.text], ['Ссылка', p.link], ['Куда ведём', p.platform],
        ...(p.similar ? [['Похожие артисты', p.similar]] : []), ...(p.note ? [['О релизе', p.note]] : []),
        ['Почта', p.email], ...(p.telegram ? [['Telegram', p.telegram]] : []), ['Способ оплаты', PAY[p.method].label], ['Счёт lava', invoice.id],
      ],
    });
  } catch {
    return reply(event, 502, { error: 'Не получилось отправить заказ. Деньги не списаны — попробуйте ещё раз.' });
  }
  return reply(event, 200, { url: invoice.url, order: orderNo(invoice.id) });
}

// ---------- lava webhook ----------

/** Asks lava itself whether the invoice is paid: the webhook alone is not trusted with money. */
async function invoiceStatus(id) {
  try {
    const res = await fetch(`${LAVA_BASE}/api/v1/invoices/${encodeURIComponent(id)}`, { headers: { 'X-Api-Key': env('LAVA_API_KEY'), Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json();
    return { status: String(data.status || ''), amount: Number(data.receipt?.amount), utm: String(data.clientUtm?.utm_source || ''), campaign: String(data.clientUtm?.utm_campaign || '') };
  } catch {
    return null;
  }
}

async function handleLava(event) {
  // lava sends the key we set in its cabinet (Интеграции → API → Webhook, «API key»)
  if (!sameSecret(header(event, 'x-api-key'), env('LAVA_WEBHOOK_KEY'))) return reply(event, 403, { error: 'forbidden' });
  const body = readJson(event);
  if (!body) return reply(event, 400, { error: 'bad json' });

  const type = body.eventType || body.event_type || '';
  // a paid order and a failed payment need a message; refunds are made by hand in the lava cabinet anyway
  if (type !== 'payment.success' && type !== 'payment.failed') return reply(event, 200, { ok: true, ignored: type });

  const productId = body.product?.id || '';
  if (productId && productId !== env('LAVA_PRODUCT_ID')) return reply(event, 200, { ok: true, ignored: 'other product' });

  // the product is shared with coverplace: only invoices with our mark are ours.
  // The mark comes in the webhook; if lava left it out, the invoice itself is asked.
  const id = String(body.contractId || '');
  const check = id ? await invoiceStatus(id) : null;
  const mark = String(body.clientUtm?.utm_source || check?.utm || '');
  if (mark !== MARK) {
    // an event we cannot read the mark of yet (lava did not answer) is retried later
    if (!body.clientUtm && id && !check) return reply(event, 503, { error: 'retry' });
    return reply(event, 200, { ok: true, ignored: 'not relyzgo' });
  }

  // which form the order came from: the owner looks for the matching first email by its name
  const promo = (body.clientUtm?.utm_campaign || check?.campaign) === 'promo';
  const what = promo ? 'заказ продвижения relyzgo' : 'заказ relyzgo', first = promo ? 'Данные заказа — в письме «Заказ продвижения relyzgo»' : 'Данные релиза — в письме «Заказ relyzgo»';
  try {
    if (type === 'payment.failed') {
      await mail({
        key: `failed-${id}`,
        subject: `Оплата не прошла: ${what} № ${orderNo(id)}`,
        note: `Покупатель не смог оплатить. ${first} с тем же номером заказа. Можно ответить на это письмо: ответ уйдёт покупателю.`,
        replyTo: body.buyer?.email,
        rows: [['Причина от lava', body.errorMessage || 'не указана'], ['Счёт lava', id], ...(body.buyer?.email ? [['Почта', body.buyer.email]] : [])],
      });
      return reply(event, 200, { ok: true });
    }
    const confirmed = check?.status === 'COMPLETED';
    await mail({
      key: `paid-${id}`,
      subject: `Оплачено: ${what} № ${orderNo(id)}`,
      note: confirmed ? `Оплата подтверждена в lava. ${first} с тем же номером заказа.` : 'lava не подтвердила статус по запросу — проверьте счёт в кабинете lava.',
      replyTo: body.buyer?.email,
      rows: [['Сумма', `${body.amount ?? ''} ${body.currency || 'RUB'}`], ['Счёт lava', id], ...(body.buyer?.email ? [['Почта', body.buyer.email]] : [])],
    });
  } catch {
    // 503 makes lava retry the webhook (up to 20 times), so a paid order is not missed
    return reply(event, 503, { error: 'retry' });
  }
  return reply(event, 200, { ok: true });
}

// ---------- reminder for unpaid orders ----------

const REMIND_AFTER_MIN = 60; // an invoice older than this and still unpaid gets a reminder
const REMIND_WINDOW_H = 6; // older invoices are left alone (and Resend keeps idempotency keys for 24 h)
const TELEGRAM_URL = env('TELEGRAM_URL', 'https://t.me/wf_product');
// test orders made while building the site must never get reminders
const SKIP_EMAIL = /@(example\.(com|org|ru)|relyzgo\.ru)$/i;

async function lava(path) {
  // the invoice list takes lava 5–10 s to build; the timer run has a 60 s budget
  const res = await fetch(`${LAVA_BASE}${path}`, { headers: { 'X-Api-Key': env('LAVA_API_KEY'), Accept: 'application/json' }, signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`lava ${res.status}`);
  return res.json();
}

/** One email to the buyer, a hidden copy to the owner. A repeated key is answered by Resend without a second email. */
async function mailBuyer({ to, subject, html, text, key }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: env('MAIL_FROM'), to: [to], bcc: env('ORDER_EMAIL').split(',').map((a) => a.trim()), subject, html, text }),
    signal: AbortSignal.timeout(8000),
  });
  // 409: this key was already used today for this buyer (a newer invoice changes the body) — they were reminded
  if (res.ok || res.status === 409) return res.ok ? 'sent' : 'already';
  console.error('reminder mail failed', res.status, (await res.text().catch(() => '')).slice(0, 300));
  throw new Error('mail');
}

function reminderMail(artist, release, price = `${PRICE_RUB} ₽`) {
  const what = release ? `релиза «${release}»${artist ? ` (${artist})` : ''}` : 'релиза';
  const link = `${SITE_URL}/order/?pay=resume#form`;
  const btn = 'display:inline-block;padding:14px 22px;border-radius:14px;text-decoration:none;font-weight:600';
  const html = `<div style="font:15px/1.55 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;max-width:520px">`
    + `<p>Здравствуйте!</p>`
    + `<p>Вы оформили выпуск ${esc(what)} на relyzgo, но оплата не завершилась. Деньги не списаны.</p>`
    + `<p>Чтобы трек вышел на Яндекс Музыке, VK Музыке, Звуке, Spotify и других площадках, завершите оплату — ${price}. Данные заказа сохранены на сайте, если вы открываете его с того же устройства.</p>`
    + `<p style="margin:24px 0"><a href="${esc(link)}" style="${btn};background:#e8174f;color:#fff">Завершить оплату</a></p>`
    + `<p>Не получается оплатить или остались вопросы? Напишите менеджеру — поможем: <a href="${esc(TELEGRAM_URL)}">${esc(TELEGRAM_URL.replace('https://t.me/', '@'))}</a> в Telegram.</p>`
    + `<p style="color:#777;font-size:13px">Это единственное напоминание о заказе, больше писем не будет.</p></div>`;
  const text = `Здравствуйте!\n\nВы оформили выпуск ${what} на relyzgo, но оплата не завершилась. Деньги не списаны.\n\n`
    + `Завершить оплату (${price}): ${link}\n\nВопросы — менеджеру в Telegram: ${TELEGRAM_URL}\n\nЭто единственное напоминание о заказе.`;
  return { subject: `Ваш релиз${release ? ` «${release}»` : ''} ждёт оплаты`, html, text };
}

/** The same single reminder for a promotion order: it goes back to its own order page. */
function promoReminder(pack, price) {
  const link = `${SITE_URL}/order/prodvizhenie/?pay=resume#form`;
  const html = `<div style="font:15px/1.55 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;max-width:520px"><p>Здравствуйте!</p>`
    + `<p>Вы оформили продвижение трека на relyzgo: рассылка на ${esc(pack.name)}. Но оплата не завершилась. Деньги не списаны.</p>`
    + `<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;padding:14px 22px;border-radius:14px;text-decoration:none;font-weight:600;background:#e8174f;color:#fff">Завершить оплату — ${esc(price)}</a></p>`
    + `<p>Остались вопросы? Напишите менеджеру: <a href="${esc(TELEGRAM_URL)}">${esc(TELEGRAM_URL.replace('https://t.me/', '@'))}</a>.</p>`
    + `<p style="color:#777;font-size:13px">Это единственное напоминание о заказе, больше писем не будет.</p></div>`;
  const plain = `Здравствуйте!\n\nВы оформили продвижение трека на relyzgo: рассылка на ${pack.name}. Но оплата не завершилась. Деньги не списаны.\n\nЗавершить оплату (${price}): ${link}\n\nВопросы — менеджеру в Telegram: ${TELEGRAM_URL}\n\nЭто единственное напоминание о заказе.`;
  return { subject: 'Ваш заказ на продвижение ждёт оплаты', html, text: plain };
}

/** Finds relyzgo invoices unpaid for over an hour and reminds each buyer once. */
async function handleRemind(now = Date.now()) {
  const begin = new Date(now - REMIND_WINDOW_H * 3600e3).toISOString();
  const statuses = ['NEW', 'IN_PROGRESS', 'FAILED', 'COMPLETED'].map((st) => `invoiceStatuses=${st}`).join('&');
  const page = await lava(`/api/v2/invoices?beginDate=${encodeURIComponent(begin)}&${statuses}&size=100`);
  const items = (page.items || []).filter((i) => !i.product?.id || i.product.id === env('LAVA_PRODUCT_ID'));
  const paid = new Set(items.filter((i) => i.status === 'COMPLETED').map((i) => String(i.buyer?.email || '').toLowerCase()));
  // newest unpaid invoice of each buyer that has waited long enough
  const newest = new Map();
  for (const i of items) {
    const email = String(i.buyer?.email || '').toLowerCase();
    const age = (now - Date.parse(i.datetime)) / 60000;
    if (!email || i.status === 'COMPLETED' || paid.has(email) || SKIP_EMAIL.test(email) || !(age >= REMIND_AFTER_MIN)) continue;
    const prev = newest.get(email);
    if (!prev || Date.parse(i.datetime) > Date.parse(prev.datetime)) newest.set(email, i);
  }
  const result = { checked: items.length, sent: 0, already: 0, skipped: 0, failed: 0 };
  for (const [email, inv] of newest) {
    let utm, full;
    try { full = await lava(`/api/v1/invoices/${encodeURIComponent(inv.id)}`); utm = full.clientUtm || {}; } catch { result.failed++; continue; }
    if (utm.utm_source !== MARK) { result.skipped++; continue; } // a coverplace order on the shared product
    try {
      // the sum the buyer saw: dollars for an Apple Pay invoice, roubles otherwise
      const cur = String(inv.amountTotal?.currency || full.amountTotal?.currency || full.receipt?.currency || 'RUB').toUpperCase();
      const promoPack = utm.utm_campaign === 'promo' && PROMO.packs.find((x) => x.id === utm.utm_term);
      if (utm.utm_campaign === 'promo' && !promoPack) { result.skipped++; continue; }
      const m = promoPack ? promoReminder(promoPack, packPrice(promoPack, cur === 'USD' ? 'applepay' : 'sbp').text) : reminderMail(String(utm.utm_term || ''), String(utm.utm_content || ''), cur === 'USD' ? `${PRICE_USD} $` : `${PRICE_RUB} ₽`);
      const hash = crypto.createHash('sha256').update(email).digest('hex').slice(0, 24);
      result[await mailBuyer({ to: email, key: `remind-${hash}`, ...m })]++;
    } catch { result.failed++; }
  }
  console.log('remind', JSON.stringify(result));
  return result;
}

const isTimer = (event) => Array.isArray(event?.messages) && event.messages.some((m) => /TimerMessage$/.test(m?.event_metadata?.event_type || ''));

// ---------- entry ----------

module.exports.handler = async (event) => {
  if (isTimer(event)) return { statusCode: 200, body: JSON.stringify(await handleRemind()) };
  const method = String(event.httpMethod || 'POST').toUpperCase();
  if (method === 'OPTIONS') return { statusCode: 204, headers: cors(event), body: '' };
  if (method !== 'POST') return reply(event, 405, { error: 'POST only' });
  const route = event.queryStringParameters?.r || 'order';
  if (route === 'lava') return handleLava(event);
  if (route === 'order') return handleOrder(event);
  if (route === 'promo') return handlePromo(event);
  return reply(event, 404, { error: 'not found' });
};

// exported for the local test only
module.exports._test = { checkOrder, sameSecret, handleRemind, reminderMail, promoReminder };
