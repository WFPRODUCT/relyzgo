'use strict';
/*
 * relyzgo payments: one Yandex Cloud Function, public over HTTPS.
 *
 *   POST ?r=order  — the order form on /order/. Checks the fields, creates a lava.top invoice
 *                    for the fixed price (СБП through PAY2ME), emails the release data with the
 *                    invoice id and answers { url } — the lava payment page.
 *   POST ?r=lava   — lava.top webhook. Accepts only requests with our X-Api-Key, only for relyzgo
 *                    invoices; on payment.success sends «оплачено», on payment.failed «оплата не прошла»
 *                    (with lava's reason and the buyer's email, so the manager can write to them).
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
const MARK = 'relyzgo';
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
  if (!o.artist) return { field: 'artist', error: 'Укажите исполнителя' };
  if (!o.release) return { field: 'release', error: 'Укажите название релиза' };
  if (!isLink(o.audio)) return { field: 'audio', error: 'Проверьте ссылку на трек' };
  if (!isLink(o.cover)) return { field: 'cover', error: 'Проверьте ссылку на обложку' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)) return { field: 'email', error: 'Проверьте почту' };
  return { order: o };
}

async function createInvoice(o) {
  const res = await fetch(`${LAVA_BASE}/api/v3/invoice`, {
    method: 'POST',
    headers: { 'X-Api-Key': env('LAVA_API_KEY'), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      email: o.email,
      offerId: env('LAVA_OFFER_ID'),
      currency: 'RUB',
      amount: PRICE_RUB,
      periodicity: 'ONE_TIME',
      buyerLanguage: 'RU',
      // Russian buyers pay by СБП: rouble cards are not enabled on the lava account (checked on coverplace, 15.12.2026)
      paymentProvider: 'PAY2ME',
      paymentMethod: 'SBP',
      // the mark that tells relyzgo invoices from coverplace ones on the shared product
      clientUtm: { utm_source: MARK, utm_medium: 'site', utm_campaign: 'order' },
      successful_return_url: `${SITE_URL}/order/?pay=ok`,
      failure_return_url: `${SITE_URL}/order/?pay=fail`,
      cancel_return_url: `${SITE_URL}/order/?pay=cancel`,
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

async function sendOrder(o, invoiceId) {
  await mail({
    subject: `Заказ relyzgo: ${o.artist} — ${o.release} (ждёт оплаты)`,
    note: `Новый заказ, ждёт оплаты ${PRICE_RUB} ₽. Когда покупатель заплатит, придёт письмо «Оплачено» с тем же номером счёта.`,
    replyTo: o.email,
    rows: [
      ['Исполнитель', o.artist], ['Релиз', o.release], ...(o.owner ? [['ФИО правообладателя', o.owner]] : []),
      ['Трек', o.audio], ['Обложка', o.cover], ['Ненормативная лексика', o.explicit], ['Сделан с ИИ', o.ai],
      ['Почта', o.email], ['Счёт lava', invoiceId], ...(o.lyrics ? [['Текст песни', o.lyrics]] : []),
    ],
  });
}

async function handleOrder(event) {
  const checked = checkOrder(readJson(event));
  if (!checked.order) return reply(event, 400, { error: checked.error, field: checked.field });
  let invoice;
  try {
    invoice = await createInvoice(checked.order);
  } catch {
    return reply(event, 502, { error: 'Не получилось создать оплату. Деньги не списаны — попробуйте ещё раз.' });
  }
  try {
    await sendOrder(checked.order, invoice.id);
  } catch {
    return reply(event, 502, { error: 'Не получилось отправить заказ. Деньги не списаны — попробуйте ещё раз.' });
  }
  return reply(event, 200, { url: invoice.url });
}

// ---------- lava webhook ----------

/** Asks lava itself whether the invoice is paid: the webhook alone is not trusted with money. */
async function invoiceStatus(id) {
  try {
    const res = await fetch(`${LAVA_BASE}/api/v1/invoices/${encodeURIComponent(id)}`, { headers: { 'X-Api-Key': env('LAVA_API_KEY'), Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json();
    return { status: String(data.status || ''), amount: Number(data.receipt?.amount), utm: String(data.clientUtm?.utm_source || '') };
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

  try {
    if (type === 'payment.failed') {
      await mail({
        key: `failed-${id}`,
        subject: `Оплата не прошла: заказ relyzgo, счёт ${id.slice(0, 8)}`,
        note: 'Покупатель не смог оплатить. Данные релиза — в письме «Заказ relyzgo» с тем же номером счёта. Можно ответить на это письмо: ответ уйдёт покупателю.',
        replyTo: body.buyer?.email,
        rows: [['Причина от lava', body.errorMessage || 'не указана'], ['Счёт lava', id], ...(body.buyer?.email ? [['Почта', body.buyer.email]] : [])],
      });
      return reply(event, 200, { ok: true });
    }
    const confirmed = check?.status === 'COMPLETED';
    await mail({
      key: `paid-${id}`,
      subject: `Оплачено: заказ relyzgo, счёт ${id.slice(0, 8)}`,
      note: confirmed ? 'Оплата подтверждена в lava. Данные релиза — в письме «Заказ relyzgo» с тем же номером счёта.' : 'lava не подтвердила статус по запросу — проверьте счёт в кабинете lava.',
      replyTo: body.buyer?.email,
      rows: [['Сумма', `${body.amount ?? ''} ${body.currency || 'RUB'}`], ['Счёт lava', id], ...(body.buyer?.email ? [['Почта', body.buyer.email]] : [])],
    });
  } catch {
    // 503 makes lava retry the webhook (up to 20 times), so a paid order is not missed
    return reply(event, 503, { error: 'retry' });
  }
  return reply(event, 200, { ok: true });
}

// ---------- entry ----------

module.exports.handler = async (event) => {
  const method = String(event.httpMethod || 'POST').toUpperCase();
  if (method === 'OPTIONS') return { statusCode: 204, headers: cors(event), body: '' };
  if (method !== 'POST') return reply(event, 405, { error: 'POST only' });
  const route = event.queryStringParameters?.r || 'order';
  if (route === 'lava') return handleLava(event);
  if (route === 'order') return handleOrder(event);
  return reply(event, 404, { error: 'not found' });
};

// exported for the local test only
module.exports._test = { checkOrder, sameSecret };
