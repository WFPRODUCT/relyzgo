// Landing pages built from the home page blocks (src/pages/[landing].astro), one search cluster each.
// Every page keeps the home design and changes the texts, the order of the blocks and the accent colour
// (html[data-theme], themes at the end of global.css), so search engines see separate pages, not copies.
// One query — one page: the home page holds «дистрибуция музыки», /order/ «выпустить трек», the articles
// the «как …» questions; a landing takes a commercial cluster none of them covers and links to its articles.
// Search volumes: Yandex Wordstat, Russia, December 2026.

export type Block = 'features' | 'steps' | 'works' | 'reviews' | 'karaoke' | 'about' | 'faq' | 'related';

export interface Landing {
  slug: string;
  updated: string;
  theme: 'violet' | 'blue' | 'green' | 'orange' | 'teal';
  // the link text in the footer «Услуги» and the last breadcrumb
  service: string;
  cluster: string[]; // the queries this page is written for (not shown on the page)
  title: string;
  description: string;
  h1: string; // the plain heading for markup; the hero shows it in three parts
  h1Parts: [string, string, string];
  intro: string;
  ticker: { icon: 'disc' | 'bot' | 'percent' | 'shield' | 'users' | 'zap' | 'mic'; text: string }[];
  blocks: Block[]; // order of the blocks under the hero
  features: { eyebrow: string; title: string; accent: string; text: string; items: { icon: string; color: string; title: string; text: string }[] };
  steps: { title: string; items: { title: string; text: string }[] };
  works: { title: string; accent: string; text: string };
  promo: { before: string; strong: string; after: string; text: string };
  reviews: { title: string; accent: string; first: string[] };
  karaoke: { text: string };
  about: { tagline: string; story: string[] };
  faq: { title: string; items: { q: string; a: string }[] };
  related: { title: string; posts: string[] };
  footer: { caption: string; ctaTitle: string; ctaText: string };
}

export const landings: Landing[] = [
  {
    slug: 'distribuciya-ii-muzyki',
    updated: '2026-12-18',
    theme: 'violet',
    service: 'Дистрибуция ИИ-музыки',
    cluster: ['дистрибуция ии музыки (346)', 'дистрибьюторы ии музыки в россии (108)', 'выпустить трек ии (111)', 'дистрибуция ии треков (74)', 'дистрибуция музыки suno (46)', 'как выпустить ии песню (40)'],
    title: 'Дистрибуция ИИ-музыки: треки из Suno на площадки — relyzgo',
    description: 'Выпустим трек из Suno, Udio или другой нейросети в Яндекс Музыке, VK Музыке, Звуке и Spotify. Проверим права, 1690 ₽ за трек, 100% роялти артисту.',
    h1: 'Дистрибуция ИИ-музыки из нейросетей',
    h1Parts: ['Дистрибуция', 'ИИ-музыки из', 'нейросетей'],
    intro: 'Выпустим трек из Suno, Udio или другой нейросети на всех площадках под вашим именем. Проверим права и метаданные, чтобы релиз не сняли.',
    ticker: [
      { icon: 'bot', text: 'Треки из Suno и Udio' },
      { icon: 'shield', text: 'Проверяем права на трек' },
      { icon: 'percent', text: '100% роялти артисту' },
      { icon: 'disc', text: 'Большая часть релизов — ИИ' },
      { icon: 'zap', text: 'Выход от 1 дня' },
      { icon: 'users', text: 'С нами больше 700 артистов' },
    ],
    blocks: ['features', 'steps', 'works', 'reviews', 'faq', 'karaoke', 'about', 'related'],
    features: {
      eyebrow: 'Что входит',
      title: 'ИИ-трек на площадках под вашим именем',
      accent: 'под вашим именем',
      text: 'Принимаем треки из нейросетей, проверяем права и метаданные и отправляем релиз сразу на все площадки.',
      items: [
        { icon: 'bot', color: '#a855f7', title: 'Suno, Udio и другие', text: 'Выпускаем треки из любых нейросетей при наличии прав.' },
        { icon: 'shield', color: '#22d3ee', title: 'Проверка прав', text: 'Подскажем, с какого тарифа трек можно выпускать.' },
        { icon: 'eye', color: '#a3e635', title: 'Проверка релиза', text: 'Слушаем трек и смотрим метаданные до отправки.' },
        { icon: 'globe', color: '#3b82f6', title: 'Все площадки', text: 'Яндекс, VK Музыка, Звук, Spotify, Apple.' },
        { icon: 'percent', color: '#ff2d55', title: '100% роялти', text: 'Платите за выпуск один раз, доход ваш.' },
        { icon: 'palette', color: '#fb7a1c', title: 'ИИ-обложка', text: 'Проверим размер 3000×3000 и правила площадок.' },
      ],
    },
    steps: {
      title: 'Как выпустить ИИ-трек за 4 шага',
      items: [
        { title: 'Создаёте трек', text: 'Генерируете песню в Suno, Udio или другом сервисе на тарифе, который даёт права на коммерческое использование.' },
        { title: 'Заполняете форму', text: 'Указываете имя артиста и название релиза, добавляете ссылки на трек и обложку и отмечаете, что трек создан ИИ.' },
        { title: 'Проверка', text: 'Проверяем права, звук и метаданные по требованиям площадок и подсказываем, что поправить.' },
        { title: 'Выход', text: 'Отправляем релиз через Zvonko Digital, и трек появляется на площадках от 1 дня.' },
      ],
    },
    works: {
      title: 'Релизы наших артистов уже на площадках',
      accent: 'уже на площадках',
      text: 'Большая часть наших релизов сделана с нейросетями. 700+ артистов уже выпустили с нами 2500+ треков в Яндекс Музыке, VK Музыке, Звуке и Spotify.',
    },
    promo: { before: 'Трек из нейросети', strong: 'на всех', after: 'площадках', text: 'Яндекс Музыка, VK Музыка, Звук, Spotify, Apple Music и другие сервисы с одной загрузки.' },
    reviews: { title: 'Что говорят', accent: 'наши артисты', first: ['dmitriy', 'viktoria', 'ekaterina'] },
    karaoke: { text: 'Пришлите текст ИИ-трека — слова подсветятся в такт песне.' },
    about: {
      tagline: 'Привет, я Влад. Помогаю выпускать музыку из нейросетей.',
      story: [
        'Большая часть наших релизов — треки из Suno и Udio, поэтому мы знаем, к чему придираются площадки.',
        'Проверяем права и метаданные до отправки, чтобы релиз не сняли и он попал в карточку именно вашего артиста.',
        'Выход от 1 дня и 100% роялти артисту.',
      ],
    },
    faq: {
      title: 'Вопросы об ИИ-музыке',
      items: [
        { q: 'Можно ли выпускать песни из Suno?', a: 'Да, если трек создан на платном тарифе Suno: тогда права на коммерческое использование у вас. Песни с бесплатного тарифа выпускать нельзя, права на них остаются у сервиса.' },
        { q: 'А треки из других нейросетей?', a: 'Смотрим условия сервиса: у большинства права на коммерческое использование даёт платная подписка. Напишите нам, в каком сервисе и на каком тарифе сделан трек, и подскажем, можно ли его выпускать.' },
        { q: 'Площадки принимают ИИ-музыку?', a: 'Да. Яндекс Музыка, VK Музыка, Звук и Spotify принимают треки, созданные с нейросетями, если у артиста есть права и трек не копирует чужой голос или песню.' },
        { q: 'Почему ИИ-треки снимают с площадок?', a: 'Чаще всего из-за прав: трек сделан на бесплатном тарифе. Ещё снимают треки с голосом известного артиста, с чужой мелодией и одинаковые треки от разных людей. Мы проверяем это до отправки.' },
        { q: 'Сколько стоит выпустить ИИ-трек?', a: '1690 ₽ за трек, как и любой другой релиз. Без подписок и процентов с дохода: все роялти с прослушиваний остаются у вас.' },
        { q: 'Платят ли за прослушивания ИИ-треков?', a: 'Да, так же, как за любой другой релиз. Роялти начисляются раз в квартал, вывести их можно от 100 $.' },
        { q: 'Под каким именем выйдет трек?', a: 'Под любым именем артиста, которое вы выберете. Правообладателем в релизе указываетесь вы.' },
      ],
    },
    related: { title: 'Статьи об ИИ-музыке', posts: ['kak-vylozhit-ii-trek', 'suno-podpiska-i-prava', 'neyroseti-dlya-sozdaniya-muzyki', 'oblozhka-dlya-treka-v-neyroseti'] },
    footer: { caption: '{ ВЫПУСТИТЬ ИИ-ТРЕК }', ctaTitle: 'Готовы выпустить ИИ-трек?', ctaText: 'Пришлите трек из нейросети: проверим права и отправим на все площадки.' },
  },
];
