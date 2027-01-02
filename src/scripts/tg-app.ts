// The mini app's home screen (/app/): the promo code block asks the payment function what to show for this person
// (?r=app: the code, the way to the channel, or «used»), and «Задать вопрос» sends the person back to the chat.
// In an ordinary browser the block leads to the bot. In local development ?demo=code|join|used|error shows each state, &owner adds «Админка».
import { initData, webApp } from './tg';

// The two tabs of «Услуги»: «Дистрибуция» and «Продвижение». The chosen one is kept for the visit, so the way back from a page
// of the site returns to the same tab; /app/?tab=promo opens promotion at once.
const tabs = document.querySelector<HTMLElement>('[data-app-tabs]');
if (tabs) {
  const KEY = 'relyzgo-app-tab';
  const buttons = [...tabs.querySelectorAll<HTMLButtonElement>('[data-app-tab]')];
  const panels = [...document.querySelectorAll<HTMLElement>('[data-app-panel]')];
  const names = buttons.map((b) => b.dataset.appTab!);
  const wrap = document.querySelector<HTMLElement>('[data-app-panels]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const open = (name: string, by?: 'tap' | 'key') => {
    if (!names.includes(name)) return;
    const from = wrap?.offsetHeight || 0;
    tabs.dataset.tab = name;
    buttons.forEach((b) => { const on = b.dataset.appTab === name; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && by === 'key') b.focus(); });
    panels.forEach((p) => { const on = p.dataset.appPanel === name; p.classList.toggle('is-in', on && !!by); p.hidden = !on; });
    try { sessionStorage.setItem(KEY, name); } catch { /* private mode: the tab is simply not remembered */ }
    if (!by) return;
    (window as any).Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
    // the block below moves smoothly to its new place
    const to = wrap?.offsetHeight || 0;
    if (!wrap || calm || !from || from === to) return;
    wrap.style.height = `${from}px`; wrap.style.overflow = 'hidden';
    void wrap.offsetHeight;
    wrap.style.transition = 'height .35s cubic-bezier(.215, .61, .355, 1)';
    wrap.style.height = `${to}px`;
    const done = () => { wrap.style.height = wrap.style.overflow = wrap.style.transition = ''; wrap.removeEventListener('transitionend', done); };
    wrap.addEventListener('transitionend', done);
    setTimeout(done, 500);
  };
  buttons.forEach((b, i) => {
    b.addEventListener('click', () => open(b.dataset.appTab!, 'tap'));
    b.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step) { e.preventDefault(); open(names[(i + step + names.length) % names.length], 'key'); }
    });
  });
  let kept = '';
  try { kept = sessionStorage.getItem(KEY) || ''; } catch { /* no storage */ }
  const asked = new URLSearchParams(location.search).get('tab') || '';
  open(asked || kept || names[0]);
  // a link that names the tab brings the block into view
  if (names.includes(asked) && !kept) requestAnimationFrame(() => tabs.closest('section')?.scrollIntoView({ block: 'start' }));
  // the pictures of the hidden tab come ahead of the tap, so the cards do not open empty
  const warm = () => panels.forEach((p) => p.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => (img.loading = 'eager')));
  if (document.readyState === 'complete') setTimeout(warm, 600); else addEventListener('load', () => setTimeout(warm, 600), { once: true });
}

const box = document.querySelector<HTMLElement>('[data-app-promo]');
if (box) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const demo = import.meta.env.DEV ? new URLSearchParams(location.search).get('demo') : null;
  const data = initData() || (demo ? 'demo' : '');
  const states = box.querySelector<HTMLElement>('[data-app-states]')!;
  const $ = <T extends HTMLElement>(sel: string) => [...box.querySelectorAll<T>(sel)];
  type Answer = { ok?: boolean; promo?: string; code?: string; now?: string; was?: string; channel?: string; error?: string; owner?: boolean };

  /** One state at a time; the block changes its height smoothly, the new lines fade in. */
  const show = (name: string) => {
    const from = states.offsetHeight;
    box.dataset.state = name;
    states.querySelectorAll<HTMLElement>('[data-s]').forEach((el) => {
      el.hidden = el.dataset.s !== name;
      el.classList.toggle('is-in', !el.hidden && name !== 'loading');
    });
    const to = states.offsetHeight;
    if (reduce || !from || from === to) return;
    states.style.height = `${from}px`;
    states.style.overflow = 'hidden';
    void states.offsetHeight;
    states.style.transition = 'height .35s cubic-bezier(.215, .61, .355, 1)';
    states.style.height = `${to}px`;
    const done = () => { states.style.height = states.style.overflow = states.style.transition = ''; states.removeEventListener('transitionend', done); };
    states.addEventListener('transitionend', done);
    setTimeout(done, 500);
  };

  /** Stops a request that hangs. Older phones have no AbortSignal.timeout: there the same is done by hand. */
  const limit = (ms: number) => {
    if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
  };
  const ask = async (body: object): Promise<Answer> => {
    if (demo) {
      await new Promise((r) => setTimeout(r, 700));
      if (demo === 'error') throw new Error('demo');
      return { ok: true, promo: demo, code: 'DEMO-CODE-0000', now: '1352 ₽', was: '1690 ₽', owner: new URLSearchParams(location.search).has('owner') };
    }
    // text/plain, as the order forms send: no extra request before the real one
    const res = await fetch(box.dataset.api!, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ initData: data, ...body }), signal: limit(15000) });
    const answer = (await res.json().catch(() => null)) as Answer | null;
    if (!res.ok) throw new Error(answer?.error || '');
    return answer || {};
  };

  const load = async (pressed = false) => {
    if (!data) return show('browser');
    $('[data-app-check]').forEach((b) => b.classList.add('is-busy'));
    if (!pressed) show('loading');
    try {
      const a = await ask({});
      if (a.owner) { document.querySelector<HTMLElement>('[data-app-chan]')!.hidden = true; document.querySelector<HTMLElement>('[data-app-owner]')!.hidden = false; }
      if (a.now) $('[data-app-now]').forEach((el) => (el.textContent = a.now!));
      if (a.was) $('[data-app-was]').forEach((el) => (el.textContent = a.was!));
      if (a.promo === 'code' && a.code) {
        $('[data-app-code]').forEach((el) => (el.textContent = a.code!));
        $<HTMLAnchorElement>('[data-app-go]').forEach((el) => (el.href = `/order/#promo=${a.code!.replace(/-/g, '')}`));
        show('code');
      } else if (a.promo === 'join') {
        if (a.channel) $<HTMLAnchorElement>('[data-app-channel]').forEach((el) => (el.href = a.channel!));
        $('[data-app-miss]').forEach((el) => (el.hidden = !pressed));
        show('join');
      } else if (a.promo === 'used') show('used');
      else box.hidden = true; // the discount is off: the block is not shown at all
    } catch (e) {
      const said = (e as Error).message;
      $('[data-app-error]').forEach((el) => (el.textContent = said && said !== 'demo' && !/fetch|abort|timeout|network/i.test(said) ? said : 'Нет связи. Проверьте интернет и попробуйте ещё раз.'));
      show('error');
    }
    $('[data-app-check]').forEach((b) => b.classList.remove('is-busy'));
  };
  $('[data-app-check]').forEach((b) => b.addEventListener('click', () => load(true)));
  // back from the channel: look again without a press
  document.addEventListener('visibilitychange', () => { if (!document.hidden && box.dataset.state === 'join') load(true); });

  // the code: a tap copies it
  $('[data-app-copy]').forEach((btn) => btn.addEventListener('click', async () => {
    const code = btn.querySelector('[data-app-code]')?.textContent || '', hint = btn.querySelector<HTMLElement>('[data-app-copied] i');
    let copied = false;
    try { await navigator.clipboard.writeText(code); copied = true; } catch {
      const r = document.createRange(); r.selectNodeContents(btn.querySelector('[data-app-code]')!);
      const sel = getSelection(); sel?.removeAllRanges(); sel?.addRange(r);
      try { copied = document.execCommand('copy'); } catch { /* stays selected: the person copies it by hand */ }
      if (copied) sel?.removeAllRanges();
    }
    if (!hint) return;
    hint.textContent = copied ? 'Скопировано' : 'Выделено';
    (window as any).Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('success');
    setTimeout(() => (hint.textContent = 'Скопировать'), 1800);
  }));

  // a question: the bot writes in the chat that it waits for it, and the window closes over that chat
  document.querySelectorAll<HTMLAnchorElement>('[data-app-ask]').forEach((a) => a.addEventListener('click', async (e) => {
    if (!data) return; // an ordinary browser: the link opens the bot
    e.preventDefault();
    a.classList.add('is-busy');
    await ask({ action: 'ask' }).catch(() => null);
    a.classList.remove('is-busy');
    const app = await webApp();
    if (app?.close && !demo) app.close();
    else document.querySelectorAll<HTMLElement>('[data-app-ask-note]').forEach((n) => (n.hidden = false));
  }));

  load();
}
