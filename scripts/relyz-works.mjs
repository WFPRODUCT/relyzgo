// Builds WebP sizes of the real release covers for the portfolio (square tiles).
// Usage: node scripts/relyz-works.mjs "<folder with covers>"
// The order below is the order on the site; file N becomes release-NN. Titles and artists live in site.ts (works.items).
// Sizes: tile 400, -md 240, -sm 96, -lg 1200 (never upscaled past the original).
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
const src = process.argv[2];
const order = ['1.jpg', 'g53y.jpg', '345.jpg', 'ELYR.jpg', '546p.jpg', '56789.jpg', 'SVETLANA-GONCHAROVA.jpg', 'CAMARO.jpg',
  '6547.jpg', '435.jpg', 'k8.jpg', 'Dzhisayv_-_Revnovala_Oblozhka_bez_ploschadok.jpg', 'P7uIMl49', 'ek.jpg', 'IL_39_GIZ_-EMILUNA.jpg', 'p56g.jpg',
  '679.jpg', '9W7BGNhb', 'Uragan.png', 'RhQt4okq', 'Homecoming.jpg', 'khochu.jpg', '45.jpg'];
const files = fs.readdirSync(src);
for (const p of fs.readdirSync('public/works')) if (/^release-\d+/.test(p)) fs.unlinkSync(path.join('public/works', p));
let n = 0;
for (const name of order) {
  const f = files.find((x) => x === name || x.startsWith(name));
  if (!f) throw new Error(`missing ${name}`);
  const slug = `release-${String(++n).padStart(2, '0')}`;
  const input = path.join(src, f);
  for (const [suffix, size, q] of [['', 400, 80], ['-md', 240, 80], ['-sm', 96, 80], ['-lg', 1200, 82]]) {
    await sharp(input).resize(size, size, { fit: 'cover', withoutEnlargement: suffix === '-lg' }).webp({ quality: q }).toFile(`public/works/${slug}${suffix}.webp`);
  }
}
console.log('done', n);
