// Builds WebP versions of all portfolio images. Originals stay untouched.
// Works shown inside a presentation frame ("ДИЗАЙН • АВАТАРКА") are cropped to the inner avatar.
// Usage: node scripts/works.mjs "<folder with originals>"
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
const src = process.argv[2];
// [slug, original file, framed?] — slugs must match works.items in src/site.ts
const list = [
  ['euro-trails', '018ba7b137b6711a04382cd15bd6be8f.jpg'],
  ['phantom-private', '6579d47e1d896570261e9e3d32440579.jpg', 1],
  ['glistio', '344e46d719fc00caf81123047232964e.jpg'],
  ['gift-boom', '6a259bfac78b082ab18765a4310c5750.jpg', 1],
  ['polo-gifts', '3e47caabf114d570f19650f53261b023.jpg'],
  ['chat-fobii', '93b91adc5cf695200119ecd43e7c02f0.jpg'],
  ['boost-gram', '205606608e1601d27ba3c1d8265faad9.jpg', 1],
  ['murrley', '9e0761ed4e39e6e53e03b4c437185d66.jpg'],
  ['dreamsy', '4b826930929b961e88866a5fa59171aa.jpg', 1],
  ['skvidy', '7ccde16506d87df650ca4a5e80b4763b.jpg'],
  ['vezu-kitay', '26392002e9b08d3faf35d1384de50c04 (1).jpg', 1],
  ['illyajips', '61797bd962900401464c363430c670ff.jpg'],
  ['bart', 'bb0fa383556614a89b3100305533f3fe.jpg'],
  ['anonimka', '72090a4b94c9e1806e90296f510813ba.jpg', 1],
  ['villain', '9bffcd19f2bc4935ffc2ca3e55005835.jpg'],
  ['kidy', '09b53e2d713fbc93dcf794dd3235cf01.jpg'],
  ['signal', 'ab00219a79d2d9d8efa3c352462bcfba.jpg', 1],
  ['accounts', 'bf5569da8381ecad86fcfd5e8d3c0d01.jpg'],
  ['drive-private', '96632b3445a4cc885c8dd55af59c5cdf.jpg'],
  ['dyadka', 'b57fad3dd8c40b2e9c4ed5c1bcf68ab1.jpg', 1],
  ['uchim-torgovat', 'c6727d7dbb9372883fe0e3457eda068b.jpg'],
  ['udalenka', '28112411e9b061189573573145e505aa.jpg', 1],
  ['misha5', '58b640630512803c4a425676c36c3866.jpg'],
  ['perfecer', 'e4d6aefa2e05e6ccd52e53eef802d8ab.jpg'],
  ['viphoon', '4acaf7428ad5d750c14d08eb9abc6e74.jpg', 1],
  ['bolshoy-trading', '47e3ab384757e8300cc0268c932d1408.jpg'],
  ['ibbzzz', '864f22bd0c128a9895ffba30bac6aaaa.jpg'],
  ['phantom-nav', 'bececa9d32bf877a2eea33e82716511c.jpg', 1],
  ['rune', '8eab5aa9ef8bc4956fafad9dbc9a4dea.jpg'],
  ['prognozir', '0bd4afdc4644bf427287e9ec4d05b865.jpg'],
  ['rabbit', '4ce3998bf10e005d25a16eeb4a20a27a.jpg', 1],
  ['leonepo', 'c3bf911ea1c9098cc07cf0cdd5697b80.jpg'],
  ['vakansii', 'e7d6e454b40d802483b4bdec6f0190fd.jpg', 1],
  ['ssratte', 'd4c17532e4dec204ced94dbaddf7e8c8.jpg'],
  ['rampage', 'fe57aa74bde49274548b5a9fc0ec11cd.jpg', 1],
];
for (const [name, file, framed] of list) {
  const input = path.join(src, file);
  if (!fs.existsSync(input)) { console.log('missing', file); continue; }
  const meta = await sharp(input).metadata();
  const base = () => {
    const s = sharp(input);
    if (!framed) return s;
    const c = Math.round(meta.width * 0.18), w = meta.width - 2 * c;
    return s.extract({ left: c, top: c, width: w, height: w });
  };
  for (const [suffix, size, q] of [['', 400, 80], ['-sm', 96, 80], ['-lg', 1200, 82]]) {
    await base().resize(size, size, { fit: 'cover' }).webp({ quality: q }).toFile(`public/works/${name}${suffix}.webp`);
  }
}
console.log('done', list.length);
