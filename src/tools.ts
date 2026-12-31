// Logic of the free tools inside the articles (src/components/tools/*.astro), without the page: tested by scripts/test-tools.mjs.
export type ToolKey = 'isrc' | 'cover' | 'snippet' | 'release' | 'beat';

/* ---------- ISRC and UPC/EAN: the shape of the code by the IFPI standard and the GS1 check digit ---------- */
export type CodeCheck = { state: 'empty' | 'ok' | 'bad'; title: string; text: string; code?: string; kind?: 'isrc' | 'upc'; parts?: { v: string; name: string; text: string }[] };
const signs = (n: number, one: string, few: string, many: string) => { const a = n % 10, b = n % 100; return `${n} ${a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many}`; };
export const gs1Digit = (body: string) => (10 - ([...body].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 ? 1 : 3), 0) % 10)) % 10;

export function checkCode(raw: string, now = new Date().getFullYear()): CodeCheck {
  let c = raw.toUpperCase().replace(/[\s.:‐-―−-]/g, '');
  if (c.length > 12 && c.startsWith('ISRC')) c = c.slice(4);
  if (!c) return { state: 'empty', title: 'Вставьте код', text: 'Дефисы и пробелы можно не убирать.' };
  const ru = [...new Set(c.match(/[А-ЯЁ]/g) ?? [])];
  if (ru.length) return { state: 'bad', title: 'В коде русские буквы', text: `Наберите их латиницей: ${ru.join(', ')}. На вид они одинаковые, но площадка такой код не примет.` };
  if (/[^A-Z0-9]/.test(c)) return { state: 'bad', title: 'Лишние знаки', text: 'В коде бывают только латинские буквы и цифры.' };

  if (/^\d+$/.test(c)) {
    if (c.length !== 12 && c.length !== 13) return { state: 'bad', title: 'Не та длина', text: `В UPC 12 цифр, в EAN — 13. У вас ${signs(c.length, 'цифра', 'цифры', 'цифр')}.` };
    const name = c.length === 12 ? 'UPC' : 'EAN', want = gs1Digit(c.slice(0, -1));
    if (want !== Number(c.at(-1))) return { state: 'bad', title: 'Контрольная цифра не сходится', text: `Последней должна быть ${want}, а стоит ${c.at(-1)}. Скорее всего, в одной из цифр опечатка.` };
    return { state: 'ok', kind: 'upc', code: c, title: `Это ${name}, код записан верно`, text: 'Он обозначает релиз целиком: сингл, EP или альбом.', parts: [
      { v: c.slice(0, -1), name: 'Номер релиза', text: 'его присваивает дистрибьютор или лейбл' },
      { v: c.slice(-1), name: 'Контрольная цифра', text: 'считается из остальных и ловит опечатки' },
    ] };
  }
  if (c.length !== 12) return { state: 'bad', title: 'Не та длина', text: `В ISRC 12 знаков без дефисов. У вас ${signs(c.length, 'знак', 'знака', 'знаков')}.` };
  if (!/^[A-Z]{2}/.test(c)) return { state: 'bad', title: 'Ошибка в начале кода', text: 'ISRC всегда начинается с двух латинских букв.' };
  const tail = c.slice(5);
  if (/\D/.test(tail)) return { state: 'bad', title: 'Ошибка в конце кода', text: /O/.test(tail) ? 'Последние семь знаков — только цифры. Похоже, вместо нуля стоит буква O.' : 'Последние семь знаков ISRC — только цифры.' };
  const yy = Number(c.slice(5, 7)), year = yy >= 86 ? 1900 + yy : 2000 + yy; // the standard dates from 1986
  if (year > now) return { state: 'bad', title: 'Год ещё не наступил', text: `Шестой и седьмой знаки — год присвоения. Получается ${year}, проверьте эти цифры.` };
  return { state: 'ok', kind: 'isrc', code: c, title: 'Это ISRC, код записан верно', text: 'Он обозначает одну конкретную запись.', parts: [
    { v: c.slice(0, 5), name: 'Префикс', text: 'кто присвоил код: лейбл или дистрибьютор' },
    { v: c.slice(5, 7), name: 'Год', text: `код присвоен в ${year} году` },
    { v: c.slice(7), name: 'Номер записи', text: 'не повторяется в течение года' },
  ] };
}
export const isrcPretty = (c: string) => `${c.slice(0, 2)}-${c.slice(2, 5)}-${c.slice(5, 7)}-${c.slice(7)}`;

/* ---------- single, EP or album: the thresholds of the Apple Music Style Guide, 3.3 and 3.4 ---------- */
export type ReleaseKind = 'single' | 'ep' | 'album';
export function releaseKind(tracks: number, minutes: number, long: boolean): ReleaseKind {
  const hasLong = long || minutes >= tracks * 10; // the average is 10 minutes already, so one of the songs is that long
  if (tracks <= 3) return !hasLong ? 'single' : minutes <= 30 ? 'ep' : 'album';
  return tracks <= 6 && minutes <= 30 ? 'ep' : 'album';
}
export const releaseText: Record<ReleaseKind, { name: string; why: string; tip: string }> = {
  single: { name: 'Сингл', why: 'От одного до трёх треков, и каждый короче 10 минут.', tip: 'Весь интерес к одной песне. С сингла удобно начинать и держать темп между большими релизами.' },
  ep: { name: 'EP', why: 'До шести треков и не больше 30 минут вместе.', tip: 'Хватает, чтобы показать звучание, и не нужен год работы. Перед выходом можно выпустить один трек синглом.' },
  album: { name: 'Альбом', why: 'Семь треков и больше или длиннее 30 минут вместе.', tip: 'Большая история. Выпустите один-два сингла заранее, чтобы к альбому уже были слушатели.' },
};

/* ---------- cover: may it be released ---------- */
export type CoverWhat = 'own' | 'minus' | 'words';
export type CoverSong = 'modern' | 'old';
export type CoverPaper = 'yes' | 'no';
export type Verdict = { tone: 'ok' | 'wait' | 'no'; title: string; text: string; steps: string[] };
export function coverVerdict(what: CoverWhat, song: CoverSong, paper: CoverPaper): Verdict {
  const track = 'Согласие владельца записи: лейбла или артиста';
  if (song === 'old') {
    if (what === 'minus') return paper === 'yes'
      ? { tone: 'ok', title: 'Можно выпускать', text: 'Песня свободна, а разрешение на чужую запись у вас есть.', steps: ['Проверьте, что разрешён выпуск на стримингах', 'Передайте документ дистрибьютору вместе с треком'] }
      : { tone: 'no', title: 'Пока нельзя', text: 'Сама песня свободна, но у записи есть отдельный владелец.', steps: [track, 'Или запишите свою музыку: тогда разрешение не нужно'] };
    return { tone: 'ok', title: 'Можно выпускать', text: 'Песня в общественном достоянии: согласие и плата не нужны.', steps: ['Проверьте всех авторов: и музыки, и слов', 'Не берите за основу чужую современную обработку: у неё свой автор', 'Укажите настоящих авторов в данных релиза'] };
  }
  if (paper === 'no') return { tone: 'no', title: 'Пока нельзя', text: 'Нужно письменное согласие правообладателей песни.', steps: ['Узнайте, кто управляет правами: авторы, издательство или лейбл', ...(what === 'words' ? ['Попросите отдельно разрешить новые слова или перевод'] : []), ...(what === 'minus' ? [track] : []), 'Попросите лицензию на выпуск на стримингах'] };
  if (what === 'own') return { tone: 'ok', title: 'Можно выпускать', text: 'Разрешение есть, музыка ваша.', steps: ['Проверьте, что в документе есть стриминги, срок и страны', 'Укажите настоящих авторов песни в данных релиза', 'Передайте документ дистрибьютору'] };
  return { tone: 'wait', title: 'Проверьте документ', text: what === 'minus' ? 'Согласие авторов песни не даёт права на чужую запись.' : 'Обычное согласие не всегда разрешает менять песню.', steps: what === 'minus' ? [track, 'Или запишите свою музыку вместо чужого минуса'] : ['В документе должна быть прямо разрешена переработка или перевод', 'Покажите правообладателю готовый текст'] };
}

/* ---------- beat: a sample contract ---------- */
export type BeatKind = 'assign' | 'exclusive' | 'simple';
export type BeatForm = { kind: BeatKind; title: string; price: string; years: string };
export function beatContract({ kind, title, price, years }: BeatForm): string {
  const name = title.trim() ? `«${title.trim()}»` : '«____________»', sum = price.replace(/\D/g, '') ? `${Number(price.replace(/\D/g, '')).toLocaleString('ru-RU')} (____________) рублей` : '________ (____________) рублей';
  const sell = kind === 'assign', a = sell ? 'Правообладатель' : 'Лицензиар', b = sell ? 'Приобретатель' : 'Лицензиат', bDat = sell ? 'Приобретателю' : 'Лицензиату', aDat = sell ? 'Правообладателю' : 'Лицензиару';
  const subject = sell
    ? `1.1. ${a} передаёт ${bDat} в полном объёме исключительные права на музыкальное произведение ${name} и на его фонограмму (далее вместе — Бит), а ${b} платит за них вознаграждение.\n1.2. Права переходят к ${bDat} в момент полной оплаты.\n1.3. После перехода прав ${a} не использует Бит и не разрешает это другим.`
    : `1.1. ${a} предоставляет ${bDat} право использовать музыкальное произведение ${name} и его фонограмму (далее вместе — Бит), а ${b} платит за это вознаграждение.\n1.2. Лицензия ${kind === 'exclusive' ? 'исключительная: в пределах договора Лицензиар не выдаёт лицензии на Бит другим лицам и сам его не использует' : 'простая (неисключительная): Лицензиар может выдавать лицензии на Бит другим лицам'}.\n1.3. Срок лицензии: ${years === 'all' ? 'весь срок действия исключительного права' : `${years} ${years === '1' ? 'год' : Number(years) < 5 ? 'года' : 'лет'} с даты подписания`}. Территория: все страны мира.`;
  const uses = sell ? '' : `\n\n2. КАК МОЖНО ИСПОЛЬЗОВАТЬ БИТ\n2.1. Записывать поверх Бита голос и инструменты, менять его длину и структуру, создавать на его основе песню.\n2.2. Воспроизводить и распространять Бит в составе песни.\n2.3. Доводить песню до всеобщего сведения: на стримингах, в соцсетях и видеосервисах.\n2.4. Публично исполнять песню.\n2.5. Передавать эти права дистрибьютору и площадкам для выпуска песни (сублицензия). ${a} на это согласен.`;
  const n = sell ? 2 : 3;
  return `${sell ? 'ДОГОВОР ОБ ОТЧУЖДЕНИИ ИСКЛЮЧИТЕЛЬНОГО ПРАВА' : 'ЛИЦЕНЗИОННЫЙ ДОГОВОР'}\n\nг. ____________\n«__» __________ 20__ г.\n\n____________________ (${a}) и ____________________ (${b}) заключили договор:\n\n1. ПРЕДМЕТ\n${subject}${uses}\n\n${n}. ВОЗНАГРАЖДЕНИЕ\n${n}.1. ${b} платит ${aDat} ${sum} в течение ____ дней после подписания.\n${n}.2. Доход от песни ${sell ? 'полностью остаётся Приобретателю' : 'полностью остаётся Лицензиату'}, если стороны не договорились иначе.\n\n${n + 1}. ГАРАНТИИ\n${n + 1}.1. ${a} гарантирует, что сам создал Бит, изготовил его фонограмму и не использовал чужие записи без разрешения.\n${n + 1}.2. Если третьи лица предъявят претензии к Биту, их урегулирует ${a}.\n${n + 1}.3. Имя автора указывается в данных релиза так: ____________________.\n\n${n + 2}. ПОДПИСИ\n\n${a}: ____________________ / ____________________\n${b}: ____________________ / ____________________\n\nПаспортные данные и реквизиты сторон указываются в приложении.\n`;
}

/* ---------- snippet ---------- */
export const clock = (s: number) => { const t = Math.floor(s + 1e-6); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
/** The start of the loudest window: energy per tenth of a second, the best sum over the window. */
export function loudest(energy: ArrayLike<number>, win: number): number {
  let sum = 0, best = 0, at = 0;
  for (let i = 0; i < energy.length; i++) { sum += energy[i]; if (i >= win) sum -= energy[i - win]; if (i >= win - 1 && sum > best + 1e-9) { best = sum; at = i - win + 1; } }
  return at;
}
/** 16-bit WAV of a piece of the track, with a short fade at both ends. */
export function wav(channels: Float32Array[], rate: number, from: number, to: number, fade: boolean): ArrayBuffer {
  const n = Math.max(0, to - from), ch = Math.min(channels.length, 2), buf = new ArrayBuffer(44 + n * ch * 2), v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const fi = fade ? Math.min(rate * .3, n / 4) : 0, fo = fade ? Math.min(rate, n / 4) : 0;
  let o = 44;
  for (let i = 0; i < n; i++) {
    const g = Math.min(1, fi ? i / fi : 1, fo ? (n - 1 - i) / fo : 1);
    for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, (channels[c][from + i] ?? 0) * g)); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  }
  return buf;
}
