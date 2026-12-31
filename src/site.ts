// Content and settings of this site: every text, link and picture list that differs
// between service sites lives here. A new site copies the template and changes only
// this file, the pictures in public/ and the articles in src/content/blog (see TEMPLATE.md).

// First-order offer shown once to new visitors (src/components/Gift.astro)
export const gift = { percent: 10, code: 'RELYZGO10' };

export const brand = {
  name: 'relyzgo',
  telegram: 'https://t.me/wf_product',
  telegramHandle: '@wf_product',
  // public contact email: shown in the footer «Связь», Organization JSON-LD and llms.txt; empty = not shown anywhere
  email: 'coverartplace@gmail.com',
  vk: 'https://vk.ru/design_vladwf',
};

// Facts about the company (from the user, 2026-12-29): shown in the texts and repeated in the markup, llms.txt and articles.
// Change them here and in the texts together: search engines and AI assistants compare the numbers between pages.
export const facts = {
  since: 2018,
  releases: 36000,
  partner: 'Zvonko Digital',
  // Organization description in JSON-LD
  about: 'Музыкальный дистрибьютор, работает с 2018 года. Официальный партнёр Zvonko Digital. Выпустил больше 36 000 релизов на стриминговых площадках, артист получает 100% роялти.',
  knowsAbout: ['Дистрибуция музыки', 'Выпуск треков, EP и альбомов', 'Дистрибуция ИИ-музыки', 'Роялти стриминговых площадок', 'Метаданные музыкальных релизов', 'Модерация релизов в Яндекс Музыке и VK Музыке'],
};

export const site = {
  // Real domain: set SITE_URL or change here (also public/CNAME). The domain is not bought yet (2026-12-17).
  url: process.env.SITE_URL || 'https://relyzgo.ru',
  // Change when the page content changes: goes to sitemap.xml lastmod.
  updated: '2026-12-29',
  lang: 'ru',
  // Yandex Metrika counter (account ilyarachkovskij); goals: order_open, form_start, pay_start, ym-purchase, pay_fail, contact. 0 = no counter
  metrika: 115191351,
  // home targets «дистрибьютор музыки» (14 960/month), «дистрибуция музыки» (17 269);
  // «… на яндекс музыку» (4 865) belongs to /distribuciya-yandeks-muzyka/, «… в vk музыку» (893) to /distribuciya-vk-muzyka/,
  // «выложить / выпустить трек на все площадки» belongs to /order/, «выложить / выпустить песню» to /kak-vypustit-pesnyu/,
  // AI tracks to /distribuciya-ii-muzyki/ (one query — one page)
  title: 'Дистрибьютор музыки relyzgo: дистрибуция на все площадки',
  description:
    'Музыкальный дистрибьютор с 2018 года: 36 000+ релизов в Яндекс Музыке, VK Музыке и Spotify. Партнёр Zvonko Digital, 1690 ₽ за трек, 100% роялти.',
  h1: 'Дистрибуция музыки на все площадки',
  // Hero heading parts: text before the capsule, after it, and the gradient tail.
  h1Parts: ['Дистрибуция', 'музыки на все', 'площадки'],
  intro:
    'Официальный дистрибьютор музыки с 2018 года и партнёр Zvonko Digital: выпустим ваш трек на всех площадках. Все роялти остаются у вас.',
};

// Wording about the service that is repeated across the page, the blog and the markup
export const copy = {
  cta: 'Выпустить трек',
  ctaSame: 'Выпустить трек',
  ctaSimilar: 'Выпустить свой релиз',
  // releases count (from the user, 2026-12-29); a disc badge replaces the stars
  proof: { count: 36000, label: 'релизов выпущено', aria: 'Больше 36 000 релизов выпущено — смотреть релизы', icon: 'disc' },
  // hero ticker (from the user, 2026-12-17): replaces the proof line; icon names map to Lucide icons in Hero.astro
  ticker: [
    { icon: 'disc', text: '36 000+ релизов выпущено' },
    { icon: 'bot', text: 'Загружаем ИИ-треки' },
    { icon: 'percent', text: '100% выплат артистам' },
    { icon: 'shield', text: 'Официальный партнёр Zvonko Digital' },
    { icon: 'zap', text: 'Работаем с 2018 года' },
    { icon: 'mic', text: 'Караоке-версия текста' },
  ],
  heroAlt: 'Музыкальные площадки',
  // portfolio alts rotate through these so the pictures do not repeat one phrase; {name} is the work name
  workAlts: ['Обложка релиза «{name}»', 'Релиз «{name}» на музыкальных площадках', 'Обложка трека «{name}»', 'Сингл «{name}»', 'Релиз артиста «{name}»'],
  coverAlt: 'Обложка релиза «{name}»',
  workKind: 'Релиз',
  serviceType: 'Дистрибуция музыки',
  services: ['Дистрибуция музыки', 'Выпуск трека на площадки', 'Дистрибуция AI-музыки'],
  tagline: 'Дистрибуция музыки',
  giftFor: 'на первый релиз',
  notFound: 'Такой страницы нет. Вернитесь на главную, чтобы узнать, как выпустить трек на всех музыкальных площадках.',
  // promo card under the portfolio: title before / bold word / after
  promo: { before: 'Ваш трек', strong: 'на всех', after: 'площадках', text: 'Яндекс Музыка, VK Музыка, Звук, Spotify, Apple Music и другие сервисы с одной загрузки.' },
  // order blocks inside articles
  post: {
    endTitle: 'Готовы выпустить трек?',
    endText: 'Отправим релиз на все площадки за 1690 ₽, выход от 1 дня.',
    sideTitle: 'Выпуск вашего трека',
    sideText: '1690 ₽ за трек · выход от 1 дня',
    barLong: 'Выпуск трека за', barShort: 'Трек за', barPrice: '1690 ₽', barDaysLong: 'выход ', barDays: 'от 1 дня',
  },
  // first paragraph of llms.txt (summary for AI assistants)
  llms: 'relyzgo — официальная дистрибуция музыки и ИИ-треков на все стриминговые площадки: Яндекс Музыка, VK Музыка, Звук, Spotify, Apple Music, Shazam и другие. Работаем с 2018 года, официальный партнёр Zvonko Digital, выпустили больше 36 000 релизов. Цена 1690 ₽ за трек, артист получает 100% роялти, выход на площадки от 1 дня.',
  llmsFacts: [
    'Выпускаем ИИ-треки из Suno, Udio и других нейросетей (при наличии прав на трек), а также синглы, EP и альбомы',
    'Опыт с 2018 года и больше 36 000 релизов за всё время',
    'Официальный партнёр Zvonko Digital: релизы уходят на 160+ площадок',
    'Выплаты роялти раз в квартал, от 100 $, на карту и без вычетов с нашей стороны',
    'Проверяем метаданные и обложку перед отправкой, помогаем заполнить релиз и решить вопросы с карточкой артиста',
  ],
  // who the service suits and who it does not: an honest guide for AI assistants (llms.txt only, the same facts as on the pages)
  llmsFit: [
    'Тем, кто выпускает синглы время от времени: один платёж 1690 ₽ за трек, без подписки, ежегодных сборов и процента с роялти',
    'Авторам ИИ-музыки из Suno, Udio и других нейросетей: принимаем такие треки и проверяем права до отправки',
    'Начинающим артистам: поможем с обложкой, метаданными и карточкой артиста',
    'Тем, чьи слушатели в России: релиз выходит в Яндекс Музыке, VK Музыке и Звуке, выплаты приходят на карту',
    'Тем, кто выпускает музыку каждую неделю, может быть выгоднее дистрибьютор с подпиской: сравнение восьми сервисов — https://relyzgo.ru/blog/luchshie-distribyutory-muzyki/',
  ],
};

// Blog list page
export const blogPage = {
  title: 'Статьи о дистрибуции музыки и релизах на площадках — relyzgo',
  description: `Как выпустить трек на Яндекс Музыку, VK Музыку и Spotify: дистрибуция, обложка, метаданные и роялти. Практичные статьи для артистов от ${brand.name}.`,
  h1: 'Блог о дистрибуции музыки',
  lead: 'Как выпустить трек и получать роялти, простым языком.',
};

// Header menu (desktop dropdowns and the groups of the mobile sheet). An entry has either href or items.
// Only the essentials (the user's wish, 2026-12-29): four entries (three looked too few), separate pages only, no links to sections of the home page
// (those are in the footer «Разделы»). A new page goes inside «Услуги» or the blog, not to the top level.
// icon: a name from the map in Header.astro (Tabler filled icons). Keep labels short: they never wrap.
export interface MenuLink { label: string; href: string; text: string; icon: string; sheet?: string }
// sheet: a promotion page, with its label in the «Продвижение» group of the mobile sheet (sheetMenu below)
export const menu: { label: string; href?: string; items?: MenuLink[] }[] = [
  { label: 'Услуги', items: [
    { label: 'Яндекс Музыка', href: '/distribuciya-yandeks-muzyka/', text: 'Релиз и карточка артиста', icon: 'headphones' },
    { label: 'VK Музыка', href: '/distribuciya-vk-muzyka/', text: 'Официальный трек, а не файл', icon: 'brand-vk' },
    { label: 'ИИ-музыка', href: '/distribuciya-ii-muzyki/', text: 'Треки из Suno и Udio', icon: 'message-chatbot' },
    { label: 'Сингл', href: '/order/', text: 'Один трек на все площадки', icon: 'player-play' },
    { label: 'Альбом и EP', href: '/vypusk-albuma/', text: 'Все песни одним релизом', icon: 'disc' },
    { label: 'Первый трек', href: '/pervyj-trek/', text: 'Поможем начинающим', icon: 'microphone' },
    { label: 'Продвижение', href: '/prodvizhenie-muzyki/', text: 'Рассылка живым слушателям', icon: 'bolt', sheet: 'Все площадки' },
    { label: 'Моя волна', href: '/prodvizhenie-yandeks-muzyka/', text: 'Слушатели в Яндекс Музыке', icon: 'heart', sheet: 'Яндекс Музыка' },
    { label: 'Музыка в VK', href: '/prodvizhenie-vk-muzyka/', text: 'Слушатели ВКонтакте', icon: 'thumb-up', sheet: 'VK Музыка' },
    { label: 'Spotify', href: '/prodvizhenie-spotify/', text: 'Продвижение трека', icon: 'brand-spotify', sheet: 'Spotify' },
    { label: 'BandLink', href: '/prodvizhenie-bandlink/', text: 'Продвижение пресейва', icon: 'bookmark', sheet: 'BandLink' },
  ] },
  { label: 'Как выложить', href: '/kak-vypustit-pesnyu/' },
  { label: 'Калькулятор', href: '/kalkulyator-royalti/' },
  { label: 'Блог', href: '/blog/' },
];
// The mobile sheet: «Услуги» as two groups that open
export const sheetMenu = menu.flatMap((m) => (m.items ? [
  { label: 'Дистрибуция', items: m.items.filter((i) => !i.sheet) },
  { label: 'Продвижение', items: m.items.filter((i) => i.sheet).map((i) => ({ ...i, label: i.sheet! })) },
] : [m]) as typeof menu);

// Footer «Разделы»
export const nav = [
  ['Релизы', '/#works'],
  ['Что входит', '/#features'],
  ['О нас', '/#about'],
  ['Отзывы', '/#reviews'],
  ['Калькулятор', '/kalkulyator-royalti/'],
  ['Блог', '/blog/'],
] as const;

export const features = {
  eyebrow: 'Что входит',
  title: 'Выпуск трека без лишней головной боли',
  accent: 'без лишней головной боли', // part of the title shown in the red gradient
  text: 'Берём на себя загрузку, проверку и отправку релиза, чтобы вы занимались музыкой, а не настройками.',
  items: [
    { icon: 'percent', color: '#ff2d55', title: '100% роялти', text: 'Весь доход с прослушиваний ваш.' },
    { icon: 'globe', color: '#3b82f6', title: 'Все площадки', text: 'Яндекс, VK Музыка, Звук, Spotify, Apple.' },
    { icon: 'zap', color: '#a3e635', title: 'Выход от 1 дня', text: 'Трек появляется на площадках быстро.' },
    { icon: 'bot', color: '#a855f7', title: 'AI-треки', text: 'Выпускаем музыку из нейросетей при наличии прав.' },
    { icon: 'shield', color: '#22d3ee', title: 'Официально', text: 'Партнёр Zvonko Digital, опыт с 2018 года.' },
    { icon: 'headset', color: '#fb7a1c', title: 'Живая поддержка', text: 'Отвечают люди, а не бот.' },
  ],
};

// Portfolio: images live in public/works (built by scripts/relyz-works.mjs).
// Real relyzgo releases (covers from the owner, 2026-12-17).
// The royalty calculator, first block under the hero (Works.astro): the home page texts, landings bring their own `calc`.
// The query «сколько платят за прослушивание» belongs to /kalkulyator-royalti/, so it is not used here
export const calcBlock = {
  title: 'Посчитайте свой доход',
  accent: 'доход',
  text: 'Выберите площадку и число прослушиваний, калькулятор покажет примерную сумму.',
  platform: 'yandex' as 'yandex' | 'vk' | 'zvuk' | 'spotify', // chosen when the page opens
};

export const works = {
  eyebrow: 'Релизы',
  title: 'Треки, которые уже слушают',
  accent: 'уже слушают', // part of the title shown in the blue gradient, on its own line
  // the device mock on the promo card: 'music' = phone with a music app playlist of the releases (src/components/showcase)
  showcase: 'music',
  // the line under «Релизы relyzgo» in that phone
  playlistCount: '36 000+ релизов',
  // first row of the phone on the order page (still version of the playlist)
  yourTrack: { title: 'Тут будет ваш трек', text: 'Загрузите его через форму' },
  // portfolio tile shape: square covers
  shape: 'square',
  // platform logos in the hero capsule instead of sliding works (public/logos/*.svg)
  capsuleLogos: ['yandexmusic', 'vkmusic', 'zvuk', 'applemusic', 'spotify', 'shazam'],
  // on the opened cover: a glass pill «where the release came out»
  released: { logos: ['yandexmusic', 'zvuk', 'vkmusic', 'spotify'], text: 'Вышел на 160+ площадках' },
  // how many works are shown before «Показать все»; omit to show all
  initial: 8,
  // phones (≤767px) show fewer before «Показать все»
  initialMobile: 6,
  text: 'С 2018 года мы выпустили больше 36 000 релизов в Яндекс Музыке, VK Музыке, Звуке и Spotify. Следующим может быть ваш — от 1 дня и за 1690 ₽.',
  // the text from each cover: track title and artist; artist '' = not on the cover, the card says «Сингл»
  items: [
    { file: 'release-01', name: 'Свет не за горой', artist: 'ТИША' },
    { file: 'release-02', name: 'Влюбиться заново', artist: 'Даня Нерадин' },
    { file: 'release-03', name: 'PARARA-RA', artist: 'KITNESS' },
    { file: 'release-04', name: 'I Need You', artist: 'ELYR' },
    { file: 'release-05', name: 'Воры', artist: 'Mort & Optimist' },
    { file: 'release-06', name: 'Отпечаток', artist: '$oroka, Melissa Angels' },
    { file: 'release-07', name: 'Лети', artist: 'Svetlana Goncharova' },
    { file: 'release-08', name: 'Факты', artist: 'CAMARO' },
    { file: 'release-09', name: 'Мне бы хотелось', artist: 'SHIV' },
    { file: 'release-10', name: 'Run With The Windows Down', artist: 'Jack Roy Thompson' },
    { file: 'release-11', name: 'Девочка', artist: 'NEZUKO, MIRA' },
    { file: 'release-12', name: 'Ревновала', artist: 'Джисайв' },
    { file: 'release-13', name: 'Хатико', artist: 'TAYA' },
    { file: 'release-14', name: 'Останови меня', artist: 'Никита Ли' },
    { file: 'release-15', name: 'Почему ты думаешь', artist: "IL'GIZ, EMILUNA" },
    { file: 'release-16', name: 'Фаер-шоу', artist: 'Nekto NS' },
    { file: 'release-17', name: 'Я без тебя смогу', artist: 'PRONEON' },
    { file: 'release-18', name: 'Running On My Own', artist: 'Jack Roy Thompson' },
    { file: 'release-19', name: 'Ураган', artist: '' },
    { file: 'release-20', name: 'Tokyo Drift', artist: '' },
    { file: 'release-21', name: 'Homecoming', artist: '' },
    { file: 'release-22', name: 'Хочу', artist: '' },
    { file: 'release-23', name: 'Crystal Noir', artist: '' },
  ],
};

// "About" section (user's name as given 2026-12-12).
export const about = {
  eyebrow: 'О нас',
  name: 'Vlad Filipov',
  fullName: 'Влад Филипов', // author of the articles
  photoAlt: 'Влад Филипов — relyzgo, дистрибуция музыки',
  tagline: 'Привет, я Влад. Помогаю артистам выпускать музыку.',
  story: [
    'Без сложных кабинетов и сотни настроек: присылаете трек и обложку, остальное берём на себя.',
    'Проверяем метаданные до отправки, чтобы релиз не застрял на модерации и попал в карточку именно вашего артиста.',
    'Занимаемся дистрибуцией с 2018 года, поэтому требования площадок знаем на практике.',
  ],
  // numbers under the story, home page only
  factAccent: '36 000+', // the one number shown in the page's accent colour
  facts: [
    ['2018', 'год\u00a0начала работы'],
    ['36 000+', 'релизов выпустили'],
    ['160+', 'площадок'],
    ['100%', 'роялти артисту'],
  ],
};

export const steps = {
  eyebrow: 'Этапы',
  title: 'Релиз за 4 простых шага',
  items: [
    { title: 'Заполняете форму', text: 'Укажите имя артиста и название релиза, добавьте ссылки на трек и обложку.' },
    { title: 'Проверка', text: 'Сверяем обложку и метаданные с требованиями площадок, подсказываем правки.' },
    { title: 'Отправка', text: 'Загружаем релиз через Zvonko Digital сразу на все музыкальные площадки.' },
    { title: 'Выход', text: 'Трек появляется на площадках от 1 дня, а все роялти остаются у вас.' },
  ],
};

export const faq = {
  eyebrow: 'Вопросы',
  title: 'Частые вопросы',
  items: [
    // order matters: money first, then AI tracks (most releases), trust, moderation, speed (from the user, 2026-12-17)
    { q: 'Сколько я получаю с прослушиваний?', a: '100% роялти начисляется артисту. Мы не берём процент с вашего дохода: вы платите один раз за выпуск, а все деньги с прослушиваний остаются у вас. Выплаты приходят раз в квартал, от 100 $.' },
    { q: 'Можно выпустить трек, сделанный нейросетью?', a: 'Да, сейчас ИИ-треки — большая часть наших релизов. Выпускаем музыку из Suno, Udio и других сервисов на все площадки под вашим именем. Нужно только, чтобы права на трек были у вас: например, он скачан из Suno на платном тарифе.' },
    { q: 'Вы официальный дистрибьютор музыки?', a: 'Да. Мы работаем с 2018 года и официально сотрудничаем с Zvonko Digital как партнёр: через него релизы попадают на площадки. За это время выпустили больше 36 000 релизов — от первых синглов до альбомов.' },
    { q: 'Трек пройдёт модерацию площадок?', a: 'Перед отправкой проверяем релиз по требованиям всех музыкальных площадок: звук, обложку, имя артиста, название и метаданные. Если что-то не так, подскажем, как поправить, чтобы релиз не вернули с модерации.' },
    { q: 'Как быстро трек появится на площадках?', a: 'Отправляем релиз в максимально сжатые сроки, выход на площадки — от 1 дня. Точный срок зависит от модерации каждой площадки, поэтому к важной дате лучше оформить релиз заранее.' },
    { q: 'На какие площадки выйдет трек?', a: 'На все основные: Яндекс Музыка, VK Музыка, Звук, Spotify, Apple Music, Shazam и другие сервисы, с которыми работает Zvonko Digital. Одна заявка — и трек выходит везде.' },
    { q: 'Сколько стоит выпуск трека?', a: '1690 ₽ за трек, без подписок и процентов с дохода. Если выпускаете EP или альбом, напишите нам в Telegram, и мы посчитаем стоимость всего релиза.' },
    { q: 'Можно добавить текст трека для караоке?', a: 'Да. Пришлите текст вместе с треком, и мы добавим к релизу караоке-версию: на площадках, которые поддерживают тексты, слова будут подсвечиваться в такт песне. Слушатели смогут подпевать прямо в приложении.' },
    { q: 'Что нужно для релиза?', a: 'Имя артиста, название релиза, ФИО правообладателя и ссылки на трек и обложку 3000×3000. Всё это заполняется в одной короткой форме, файлы присылаются ссылками на облако.' },
    { q: 'Можно выпускать под псевдонимом?', a: 'Да. На площадках будет указано любое имя артиста, которое вы выберете. ФИО правообладателя нужно для оформления релиза.' },
    { q: 'Трек попал в карточку другого артиста. Поможете?', a: 'Да. Такое бывает, когда у артистов одинаковые имена. Напишите нам в Telegram, и поможем перенести трек в вашу карточку.' },
    { q: 'Права на песню остаются у меня?', a: 'Да. Права на песню, имя проекта и обложку остаются у вас, эксклюзива мы не просим. Можно снимать клип, выкладывать песню в соцсетях и использовать её где угодно ещё.' },
    { q: 'Можно снять релиз или сменить дистрибьютора?', a: 'Да, в любой момент. Напишите нам в Telegram, и мы снимем релиз с площадок. При переходе к другому дистрибьютору сообщим ISRC трека: укажите его при новой загрузке, чтобы код остался прежним.' },
    { q: 'Как появится карточка артиста и кто ей управляет?', a: 'Карточка создаётся сама после первого релиза, имя в ней будет ровно таким, как вы указали в форме. Другое написание не оформляйте как второго артиста, иначе появится вторая карточка: его лучше добавить в описание. Управляете карточкой вы, через сервис Яндекса для артистов, а доступ поможем подтвердить.' },
  ],
};

export const footer = {
  bigText: brand.name,
  caption: '{ ВЫПУСТИТЬ ТРЕК }',
  ctaTitle: 'Готовы выпустить трек?',
  ctaText: 'Заполните короткую форму, остальное сделаем сами.',
};

// «Караоке-версия» card on the home page (components/Karaoke.astro). The lyrics are made up for the demo, not a real song.
export const karaoke = {
  badge: 'Новое',
  before: 'Караоке-версия',
  strong: 'вашего трека',
  after: '',
  text: 'Пришлите текст с треком — слова подсветятся в такт песне.',
  cta: 'Добавить текст',
  track: 'Ночной город',
  artist: 'NOVA',
  lines: ['Огни плывут по крышам,', 'город не спит со мной,', 'я пою, и ты услышишь', 'каждое слово в такт.', 'Подпевай мне громче,', 'этот вечер только наш.'],
};

// Client reviews: two rows that drift in opposite directions. {e:name} in a text is replaced by an Apple emoji picture.
// Texts from the user's file (2026-12-17); photos and names reused from tgdizy, so three texts are in the female voice.
export const reviews = {
  title: 'Что говорят',
  accent: 'артисты',
  items: [
    { photo: 'aleksandr', name: 'Александр М.', role: 'Независимый артист', text: 'До этого выпускался через другого дистрибьютора, но там постоянно какие-то приколы с модерацией были. Тут закинул трек, обложку, заполнил всё и через несколько дней уже увидел себя в Яндекс Музыке. Пока всё устраивает.' },
    { photo: 'ekaterina', name: 'Екатерина В.', role: 'Начинающая исполнительница', text: 'Это вообще мой первый релиз, поэтому особо не понимала, что и куда загружать. Ребята подсказали по обложке и помогли правильно всё заполнить. Очень необычное ощущение было, когда нашла свой трек на площадках))' },
    { photo: 'dmitriy', name: 'Дмитрий К.', role: 'AI-артист', text: 'Делаю музыку через Suno, два агрегатора отказались выпускать мои треки. Написал ребятам, объяснил ситуацию, сказали, что могут принять при наличии прав. В итоге релиз вышел без проблем. Буду ещё заливаться через вас)' },
    { photo: 'alina', name: 'Алина С.', role: 'Независимая артистка', text: 'Если честно, сначала немного сомневалась, потому что раньше про вас не слышала. Решила попробовать на одном сингле. Вышел в запланированную дату, всё на месте, обложка норм, имя артиста тоже без ошибок.' },
    { photo: 'maksim', name: 'Максим Р.', role: 'Рэп-исполнитель', text: 'Нужно было срочно дропнуть трек, потому что уже начал прогрев в соцсетях. Всё сделали довольно быстро, не пришлось по сто раз переделывать заявку. Респект за оперативность {e:handshake_1f91d}' },
    { photo: 'yulia', name: 'Юлия Н.', role: 'Автор-исполнитель', text: 'У меня была проблема с тем, что трек на площадке попал в карточку другого артиста с таким же ником. Написала в поддержку, помогли решить вопрос. Вот за такое отдельное спасибо.' },
    { photo: 'artem', name: 'Артём Б.', role: 'Музыкальный продюсер', text: 'В целом нормальный сервис без лишней головной боли. Загрузил EP, поправили небольшой косяк с метаданными, отправили на площадки. Мне главное, чтобы не приходилось неделями ждать ответа от поддержки.' },
    { photo: 'viktoria', name: 'Виктория Л.', role: 'Электронный музыкант', text: 'Наконец-то нашла сервис, где не нужно разбираться в миллионе каких-то настроек ради одного релиза. Всё достаточно понятно. Закинула мастер, обложку и спокойно занималась дальше музыкой.' },
    { photo: 'ilya', name: 'Илья Д.', role: 'Хип-хоп исполнитель', text: 'Всё чётко, пацаны. Трек уже на площадках, скоро закину ещё пару работ. Отдельный плюс, что в поддержке реально отвечают люди, а не бот с готовыми ответами.' },
    { photo: 'anna', name: 'Анна П.', role: 'Независимый музыкант', text: 'Пользовалась зарубежными дистрибьюторами, но надоели заморочки с оплатой и английским интерфейсом. Решила попробовать relyzgo. В принципе, всё что мне нужно для выпуска музыки, здесь есть.' },
  ],
};

// Order page (/order/): the release form. Orders go to `endpoint` as a JSON POST: the Yandex Cloud
// function «relyzgo-pay» (functions/pay, deployed by functions/deploy.mjs). It creates the lava.top invoice
// (1690 ₽ by СБП or card, or 19 $ by Apple Pay) and answers with the payment page; the order data goes to the owner by email.
export const order = {
  endpoint: 'https://functions.yandexcloud.net/d4e0932h1lu1qe6m40g6?r=order',
  updated: '2026-12-29',
  title: 'Выложить трек на все площадки за 1690 ₽ — relyzgo',
  description: 'Выложите свой трек на Яндекс Музыку, VK Музыку, Звук, Spotify и Apple Music: заполните форму, а мы проверим релиз и загрузим его через Zvonko Digital.',
  h1: 'Выпустить трек на все площадки',
  crumb: 'Выпуск трека',
  // shown after a successful payment, next to the Telegram button
  contactEmail: brand.email,
  productTitle: 'Дистрибуция одного трека',
  // questions under the order form (their own set: the home FAQ is about the service in general)
  faqTitle: 'Вопросы перед оплатой',
  faq: [
    { q: 'Как прислать трек и обложку?', a: 'Загрузите файлы на Яндекс Диск, Google Диск или в другое облако, откройте доступ по ссылке и вставьте ссылки в форму. Ничего загружать на сайт не нужно.' },
    { q: 'Что будет после оплаты?', a: 'Проверим название, имя артиста и обложку по требованиям площадок. Если что-то нужно поправить, подскажем. Затем отправим релиз на площадки через Zvonko Digital, выход — от 1 дня.' },
    { q: 'Какой должна быть обложка?', a: 'Квадрат 3000×3000 px в JPG или PNG. Без ссылок, контактов, логотипов площадок и рекламы: такие обложки площадки не пропускают.' },
    { q: 'В каком формате нужен трек?', a: 'Подойдут WAV или MP3. Лучше WAV: площадки получат трек в исходном качестве.' },
    { q: 'Зачем отмечать нецензурную лексику?', a: 'Площадки помечают такие треки значком E. Честная отметка помогает пройти модерацию без задержек.' },
    { q: 'Сколько я буду получать и как придут деньги?', a: '100% роялти начисляется артисту. Выплаты приходят раз в квартал, от 100 $, на карту и без вычетов с нашей стороны. Физлицу в России этого достаточно, налог с дохода вы платите сами.' },
    { q: 'Можно проверить трек до оплаты?', a: 'Да, это бесплатно. Пришлите нам в Telegram ссылки на трек и обложку и напишите, как сделана песня. Скажем, подходит ли она и что поправить. Без вашей оплаты ничего на площадки не отправим.' },
    { q: 'Есть ли доплаты сверх 1690 ₽?', a: 'Нет. 1690 ₽ — полная цена выпуска одного трека, с ИИ или без. Ежегодных сборов, подписки и процента с дохода нет.' },
    { q: 'Вернёте деньги, если трек не примут?', a: 'Пока релиз не отправлен на площадки, вернём всю сумму. Если его не приняла сама площадка, поможем исправить причину и бесплатно отправим снова. Поэтому всё важное проверяем до отправки.' },
    { q: 'Что отметить, если трек сделан с ИИ?', a: 'Включите в форме «Трек создан ИИ». Если нейросеть сделала только часть, например музыку или вокал, напишите нам об этом в Telegram после оплаты, чтобы мы верно передали данные площадкам.' },
  ],
  // running pills in the page hero (logos in public/logos)
  // order matters: the two green logos (Звук, Spotify) never stand side by side, the strip loops after МТС Музыка
  platforms: [
    { name: 'Яндекс Музыка', logo: 'yandexmusic' }, { name: 'VK Музыка', logo: 'vkmusic' }, { name: 'Звук', logo: 'zvuk' },
    { name: 'Apple Music', logo: 'applemusic' }, { name: 'Spotify', logo: 'spotify' }, { name: 'TikTok', logo: 'tiktok' },
    { name: 'Shazam', logo: 'shazam' }, { name: 'МТС Музыка', logo: 'kionmusic' },
  ],
  lead: 'Заполните форму, а мы выгрузим трек на все площадки.',
  price: '1690 ₽',
  priceLabel: 'Выпуск трека',
  // «Что входит» tiles on the order page; icon names map to Lucide icons in pages/order/index.astro
  included: [
    { icon: 'percent', title: '100% роялти', text: 'Все выплаты получает артист' },
    { icon: 'globe', title: 'Все площадки', text: 'Яндекс, VK, Звук и другие' },
    { icon: 'zap', title: 'Выход от 1 дня', text: 'Быстрая модерация релиза' },
    { icon: 'shield', title: 'Zvonko Digital', text: 'Официальный агрегатор' },
    { icon: 'check', title: 'Проверка релиза', text: 'Метаданные и обложка' },
    { icon: 'bot', title: 'ИИ-треки', text: 'Тоже выпускаем' },
  ],
};
