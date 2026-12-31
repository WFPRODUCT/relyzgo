// /order/prodvizhenie/: the tiles and the slider (ReachPicker.astro), the sum everywhere on the page; payment itself is pay-form.ts.
import { pick } from './promo-pick';
import './pay-form';
type Row = { id: string; qty: number; rub: number; usd: number; name: string };
const form = document.querySelector<HTMLFormElement>('[data-order-form]')!;
const $ = <T extends HTMLElement>(s: string) => form.querySelector<T>(s)!;
const all = JSON.parse($('[data-reach]').dataset.prices!) as Row[];
const ranges = JSON.parse($('[data-reach]').dataset.ranges!) as Record<string, [number, number]>;
let rows = all; // the rows allowed for the chosen tile: a pre-save has its own least and most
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

// the link field asks for what the chosen tile needs: a track or a BandLink pre-save
function target() {
  const t = $<HTMLInputElement>('[name="platform"]:checked');
  $<HTMLInputElement>('#link').placeholder = t.dataset.link!;
  $('[data-link-label]').textContent = t.dataset.label!;
  $('[data-link-hint]').textContent = t.dataset.hint!;
  const kind = t.dataset.kind!, [lo, hi] = ranges[kind];
  rows = all.filter((r) => r.qty >= lo && r.qty <= hi);
  form.querySelectorAll<HTMLElement>('[data-reach-scale]').forEach((s) => { s.hidden = s.dataset.reachScale !== kind; });
  const to = document.querySelector('[data-inc-key="target"]');
  if (to) to.textContent = t.value;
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
form.addEventListener('refill', target); // the restored order

if (pick) {
  const r = all.find((x) => x.id === pick.pack);
  if (r) pack.value = r.id;
  const page = $<HTMLInputElement>('[name="page"]');
  if (pick.page) page.value = pick.page;
  if (pick.page === 'vk-muzyka') [...form.querySelectorAll<HTMLInputElement>('[name="platform"]')].forEach((x) => { x.checked = x.value === 'VK Музыка'; });
}
target(); // a browser may keep the chosen values after a reload
