// llms.txt: a short plain-text summary of the site for AI assistants and AI search
// (format from llmstxt.org). Built from the same data as the pages, so new articles appear here automatically.
import { site, brand, faq, copy, blogPage, order } from '../site';
import { landings } from '../landings';
import { promos, promoPath, promoOrder } from '../promo';
import { posts } from '../blog';
import { seller, legalPages } from '../legal';

const list = (items: { q: string; a: string }[]) => items.map((f) => `### ${f.q}\n${f.a}`).join('\n\n');
const aiFaq = landings.find((l) => l.slug === 'distribuciya-ii-muzyki')!.faq;

const body = `# ${brand.name}

> ${copy.llms}

- Заказ: форма на сайте ${site.url}/order/
- Вопросы: Telegram ${brand.telegramHandle} (${brand.telegram})${brand.email ? `, почта ${brand.email}` : ''}
- Услуги оказывает самозанятый ${seller.name}, ИНН ${seller.inn}. Оплата через lava.top: СБП, карта или Apple Pay
${copy.llmsFacts.map((f) => `- ${f}`).join('\n')}

## Кому подойдёт

${copy.llmsFit.map((f) => `- ${f}`).join('\n')}

## Страницы

- [Главная: примеры работ, что входит, отзывы, вопросы](${site.url}/)
- [Заказ выпуска трека: форма, цена 1690 ₽, что входит, отзывы](${site.url}/order/)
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

${list(order.faq)}

## ${aiFaq.title}

${list(aiFaq.items)}
`;

export const GET = () => new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
