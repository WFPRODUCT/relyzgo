// The mini app's home screen (/app/): the promo code block asks the payment function what to show for this person
// (?r=app: the code, the way to the channel, or «used»), and «Задать вопрос» sends the person back to the chat.
// In an ordinary browser the block leads to the bot. In local development ?demo=code|join|used|error shows each state.
import { initData, webApp } from './tg';

const box = document.querySelector<HTMLElement>('[data-app-promo]');
if (box) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const demo = import.meta.env.DEV ? new URLSearchParams(location.search).get('demo') : null;
  const data = initData() || (demo ? 'demo' : '');
  const states = box.querySelector<HTMLElement>('[data-app-states]')!;
  const $ = <T extends HTMLElement>(sel: string) => [...box.querySelectorAll<T>(sel)];
  type Answer = { ok?: boolean; promo?: string; code?: string; now?: string; was?: string; channel?: string; error?: string };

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

  const ask = async (body: object): Promise<Answer> => {
    if (demo) {
      await new Promise((r) => setTimeout(r, 700));
      if (demo === 'error') throw new Error('demo');
      return { ok: true, promo: demo, code: 'DEMO-CODE-0000', now: '1352 ₽', was: '1690 ₽' };
    }
    // text/plain, as the order forms send: no extra request before the real one
    const res = await fetch(box.dataset.api!, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ initData: data, ...body }), signal: AbortSignal.timeout(15000) });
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
