// The seller and the legal pages (/rekvizity/, /oferta/, /politika/, /soglasie/).
// Published with the seller's consent (2026-12-29): name, INN and email only. Passport data never goes into this project.
import { brand } from './site';

export const seller = {
  name: 'Рожков Кирилл Абрамович',
  status: 'Самозанятый (плательщик налога на профессиональный доход)',
  inn: '458174726542',
  email: brand.email,
};

export const legalPages = {
  rekvizity: {
    path: '/rekvizity/', label: 'Реквизиты', updated: '2026-12-29', h1: 'Реквизиты и контакты',
    title: 'Реквизиты и контакты сервиса relyzgo',
    description: 'Кто оказывает услуги relyzgo: самозанятый Рожков Кирилл Абрамович, ИНН 458174726542. Почта и Telegram для вопросов, способы оплаты, чек и возврат денег.',
    lead: 'Кто оказывает услуги, как с нами связаться и как проходит оплата.',
  },
  oferta: {
    path: '/oferta/', label: 'Оферта', updated: '2026-12-31', h1: 'Публичная оферта',
    title: 'Публичная оферта relyzgo: выпуск и продвижение музыки',
    description: 'Условия выпуска и продвижения трека через relyzgo: что входит в услуги, цены, порядок оплаты, права на музыку, выплата роялти и возврат денег.',
    lead: 'Условия, на которых мы выпускаем и продвигаем вашу музыку.',
  },
  politika: {
    path: '/politika/', label: 'Политика данных', updated: '2026-12-31', h1: 'Политика обработки персональных данных',
    title: 'Политика обработки персональных данных relyzgo',
    description: 'Какие данные собирает сайт relyzgo, зачем они нужны, кому передаются для выпуска трека и оплаты, сколько хранятся и как попросить их исправить или удалить.',
    lead: 'Какие данные мы получаем, зачем они нужны и кому передаются.',
  },
} as const;
