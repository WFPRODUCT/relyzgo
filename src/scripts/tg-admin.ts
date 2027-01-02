// The owner's panel (/app/admin/): numbers, mailings and chains of the bot. All data and all checks are in functions/pay/crm.js;
// this page draws the answer and sends what the owner typed. Every text goes into the page as text, never as HTML.
import { initData } from './tg';

type Msg = { text: string; photo: string; button: string; url: string };
type Mail = { id: string; msg: Msg; at: number; made: number; who?: { src?: string; promo?: string }; state: string; left: number; run?: { start: number; done?: number; total: number; ok: number; blocked: number; bad: number; skip: number; lost: number; left: number; error?: string } };
type Step = Msg & { id: string; delay: number; stat?: { ok: number; blocked: number; bad: number; lost: number; left: number } };
type Chain = { id: string; name: string; on: boolean; from?: number; steps: Step[]; inside?: number };
type State = { total: Record<'people' | 'subs' | 'paid' | 'blocked' | 'left', number>; sources: { src: string; people: number; subs: number; paid: number }[]; days: { day: number; people: number; subs: number }[]; taps: Record<string, number>; promo: boolean;
  recent: { name?: string; nick?: string; src: string; at: number; state: string }[]; chains: Chain[]; mails: Mail[]; last: number; hold: number; now: number };

const page = document.querySelector<HTMLElement>('[data-adm]')!, root = page.querySelector<HTMLElement>('[data-adm-root]')!;
let api = page.dataset.api!, key = initData();

// ---------- small tools ----------

type Kid = Node | string | number | false | null | undefined;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false || v === null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') (el as any).value = v;
    else if (k === 'style') el.setAttribute('style', v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids.flat().filter((x): x is Node | string | number => x !== false && x !== null && x !== undefined && x !== '').map((x) => (x instanceof Node ? x : String(x))));
  return el;
}
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const word = (n: number, one: string, few: string, many: string) => `${num(n)} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
const when = (t: number) => new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(t).replace(' в ', ', ');
const date = (t: number) => new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', timeZone: 'Europe/Moscow' }).format(t + 12 * 3600e3);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7).padEnd(5, '0');
const source = (s: string) => ({ '-': 'Без метки', site: 'Сайт' } as Record<string, string>)[s] || s;
const TAPS: Record<string, string> = { app: 'Приложение', release: 'Выпуск', promotion: 'Продвижение', guide: 'Инструкция', calc: 'Калькулятор', blog: 'Блог', promo: 'Скидка', tips: 'Советы', ask: 'Вопрос' };
const noun = { people: (n: number) => word(n, 'человек', 'человека', 'человек'), subs: (n: number) => word(n, 'подписчик', 'подписчика', 'подписчиков'), to: (n: number) => word(n, 'подписчику', 'подписчикам', 'подписчикам') };

class Refused extends Error { constructor(public status: number, words: string) { super(words); } }
async function ask<T = any>(body: object = {}): Promise<T> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 40000);
  try {
    const res = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ initData: key, ...body }), signal: stop.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Refused(res.status, data?.error && data.error !== 'not found' ? data.error : 'Не получилось. Попробуйте ещё раз.');
    return data;
  } catch (e) {
    if (e instanceof Refused) throw e;
    throw new Refused(0, 'Нет связи. Проверьте интернет и попробуйте ещё раз.');
  } finally { clearTimeout(timer); }
}

// ---------- the page ----------

let data: State, tab = 0, view: 'list' | 'mail' | 'chain' = 'list', poll = 0, gone = false;
const draw = (el: HTMLElement) => { el.classList.add('is-in'); const old = root.querySelector('.adm-view'); if (old) old.replaceWith(el); else root.append(el); };
const stay = (el: HTMLElement) => root.querySelector('.adm-view')?.replaceWith(el); // the same view with new numbers: no animation

/** A button that waits for its work and shows the refusal beside it. */
function act(label: string, work: () => Promise<unknown>, out: HTMLElement, kind = 'btn-ghost') {
  const b = h('button', { class: `btn ${kind}`, type: 'button', onclick: async () => {
    b.disabled = true; out.textContent = ''; out.className = 'adm-err';
    try { await work(); } catch (e) { out.textContent = (e as Error).message; out.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    b.disabled = false;
  } }, label);
  return b;
}
/** Asks once more in the same place before something that cannot be taken back. */
function sure(box: HTMLElement, question: string, yes: HTMLElement, back: () => void) {
  box.replaceChildren(h('p', { class: 'adm-note', style: 'flex-basis:100%' }, question), yes, h('button', { class: 'btn btn-ghost', type: 'button', onclick: back }, 'Отмена'));
}

const TABS = ['Статистика', 'Рассылки', 'Цепочки'];
function open(i: number) {
  tab = i; view = 'list';
  root.querySelectorAll('[role=tab]').forEach((b, k) => { b.setAttribute('aria-selected', String(k === i)); (b as HTMLElement).tabIndex = k === i ? 0 : -1; });
  root.querySelector<HTMLElement>('.app-tabs')!.style.setProperty('--i', String(i));
  draw(list());
}
const list = () => [stats, mails, chains][tab]();
async function refresh(animate = false) {
  data = await ask<State>();
  if (view === 'list') (animate ? draw : stay)(list());
}
/** While something is going out, the numbers follow it. */
function follow() {
  clearTimeout(poll);
  poll = window.setTimeout(async () => {
    const busy = tab === 1 && view === 'list' && !document.hidden && !root.querySelector('.adm-acts .adm-note') && data.mails.some((m) => m.state === 'sending' || m.state === 'queue' || (m.state === 'planned' && m.at - Date.now() < 60e3));
    if (busy) await refresh().catch(() => {});
    if (!gone) follow();
  }, 4000);
}

/** The sender has not run for a while: the owner should know before wondering where the mailing is. */
function health() {
  const needed = data.mails.some((m) => ['queue', 'sending', 'planned'].includes(m.state)) || data.chains.some((c) => c.on);
  if (needed && data.now - data.last > 10 * 60e3) return h('p', { class: 'adm-err' }, data.last ? `Отправка стоит с ${when(data.last)}: таймер не запускается.` : 'Отправка ещё не включена: таймер не запускался.');
  if (data.hold) return h('p', { class: 'adm-note' }, `Telegram попросил паузу до ${when(data.hold)}. Отправка продолжится сама.`);
  return null;
}

// ---------- numbers ----------

function stats() {
  const t = data.total, top = Math.max(1, ...data.days.map((d) => d.people));
  const line = h('p', { class: 'adm-note' }), sum = data.days.reduce((a, d) => a + d.people, 0);
  const tell = (d?: State['days'][0]) => { line.textContent = d ? `${date(d.day)}: ${noun.people(d.people)}, подписались ${num(d.subs)}` : `Всего ${noun.people(sum)}. Нажмите на день.`; };
  const bars = data.days.map((d) => h('button', { type: 'button', class: `adm-day${d.people ? '' : ' is-zero'}`, style: `--h:${Math.round((d.people / top) * 100)}%`, 'aria-pressed': 'false', 'aria-label': `${date(d.day)}: новых ${d.people}, подписались ${d.subs}`,
    onclick: (e: Event) => { const me = e.currentTarget as HTMLElement, was = me.getAttribute('aria-pressed') === 'true'; bars.forEach((b) => b.setAttribute('aria-pressed', 'false')); me.setAttribute('aria-pressed', String(!was)); tell(was ? undefined : d); },
    onmouseenter: () => tell(d) }, h('i')));
  tell();
  const row = (a: Kid, b: Kid, c?: Kid, d?: Kid) => h('li', {}, h('div', { class: 'adm-row' }, h('b', {}, a), h('span', {}, h('em', {}, b)), c !== undefined && h('span', {}, c), c !== undefined && h('span', {}, d)));

  // a link with a mark: whoever comes by it is counted under this name
  const url = h('p', { class: 'adm-url' }), mark = h('input', { placeholder: 'vk_ads', maxlength: 64, autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', oninput: () => {
    const clean = mark.value.trim().replace(/\s+/g, '_').replace(/[^\w-]/g, '');
    if (clean !== mark.value) mark.value = clean;
    url.textContent = `${page.dataset.bot}${clean ? `?start=${clean.toLowerCase()}` : ''}`; copy.disabled = !clean;
  } });
  const copy = h('button', { class: 'btn btn-ghost', type: 'button', disabled: true, onclick: async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(url.textContent!); } catch { const r = document.createRange(); r.selectNodeContents(url); getSelection()?.removeAllRanges(); getSelection()?.addRange(r); ok = document.execCommand('copy'); }
    copy.textContent = ok ? 'Скопировано' : 'Выделено'; setTimeout(() => (copy.textContent = 'Скопировать'), 1600);
  } }, 'Скопировать');
  url.textContent = page.dataset.bot!;

  const taps = Object.entries(data.taps).filter(([k]) => TAPS[k]).sort((a, b) => b[1] - a[1]);
  const STATE: Record<string, string> = { sub: 'Подписка', left: 'Отписка', block: 'Остановка', new: 'Без подписки' };
  return h('div', { class: 'adm-view' }, health(),
    h('dl', { class: 'adm-nums' }, ([['Всего людей', t.people], ['Подписаны', t.subs], ['Отписались', t.left], ['Остановили бота', t.blocked], data.promo && ['Купили со скидкой', t.paid]] as ([string, number] | false)[]).filter((x): x is [string, number] => !!x).map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, num(v))))),
    h('section', { class: 'adm-sec' }, h('h2', {}, 'Новые люди за 14 дней'), line, h('div', { class: 'adm-days', onmouseleave: () => { const i = bars.findIndex((b) => b.getAttribute('aria-pressed') === 'true'); tell(data.days[i]); } }, bars), h('div', { class: 'adm-axis', 'aria-hidden': 'true' }, h('span', {}, date(data.days[0].day)), h('span', {}, 'сегодня'))),
    h('section', { class: 'adm-sec' }, h('h2', {}, 'Откуда приходят'),
      data.sources.length ? h('ul', { class: 'adm-list' }, data.sources.map((s) => row(source(s.src), num(s.people), `Подписаны: ${num(s.subs)}`, data.promo && `Купили: ${num(s.paid)}`))) : h('p', { class: 'adm-note' }, 'Пока никого. Люди появятся здесь, когда откроют бота.'),
      h('label', { class: 'adm-field' }, h('span', {}, 'Ссылка с меткой'), mark, h('small', {}, 'Латинские буквы, цифры, _ и -')), url, h('div', { class: 'adm-acts' }, copy)),
    taps.length > 0 && h('section', { class: 'adm-sec' }, h('h2', {}, 'Что открывают'), h('ul', { class: 'adm-list' }, taps.map(([k, n]) => row(TAPS[k], noun.people(n))))),
    data.recent.length > 0 && h('section', { class: 'adm-sec' }, h('h2', {}, 'Последние люди'), h('ul', { class: 'adm-list' }, data.recent.map((p) => row(p.name || 'Без имени', STATE[p.state], [p.nick && `@${p.nick}`, source(p.src)].filter(Boolean).join(' · '), when(p.at))))));
}

// ---------- a message: the fields are the same in a mailing and in a chain ----------

const emptyMsg = (): Msg => ({ text: '', photo: '', button: '', url: '' });
function fields(m: Msg) {
  const field = (k: keyof Msg, label: string, props: object, hint?: string) => h('label', { class: 'adm-field' }, h('span', {}, label), h(k === 'text' ? 'textarea' : 'input', { value: m[k], oninput: (e: Event) => { m[k] = (e.target as HTMLInputElement).value; }, ...props }), hint && h('small', {}, hint));
  return [
    field('text', 'Текст', { placeholder: 'Напишите сообщение', maxlength: 6000 }, 'Жирный текст: **слово**'),
    h('div', { class: 'adm-two' }, field('button', 'Ссылка', { placeholder: 'Читать', maxlength: 40 }), field('url', 'Адрес ссылки', { placeholder: 'https://', inputmode: 'url', autocapitalize: 'off' })),
    field('photo', 'Картинка', { placeholder: 'https://', inputmode: 'url', autocapitalize: 'off' }, 'Ссылка на картинку. Можно не заполнять.'),
  ];
}
const head = (title: string, back: () => void) => h('div', { class: 'adm-head' }, h('h1', {}, title), h('button', { class: 'adm-link', type: 'button', onclick: back }, 'Закрыть'));

// ---------- mailings ----------

const MAIL_STATE: Record<string, [string, string]> = { draft: ['Черновик', ''], planned: ['Запланирована', 'wait'], queue: ['В очереди', 'go'], sending: ['Отправляется', 'go'], done: ['Отправлена', 'ok'], stopped: ['Остановлена', ''], error: ['Ошибка', 'bad'] };
function mails() {
  return h('div', { class: 'adm-view' }, health(),
    h('button', { class: 'btn btn-light', type: 'button', onclick: () => editMail() }, 'Новая рассылка'),
    data.mails.length ? h('ul', { class: 'adm-list' }, data.mails.map(mailItem)) : h('p', { class: 'adm-note' }, `Рассылок ещё не было. Сейчас в подписке ${noun.people(data.total.subs)}.`));
}
function mailItem(m: Mail) {
  const [name, color] = MAIL_STATE[m.state], r = m.run, err = h('p', { class: 'adm-err' }), acts = h('div', { class: 'adm-acts' });
  const btn = (t: string, f: () => void) => h('button', { class: 'btn btn-ghost', type: 'button', onclick: f }, t);
  const list = () => {
    acts.replaceChildren(...[
      (m.state === 'draft' || m.state === 'planned') && btn('Изменить', () => editMail(m)),
      (m.state === 'planned' || m.state === 'queue' || m.state === 'sending') && btn('Остановить', () => sure(acts, 'Остановить рассылку? Продолжить её будет нельзя.', act('Остановить', async () => { await ask({ action: 'stop', id: m.id }); await refresh(); }, err, 'btn-red'), list)),
      (m.state === 'done' || m.state === 'stopped' || m.state === 'error') && btn('Повторить', () => editMail({ ...m, id: newId(), at: 0 })),
      m.state === 'draft' && btn('Удалить', () => sure(acts, 'Удалить черновик?', act('Удалить', async () => { await ask({ action: 'drop', id: m.id }); await refresh(); }, err, 'btn-red'), list)),
    ].filter((x): x is HTMLButtonElement => !!x));
  };
  list();
  if (r?.error) err.textContent = `Telegram не принял сообщение: ${r.error}`;
  const went = r ? r.total - r.left : 0;
  const parts = r ? [r.blocked && `остановили бота ${num(r.blocked)}`, r.skip && `отписались раньше ${num(r.skip)}`, r.bad && `не приняты ${num(r.bad)}`, r.lost && `не подтверждены ${num(r.lost)}`, m.left && `отписались после ${num(m.left)}`].filter(Boolean) : [];
  return h('li', { class: 'adm-item' },
    h('div', { class: 'adm-item-top' }, h('span', { class: 'adm-state', 'data-c': color }, name), h('span', { class: 'adm-when' }, when(r?.start || m.at || m.made))),
    h('p', { class: 'adm-text' }, m.msg.text.replace(/\*\*/g, '').replace(/\n+/g, '\n')),
    r && m.state === 'sending' && h('div', { class: 'adm-prog', role: 'progressbar', 'aria-valuenow': went, 'aria-valuemax': r.total }, h('i', { style: `--w:${r.total ? (went / r.total) * 100 : 0}%` })),
    r && h('p', { class: 'adm-note' }, `Доставлено ${num(r.ok)} из ${num(r.total)}${parts.length ? `; ${parts.join(', ')}` : ''}`),
    err, acts);
}

const local = (t: number) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60e3); return d.toISOString().slice(0, 16); };
function editMail(from?: Mail) {
  view = 'mail';
  const id = from?.id || newId(), msg: Msg = { ...emptyMsg(), ...from?.msg }, who = { src: from?.who?.src || '', promo: from?.who?.promo || '' };
  const err = h('p', { class: 'adm-err', role: 'status' }), acts = h('div', { class: 'adm-acts' }), count = h('small', {}, 'Считаем…');
  let n = 0;
  const recount = async () => { count.textContent = 'Считаем…'; const key = JSON.stringify(who); try { const a = await ask<{ n: number }>({ action: 'count', who }); if (key !== JSON.stringify(who)) return; n = a.n; count.textContent = `Получат: ${noun.people(n)}`; } catch (e) { count.textContent = (e as Error).message; } };
  const time = h('input', { type: 'datetime-local', value: local(from?.at || Math.ceil((Date.now() + 3600e3) / 3600e3) * 3600e3), min: local(Date.now()) });
  const timeBox = h('label', { class: 'adm-field', hidden: !from?.at }, h('span', {}, 'Дата и время'), time);
  const mode = h('select', { onchange: () => { timeBox.hidden = mode.value === 'now'; list(); } }, h('option', { value: 'now' }, 'Сразу'), h('option', { value: 'later' }, 'В выбранное время'));
  mode.value = from?.at ? 'later' : 'now';
  const src = h('select', { onchange: () => { who.src = src.value; recount(); } }, h('option', { value: '' }, 'Отовсюду'), data.sources.map((s) => h('option', { value: s.src }, source(s.src)))); src.value = who.src;
  const promo = h('select', { onchange: () => { who.promo = promo.value; recount(); } }, h('option', { value: '' }, 'Все'), h('option', { value: 'free' }, 'Ещё не купили со скидкой')); promo.value = who.promo;
  const close = () => { view = 'list'; draw(mails()); refresh().catch(() => {}); };
  const finish = async () => { view = 'list'; await refresh(true); window.scrollTo({ top: 0 }); };
  const at = () => (mode.value === 'now' ? 0 : new Date(time.value).getTime());
  function list() {
    acts.replaceChildren(
      h('button', { class: 'btn btn-light', type: 'button', onclick: async () => {
        err.className = 'adm-err'; err.textContent = '';
        if (!msg.text.trim()) { err.textContent = 'Напишите текст сообщения.'; return; }
        if (mode.value === 'later' && !(at() > Date.now())) { err.textContent = 'Выберите время в будущем.'; return; }
        await recount();
        if (!n) { err.textContent = 'Сейчас отправлять некому: под условия никто не подходит.'; return; }
        sure(acts, mode.value === 'now' ? `Отправить ${noun.to(n)} сейчас?` : `Запланировать на ${when(at())}? Сейчас это ${noun.subs(n)}.`, act(mode.value === 'now' ? 'Отправить' : 'Запланировать', async () => { await ask({ action: 'mail', id, msg, who, at: at() }); await finish(); }, err, 'btn-light'), list);
      } }, mode.value === 'now' ? 'Отправить' : 'Запланировать'),
      act('Отправить себе', async () => { await ask({ action: 'test', msg }); err.className = 'adm-ok'; err.textContent = 'Отправили вам в чат с ботом.'; }, err),
      act('В черновик', async () => { await ask({ action: 'mail', id, msg, who, draft: true }); await finish(); }, err));
  }
  list();
  draw(h('div', { class: 'adm-view' }, h('div', { class: 'adm-form' }, head(from?.run || !from ? 'Новая рассылка' : 'Рассылка', close), ...fields(msg),
    h('div', { class: 'adm-two' }, h('label', { class: 'adm-field' }, h('span', {}, 'Откуда пришли'), src), data.promo && h('label', { class: 'adm-field' }, h('span', {}, 'Кому'), promo)), count,
    h('label', { class: 'adm-field' }, h('span', {}, 'Когда'), mode), timeBox, err, acts)));
  count.className = 'adm-note';
  window.scrollTo({ top: 0 });
  recount();
}

// ---------- chains ----------

const UNITS: [string, number][] = [['минут', 1], ['часов', 60], ['дней', 1440]];
const pause = (min: number, first: boolean) => (!min ? (first ? 'Сразу после подписки' : 'Сразу') : `Через ${min % 1440 === 0 ? word(min / 1440, 'день', 'дня', 'дней') : min % 60 === 0 ? word(min / 60, 'час', 'часа', 'часов') : word(min, 'минуту', 'минуты', 'минут')}`);
function chains() {
  return h('div', { class: 'adm-view' }, health(),
    h('button', { class: 'btn btn-light', type: 'button', onclick: () => editChain() }, 'Новая цепочка'),
    data.chains.length ? h('ul', { class: 'adm-list' }, data.chains.map(chainItem)) : h('p', { class: 'adm-note' }, 'Цепочка сама отправляет сообщения после подписки: первое сразу, следующие с паузами. Её получают те, кто подпишется после включения.'));
}
function chainItem(c: Chain) {
  const err = h('p', { class: 'adm-err' }), acts = h('div', { class: 'adm-acts' });
  const list = () => acts.replaceChildren(
    act(c.on ? 'Выключить' : 'Включить', async () => { await ask({ action: 'chain-on', id: c.id, on: !c.on }); await refresh(); }, err, c.on ? 'btn-ghost' : 'btn-light'),
    h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => editChain(c) }, 'Изменить'),
    ...(c.on ? [] : [h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => sure(acts, 'Удалить цепочку вместе с её статистикой?', act('Удалить', async () => { await ask({ action: 'chain-drop', id: c.id }); await refresh(); }, err, 'btn-red'), list) }, 'Удалить')]));
  list();
  return h('li', { class: 'adm-item' },
    h('div', { class: 'adm-item-top' }, h('h2', {}, c.name), h('span', { class: 'adm-state', 'data-c': c.on ? 'ok' : '' }, c.on ? 'Включена' : 'Выключена')),
    c.on && h('p', { class: 'adm-note' }, `Ждут следующего сообщения: ${num(c.inside || 0)}`),
    h('ol', { class: 'adm-list' }, c.steps.map((s, i) => h('li', {}, h('div', { class: 'adm-row' }, h('b', {}, s.text.replace(/\*\*/g, '').split('\n')[0]), h('span', {}, h('em', {}, num(s.stat?.ok || 0))), h('span', {}, pause(s.delay, !i)), h('span', {}, [s.stat?.blocked && `стоп ${s.stat.blocked}`, s.stat?.bad && `ошибка ${s.stat.bad}`, s.stat?.lost && `? ${s.stat.lost}`, s.stat?.left && `отписки ${s.stat.left}`].filter(Boolean).join(' · ') || 'доставлено'))))),
    err, acts);
}
function editChain(from?: Chain) {
  view = 'chain';
  const c = { id: from?.id || newId(), name: from?.name || '', steps: (from?.steps || [{ id: newId(), delay: 0, ...emptyMsg() }]).map((s) => ({ ...s })) };
  const err = h('p', { class: 'adm-err', role: 'status' }), box = h('div', { class: 'adm-form' });
  const close = () => { view = 'list'; draw(chains()); refresh().catch(() => {}); };
  const steps = () => box.replaceChildren(...c.steps.map((s, i) => {
    const unit = s.delay && s.delay % 1440 === 0 ? 2 : s.delay && s.delay % 60 === 0 ? 1 : i && !s.delay ? 2 : 0;
    const n = h('input', { type: 'number', min: 0, max: 9999, inputmode: 'numeric', value: s.delay / UNITS[unit][1] }), u = h('select', { 'aria-label': 'Единица' }, UNITS.map(([t], k) => h('option', { value: k }, t)));
    u.value = String(unit);
    const set = () => { s.delay = Math.max(0, Math.round(Number(n.value) || 0)) * UNITS[Number(u.value)][1]; };
    n.addEventListener('input', set); u.addEventListener('change', set);
    const note = h('p', { class: 'adm-ok', role: 'status' });
    return h('div', { class: 'adm-step' },
      h('div', { class: 'adm-head' }, h('h2', {}, `Сообщение ${i + 1}`), c.steps.length > 1 && h('button', { class: 'adm-link', type: 'button', onclick: () => { c.steps.splice(i, 1); steps(); } }, 'Убрать')),
      h('div', { class: 'adm-two' }, h('label', { class: 'adm-field' }, h('span', {}, i ? 'Пауза перед ним' : 'Пауза после подписки'), n), u),
      ...fields(s), note,
      h('div', { class: 'adm-acts' }, act('Отправить себе', async () => { await ask({ action: 'test', msg: s }); note.className = 'adm-ok'; note.textContent = 'Отправили вам в чат с ботом.'; }, note)));
  }));
  steps();
  draw(h('div', { class: 'adm-view' }, h('div', { class: 'adm-form' }, head(from ? 'Цепочка' : 'Новая цепочка', close),
    h('label', { class: 'adm-field' }, h('span', {}, 'Название'), h('input', { value: c.name, maxlength: 40, placeholder: 'Знакомство', oninput: (e: Event) => { c.name = (e.target as HTMLInputElement).value; } }), h('small', {}, 'Видите только вы')),
    h('p', { class: 'adm-note' }, 'Сообщения с паузой от часа уходят с 10:00 до 21:00 по Москве.')), box,
    h('div', { class: 'adm-form' }, err, h('div', { class: 'adm-acts' },
      act('Сохранить', async () => { await ask({ action: 'chain', chain: c }); view = 'list'; await refresh(true); window.scrollTo({ top: 0 }); }, err, 'btn-light'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { if (c.steps.length < 15) { c.steps.push({ id: newId(), delay: 1440, ...emptyMsg() }); steps(); box.lastElementChild!.scrollIntoView({ block: 'start', behavior: 'smooth' }); } } }, 'Добавить сообщение')))));
  window.scrollTo({ top: 0 });
}

// ---------- start ----------

function nobody() {
  gone = true;
  root.replaceChildren(h('div', { class: 'adm-none' }, h('h1', {}, 'Страница не найдена'), h('a', { class: 'btn btn-light', href: '/' }, 'На главную')));
}
async function start() {
  // local work: the panel talks to the bot's local copy (functions/dev/bot.mjs) as its made-up owner
  if (import.meta.env.DEV && !key) { api = 'http://localhost:4396/?r=admin'; key = await fetch('http://localhost:4396/owner').then((r) => r.text()).catch(() => ''); }
  if (!key) return nobody();
  try { data = await ask<State>(); } catch (e) {
    if ((e as Refused).status === 404) return nobody();
    const err = h('p', { class: 'adm-err' }, (e as Error).message);
    root.replaceChildren(h('div', { class: 'adm-none' }, err, h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => location.reload() }, 'Повторить')));
    return;
  }
  document.title = 'Админка';
  const tabs = h('div', { class: 'app-tabs', role: 'tablist', 'aria-label': 'Разделы' }, TABS.map((t, i) => h('button', { class: 'app-tab', type: 'button', role: 'tab', 'aria-selected': String(!i), onclick: () => open(i), onkeydown: (e: KeyboardEvent) => { const s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (s) { const k = (i + s + 3) % 3; open(k); root.querySelectorAll<HTMLElement>('[role=tab]')[k].focus(); } } }, t)));
  root.replaceChildren(tabs);
  open(0);
  follow();
}
start();
