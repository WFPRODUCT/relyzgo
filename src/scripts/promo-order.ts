// /order/prodvizhenie/: the sum and «Что входит» follow the pack; payment itself is pay-form.ts.
import { pick } from './promo-pick';
import './pay-form';
const form = document.querySelector<HTMLFormElement>('[data-order-form]')!;
const inc = document.querySelector<HTMLElement>('[data-inc]')!;
const label = form.querySelector<HTMLElement>('[data-order-submit] [data-label]')!;
const show = () => {
  const p = form.querySelector<HTMLInputElement>('[name="pack"]:checked');
  if (!p) return;
  document.querySelectorAll('[data-sum]:not(input), [data-paym-sum]').forEach((e) => { e.textContent = p.dataset.sum!; });
  // while the button shows «Переходим к оплате…», its usual text waits in data-idle
  if (label.closest('.is-busy')) label.closest<HTMLElement>('.is-busy')!.dataset.idle = `Оплатить ${p.dataset.sum}`;
  else label.textContent = `Оплатить ${p.dataset.sum}`;
  const usd = document.querySelector('[data-paym-opt="applepay"] [data-label]');
  if (usd) usd.textContent = `Apple Pay · ${p.dataset.usd} $`;
  inc.querySelectorAll<HTMLElement>('[data-inc-pack]').forEach((u) => {
    const on = u.dataset.incPack === p.value;
    if (on && u.hidden) inc.classList.add('is-switched');
    u.hidden = !on;
  });
};
const choose = (name: string, value: string) => {
  const r = [...form.querySelectorAll<HTMLInputElement>(`[name="${name}"]`)].find((x) => x.value === value);
  if (r) r.checked = true;
};
const PLATFORM: Record<string, string> = { 'yandeks-muzyka': 'Яндекс Музыка', 'vk-muzyka': 'VK Музыка', muzyki: 'Обе площадки' };
if (pick) {
  choose('pack', pick.pack);
  if (PLATFORM[pick.page]) { choose('platform', PLATFORM[pick.page]); form.querySelector<HTMLInputElement>('[name="page"]')!.value = pick.page; }
}
form.addEventListener('change', show);
form.addEventListener('refill', show); // the restored order
show(); // a browser may keep the chosen pack after a reload
