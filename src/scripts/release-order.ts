// /order/: a single or an album (EP), the options and the sum everywhere on the page; payment itself is pay-form.ts.
// The prices come from functions/pay/release-terms.json through the page; the payment function counts the sum again for the invoice.
import './pay-form';
type Terms = { single: { rub: number; usd: number }; album: { rub: number; minTracks: number; included: number; extraRub: number; maxTracks: number }; pitching: number; version: string };
const form = document.querySelector<HTMLFormElement>('[data-order-form]')!;
const $ = <T extends HTMLElement>(s: string) => form.querySelector<T>(s)!;
const T = JSON.parse($('[data-release]').dataset.terms!) as Terms;
const rub = (n: number) => `${n > 9999 ? String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0') : n}\u00a0₽`;
const tracksWord = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'трек' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'трека' : 'треков'}`;
const picked = (name: string) => $<HTMLInputElement>(`[name="${name}"]:checked`).value;
const tracks = $<HTMLInputElement>('#tracks'), tracklist = $<HTMLTextAreaElement>('#tracklist'), date = $<HTMLInputElement>('#date');
const label = $('[data-order-submit] [data-label]');
const title = document.querySelector<HTMLElement>('[data-product-title]')!;
const titles = { single: title.textContent!, album: 'Дистрибуция альбома или EP' };

// a part of the form that belongs to a choice: open, and its fields can be reached and are sent; folded, they are not
function open(name: string, on: boolean) {
  form.querySelectorAll<HTMLElement>(`[data-more="${name}"]`).forEach((m) => { m.classList.toggle('is-open', on); m.inert = !on; });
}
/** The number of tracks as typed, or the least album while the field is empty or wrong. */
const count = () => { const n = Number(tracks.value.trim()); return Number.isInteger(n) && n >= T.album.minTracks ? Math.min(n, T.album.maxTracks) : T.album.minTracks; };

function sync() {
  const album = picked('kind') === 'album', pitching = picked('pitching') === 'Да', own = picked('when') === 'date';
  open('album', album); open('ai', picked('ai') === 'Да'); open('date', own);
  // a single has no number of tracks and no list: the fields are switched off, so they are neither checked nor sent
  for (const f of [tracks, tracklist]) { f.disabled = !album; f.required = album; }
  date.disabled = !own;
  $('[data-audio-label]').textContent = album ? 'Ссылка на треки' : 'Ссылка на трек';
  $('[data-audio-hint]').textContent = album ? 'Папка с WAV или MP3 каждого трека' : 'WAV или MP3';
  $('[data-lyrics-label]').textContent = album ? 'Тексты треков' : 'Текст трека';
  title.textContent = album ? titles.album : titles.single;

  const n = album ? count() : 1;
  const base = album ? T.album.rub + Math.max(0, n - T.album.included) * T.album.extraRub : T.single.rub;
  const total = base + (pitching ? T.pitching : 0), sum = rub(total);
  $<HTMLInputElement>('[name="sum"]').value = String(total);
  document.querySelectorAll('[data-sum], [data-paym-sum]').forEach((e) => { e.textContent = sum; });
  // while the button shows «Переходим к оплате…», its usual text waits in data-idle
  const busy = label.closest<HTMLElement>('.is-busy');
  if (busy) busy.dataset.idle = `Оплатить ${sum}`; else label.textContent = `Оплатить ${sum}`;
  const kind = album ? `Альбом, ${tracksWord(n)}` : 'Сингл';
  $('[data-sum-kind]').textContent = kind;
  $('[data-sum-base]').textContent = rub(base);
  $('[data-sum-pitching]').textContent = pitching ? rub(T.pitching) : 'Нет';
  const ru = picked('stores') === 'ru';
  $('[data-sum-stores]').textContent = ru ? 'Только РФ' : 'Все';
  const day = own && date.value ? date.value.split('-').reverse().join('.') : '';
  $('[data-sum-when]').textContent = day || 'Ближайшая';
  // the payment window repeats what is paid for; dollars are approved only for a single without pitching
  const what = document.querySelector<HTMLElement>('[data-paym-what]');
  if (what) { what.hidden = false; what.textContent = [kind, ru ? 'только российские площадки' : 'все площадки', pitching && 'питчинг', day ? `выход к ${day}` : 'выход как можно скорее'].filter(Boolean).join(' · '); }
  const apple = document.querySelector<HTMLElement>('[data-paym-opt="applepay"]');
  if (apple) apple.hidden = album || pitching;
}

form.addEventListener('change', sync);
tracks.addEventListener('input', () => { tracks.value = tracks.value.replace(/\D/g, ''); sync(); });
form.addEventListener('refill', sync); // the order restored after a payment that was not finished
// the wished day cannot be in the past
const now = new Date();
date.min = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
sync(); // a browser may keep the chosen values after a reload
