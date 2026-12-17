import { defineConfig } from 'astro/config';
export default defineConfig({
  site: process.env.SITE_URL || 'https://relyzgo.ru',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'always' },
  compressHTML: true,
  // CSS targets: keeps -webkit-backdrop-filter for iPhones before iOS 18 next to the standard property
  vite: { build: { cssTarget: ['chrome100', 'safari15', 'firefox100', 'edge100'] } },
});
