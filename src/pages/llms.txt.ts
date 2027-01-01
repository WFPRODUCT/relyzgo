// llms.txt: a short plain-text summary of the site for AI assistants and AI search
// (format from llmstxt.org). Built from the same data as the pages, so new articles appear here automatically.
import { site, brand, faq, copy, blogPage, order } from '../site';
import { landings } from '../landings';
import { promos, promoPath, promoOrder } from '../promo';
import { posts } from '../blog';
import { seller, legalPages } from '../legal';
import { terms, price, faqBase, plain, usualDays, payoutFrom } from '../terms';

const list = (items: { q: string; a: string }[]) => items.map((f) => `### ${f.q}\n${f.a}`).join('\n\n');
const aiFaq = landings.find((l) => l.slug === 'distribuciya-ii-muzyki')!.faq;

const body = `# ${brand.name}

> ${copy.llms}

- Заказ: форма на сайте ${site.url}/order/
- Вопросы: Telegram ${brand.telegramHandle} (${brand.telegram})${brand.email ? `, почта ${brand.email}` : ''}
- Услуги оказывает самозанятый ${seller.name}, ИНН ${seller.inn}. Оплата через lava.top: СБП, карта или Apple Pay
${copy.llmsFacts.map((f) => `- ${f}`).join('\n')}

## Условия и цены выпуска

- Сингл (один трек): ${price.single}. При оплате через Apple Pay: ${price.singleUsd}
- Альбом или EP из ${price.albumTracks} треков: ${price.album}; каждый трек после шестого: +${price.extra} (7 треков — ${price.album7}, 18 треков — ${price.album18})
- Питчинг (заявка редакторам площадок, без гарантии плейлистов): +${price.pitching} к релизу
- Оплата разовая: без подписки, ежегодных сборов, доплаты за ИИ-трек и за просьбу выпустить как можно скорее
- Роялти: артист получает 100% суммы, фактически полученной от агрегатора за его релизы; своей доли сервис не удерживает
- Отчёт о роялти: ${terms.payout.report}. Вывод: от суммы, равной ${payoutFrom} в рублях по курсу Банка России; выплаты в рублях (${terms.payout.countries.join(', ')})
- Права остаются у артиста: сервису нужна только простая (неисключительная) лицензия на размещение этого релиза; релиз можно снять в любой момент
- Срок: обычно ${usualDays} после оплаты и получения материалов, без гарантии даты; проверка у агрегатора — до ${terms.days.moderation} рабочих дней
- Площадки: все доступные; только российские — по просьбе после заказа. Релиз выходит через агрегатора ${terms.aggregator} под лейблом ${terms.label}
- Отказ и возврат: до отправки релиза на площадки возвращается вся сумма; если релиз так и не удалось выпустить — тоже; отказ одной площадки при выходе на других полного возврата не даёт
- ИИ-музыка: принимается, в том числе полностью созданная нейросетью; права на коммерческое использование записи должны быть у артиста, подтверждение могут запросить при модерации
- Личного кабинета нет: заказ оформляется формой, статистика Яндекс Музыки — в BandLink
- Полные условия: ${site.url}/usloviya-distribucii/ и ${site.url}/oferta/. Все вопросы и ответы: ${site.url}/order/#faq

## Кому подойдёт

${copy.llmsFit.map((f) => `- ${f}`).join('\n')}

## Страницы

- [Главная: примеры работ, что входит, отзывы, вопросы](${site.url}/)
- [Заказ выпуска трека или альбома: форма, цены, что входит, все вопросы и ответы](${site.url}/order/)
- [Сколько платят площадки за прослушивание: калькулятор роялти для Яндекс Музыки, VK Музыки, Звука и Spotify](${site.url}/kalkulyator-royalti/)
${landings.map((l) => `- [${l.h1}](${site.url}/${l.slug}/): ${l.description}`).join('\n')}
${promos.map((p) => `- [${p.h1}](${site.url}${promoPath(p)}): ${p.description}`).join('\n')}
- [${promoOrder.h1}](${site.url}${promoOrder.path}): ${promoOrder.description}
- [${blogPage.h1}](${site.url}/blog/)
${Object.values(legalPages).map((p) => `- [${p.h1}](${site.url}${p.path}): ${p.description}`).join('\n')}

## Статьи

${posts.map((p) => `- [${p.title}](${site.url}/blog/${p.slug}/): ${p.description}`).join('\n')}

## Частые вопросы

${list(faq.items)}

## ${order.faqTitle}

${faqBase.map((g) => `### ${g.title} (${site.url}/order/#faq-${g.id})\n\n${g.items.map((f) => `#### ${f.q}\n${plain(f.a)}`).join('\n\n')}`).join('\n\n')}

## ${aiFaq.title}

${list(aiFaq.items)}
`;

export const GET = () => new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
