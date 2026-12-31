// /order/prodvizhenie/: the tiles and the slider (ReachPicker.astro), the sum everywhere on the page; payment itself is pay-form.ts.
import { pick } from './promo-pick';
import './pay-form';
type Row = { id: string; kind: string; qty: number; rub: number; usd: number; name: string };
const form = document.querySelector<HTMLFormElement>('[data-order-form]')!;
const $ = <T extends HTMLElement>(s: string) => form.querySelector<T>(s)!;
const all = JSON.parse($('[data-reach]').dataset.prices!) as Row[];
let rows = all; // the rows allowed for the chosen tile: a pre-save has its own numbers and prices
const number = $<HTMLInputElement>('[data-reach-number]'), range = $<HTMLInputElement>('[data-reach-range]'), pack = $<HTMLInputElement>('[name="pack"]');
const label = $('[data-order-submit] [data-label]');
const money = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, n > 9999 ? '\u00a0' : '');
const rub = (n: number) => `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0₽`;
const nearest = (n: number) => rows.reduce((a, b) => (Math.abs(b.qty - n) < Math.abs(a.qty - n) ? b : a));

function show(r: Row, typing = false) {
  pack.value = r.id; pack.dataset.name = r.name;
  const i = rows.indexOf(r);
  range.max = String(rows.length - 1); range.value = String(i); range.style.setProperty('--p', String((i / (rows.length - 1)) * 100));
  range.setAttribute('aria-valuetext', r.name);
  if (!typing) number.value = money(r.qty);
  const sum = rub(r.rub);
  document.querySelectorAll('[data-sum], [data-paym-sum]').forEach((e) => { e.textContent = sum; });
  // while the button shows «Переходим к оплате…», its usual text waits in data-idle
  const busy = label.closest<HTMLElement>('.is-busy');
  if (busy) busy.dataset.idle = `Оплатить ${sum}`; else label.textContent = `Оплатить ${sum}`;
  const usd = document.querySelector('[data-paym-opt="applepay"] [data-label]');
  if (usd) usd.textContent = `Apple Pay · ${r.usd} $`;
  const inc = document.querySelector('[data-inc-key="reach"]');
  if (inc) inc.textContent = r.name.replace('слушателей', 'слушателям');
}
// after a change of the tile the number stays, or moves to the nearest allowed one
const current = () => nearest(all.find((r) => r.id === pack.value)?.qty ?? 5000);

const calm = matchMedia('(prefers-reduced-motion: reduce)');
function retitle(el: Element, node: Node, text: string) {
  if (node.textContent!.trim() === text) return;
  node.textContent = text;
  if (!calm.matches) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' });
}

// the longest of the names sets the height of both titles, so the tiles do not move under the finger when the name changes
const h1 = document.querySelector<HTMLElement>('.page-hero h1')!, h2 = document.querySelector<HTMLElement>('.product-title')!;
const names = [...form.querySelectorAll<HTMLInputElement>('[name="platform"]')].map((x) => x.dataset.what!);
function hold() {
  for (const [el, first] of [[h1, 'п'], [h2, 'П']] as const) {
    const node = el.lastChild!, now = node.textContent;
    el.style.minHeight = '';
    const most = Math.max(...names.map((n) => { node.textContent = `${first}родвижение ${n}`; return el.offsetHeight; }));
    node.textContent = now;
    el.style.minHeight = `${most}px`; el.style.alignContent = 'center';
  }
}
document.fonts.ready.then(hold);
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; hold(); } });

// the cover: the light in the platform's colour, its render instead of the phone where there is one
const cover = document.querySelector<HTMLElement>('.product-cover')!, hero = document.querySelector<HTMLElement>('.page-hero')!, phone = cover.querySelector<HTMLElement>('.phone')!;
let shown: HTMLElement = phone;
function dress(t: HTMLInputElement) {
  // on phones and tablets the cover has no light of its own: it is a part of the banner, which takes the colour (PageHero's glow)
  for (const el of [cover, hero]) {
    const light = el.querySelector('canvas')!;
    if (light.dataset.glowRgb === t.dataset.glow) continue;
    light.dataset.glowRgb = t.dataset.glow; el.style.setProperty('--glow', t.dataset.glow!);
    if (t.dataset.punch) light.dataset.punch = '1'; else delete light.dataset.punch;
    light.dispatchEvent(new Event('repaint'));
  }
  const next = cover.querySelector<HTMLElement>(`[data-art="${t.value}"]`) ?? phone;
  if (next === shown) return;
  shown.hidden = true; next.hidden = false; shown = next;
  // a render appears once it has loaded, not in the middle of its own fade
  const enter = () => {
    next.style.opacity = '';
    if (!calm.matches) next.animate([{ opacity: 0, scale: '.96' }, { opacity: 1, scale: '1' }], { duration: 450, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  };
  if (next instanceof HTMLImageElement && !next.complete) { next.style.opacity = '0'; next.decode().catch(() => {}).then(enter); } else enter();
}

// the link field asks for what the chosen tile needs: a track or a BandLink pre-save
// named: the titles name the platform. Not on a plain visit: the page as search engines see it is about the order, the platforms have pages of their own
function target(named = true) {
  const t = $<HTMLInputElement>('[name="platform"]:checked');
  $<HTMLInputElement>('#link').placeholder = t.dataset.link!;
  $('[data-link-label]').textContent = t.dataset.label!;
  $('[data-link-hint]').textContent = t.dataset.hint!;
  const kind = t.dataset.kind!;
  rows = all.filter((r) => r.kind === kind);
  $('[data-reach-label]').textContent = kind === 'presave' ? 'Сколько получателей' : 'Сколько слушателей';
  form.querySelectorAll<HTMLElement>('[data-reach-scale]').forEach((s) => { s.hidden = s.dataset.reachScale !== kind; });
  const to = document.querySelector('[data-inc-key="target"]');
  if (to) to.textContent = t.dataset.tile!;
  // the page's H1 and the product's name say what is promoted and where
  if (named) {
    retitle(h1, h1.lastChild!, `продвижение ${t.dataset.what}`);
    retitle(h2, h2.lastChild!, `Продвижение ${t.dataset.what}`);
  }
  dress(t);
  show(current());
}

range.addEventListener('input', () => show(rows[Number(range.value)]));
// typed by hand: the sum follows at once, the number itself is rounded to the nearest step when the field is left
number.addEventListener('input', () => {
  const n = Number(number.value.replace(/\D/g, ''));
  if (n) show(nearest(n), true);
});
number.addEventListener('blur', () => show(current()));
number.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); number.blur(); } });
form.querySelectorAll<HTMLElement>('[data-reach-preset]').forEach((b) => b.addEventListener('click', () => show(nearest(Number(b.dataset.reachPreset)))));
form.addEventListener('change', (e) => { if ((e.target as HTMLInputElement).name === 'platform') target(); });
form.addEventListener('refill', () => target()); // the restored order

if (pick) {
  const r = all.find((x) => x.id === pick.pack);
  if (r) pack.value = r.id;
  const page = $<HTMLInputElement>('[name="page"]');
  if (pick.page) page.value = pick.page;
  const tile = ({ 'yandeks-muzyka': 'Яндекс Музыка', 'vk-muzyka': 'VK Музыка', spotify: 'Spotify', bandlink: 'Пресейв BandLink' } as Record<string, string>)[pick.page];
  if (tile) form.querySelectorAll<HTMLInputElement>('[name="platform"]').forEach((x) => { x.checked = x.value === tile; });
}
target(!!pick?.page && pick.page !== 'muzyki' || !form.querySelector<HTMLInputElement>('[name="platform"]')!.checked); // a browser may keep the chosen values after a reload
