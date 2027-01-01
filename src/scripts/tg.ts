// The site inside Telegram: the bot's mini app opens /app/ in Telegram's own window, and the person may walk on from there
// to any page. This module knows whether the page is in that window and makes it behave like a part of Telegram.

const KEY = 'relyzgo-tg';

/** Telegram's signed words about who opened the window, or '' in an ordinary browser. They come in the address of the
 *  first page; the next pages of the same window take them from the session. */
export function initData(): string {
  let data = '';
  try { data = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData') || ''; } catch { /* not Telegram's hash */ }
  try { if (data) sessionStorage.setItem(KEY, data); else data = sessionStorage.getItem(KEY) || ''; } catch { /* private mode */ }
  return data;
}

type WebApp = Record<string, any>;
let loading: Promise<WebApp | null> | null = null;
/** Telegram's script, loaded beside the page: the page works while it loads and if it never comes. */
export function webApp(): Promise<WebApp | null> {
  loading ??= new Promise((done) => {
    const ready = () => done((window as any).Telegram?.WebApp ?? null);
    if ((window as any).Telegram?.WebApp) return ready();
    const s = document.createElement('script');
    s.src = 'https://telegram.org/js/telegram-web-app.js?59';
    s.async = true;
    s.onload = ready;
    s.onerror = () => done(null);
    setTimeout(() => done(null), 6000);
    document.head.append(s);
  });
  return loading;
}

/** Every page in Telegram's window: the site's colours around it, the «back» arrow in Telegram's bar, and links that leave
 *  the window the right way. Orders open in the phone's browser: bank apps for СБП open from there, not from Telegram. */
export async function shell() {
  document.documentElement.classList.add('in-tg');
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
    const app = (window as any).Telegram?.WebApp as WebApp | undefined;
    if (!a || !app || e.defaultPrevented) return;
    const u = new URL(a.href, location.href);
    if (!/^https?:$/.test(u.protocol)) return;
    if (u.hostname === 't.me') { e.preventDefault(); app.openTelegramLink(u.href); }
    else if (u.origin !== location.origin || u.pathname.startsWith('/order/')) { e.preventDefault(); app.openLink(u.href); }
  });
  const app = await webApp();
  if (!app) return;
  try {
    app.ready();
    app.expand();
    app.setHeaderColor?.('#050303');
    app.setBackgroundColor?.('#050303');
    app.setBottomBarColor?.('#050303');
    // the pages scroll: a swipe down must scroll them, not close the window
    app.disableVerticalSwipes?.();
    if (document.querySelector('[data-app]')) app.BackButton?.hide();
    else {
      app.BackButton?.onClick(() => (history.length > 1 ? history.back() : location.assign('/app/')));
      app.BackButton?.show();
    }
  } catch { /* an old Telegram without one of these: the page works as it is */ }
}
