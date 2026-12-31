// Royalty calculator data (src/components/RoyaltyCalc.astro, the phone on /kalkulyator-royalti/).
// Rates per 1000 streams to the rights holder, before the distributor's share. They are the same numbers as in the
// «Сколько платит…» articles: change them there and here together, so the calculator and the texts never disagree.
export type PlatformKey = 'yandex' | 'vk' | 'zvuk' | 'spotify';

export interface Rate {
  name: string;
  where: string; // «за 100 000 прослушиваний в Яндекс Музыке»
  tail?: string; // the part of the name hidden on narrow calculator cards («Яндекс| Музыка»)
  logo: string; // public/logos/*.svg
  min: number; // per 1000 streams
  max: number;
  cur: '₽' | '$';
  note: string; // shown under the result
  threshold?: number; // streams a track needs within 12 months before it earns anything
  post: string; // the article with the sources
}

export const rates: Record<PlatformKey, Rate> = {
  yandex: { name: 'Яндекс Музыка', where: 'в Яндекс Музыке', tail: ' Музыка', logo: 'yandexmusic', min: 40, max: 60, cur: '₽', note: 'Ставка для прослушиваний от подписчиков. Без подписки прослушивание стоит в разы меньше.', post: 'skolko-platit-yandeks-muzyka' },
  vk: { name: 'VK Музыка', where: 'в VK Музыке', tail: ' Музыка', logo: 'vkmusic', min: 15, max: 20, cur: '₽', note: 'Средняя ставка по оценкам музыкальных медиа. От подписчиков дороже, с рекламой — дешевле.', post: 'skolko-platit-vk-muzyka' },
  zvuk: { name: 'Звук', where: 'в Звуке', logo: 'zvuk', min: 80, max: 800, cur: '₽', note: 'Звук не публикует ставку, и оценки в открытых источниках расходятся почти в 10 раз.', post: 'skolko-platit-zvuk' },
  spotify: { name: 'Spotify', where: 'в Spotify', logo: 'spotify', min: 3, max: 5, cur: '$', threshold: 1000, note: 'Роялти начисляются, только если за 12 месяцев у трека набралось не меньше 1000 прослушиваний.', post: 'skolko-platit-spotify' },
};

export const platformOrder: PlatformKey[] = ['yandex', 'vk', 'zvuk', 'spotify'];
// «Доля роялти у вас»: what typical distributors leave to the artist (relyzgo — 100%)
export const shares = [100, 90, 85, 80, 70];
export const presets = [10_000, 100_000, 1_000_000];

// Income range as shown to the visitor: «≈ 4 000–6 000 ₽». Roubles rounded to a sensible step, dollars to cents below 1 $.
export const nice = (v: number, cur: string) => {
  if (cur === '$') return v < 1 ? v.toFixed(2).replace('.', ',') : v < 10 ? (Math.round(v * 10) / 10).toLocaleString('ru-RU') : Math.round(v).toLocaleString('ru-RU');
  if (v < 1) return '0';
  const step = v < 1000 ? 1 : v < 10_000 ? 10 : v < 100_000 ? 100 : 1000;
  return (Math.round(v / step) * step).toLocaleString('ru-RU');
};
export const range = (a: number, b: number, cur: string) => {
  if (b <= 0) return `0 ${cur}`;
  // under 1 ₽: «меньше 1 ₽»; a range starting below 1: «до 6 ₽»
  if (cur === '₽' && b < 1) return 'меньше 1 ₽';
  const x = nice(a, cur), y = nice(b, cur);
  if (x === '0') return `до ${y} ${cur}`;
  return `≈ ${x === y ? x : `${x}–${y}`} ${cur}`;
};
// income for n streams on one platform (0 below Spotify's yearly threshold)
export const income = (k: PlatformKey, n: number, share = 1) => {
  const r = rates[k];
  if (r.threshold && n < r.threshold) return range(0, 0, r.cur);
  return range((n / 1000) * r.min * share, (n / 1000) * r.max * share, r.cur);
};

// the calculator page (src/pages/kalkulyator-royalti.astro); `updated` is its sitemap lastmod
export const calcPage = {
  path: '/kalkulyator-royalti/',
  updated: '2026-12-31',
  title: 'Сколько платят за прослушивание: калькулятор по площадкам',
  description: 'Сколько платят за 1, 1000 и миллион прослушиваний в Яндекс Музыке, VK Музыке, Звуке и Spotify в 2026 году. Калькулятор роялти посчитает доход трека.',
  h1: 'Сколько платят площадки за прослушивание',
  lead: 'Узнайте, сколько платят за прослушивание трека в Яндекс Музыке, VK Музыке, Звуке и Spotify. Выберите площадку и введите число прослушиваний.',
};
