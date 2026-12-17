// Creates a new service site from this one: same design, effects and code, new domain and name.
// Usage: node scripts/new-site.mjs <target folder> <domain> <brand name>
//   e.g. node scripts/new-site.mjs ../vkdizy vkdizy.ru vkdizy
// Then follow TEMPLATE.md: texts in src/site.ts, pictures in public/, articles in src/content/blog.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [target, domain, name] = process.argv.slice(2);
if (!target || !domain || !name) { console.error('Usage: node scripts/new-site.mjs <target folder> <domain> <brand name>'); process.exit(1); }
const root = path.resolve(import.meta.dirname, '..');
const dest = path.resolve(target);
if (fs.existsSync(dest) && fs.readdirSync(dest).length) { console.error(`Folder is not empty: ${dest}`); process.exit(1); }

// everything except build output, dependencies, git history and local-only folders
const skip = new Set(['.git', 'node_modules', 'dist', '.astro', 'promo', '.claude', 'sites']);
fs.mkdirSync(dest, { recursive: true });
for (const f of fs.readdirSync(root)) if (!skip.has(f) && path.join(root, f) !== dest) fs.cpSync(path.join(root, f), path.join(dest, f), { recursive: true });

const oldDomain = 'tgdizy.ru', oldName = 'tgdizy';
const swap = (file, pairs) => {
  const f = path.join(dest, file); let s = fs.readFileSync(f, 'utf8');
  for (const [a, b] of pairs) s = s.split(a).join(b);
  fs.writeFileSync(f, s);
};
swap('src/site.ts', [[oldDomain, domain], [`'${oldName}'`, `'${name}'`], [`— ${oldName}`, `— ${name}`], ['TGDIZY10', `${name.toUpperCase()}10`]]);
swap('astro.config.mjs', [[oldDomain, domain]]);
swap('package.json', [[`"${oldName}"`, `"${name}"`]]);
swap('public/site.webmanifest', [[`"${oldName}"`, `"${name}"`]]);
swap('src/scripts/main.ts', [[`'${oldName}-gift'`, `'${name}-gift'`]]);
fs.writeFileSync(path.join(dest, 'public/CNAME'), domain + '\n');

// per-site files: Yandex verification is tied to the old host, the IndexNow key gets a fresh one.
// Google (google*.html) and Bing (BingSiteAuth.xml) files belong to the account and stay.
const pub = path.join(dest, 'public');
for (const f of fs.readdirSync(pub)) if (/^yandex_.*\.html$/.test(f) || /^[0-9a-f]{32}\.txt$/.test(f)) fs.rmSync(path.join(pub, f));
const key = crypto.randomBytes(16).toString('hex');
fs.writeFileSync(path.join(pub, `${key}.txt`), key);

console.log(`Created ${dest}
  domain ${domain}, brand ${name}, IndexNow key ${key}
Next: npm install, then replace content as listed in TEMPLATE.md.`);
