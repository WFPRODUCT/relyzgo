// The order forms with payment: the release (/order/) and promotion (/order/prodvizhenie/). The page has one form [data-order-form]
// with its button [data-order-submit] and error line [data-order-error], and the windows from src/components/OrderShell.astro.
export {};
const form = document.querySelector<HTMLFormElement>('[data-order-form]')!;
const btn = document.querySelector<HTMLButtonElement>('[data-order-submit]')!;
const KEY = form.dataset.store || 'order'; // each form keeps its own data: 'order' (a release) or 'promo'
const SAVED = `relyzgo-${KEY}`;
// the payment page the buyer was sent to and when: coming back with the browser's «Назад» (lava adds nothing
// to the address then) brings up «Оплата не завершена» with the same page one press away
const PENDING = KEY === 'order' ? 'relyzgo-pending' : `relyzgo-${KEY}-pending`;
const RESUME_SAME_MIN = 30; // a fresher payment page is reopened as is, an older one gets a new invoice
let payFailBound = false;
let payFailState: { saved: Record<string, string>; pending: { url: string; at: number } | null } = { saved: {}, pending: null };
const err = document.querySelector<HTMLElement>('[data-order-error]')!;
const showError = (text: string) => { err.textContent = text; err.hidden = false; };
// the message under a field: what is missing, or what looks wrong
const empty: Record<string, string> = { artist: 'Укажите исполнителя', release: 'Укажите название релиза', audio: 'Добавьте ссылку', cover: 'Добавьте ссылку на обложку', link: 'Добавьте ссылку на трек', email: 'Укажите почту', tracks: 'Укажите число треков', tracklist: 'Добавьте список треков' };
const wrong: Record<string, string> = { audio: 'Проверьте ссылку', cover: 'Проверьте ссылку', link: 'Проверьте ссылку', email: 'Проверьте почту', tracks: 'От 2 до 100 треков', rights: 'Подтвердите права на релиз' };
// a field is an input or a text area in .field, or the mark in .agree
const FIELD = '.field, .agree';
const mark = (i: HTMLInputElement, text?: string) => {
  const field = i.closest<HTMLElement>(FIELD)!;
  let msg = field.querySelector<HTMLElement>('.field-err');
  if (!msg) { msg = Object.assign(document.createElement('p'), { className: 'field-err', id: `${i.id}-err` }); field.append(msg); }
  msg.textContent = text ?? (i.value.trim() ? (wrong[i.name] ?? 'Проверьте поле') : (empty[i.name] ?? 'Заполните поле'));
  if (i.name === 'rights') msg.setAttribute('role', 'alert');
  i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', msg.id);
  field.classList.remove('bad'); void field.offsetWidth; field.classList.add('bad'); // restart the short shake
};
const unmark = (field: Element | null) => {
  if (!field?.classList.contains('bad')) return;
  field.classList.remove('bad'); field.querySelector('.field-err')?.remove();
  field.querySelector('input, textarea')?.removeAttribute('aria-invalid'); field.querySelector('input, textarea')?.removeAttribute('aria-describedby');
};

// a field the user fixes stops being marked as wrong
form.addEventListener('input', (e) => unmark((e.target as HTMLElement).closest(FIELD)));
// links may be pasted without the scheme (the placeholder shows «disk.yandex.ru/…»): add https:// so the url field accepts them
const fixUrls = () => form.querySelectorAll<HTMLInputElement>('input[type="url"]').forEach((i) => {
  const v = i.value.trim();
  if (v && !/^[a-z][\w+.-]*:\/\//i.test(v)) i.value = `https://${v.replace(/^\/+/, '')}`;
});
form.addEventListener('focusout', (e) => { if ((e.target as HTMLInputElement).type === 'url') fixUrls(); });

// Metrika goals (Base.astro); without the counter it is a no-op
// goals of another form carry its name: promo_pay_start
const goal = (name: string, params?: object): Promise<void> => (window as any).goal?.(KEY === 'order' ? name : `${KEY}_${name}`, params) ?? Promise.resolve();
const AGAIN = 'Не получилось перейти к оплате. Деньги не списаны, данные сохранены — нажмите ещё раз.';
// a pay button while the payment page is being made: a spinner in place of the arrow and a short «Открываем…», which fits the narrowest button
const setBusy = (b: HTMLButtonElement, on: boolean) => {
  const t = b.querySelector<HTMLElement>('[data-label]')!;
  if (on) { b.dataset.idle ??= t.textContent || ''; t.textContent = b.dataset.busy || 'Открываем…'; }
  else if (b.dataset.idle !== undefined) { t.textContent = b.dataset.idle; delete b.dataset.idle; }
  b.disabled = on; b.classList.toggle('is-busy', on); b.setAttribute('aria-busy', String(on));
};

// «Оплатить» and «Попробовать ещё раз» in the payment-failed window are the same press. The window's button
// shows the wait itself and stays open until the payment page opens; leave() closes it before a problem is shown in the form.
// required fields must be filled; optional ones are checked only for format when filled (a typo in the email).
// Returns the first wrong field, if any, after marking them all.
function check() {
  err.hidden = true;
  form.querySelectorAll('.bad').forEach(unmark);
  fixUrls();
  // a switched-off field (the number of tracks of a single) is not asked for
  const invalid = [...form.querySelectorAll<HTMLInputElement>('.field input, .field textarea, .agree input')].filter((i) => !i.disabled && (!i.checkValidity() || (i.required && !i.value.trim())));
  invalid.forEach((i) => mark(i));
  return invalid;
}
function showInvalid(invalid: HTMLInputElement[]) {
  showError(invalid.length > 1 ? 'Заполните отмеченные поля' : 'Заполните отмеченное поле');
  invalid[0].focus({ preventScroll: true });
  invalid[0].closest(FIELD)!.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
}

async function pay(trigger: HTMLButtonElement, leave?: () => Promise<void>) {
  const invalid = check();
  if (invalid.length) { await leave?.(); showInvalid(invalid); return; }
  const endpoint = form.dataset.endpoint;
  if (!endpoint) { await leave?.(); showError('Оплата пока не подключена. Попробуйте позже.'); return; }
  const data = Object.fromEntries(new FormData(form).entries());
  // the form's button waits too, so a second press under a closed window cannot make another invoice
  const buttons = trigger === btn ? [btn] : [trigger, btn];
  buttons.forEach((b) => setBusy(b, true));
  let fail: () => void;
  try {
    // text/plain keeps the request "simple": no CORS preflight before the payment function.
    // A dropped connection or a bare gateway error is retried twice before the buyer sees anything:
    // at worst lava gets an extra unpaid invoice, nobody is charged twice.
    let res: Response | null = null, pay: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise((r) => setTimeout(r, 1200 * attempt));
      try {
        res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(data) });
        pay = await res.json().catch(() => null);
        if (res.status < 500 || pay?.error) break;
      } catch (e) { if (attempt === 2 || !navigator.onLine) throw e; }
    }
    if (!res) throw new Error('no response');
    if (res.status === 404) throw new Error('closed'); // the function does not know this form yet
    if (res.ok && pay?.url) {
      try {
        localStorage.setItem(SAVED, JSON.stringify(data));
        localStorage.setItem(PENDING, JSON.stringify({ url: pay.url, at: Date.now(), order: pay.order || '' }));
      } catch { /* private mode: the form still works */ }
      await goal('pay_start', { method: data.method });
      location.href = pay.url;
      return; // the buttons keep spinning while the payment page opens
    }
    // the function names the field it did not accept; anything else is shown under the button
    const field = pay?.field && form.querySelector<HTMLInputElement>(`[name="${pay.field}"]`);
    fail = res.status === 400 && field ? () => { mark(field, pay.error); field.focus(); showError('Проверьте отмеченное поле'); } : () => showError(pay?.error || AGAIN);
  } catch (e) {
    if ((e as Error).message === 'closed') fail = () => showError('Оплата пока не подключена. Напишите менеджеру в Telegram.');
    else fail = () => showError(navigator.onLine ? AGAIN : 'Нет подключения к интернету. Данные сохранены, нажмите «Оплатить», когда связь вернётся.');
  }
  await leave?.();
  buttons.forEach((b) => setBusy(b, false));
  fail();
}
// «Оплатить»: the fields are checked first, then «Способ оплаты» opens; the chosen way makes the invoice
const paym = document.querySelector<HTMLDialogElement>('[data-paym]')!;
const pmCard = paym.querySelector<HTMLElement>('[data-paym-card]')!;
const pmOpts = [...paym.querySelectorAll<HTMLButtonElement>('[data-paym-opt]')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const closePaym = () => new Promise<void>((done) => {
  if (!paym.open) return done();
  paym.classList.remove('is-in');
  setTimeout(() => { paym.close(); pmCard.style.removeProperty('--drag'); done(); }, reduceMotion ? 0 : 320);
});
btn.addEventListener('click', () => {
  const invalid = check();
  if (invalid.length) { showInvalid(invalid); return; }
  pmOpts.forEach((o) => { setBusy(o, false); o.disabled = false; });
  paym.showModal();
  pmCard.focus({ preventScroll: true });
  requestAnimationFrame(() => requestAnimationFrame(() => paym.classList.add('is-in')));
});
pmOpts.forEach((o) => o.addEventListener('click', () => {
  if (o.disabled) return;
  form.querySelector<HTMLInputElement>('[name="method"]')!.value = o.dataset.paymOpt!;
  pmOpts.forEach((x) => { if (x !== o) x.disabled = true; }); // the other way waits too: one invoice per press
  pay(o, closePaym).finally(() => pmOpts.forEach((x) => { if (!x.classList.contains('is-busy')) x.disabled = false; }));
}));
paym.querySelector('[data-paym-close]')!.addEventListener('click', () => closePaym());
paym.addEventListener('cancel', (e) => { e.preventDefault(); closePaym(); });
paym.addEventListener('click', (e) => { if (e.target === paym) closePaym(); });
// phones: drag the window down to close it, as the other sheets on the site
{
  let y0: number | null = null, dy = 0;
  pmCard.addEventListener('touchstart', (e) => { if ((e.target as HTMLElement).closest('a,button')) return; y0 = e.touches[0].clientY; dy = 0; pmCard.style.transition = 'none'; }, { passive: true });
  pmCard.addEventListener('touchmove', (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); pmCard.style.setProperty('--drag', `${dy}px`); }, { passive: true });
  pmCard.addEventListener('touchend', () => { if (y0 === null) return; pmCard.style.transition = ''; y0 = null; if (dy > 90) closePaym(); else pmCard.style.setProperty('--drag', '0px'); });
}
form.addEventListener('input', () => goal('form_start'), { once: true });

const readStore = (key: string) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const dropStore = (...keys: string[]) => keys.forEach((k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
const refill = (saved: Record<string, string>) => {
  for (const [name, value] of Object.entries(saved)) {
    const els = form.querySelectorAll<HTMLInputElement>(`[name="${name}"]`);
    els.forEach((el) => { if (el.type === 'radio') el.checked = el.value === value; else if (el.type === 'checkbox') el.checked = true; else el.value = value; });
  }
  form.dispatchEvent(new Event('refill')); // the promotion form shows the sum of the restored pack
};

// The buyer left the payment page without paying: the browser's «Назад», a reopened tab, or the link in the
// reminder email (?pay=resume). The form comes back filled and «Оплата не завершена» offers to go on.
function resumePending(fromEmail: boolean) {
  setBusy(btn, false);
  // «Назад» can bring the page back with «Способ оплаты» still open and spinning
  pmOpts.forEach((o) => { setBusy(o, false); o.disabled = false; });
  if (paym.open) { paym.classList.remove('is-in'); paym.close(); }
  const pending = readStore(PENDING) as { url: string; at: number } | null;
  const saved = (readStore(SAVED) || {}) as Record<string, string>;
  if ((!pending && !fromEmail) || !Object.keys(saved).length) {
    if (fromEmail) form.scrollIntoView({ block: 'start' }); // another device: the empty form is right there
    return;
  }
  dropStore(PENDING); // shown once; the filled form stays
  refill(saved);
  showError('Оплата не завершена, деньги не списаны. Данные сохранены — нажмите «Оплатить», когда будете готовы.');
  const fresh = pending && Date.now() - pending.at < RESUME_SAME_MIN * 60000 ? pending : null;
  openPayFail('pending', saved, fresh);
  form.scrollIntoView({ block: 'start' });
}
// «Назад» from lava often restores this page from the browser's memory, with the button still «Открываем…»
addEventListener('pageshow', (e) => { if (e.persisted) resumePending(false); });

// back from the lava payment page: lava adds ?pay=ok|fail|cancel (our return addresses) to /order/
const back = new URLSearchParams(location.search).get('pay');
if (!back || back === 'resume') goal('order_open'); // a return from lava is the same visit, already counted
if (back === 'resume') {
  history.replaceState(null, '', `${location.pathname}#form`);
  resumePending(true);
} else if (!back) {
  resumePending(false);
} else if (back === 'ok') {
  // paid: its own page (it reads the saved email, then clears what was kept for the payment)
  location.replace(KEY === 'order' ? '/order/paid/' : `/order/paid/?for=${KEY}`);
} else {
  const saved = (readStore(SAVED) || {}) as Record<string, string>;
  history.replaceState(null, '', `${location.pathname}#form`);
  dropStore(PENDING);
  // the same filled form, one press from paying again
  refill(saved);
  // a short line stays under the button after the window is closed
  showError(back === 'cancel' ? 'Оплата отменена. Данные сохранены — нажмите «Оплатить», чтобы попробовать ещё раз.' : 'Оплата не прошла, деньги не списаны. Данные сохранены — нажмите «Оплатить» ещё раз.');
  openPayFail(back === 'cancel' ? 'cancel' : 'fail', saved, null);
  form.scrollIntoView({ block: 'start' });
}

// The "payment failed" window: retry in one press, or write to the manager with the order text copied.
// kind: fail — the bank refused; cancel — «Отмена» on the lava page; pending — left the payment page unpaid.
function openPayFail(kind: 'fail' | 'cancel' | 'pending', saved: Record<string, string>, pending: { url: string; at: number } | null) {
  const dlg = document.querySelector<HTMLDialogElement>('[data-payfail]')!;
  const retry = dlg.querySelector<HTMLButtonElement>('[data-payfail-retry]')!;
  setBusy(retry, false); // «Назад» from the payment page can bring the window back still spinning
  const card = dlg.querySelector<HTMLElement>('[data-payfail-card]')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cancelled = kind === 'cancel';
  if (kind !== 'fail') {
    dlg.querySelector('[data-payfail-title]')!.textContent = cancelled ? 'Оплата отменена' : 'Оплата не завершена';
    dlg.querySelector<HTMLImageElement>('[data-payfail-emo]')!.src = '/emoji/thinking-face_1f914.webp';
  }
  if (kind === 'pending') dlg.querySelector('[data-payfail-retry] span')!.textContent = 'Продолжить оплату';
  dlg.dataset.kind = kind;
  goal('pay_fail', { kind });
  payFailState = { saved, pending };
  if (dlg.open) return;
  if (payFailBound) { show(); return; }
  payFailBound = true;
  const close = () => {
    if (!dlg.open) return;
    dlg.classList.remove('is-in');
    setTimeout(() => { dlg.close(); card.style.removeProperty('--drag'); }, reduce ? 0 : 320);
  };
  dlg.querySelectorAll('[data-payfail-close]').forEach((b) => b.addEventListener('click', close));
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  // retry: the form is already filled again, so this is the same press as «Оплатить»;
  // a payment page left minutes ago is reopened as is, so no second invoice is made
  retry.addEventListener('click', () => {
    if (retry.disabled) return;
    const p = payFailState.pending;
    if (p) {
      try { localStorage.setItem(PENDING, JSON.stringify(p)); } catch { /* ignore */ }
      setBusy(retry, true);
      goal('pay_start').then(() => { location.href = p.url; });
      return;
    }
    pay(retry, () => new Promise((r) => { close(); setTimeout(r, reduce ? 0 : 340); }));
  });
  // Telegram cannot prefill a message to a person: the order text goes to the clipboard instead
  const note = dlg.querySelector<HTMLElement>('[data-payfail-note]')!;
  dlg.querySelector('[data-payfail-tg]')!.addEventListener('click', () => {
    const k = dlg.dataset.kind, saved = payFailState.saved;
    const text = [k === 'cancel' ? 'Здравствуйте! Оплата заказа на relyzgo была отменена, хочу оплатить снова.' : k === 'pending' ? 'Здравствуйте! Не получилось завершить оплату заказа на relyzgo.' : 'Здравствуйте! Не прошла оплата заказа на relyzgo.', saved.artist && `Исполнитель: ${saved.artist}`, saved.release && `Релиз: ${saved.release}`, saved.link && `Трек: ${saved.link}`, saved.pack && `Пакет: ${form.querySelector<HTMLElement>(`[name="pack"][value="${CSS.escape(saved.pack)}"]`)?.dataset.name || saved.pack}`, saved.email && `Почта: ${saved.email}`].filter(Boolean).join('\n');
    navigator.clipboard?.writeText(text).then(() => { note.textContent = 'Текст скопирован — вставьте его в чат с менеджером'; note.classList.add('is-done'); }, () => {});
  });
  // phones: drag the card down to dismiss, like the other sheets on the site
  let y0: number | null = null, dy = 0;
  card.addEventListener('touchstart', (e) => { if ((e.target as HTMLElement).closest('a,button')) return; y0 = e.touches[0].clientY; dy = 0; card.style.transition = 'none'; }, { passive: true });
  card.addEventListener('touchmove', (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); card.style.setProperty('--drag', `${dy}px`); }, { passive: true });
  card.addEventListener('touchend', () => { if (y0 === null) return; card.style.transition = ''; y0 = null; if (dy > 90) close(); else card.style.setProperty('--drag', '0px'); });
  show();
}
function show() {
  const dlg = document.querySelector<HTMLDialogElement>('[data-payfail]')!;
  dlg.showModal();
  dlg.querySelector<HTMLElement>('[data-payfail-card]')!.focus({ preventScroll: true });
  requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('is-in')));
}
