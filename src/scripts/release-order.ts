// /order/: a single or an album (EP), the options and the sum everywhere on the page; payment itself is pay-form.ts.
// The prices come from functions/pay/release-terms.json through the page; the payment function counts the sum again for the invoice.
import './pay-form';
type Terms = { single: { rub: number; usd: number }; album: { rub: number; minTracks: number; included: number; extraRub: number; maxTracks: number }; pitching: number; promo: number; version: string };
const form = document.querySelector<HTMLFormElement>('[data-order-form]')!;
const $ = <T extends HTMLElement>(s: string) => form.querySelector<T>(s)!;
const T = JSON.parse($('[data-release]').dataset.terms!) as Terms;
const rub = (n: number) => `${n > 9999 ? String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0') : n}\u00a0₽`;
const tracksWord = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'трек' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'трека' : 'треков'}`;
// A text is written only when it changes: Safari drops the click when the page rewrites the button under the finger
// (leaving the email field fires «change» between the press and the release of «Оплатить»).
const put = (el: Element | null, text: string) => { if (el && el.textContent !== text) el.textContent = text; };
const picked = (name: string) => $<HTMLInputElement>(`[name="${name}"]:checked`).value;
const tracks = $<HTMLInputElement>('#tracks'), tracklist = $<HTMLTextAreaElement>('#tracklist');
const label = $('[data-order-submit] [data-label]');
const title = document.querySelector<HTMLElement>('[data-product-title]')!;
const titles = { single: title.textContent!, album: 'Дистрибуция альбома или EP' };

// a part of the form that belongs to a choice: open, and its fields can be reached and are sent; folded, they are not
function open(name: string, on: boolean) {
  form.querySelectorAll<HTMLElement>(`[data-more="${name}"]`).forEach((m) => { m.classList.toggle('is-open', on); m.inert = !on; });
}
/** The number of tracks as typed, or the least album while the field is empty or wrong. */
const count = () => { const n = Number(tracks.value.trim()); return Number.isInteger(n) && n >= T.album.minTracks ? Math.min(n, T.album.maxTracks) : T.album.minTracks; };

// ---- promo code (the field is on the page only when codes work). The typed code is asked from the payment function as soon as
// it is whole; only a confirmed one goes into the hidden field that is sent with the order, and only then the sum goes down.
const box = form.querySelector<HTMLElement>('[data-promo]');
const typed = box?.querySelector<HTMLInputElement>('[data-promo-input]') ?? null, sent = box?.querySelector<HTMLInputElement>('[name="promo"]') ?? null;
const hint = box?.querySelector<HTMLElement>('[data-promo-hint]') ?? null;
const KEPT = 'relyzgo-promo'; // the code a visitor came with from the bot: it waits here until they order
let codeState: 'none' | 'checking' | 'ok' | 'bad' = 'none', asked: Promise<void> | null = null, turn = 0;
const codeOf = () => (typed?.value ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const shown = (c: string) => c.replace(/(.{4})(?=.)/g, '$1-');
const keep = (c: string) => { try { if (c) localStorage.setItem(KEPT, c); else localStorage.removeItem(KEPT); } catch { /* private mode */ } };
// the hint at rest holds a link to the bot, so it is put back as markup, not as text
const idle = hint?.innerHTML ?? '';
function say(text: string, ok = false) { if (hint) { put(hint, text); hint.classList.toggle('is-ok', ok); } }
function sayIdle() { if (hint && hint.innerHTML !== idle) hint.innerHTML = idle; hint?.classList.remove('is-ok'); }
function codeBad(text: string) {
  codeState = 'bad';
  const field = typed!.closest<HTMLElement>('.field')!;
  let msg = field.querySelector<HTMLElement>('.field-err');
  if (!msg) { msg = Object.assign(document.createElement('p'), { className: 'field-err', id: 'promo-err' }); msg.setAttribute('role', 'alert'); field.append(msg); }
  msg.textContent = text;
  typed!.setAttribute('aria-invalid', 'true');
  field.classList.remove('bad'); void field.offsetWidth; field.classList.add('bad');
}
function openCode(on: boolean) {
  open('promo', on);
  box?.querySelector('[data-promo-open]')?.setAttribute('aria-expanded', String(on));
}
/** Asks the function about the typed code. quiet: a code kept from an earlier visit that no longer works is just dropped. */
function ask(quiet = false) {
  const code = codeOf(), mine = ++turn;
  codeState = 'checking'; sent!.value = ''; say('Проверяем промокод…');
  asked = (async () => {
    let res: Response | null = null, data: any = null;
    try {
      res = await fetch(box!.dataset.check!, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ code }) });
      data = await res.json().catch(() => null);
    } catch { /* no connection: told below */ }
    if (mine !== turn) return; // the code was changed while we asked
    sayIdle();
    if (res?.ok && data?.ok) { codeState = 'ok'; sent!.value = data.code; typed!.value = shown(data.code); keep(data.code); }
    else if (quiet && res && res.status < 500) { typed!.value = ''; codeState = 'none'; keep(''); openCode(false); }
    else if (res?.status === 400 && data?.error) { codeBad(data.error); keep(''); }
    else if (res?.status === 404) codeBad('Промокоды сейчас не действуют. Сотрите промокод, чтобы оплатить.');
    else codeBad(navigator.onLine ? 'Не получилось проверить промокод. Нажмите «Оплатить» — проверим ещё раз.' : 'Нет подключения к интернету. Промокод проверим, когда связь вернётся.');
    sync();
  })();
  return asked;
}
if (box && typed && sent) {
  box.querySelector('[data-promo-open]')!.addEventListener('click', () => {
    const on = !box.querySelector('.more')!.classList.contains('is-open');
    if (!on && codeOf()) return; // a typed code stays in sight
    openCode(on);
    if (on) typed.focus({ preventScroll: true });
  });
  typed.addEventListener('input', () => {
    turn++; codeState = 'none'; sent.value = ''; sayIdle(); typed.removeAttribute('aria-invalid');
    if (!codeOf()) keep('');
    if (codeOf().length === 12) ask(); else sync();
  });
  // left unfinished: say so at once, not at the pay button
  typed.addEventListener('change', () => { if (codeOf() && codeOf().length !== 12 && codeState !== 'bad') codeBad('В промокоде 12 знаков. Скопируйте его из бота целиком.'); });
  // «Оплатить» with a code that is not confirmed yet: the answer first, then the same press
  const payBtn = document.querySelector<HTMLButtonElement>('[data-order-submit]')!;
  document.addEventListener('click', async (e) => {
    if (!(e.target as HTMLElement).closest?.('[data-order-submit]') || !codeOf() || codeState === 'ok') return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (codeOf().length !== 12) codeBad('В промокоде 12 знаков. Скопируйте его из бота целиком.');
    else await (codeState === 'checking' ? asked : ask());
    if ((codeState as string) === 'ok') payBtn.click();
    else { typed.focus({ preventScroll: true }); typed.closest('.field')!.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); }
  }, true);
  // the order restored after a payment that was not finished brings its code back: it is asked again.
  // pay-form.ts restores the form while it loads, before this line: that code is picked up right here
  const restore = () => { if (sent.value && !codeOf()) { typed.value = shown(sent.value); openCode(true); ask(true); } };
  form.addEventListener('refill', restore);
  restore();
  // from the bot: /order/#promo=CODE. The code leaves the address at once and the form comes into view
  const fromAddress = () => {
    const code = /^#promo=([0-9A-Za-z-]{12,24})$/.exec(location.hash)?.[1];
    if (!code) return false;
    history.replaceState(null, '', `${location.pathname}${location.search}#form`);
    typed.value = code; openCode(true); ask();
    form.scrollIntoView({ block: 'start' });
    return true;
  };
  addEventListener('hashchange', fromAddress); // the bot's link pressed while this page is already open
  let kept = ''; try { kept = localStorage.getItem(KEPT) || ''; } catch { /* private mode */ }
  if (!fromAddress() && kept && !codeOf()) { typed.value = shown(kept); openCode(true); ask(true); }
}

function sync() {
  const album = picked('kind') === 'album', pitching = $<HTMLInputElement>('[name="pitching"]').checked;
  open('album', album); open('ai', picked('ai') === 'Да');
  // a single has no number of tracks and no list: the fields are switched off, so they are neither checked nor sent
  for (const f of [tracks, tracklist]) { f.disabled = !album; f.required = album; }
  put($('[data-release-label]'), album ? 'Название альбома' : 'Название релиза');
  put($('[data-audio-label]'), album ? 'Ссылка на треки' : 'Ссылка на трек');
  put($('[data-audio-hint]'), album ? 'Папка с WAV или MP3 каждого трека' : 'WAV или MP3');
  put($('[data-lyrics-label]'), album ? 'Тексты треков' : 'Текст трека');
  put(title, album ? titles.album : titles.single);

  const n = album ? count() : 1;
  const base = album ? T.album.rub + Math.max(0, n - T.album.included) * T.album.extraRub : T.single.rub;
  // a confirmed promo code takes its percent off the release itself; pitching is paid in full (the function counts the same)
  const off = codeState === 'ok' && sent?.value ? Math.round((base * T.promo) / 100) : 0;
  const total = base + (pitching ? T.pitching : 0) - off, sum = rub(total);
  const line = form.querySelector<HTMLElement>('[data-sum-promo-line]');
  if (line) { line.hidden = !off; put(line.querySelector('[data-sum-promo]'), `−${rub(off)}`); }
  if (off) say(`Скидка ${T.promo}% на релиз: −${rub(off)}`, true);
  $<HTMLInputElement>('[name="sum"]').value = String(total);
  document.querySelectorAll('[data-sum], [data-paym-sum]').forEach((e) => put(e, sum));
  // while the button shows «Открываем…», its usual text waits in data-idle
  const busy = label.closest<HTMLElement>('.is-busy');
  if (busy) busy.dataset.idle = `Оплатить ${sum}`; else put(label, `Оплатить ${sum}`);
  const kind = album ? `Альбом, ${tracksWord(n)}` : 'Сингл';
  put($('[data-sum-kind]'), kind);
  put($('[data-sum-base]'), rub(base));
  put($('[data-sum-pitching]'), pitching ? rub(T.pitching) : 'Нет');
  // the payment window repeats what is paid for; dollars are approved only for a single without pitching
  const what = document.querySelector<HTMLElement>('[data-paym-what]');
  if (what) { what.hidden = false; put(what, [kind, pitching && 'питчинг'].filter(Boolean).join(' · ')); }
  const apple = document.querySelector<HTMLElement>('[data-paym-opt="applepay"]');
  // a promo code counts in roubles only
  if (apple) apple.hidden = album || pitching || off > 0;
}

form.addEventListener('change', sync);
tracks.addEventListener('input', () => { tracks.value = tracks.value.replace(/\D/g, ''); sync(); });
form.addEventListener('refill', sync); // the order restored after a payment that was not finished
sync(); // a browser may keep the chosen values after a reload
