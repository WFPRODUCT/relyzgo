// Deploys functions/pay to Yandex Cloud Functions as the public function «relyzgo-pay».
//
//   node functions/deploy.mjs           create the function if needed, upload a new version, print its URL
//   node functions/deploy.mjs --url     only print the URL
// Also keeps a timer trigger «relyzgo-remind» that calls the function every 15 minutes: it reminds buyers
// who left the payment page unpaid (one email an hour after the order).
//
// Reads from the environment (Windows user variables; never written to the repo):
//   YC_RELYZGO_SA_KEY_FILE   path to the authorized key of the service account relyzgo-deploy (role functions.admin)
//   YC_RELYZGO_FOLDER_ID     the Yandex Cloud folder «relyzgo»
//   LAVA_API_KEY             lava.top API key (the same account as coverplace)
//   RELYZGO_LAVA_WEBHOOK_KEY the key lava sends in X-Api-Key with webhooks to this function
//   RESEND_AUDIT_API_KEY     Resend key that sends the order emails (from MAIL_FROM below)
//   RELYZGO_ORDER_EMAIL      where order emails go (comma-separated for several)
//   RELYZGO_MAIL_FROM        optional sender; default orders@notify.coverplace.ru — a domain already verified in
//                            Resend (the plan allows 3 domains, all taken; these emails go only to the owner)
// Prints no secrets.
import { readFileSync, readdirSync } from 'node:fs';
import { createSign } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = 'relyzgo-pay';
// lava: the shared dynamic-price product «Cover Art Place — order»; relyzgo invoices carry utm_source=relyzgo
const LAVA_OFFER_ID = '28ea141c-6676-475a-bbed-338c2f807edb';
const LAVA_PRODUCT_ID = '4e378e95-63a8-4d0a-acc9-0cdff456d2e9';
const SITE_URL = 'https://relyzgo.ru';
const ALLOWED_ORIGINS = [SITE_URL, 'https://www.relyzgo.ru', 'http://localhost:4380'].join(',');

const need = (k) => { const v = (process.env[k] || '').trim(); if (!v) throw new Error(`не задана переменная ${k}`); return v; };
const FUNCTIONS = 'https://serverless-functions.api.cloud.yandex.net/functions/v1';
const TRIGGERS = 'https://serverless-triggers.api.cloud.yandex.net/triggers/v1';
const TIMER = 'relyzgo-remind';
const CRON = '*/15 * ? * * *'; // Yandex cron: minutes hours day month weekday year

async function iamToken() {
  const key = JSON.parse(readFileSync(need('YC_RELYZGO_SA_KEY_FILE'), 'utf8'));
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ typ: 'JWT', alg: 'PS256', kid: key.id })}.${b64({ aud: 'https://iam.api.cloud.yandex.net/iam/v1/tokens', iss: key.service_account_id, iat: now, exp: now + 3600 })}`;
  const pem = key.private_key.replace(/^PLEASE DO NOT REMOVE THIS LINE!.*\n/, '');
  const sig = createSign('RSA-SHA256').update(unsigned).sign({ key: pem, padding: 6, saltLength: 32 }).toString('base64url');
  const res = await fetch('https://iam.api.cloud.yandex.net/iam/v1/tokens', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jwt: `${unsigned}.${sig}` }) });
  if (!res.ok) throw new Error(`IAM: ${res.status} ${await res.text()}`);
  return (await res.json()).iamToken;
}

let token;
async function api(method, url, body) {
  const res = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${url.replace(FUNCTIONS, '')}: ${res.status} ${JSON.stringify(data)}`);
  return data;
}

async function wait(op) {
  for (let i = 0; !op.done && i < 120; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    op = await api('GET', `https://operation.api.cloud.yandex.net/operations/${op.id}`);
  }
  if (op.error) throw new Error(`операция ${op.id}: ${JSON.stringify(op.error)}`);
  return op;
}

/** A plain stored (uncompressed) zip: the code is a few kilobytes, no dependency needed. */
function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name), crc = crc32(data);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(offset, 42);
    parts.push(local, n, data); central.push(cen, n); offset += 30 + n.length + data.length;
  }
  const size = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}

token = await iamToken();
const folderId = need('YC_RELYZGO_FOLDER_ID');

let fn = (await api('GET', `${FUNCTIONS}/functions?folderId=${folderId}&filter=${encodeURIComponent(`name="${NAME}"`)}`)).functions?.[0];
if (!fn) {
  const op = await wait(await api('POST', `${FUNCTIONS}/functions`, { folderId, name: NAME, description: 'relyzgo: order form → lava.top invoice (СБП), order and payment → email' }));
  fn = await api('GET', `${FUNCTIONS}/functions/${op.metadata.functionId}`);
  console.log('функция создана');
}
// public: the order form and lava call it without credentials (the function checks them itself)
const bindings = await api('GET', `${FUNCTIONS}/functions/${fn.id}:listAccessBindings`);
if (!(bindings.accessBindings || []).some((b) => b.roleId === 'functions.functionInvoker' && b.subject?.id === 'allUsers')) {
  await wait(await api('POST', `${FUNCTIONS}/functions/${fn.id}:updateAccessBindings`, { accessBindingDeltas: [{ action: 'ADD', accessBinding: { roleId: 'functions.functionInvoker', subject: { id: 'allUsers', type: 'system' } } }] }));
  console.log('функция открыта для вызова из интернета');
}
const url = `https://functions.yandexcloud.net/${fn.id}`;

if (!process.argv.includes('--url')) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), 'pay');
  const files = readdirSync(dir).filter((f) => f !== 'test.js').map((f) => [f, readFileSync(join(dir, f))]);
  const environment = {
    SITE_URL, ALLOWED_ORIGINS, PRICE_RUB: '1690', PRICE_USD: '19', LAVA_OFFER_ID, LAVA_PRODUCT_ID,
    LAVA_API_KEY: need('LAVA_API_KEY'),
    LAVA_WEBHOOK_KEY: need('RELYZGO_LAVA_WEBHOOK_KEY'),
    RESEND_API_KEY: need('RESEND_AUDIT_API_KEY'),
    ORDER_EMAIL: need('RELYZGO_ORDER_EMAIL'),
    MAIL_FROM: (process.env.RELYZGO_MAIL_FROM || '').trim() || 'relyzgo <orders@notify.coverplace.ru>',
  };
  const op = await wait(await api('POST', `${FUNCTIONS}/versions`, {
    functionId: fn.id, runtime: 'nodejs22', entrypoint: 'index.handler',
    resources: { memory: String(128 * 1024 * 1024) }, executionTimeout: '60s',
    content: zip(files).toString('base64'), environment,
  }));
  console.log(`версия выложена: ${op.metadata?.functionVersionId || 'ok'} (${files.map(([f]) => f).join(', ')})`);
}
// the reminder timer: created once; the function is public, so the timer needs no service account
const triggers = (await api('GET', `${TRIGGERS}/triggers?folderId=${folderId}`)).triggers || [];
if (!triggers.some((t) => t.name === TIMER)) {
  await wait(await api('POST', `${TRIGGERS}/triggers`, {
    folderId, name: TIMER, description: 'relyzgo: reminder for orders left unpaid for an hour',
    rule: { timer: { cronExpression: CRON, invokeFunction: { functionId: fn.id, functionTag: '$latest' } } },
  }));
  console.log(`таймер напоминаний создан: каждые 15 минут`);
}
console.log(`адрес формы:   ${url}?r=order`);
console.log(`адрес для lava: ${url}?r=lava`);
