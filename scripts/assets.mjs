// Generates favicon, apple-touch-icon, logo.png and og.png into public/.
import sharp from 'sharp';
import fs from 'node:fs';
const paths = `<path d="M284.44,0h168.98c6.19,0,11.25,5.06,11.25,11.25v715.37c0,6.19-5.06,11.25-11.25,11.25h-168.98c-6.19,0-11.25-5.06-11.25-11.25V11.25c0-6.19,5.06-11.25,11.25-11.25h0Z"/><path d="M47.85,168.54l119.22-119.76c4.36-4.39,11.52-4.4,15.91-.04l182.65,181.82v270.18L47.89,184.45c-4.39-4.36-4.4-11.52-.04-15.91h0Z"/><path d="M47.85,569.33l119.22,119.76c4.36,4.38,11.52,4.4,15.91.04l182.65-181.82V237.13L47.89,553.42c-4.39,4.36-4.4,11.52-.04,15.91h0Z"/><path d="M0,453.43v-168.98c0-6.19,5.06-11.25,11.25-11.25h354.38v191.48H11.25c-6.19,0-11.25-5.06-11.25-11.25h0Z"/>`;
const mark = (x, y, h, fill = '#fff') => { const s = h / 737.87; return `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}">${paths}</g>`; };
const icon = (size, r) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a0710"/><stop offset="1" stop-color="#050303"/></linearGradient></defs><rect width="512" height="512" rx="${r}" fill="url(#g)"/>${mark(256 - 464.67 * (300 / 737.87) / 2, 106, 300)}</svg>`;
fs.writeFileSync('public/favicon.svg', icon(512, 112));
await sharp(Buffer.from(icon(180, 0))).png().toFile('public/apple-touch-icon.png');
await sharp(Buffer.from(icon(512, 112))).png().toFile('public/logo.png');
await sharp(Buffer.from(icon(32, 7))).resize(32, 32).png().toFile('public/favicon-32.png');
// favicon.ico: single 32px PNG inside an ICO container
const png = fs.readFileSync('public/favicon-32.png');
const head = Buffer.alloc(22); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
head.writeUInt8(32, 6); head.writeUInt8(32, 7); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
fs.writeFileSync('public/favicon.ico', Buffer.concat([head, png])); fs.unlinkSync('public/favicon-32.png');

// OG 1200x630: aurora-like gradient, brand, headline, a row of portfolio avatars in circles
const works = ['euro-trails', 'glistio', 'polo-gifts', 'chat-fobii', 'murrley'];
const circles = await Promise.all(works.map(async (w) => {
  const mask = Buffer.from('<svg width="176" height="176"><circle cx="88" cy="88" r="88"/></svg>');
  return sharp(`public/works/${w}.webp`).resize(176, 176).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}));
const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs>
<radialGradient id="a" cx=".15" cy="1.1" r="1"><stop offset="0" stop-color="#9b1530"/><stop offset=".55" stop-color="#3a0812"/><stop offset="1" stop-color="#050303"/></radialGradient>
<radialGradient id="b" cx=".95" cy="1.2" r=".8"><stop offset="0" stop-color="#5a0b18" stop-opacity=".9"/><stop offset="1" stop-color="#050303" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="630" fill="url(#a)"/><rect width="1200" height="630" fill="url(#b)"/>
${mark(72, 64, 52)}<text x="112" y="104" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="700" fill="#fff">tgdizy</text>
<text x="72" y="214" font-family="Segoe UI, Arial, sans-serif" font-size="68" font-weight="600" fill="#fff" letter-spacing="-1.5">Дизайн аватарки</text>
<text x="72" y="294" font-family="Segoe UI, Arial, sans-serif" font-size="68" font-weight="600" fill="#fff" letter-spacing="-1.5">для Telegram-канала</text>
<text x="72" y="350" font-family="Consolas, monospace" font-size="22" fill="#ffffff" fill-opacity=".7">каналы · чаты · боты — заказ в Telegram</text>
</svg>`;
await sharp(Buffer.from(bg)).composite(circles.map((c, i) => ({ input: c, left: 72 + i * 200, top: 400 }))).png({ compressionLevel: 9 }).toFile('public/og.png');
console.log('assets ok');
