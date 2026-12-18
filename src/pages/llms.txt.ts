// llms.txt: a short plain-text summary of the site for AI assistants and AI search
// (format from llmstxt.org). Built from the same data as the pages, so new articles appear here automatically.
import { site, brand, faq, copy, blogPage } from '../site';
import { posts } from '../blog';

const body = `# ${brand.name}

> ${copy.llms}

- Заказ: форма на сайте ${site.url}/order/
- Вопросы: Telegram ${brand.telegramHandle} (${brand.telegram})${brand.email ? `, почта ${brand.email}` : ''}
${copy.llmsFacts.map((f) => `- ${f}`).join('\n')}

## Страницы

- [Главная: примеры работ, что входит, отзывы, вопросы](${site.url}/)
- [Заказ выпуска трека: форма, цена 1690 ₽, что входит, отзывы](${site.url}/order/)
- [Калькулятор роялти: доход с прослушиваний в Яндекс Музыке, VK Музыке, Звуке и Spotify](${site.url}/kalkulyator-royalti/)
- [${blogPage.h1}](${site.url}/blog/)

## Статьи

${posts.map((p) => `- [${p.title}](${site.url}/blog/${p.slug}/): ${p.description}`).join('\n')}

## Частые вопросы

${faq.items.map((f) => `### ${f.q}\n${f.a}`).join('\n\n')}
`;

export const GET = () => new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
