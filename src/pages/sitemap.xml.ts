import { site, works, order } from '../site';
import { posts, blogUpdated } from '../blog';
import { landings, worksOf } from '../landings';
import { promos, promoPath, promoOrder } from '../promo';
import { calcPage } from '../royalty';
import { legalPages } from '../legal';
// lastmod: home from site.updated, blog from the newest post, each post from its own `updated`.
// Each page also lists its avatar images (1200px versions) so Google can index them for image results.
const lg = (f: string) => `${site.url}/works/${f}-lg.webp`;
const urls: [string, string, string[]][] = [
  ['/', site.updated, works.items.map((w) => lg(w.file))],
  ['/order/', order.updated, []],
  [calcPage.path, calcPage.updated, []],
  ...landings.map((l) => [`/${l.slug}/`, l.updated, worksOf(l, works.items).map((w) => lg(w.file))] as [string, string, string[]]),
  [promoOrder.path, promoOrder.updated, []],
  ...promos.map((p) => [promoPath(p), p.updated, []] as [string, string, string[]]),
  ...Object.values(legalPages).map((p) => [p.path, p.updated, []] as [string, string, string[]]),
  // an empty blog is thin content: it joins the sitemap with the first article
  ...(posts.length ? [['/blog/', blogUpdated(), [...new Set(posts.flatMap((p) => p.covers))].map(lg)] as [string, string, string[]]] : []),
  // an article's own picture first: it is the one to find in image search
  ...posts.map((p) => [`/blog/${p.slug}/`, p.updated, [...(p.cover ? [`${site.url}${p.cover.src}`] : []), ...[...new Set([...p.covers, ...p.images])].map(lg)]] as [string, string, string[]]),
];
export const GET = () => new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(([u, d, imgs]) => `  <url><loc>${site.url}${u}</loc><lastmod>${d}</lastmod>${imgs.map((i) => `<image:image><image:loc>${i}</image:loc></image:image>`).join('')}</url>`).join('\n')}
</urlset>
`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
