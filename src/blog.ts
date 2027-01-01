// Blog posts live in src/content/blog/*.md. Optional `calc: yandex|vk|zvuk|spotify` puts the royalty calculator where the post has <div class="calc-slot"></div>. Frontmatter: title (≤60), description (120–160), h1, lead, date, updated, tag, covers (3 works), optional emoji (one name from public/emoji: shown alone in the middle of the post card instead of the covers)
// `coverAlt` says the article has its own picture, public/blog-covers/<slug>.webp (1600×900) with -md (800), -sm (480) and .jpg (1200×630, link previews):
// it is the card's cover and the first picture of the article; the text is its alt. Without it the card shows the emoji.
// Optional `tool: isrc|cover|snippet|release|beat` puts a free tool (src/components/tools) in the same slot
// Optional `art:` lists drawn pictures (src/components/deep/Art.astro); each goes to the next <div class="art-slot"></div> with its caption `text`
import type { ToolKey } from './tools';
import type { ArtName } from './deep';
type Front = { title: string; description: string; h1: string; lead: string; date: string; updated: string; tag: string; covers: string[]; emoji?: string; coverAlt?: string; faq?: { q: string; a: string }[]; featured?: boolean; calc?: 'yandex' | 'vk' | 'zvuk' | 'spotify'; tool?: ToolKey; art?: { name: ArtName; alt: string; text: string; cover?: string; logo?: string }[] };
const files = import.meta.glob<{ frontmatter: Front; Content: any; rawContent: () => string; getHeadings: () => { depth: number; slug: string; text: string }[] }>('./content/blog/*.md', { eager: true });
export const posts = Object.entries(files)
  .map(([p, m]) => {
    const words = m.rawContent().replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    const toc = m.getHeadings().filter((h) => h.depth === 2).map((h) => ({ id: h.slug, text: h.text }));
    if (m.frontmatter.faq?.length) toc.push({ id: 'faq', text: 'Частые вопросы' });
    // works shown inside the article (their 1200px versions go to the image sitemap)
    const images = [...new Set([...m.rawContent().matchAll(/\/works\/([\w-]+?)-md\.webp/g)].map((x) => x[1]))];
    const slug = p.split('/').pop()!.replace(/\.md$/, ''), pic = `/blog-covers/${slug}`;
    const cover = m.frontmatter.coverAlt ? { src: `${pic}.webp`, md: `${pic}-md.webp`, sm: `${pic}-sm.webp`, og: `${pic}.jpg`, alt: m.frontmatter.coverAlt } : undefined;
    return { slug, cover, ...m.frontmatter, Content: m.Content, toc, images, minutes: Math.max(3, Math.round(words / 180)) };
  })
  .sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
export type Post = (typeof posts)[number];
export { blogPage } from './site';
export const blogUpdated = () => posts.reduce((m, p) => (p.updated > m ? p.updated : m), '0');
export const ruDate = (d: string) => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
