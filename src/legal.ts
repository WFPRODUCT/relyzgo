// The seller and the legal pages (/rekvizity/, /oferta/, /usloviya-distribucii/, /politika/, /soglasie/).
// Published with the seller's consent (2026-12-29): name, INN and email only. Passport data never goes into this project.
import { brand } from './site';

export const seller = {
  name: 'Рожков Кирилл Абрамович',
  status: 'Самозанятый (плательщик налога на профессиональный доход)',
  inn: '458174726542',
  email: brand.email,
};
// The service's postal address, the same as on the owner's other sites (owner, 2027-01-01). It is a contact address of the service,
// not the self-employed seller's own one: shown in «Как связаться» and in the Organization markup, nowhere in the seller's details.
export const postal = { postalCode: '191024', country: 'Россия', city: 'Санкт-Петербург', street: 'ул. Полтавская, д. 14, лит. Д' };
// The map of that address (src/components/ContactMap.astro, public/map/spb.svg). Yandex Maps writes the house as «14Д».
// x, y: from the centre of the 1040×560 drawing in px, angle: the street's tilt; wide: shown only on a wide map.
export const postalMap = {
  address: 'Полтавская ул., 14, лит. Д',
  href: `https://yandex.ru/maps/?text=${encodeURIComponent('Санкт-Петербург, Полтавская улица, 14Д')}`,
  streets: [
    { name: 'Полтавская ул.', x: -72, y: -62, angle: -55, wide: false },
    { name: 'Миргородская ул.', x: -20, y: 96, angle: 36.8, wide: true },
    { name: 'Тележная ул.', x: 214, y: 24, angle: 37, wide: true },
  ],
};

export const legalPages = {
  rekvizity: {
    path: '/rekvizity/', label: 'Реквизиты', updated: '2027-01-01', h1: 'Реквизиты и контакты',
    title: 'Реквизиты и контакты сервиса relyzgo',
    description: 'Кто оказывает услуги relyzgo: самозанятый Рожков Кирилл Абрамович, ИНН 458174726542. Почтовый адрес в Санкт-Петербурге, почта, Telegram, оплата и возврат денег.',
    lead: 'Кто оказывает услуги, как с нами связаться и как проходит оплата.',
  },
  oferta: {
    path: '/oferta/', label: 'Оферта', updated: '2027-01-01', h1: 'Публичная оферта',
    title: 'Публичная оферта relyzgo: выпуск и продвижение музыки',
    description: 'Условия выпуска и продвижения трека через relyzgo: что входит в услуги, цены, порядок оплаты, права на музыку, выплата роялти и возврат денег.',
    lead: 'Условия, на которых мы выпускаем и продвигаем вашу музыку.',
  },
  // the release order in detail: the licence, the royalties, refunds and removal (src/terms.ts holds the numbers)
  usloviya: {
    path: '/usloviya-distribucii/', label: 'Условия дистрибуции', updated: '2027-01-01', h1: 'Условия дистрибуции музыки',
    title: 'Условия дистрибуции музыки: права, роялти, возврат',
    description: 'Условия выпуска музыки через relyzgo: цена сингла и альбома, лицензия на размещение, 100% роялти, отчёты и выплаты, сроки, возврат денег и снятие релиза.',
    lead: 'Права, деньги и сроки выпуска — простыми словами.',
  },
  politika: {
    path: '/politika/', label: 'Политика данных', updated: '2026-12-31', h1: 'Политика обработки персональных данных',
    title: 'Политика обработки персональных данных relyzgo',
    description: 'Какие данные собирает сайт relyzgo, зачем они нужны, кому передаются для выпуска трека и оплаты, сколько хранятся и как попросить их исправить или удалить.',
    lead: 'Какие данные мы получаем, зачем они нужны и кому передаются.',
  },
} as const;
