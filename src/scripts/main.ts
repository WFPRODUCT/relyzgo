import { aurora } from './aurora';
import { initData, shell } from './tg';

// Opened from the bot's mini app: the page lives in Telegram's window (src/scripts/tg.ts)
const inTelegram = !!initData();
if (inTelegram) shell();

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Each aurora is a WebGL context with its own shader: building all five at once blocked phones for ~1.5 s.
// The ones on (or near) the first screen start at once, as before; the rest only when their block comes near.
const auroraIo = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  auroraIo.unobserve(e.target);
  aurora(e.target as HTMLCanvasElement);
}), { rootMargin: '400px 0px' });
document.querySelectorAll<HTMLCanvasElement>('[data-aurora]').forEach((c) => (c.getBoundingClientRect().top < innerHeight + 400 ? aurora(c) : auroraIo.observe(c)));

// Pointer-follow highlight (nav panel, buttons, big footer link)
// Order buttons inside articles (.post-cta in markdown) get the same glow hover as every other button
document.querySelectorAll<HTMLAnchorElement>('.prose .post-cta a').forEach((a) => {
  a.classList.add('btn', 'btn-light');
  a.dataset.glow = '';
  a.append(Object.assign(document.createElement('i'), { className: 'glow' }));
});

document.querySelectorAll<HTMLElement>('[data-glow], [data-spot]').forEach((el) => {
  const target = el.matches('[data-spot]') ? el.querySelector<HTMLElement>('.big-text')! : el;
  el.addEventListener('pointermove', (e) => {
    const r = target.getBoundingClientRect();
    target.style.setProperty('--x', `${e.clientX - r.left}px`);
    target.style.setProperty('--y', `${e.clientY - r.top}px`);
  });
});

// Skeletons: until an avatar has loaded, its circle shimmers; the picture then fades in
const skeleton = (img: HTMLImageElement) => {
  const host = img.closest('.ava') ?? img;
  const done = () => { img.classList.remove('is-loading'); host.classList.add('is-ready'); };
  host.classList.remove('is-ready');
  if (img.complete && img.naturalWidth) return done();
  img.classList.add('is-loading');
  img.addEventListener('load', done, { once: true });
  img.addEventListener('error', done, { once: true });
};
document.querySelectorAll<HTMLImageElement>('.ava img, .chat img').forEach(skeleton);

// Hero counters count up once after the first screen settles
if (!reduce) document.querySelectorAll<HTMLElement>('[data-count]').forEach((counter) => {
  const target = +counter.dataset.count!, dec = (counter.dataset.count!.split('.')[1] || '').length;
  counter.textContent = '0';
  setTimeout(() => {
    const t0 = performance.now(), dur = 1400;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / dur); counter.textContent = (target * (1 - Math.pow(1 - k, 3))).toFixed(dec).replace('.', ',').replace(/\B(?=(\d{3})+$)/g, '\u00a0'); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, 900);
});

// Big decorative "?" in FAQ: the light follows the cursor anywhere over the section
const faqSec = document.getElementById('faq');
const faqMark = faqSec?.querySelector<HTMLElement>('.faq-mark span');
if (faqSec && faqMark) faqSec.addEventListener('pointermove', (e) => {
  const r = faqMark.getBoundingClientRect();
  faqMark.style.setProperty('--x', `${e.clientX - r.left}px`);
  faqMark.style.setProperty('--y', `${e.clientY - r.top}px`);
});

// 404: show the address the visitor tried, like a search query
const errPath = document.querySelector<HTMLElement>('[data-err-path]');
if (errPath) { let p = location.pathname; try { p = decodeURI(p); } catch {} errPath.textContent = location.host + p; }

// 404: the faint code lights up around the cursor/finger
const errCode = document.querySelector<HTMLElement>('[data-err-code] span');
if (errCode) addEventListener('pointermove', (e) => {
  const r = errCode.getBoundingClientRect();
  errCode.style.setProperty('--x', `${e.clientX - r.left}px`);
  errCode.style.setProperty('--y', `${e.clientY - r.top}px`);
});

// Top bar pins to the top once the hero's own bar has scrolled away; the current section is highlighted
const topbar = document.querySelector<HTMLElement>('[data-topbar]');
if (topbar) {
  const space = document.querySelector<HTMLElement>('.nav-space')!;
  // no work on every scroll event: an observer tells when the hero's bar space has left the screen
  new IntersectionObserver(([e]) => topbar.classList.toggle('is-fixed', !e.isIntersecting && e.boundingClientRect.bottom < 0)).observe(space);
  const links = [...topbar.querySelectorAll<HTMLAnchorElement>('.menu a')];
  const spy = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    links.forEach((l) => l.classList.toggle('active', l.pathname === location.pathname && l.hash === `#${e.target.id}`));
  }), { rootMargin: '-45% 0px -50% 0px' });
  links.forEach((l) => { const t = l.hash && l.pathname === location.pathname ? document.querySelector(l.hash) : null; if (t) spy.observe(t); });
}

// Desktop submenus: open on hover (mouse), click or Enter; close on leaving, Escape, a click outside or when the focus moves on
const subs = [...document.querySelectorAll<HTMLElement>('[data-sub]')];
if (subs.length) {
  let timer = 0;
  const set = (item: HTMLElement | null) => {
    clearTimeout(timer);
    subs.forEach((s) => { s.classList.toggle('is-open', s === item); s.querySelector('button')!.setAttribute('aria-expanded', String(s === item)); });
  };
  subs.forEach((s) => {
    const btn = s.querySelector('button')!;
    // a click right after the hover has opened the list must not close it
    let hovered = false;
    s.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; hovered = !s.classList.contains('is-open'); set(s); });
    s.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(timer); timer = window.setTimeout(() => set(null), 180); });
    btn.addEventListener('click', () => { if (hovered) { hovered = false; return; } set(s.classList.contains('is-open') ? null : s); });
    s.addEventListener('focusout', (e) => { if (e.relatedTarget && !s.contains(e.relatedTarget as Node)) set(null); });
    s.addEventListener('keydown', (e) => { if (e.key === 'Escape' && s.classList.contains('is-open')) { set(null); btn.focus(); } });
    s.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => set(null)));
  });
  document.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('[data-sub]')) set(null); });
}

// Groups of the mobile menu: one is open at a time
const groups = [...document.querySelectorAll<HTMLButtonElement>('[data-sheet-group]')];
groups.forEach((b) => b.addEventListener('click', () => {
  const open = b.getAttribute('aria-expanded') !== 'true';
  groups.forEach((g) => g.setAttribute('aria-expanded', String(open && g === b)));
}));

// Hero brand shape drifts a little after the cursor
const heroMark = document.querySelector<HTMLElement>('[data-hero-mark]');
const heroBox = document.querySelector<HTMLElement>('.hero');
if (heroMark && heroBox && !reduce) {
  heroBox.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = heroBox.getBoundingClientRect();
    heroMark.style.setProperty('--mx', `${((e.clientX - r.left) / r.width - .5) * -28}px`);
    heroMark.style.setProperty('--my', `${((e.clientY - r.top) / r.height - .5) * -20}px`);
  });
}

// Numbers on the home page roll like a mechanical counter when their row appears. The HTML always holds the final text;
// it is swapped for digit strips only while they run, then put back
function roll(el: HTMLElement, tile: number) {
  const text = el.textContent ?? '';
  const runs: Animation[] = [];
  let k = 0;
  el.replaceChildren(...[...text].map((ch) => {
    if (!/\d/.test(ch)) return ch;
    const box = document.createElement('span');
    const keep = document.createElement('i');
    const strip = document.createElement('span');
    const last = 10 * (k % 2 + 1) + Number(ch); // one or two full turns, then the digit itself
    box.className = 'roll';
    keep.textContent = ch;
    strip.ariaHidden = 'true';
    strip.append(...Array.from({ length: last + 1 }, (_, n) => { const b = document.createElement('span'); b.textContent = String(n % 10); return b; }));
    box.append(keep, strip);
    runs.push(strip.animate([{ transform: 'none' }, { transform: `translateY(${-100 * last / (last + 1)}%)` }], { duration: 1500 + k * 180, delay: 150 + tile * 120, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'both' }));
    k++;
    return box;
  }));
  Promise.allSettled(runs.map((a) => a.finished)).then(() => { el.textContent = text; });
}

// Reveal on scroll
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); if (!reduce) e.target.querySelectorAll<HTMLElement>('[data-roll]').forEach(roll); }
}), { rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('.reveal, [data-fan]').forEach((el) => io.observe(el));

// Order bar on phones (CtaBar.astro): shows once the first screen's own button is gone, hides over blocks with order buttons and the footer. In articles the contents highlight the current section
const ctaBar = document.querySelector<HTMLElement>('[data-cta-bar]');
if (ctaBar) {
  let pastHero = false, atEnd = false;
  const sync = () => ctaBar.classList.toggle('is-shown', pastHero && !atEnd);
  const heroEl = document.querySelector('.hero-actions') ?? document.querySelector('[data-page-hero]');
  if (heroEl) new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting && e.boundingClientRect.top < 0; sync(); }).observe(heroEl);
  const ends = [...document.querySelectorAll('[data-post-end], [data-cta-hide], .footer')];
  const seen = new Set<Element>();
  const endIo = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))); atEnd = seen.size > 0; sync(); });
  ends.forEach((el) => endIo.observe(el));
}
const toc = document.querySelector<HTMLElement>('[data-toc]');
if (toc) {
  const tocLinks = [...toc.querySelectorAll<HTMLAnchorElement>('a')];
  const tocIo = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) tocLinks.forEach((l) => l.classList.toggle('is-active', l.hash === `#${encodeURIComponent(e.target.id)}` || decodeURIComponent(l.hash) === `#${e.target.id}`));
  }), { rootMargin: '-20% 0px -70% 0px' });
  tocLinks.forEach((l) => { const t = document.getElementById(decodeURIComponent(l.hash.slice(1))); if (t) tocIo.observe(t); });
}

// Portfolio and phone-mock pictures start loading ~1.5 screens before the section, so fast scrolling never meets empty circles
const worksSec = document.querySelector('[data-works-block]');
if (worksSec) new IntersectionObserver(([e], ob) => {
  if (!e.isIntersecting) return;
  worksSec.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((im) => { im.loading = 'eager'; });
  ob.disconnect();
}, { rootMargin: '1500px 0px' }).observe(worksSec);

// Capsule labels type in letter by letter, as in the original
const typer = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  typer.unobserve(e.target);
  const el = e.target as HTMLElement, text = el.dataset.type || '';
  if (reduce) return;
  let i = 0; el.textContent = ''; el.classList.add('typing');
  const t = setInterval(() => { el.textContent = text.slice(0, ++i); if (i >= text.length) { clearInterval(t); setTimeout(() => el.classList.remove('typing'), 1200); } }, 70);
}), { rootMargin: '0px 0px -15% 0px' });
document.querySelectorAll('[data-type]').forEach((el) => typer.observe(el));

// Fan of cards (desktop): cards spread apart around the hovered one
const fan = document.querySelector<HTMLElement>('[data-fan]');
if (fan) {
  const cards = [...fan.querySelectorAll<HTMLElement>('.card:not(.card-clone)')];
  const angles = [-5, 4, -3, 5, -4, 3];
  // Desktop fan: the second card is lifted by default
  const DEFAULT = 1;
  let active: number | null = DEFAULT;
  // Mobile: cards run as a marquee (CSS); clear desktop fan styles
  const mobile = () => { cards.forEach((c) => { c.style.transform = ''; c.style.zIndex = ''; c.classList.remove('on'); }); };
  const layout = () => {
    if (innerWidth <= 1080) { mobile(); return; }
    // Leave room for the ±110px hover shift so no card leaves the container.
    const n = cards.length, step = Math.min(170, (fan.clientWidth - 340 - 220) / (n - 1));
    cards.forEach((c, i) => {
      const on = active === i;
      const shift = active === null || on ? 0 : i < active ? -110 : 110;
      c.classList.toggle('on', on);
      c.style.zIndex = on ? '10' : String(i);
      c.style.transitionDelay = active === null || on ? '0s' : `${Math.abs(i - active) * 0.04}s`;
      c.style.transform = `translateX(${(i - (n - 1) / 2) * step + shift}px) rotate(${on ? 0 : angles[i % angles.length]}deg)`;
    });
  };
  cards.forEach((c, i) => {
    c.addEventListener('pointerenter', () => { active = i; layout(); });
    c.addEventListener('focus', () => { active = i; layout(); });
    c.addEventListener('blur', () => { active = DEFAULT; layout(); });
  });
  fan.addEventListener('pointerleave', () => { active = DEFAULT; layout(); });
  addEventListener('resize', layout);
  layout();
}

// Mobile side menu: closes by button, backdrop, link, Escape or swipe to the right
const root = document.documentElement;
const sheet = document.getElementById('sheet');
const opener = document.querySelector<HTMLButtonElement>('[data-menu-open]');
if (sheet && opener) {
  const setOpen = (open: boolean) => {
    root.classList.toggle('menu-open', open);
    sheet.toggleAttribute('inert', !open);
    opener.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) sheet.focus({ preventScroll: true }); else opener.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  };
  opener.addEventListener('click', () => setOpen(true));
  document.querySelectorAll('[data-menu-close]').forEach((el) => el.addEventListener('click', () => setOpen(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('menu-open')) setOpen(false); });
  let x0: number | null = null, dx = 0;
  sheet.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; dx = 0; sheet.style.transition = 'none'; }, { passive: true });
  sheet.addEventListener('touchmove', (e) => { if (x0 === null) return; dx = Math.max(0, e.touches[0].clientX - x0); sheet.style.setProperty('--drag', `${dx}px`); }, { passive: true });
  sheet.addEventListener('touchend', () => {
    sheet.style.transition = ''; sheet.style.setProperty('--drag', '0px');
    if (dx > 80) setOpen(false);
    x0 = null;
  });
}

// Portfolio lightbox. Neighbours are fetched and decoded ahead; a step slides the picture out inside its frame,
// the frame shimmers if the next one is still loading, and the new picture slides in only once it is fully decoded.
const box = document.querySelector<HTMLDialogElement>('[data-lightbox]');
const items = [...document.querySelectorAll<HTMLButtonElement>('[data-gallery] button')];
// the player part of a release card opens the same cover as the cover itself
document.querySelectorAll('[data-gallery] .player').forEach((p) => p.addEventListener('click', () => p.closest('.work')?.querySelector<HTMLButtonElement>('.ava')?.click()));
if (box && items.length) {
  const media = box.querySelector<HTMLElement>('.lightbox-media')!, img = media.querySelector('img')!, title = box.querySelector('b')!;
  const n = items.length, wrap = (i: number) => (i % n + n) % n;
  const cache = new Map<string, Promise<boolean>>();
  const load = (i: number): Promise<boolean> => {
    const src = items[wrap(i)].dataset.src!;
    let p = cache.get(src);
    if (!p) {
      const im = new Image(); im.decoding = 'async'; im.src = src;
      p = im.decode().then(() => true, () => new Promise<boolean>((r) => {
        if (im.complete) r(im.naturalWidth > 0); else { im.onload = () => r(true); im.onerror = () => r(false); }
      }));
      p.then((ok) => { if (!ok) cache.delete(src); }); // a failed picture is retried next time
      cache.set(src, p);
    }
    return p;
  };
  const ahead = (i: number) => { load(i + 1); load(i - 1); setTimeout(() => { load(i + 2); load(i - 2); }, 300); };
  // warm the first picture as soon as the visitor points at / touches a work
  items.forEach((b, i) => { b.addEventListener('pointerenter', () => load(i), { once: true }); b.addEventListener('touchstart', () => load(i), { once: true, passive: true }); });

  // the line under the title: the artist when the work has one, else the default word («Релиз»)
  const kind = title.nextElementSibling as HTMLElement | null, kindDefault = kind?.textContent ?? '';
  let idx = 0, busy = false, queued = 0, token = 0;
  const label = () => { const b = items[idx]; img.alt = (box.dataset.alt || '{name}').replace('{name}', b.dataset.name!); title.textContent = b.dataset.name!; if (kind) kind.textContent = b.dataset.artist || kindDefault; };
  const state = (s: 'loading' | 'ready' | 'error') => { media.classList.toggle('is-ready', s === 'ready'); media.classList.toggle('is-error', s === 'error'); };
  const off = (x: number) => `translateX(${x}px)`;
  const anim = (x0: number, o0: number, x1: number, o1: number, ms: number, easing: string) =>
    img.animate([{ transform: off(x0), opacity: o0 }, { transform: off(x1), opacity: o1 }], { duration: reduce ? 0 : ms, easing, fill: 'forwards' }).finished;
  const clear = () => img.getAnimations().forEach((a) => a.cancel());
  // put the picture of `i` in place (already decoded, or the error / shimmer state)
  const place = async (i: number) => {
    const my = ++token, src = items[i].dataset.src!;
    const ok = await load(i);
    if (my !== token) return false;
    if (ok) { img.src = src; state('ready'); } else { img.removeAttribute('src'); state('error'); }
    return true;
  };

  const open = async (i: number) => {
    idx = wrap(i); label(); clear(); busy = false; queued = 0;
    if (img.getAttribute('src') !== items[idx].dataset.src) { img.removeAttribute('src'); state('loading'); }
    box.showModal();
    img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 0 : 220 });
    if (await place(idx)) img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 0 : 220 });
    ahead(idx);
  };

  // dir: 1 = next, -1 = previous; fromX: where a swipe left the picture (px)
  const step = async (dir: number, fromX = 0) => {
    if (busy) { queued = Math.max(-3, Math.min(3, queued + dir)); return; }
    busy = true;
    const w = media.offsetWidth || 300, next = wrap(idx + dir);
    load(next);
    await anim(fromX, fromX ? 1 - Math.min(Math.abs(fromX) / 500, 0.4) : 1, -dir * w * 0.6, 0, 170, 'cubic-bezier(.4,0,1,1)');
    idx = next; label();
    const slow = setTimeout(() => { img.removeAttribute('src'); state('loading'); }, 80); // frame shimmers only if it really waits
    await place(idx); clearTimeout(slow);
    await anim(dir * w * 0.6, 0, 0, 1, 240, 'cubic-bezier(.2,.8,.2,1)');
    clear(); busy = false; ahead(idx);
    if (queued) { const q = Math.sign(queued); queued -= q; step(q); }
  };

  items.forEach((b, i) => b.addEventListener('click', () => open(i)));
  box.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((b) => b.addEventListener('click', () => step(Number(b.dataset.step))));
  box.querySelector('[data-close]')!.addEventListener('click', () => box.close());
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
  box.addEventListener('close', () => { queued = 0; items[idx].focus({ preventScroll: true, focusVisible: false } as FocusOptions); });

  // Swipe on the frame: the picture follows the finger; past 60 px it continues out and the next work slides in
  let sx: number | null = null, sy = 0, dx = 0, horiz: boolean | null = null;
  media.addEventListener('touchstart', (e) => { if (busy) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; horiz = null; }, { passive: true });
  media.addEventListener('touchmove', (e) => {
    if (sx === null) return;
    const mx = e.touches[0].clientX - sx, my = e.touches[0].clientY - sy;
    if (horiz === null && Math.abs(mx) + Math.abs(my) > 8) { horiz = Math.abs(mx) > Math.abs(my); if (horiz) load(idx + (mx < 0 ? 1 : -1)); }
    if (!horiz) return;
    dx = mx; img.style.transform = off(dx); img.style.opacity = String(1 - Math.min(Math.abs(dx) / 500, 0.4));
  }, { passive: true });
  const end = () => {
    if (sx === null) return; sx = null;
    if (!horiz) return;
    const x = dx; img.style.transform = ''; img.style.opacity = '';
    if (Math.abs(x) < 60) { anim(x, 1 - Math.min(Math.abs(x) / 500, 0.4), 0, 1, 200, 'cubic-bezier(.2,.8,.2,1)').then(clear); return; }
    step(x < 0 ? 1 : -1, x);
  };
  media.addEventListener('touchend', end); media.addEventListener('touchcancel', end);
}

// FAQ: smooth open/close
document.querySelectorAll<HTMLDetailsElement>('.faq-item').forEach((d) => {
  const summary = d.querySelector('summary')!, body = d.querySelector<HTMLElement>('.faq-body')!;
  let anim: Animation | null = null;
  summary.addEventListener('click', (e) => {
    if (reduce) return;
    e.preventDefault();
    const from = body.offsetHeight; // current height, also mid-animation
    anim?.cancel();
    if (d.open && !d.classList.contains('closing')) {
      d.classList.add('closing');
      anim = body.animate([{ height: `${from}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 260, easing: 'ease' });
      anim.onfinish = () => { d.open = false; d.classList.remove('closing'); anim = null; };
    } else {
      // closed, or clicked again while closing: open from wherever it is now
      const start = d.classList.contains('closing') ? from : 0;
      d.classList.remove('closing');
      d.open = true;
      anim = body.animate([{ height: `${start}px`, opacity: start ? 1 : 0 }, { height: `${body.scrollHeight}px`, opacity: 1 }], { duration: 300, easing: 'ease' });
      anim.onfinish = () => { anim = null; };
    }
  });
});


// 3D tilt + soft spotlight on avatars (vanilla port of the 21st.dev "Tilt" + "Spotlight" from Motion Primitives)
// checked on every move, so the effect comes back when a mouse appears without a reload
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
if (!reduce) {
  const F = 12; // max rotation, degrees
  document.querySelectorAll<HTMLElement>('[data-tilt]').forEach((el) => {
    let tx = 0, ty = 0, x = 0, y = 0, vx = 0, vy = 0, raf = 0;
    const tick = () => {
      // light spring: stiffness + damping
      vx = (vx + (tx - x) * 0.14) * 0.72; vy = (vy + (ty - y) * 0.14) * 0.72;
      x += vx; y += vy;
      el.style.setProperty('--rx', `${(-2 * F * y).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(2 * F * x).toFixed(2)}deg`);
      el.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(1)}%`);
      if (Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(vx) + Math.abs(vy) > 0.0005) raf = requestAnimationFrame(tick);
      else { raf = 0; if (!tx && !ty) el.classList.remove('tilting'); }
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !finePointer.matches) return;
      const r = el.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5;
      el.classList.add('tilting'); kick();
    });
    el.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
  });
}


// Chat-list mock: a new chat rises to the top every few seconds, like a live Telegram feed
const feed = document.querySelector<HTMLElement>('[data-feed]');
if (feed?.querySelector('time') && !reduce) { // the music list has data-feed too, but no chat times: it runs its own script
  // runs by itself in a loop; no pause on hover or tap (a tap on phones used to freeze it)
  let visible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(feed);
  setInterval(() => {
    if (!visible || document.hidden) return;
    const li = feed.lastElementChild as HTMLElement;
    const d = new Date();
    li.querySelector('time')!.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const badge = li.querySelector('i');
    if (badge) badge.textContent = String(Number(badge.textContent || 0) + 1 + Math.floor(Math.random() * 3));
    li.classList.remove('enter'); void li.offsetWidth; li.classList.add('enter');
    feed.prepend(li);
  }, 2600);
}

// The offer for a Telegram subscription: shown once, after the visitor has shown interest (time on page, scroll depth or leaving the tab).
// After «Позже» it stays away for 14 days; after the visitor goes to the bot it never comes back. ?gift forces it.
// Without data-gift-auto (site.ts gift.on, and not an order or legal page: Base.astro) it never shows by itself.
const gift = document.querySelector<HTMLDialogElement>('[data-gift]');
if (gift) {
  const KEY = 'relyzgo-gift';
  const card = gift.querySelector<HTMLElement>('[data-gift-card]')!;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const save = (state: string) => { try { localStorage.setItem(KEY, JSON.stringify({ state, at: Date.now() })); } catch { /* private mode: just show once per visit */ } };
  const saved = read();
  // a visitor who already holds a code from the bot (the order form keeps it) is not offered one again
  let holds = false; try { holds = !!localStorage.getItem('relyzgo-promo'); } catch { /* private mode */ }
  // nor one who came from the bot's mini app: the code is on its first screen
  const due = !holds && !inTelegram && (!saved || (saved.state === 'closed' && Date.now() - saved.at > 14 * 864e5));
  const forced = new URLSearchParams(location.search).has('gift');
  // ?gift=wallet: the same window with another picture, to compare them
  const pick = new URLSearchParams(location.search).get('gift') || '', arts = JSON.parse(gift.dataset.arts || '{}'), pic = gift.querySelector<HTMLImageElement>('[data-gift-pic]');
  if (pic && arts[pick]) { gift.dataset.art = pick; pic.src = arts[pick].src; pic.width = arts[pick].w; pic.height = arts[pick].h; }
  let shown = false, auroraOn = false;

  const busy = () => root.classList.contains('menu-open') || !!document.querySelector('dialog[open]:not([data-gift])');
  const open = () => {
    if (shown) return;
    if (busy()) { setTimeout(open, 2000); return; }
    shown = true; cleanup();
    gift.showModal();
    if (!auroraOn) { const c = gift.querySelector<HTMLCanvasElement>('[data-gift-aurora]'); if (c) aurora(c); auroraOn = true; }
    requestAnimationFrame(() => requestAnimationFrame(() => gift.classList.add('is-in')));
  };
  const close = (state = 'closed') => {
    if (!gift.open) return;
    save(state);
    gift.classList.remove('is-in');
    setTimeout(() => { gift.close(); card.style.removeProperty('--drag'); }, reduce ? 0 : 380);
  };

  // the button leads to the bot: the offer is taken, it does not come back
  gift.querySelector('[data-gift-go]')!.addEventListener('click', () => setTimeout(() => close('claimed'), 300));
  gift.querySelectorAll('[data-gift-close]').forEach((b) => b.addEventListener('click', () => close()));
  gift.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  gift.addEventListener('click', (e) => { if (e.target === gift) close(); });

  // Bottom sheet on phones: drag down to dismiss
  let y0: number | null = null, dy = 0;
  card.addEventListener('touchstart', (e) => { if ((e.target as HTMLElement).closest('a,button:not(.gift-handle)') && !(e.target as HTMLElement).closest('.gift-art')) return; y0 = e.touches[0].clientY; dy = 0; card.style.transition = 'none'; }, { passive: true });
  card.addEventListener('touchmove', (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); card.style.setProperty('--drag', `${dy}px`); }, { passive: true });
  card.addEventListener('touchend', () => { if (y0 === null) return; card.style.transition = ''; y0 = null; if (dy > 90) close(); else card.style.setProperty('--drag', '0px'); });

  // Scenario. Time counts only while the tab is open in front of the visitor.
  //  1. Never in the first 15 s: let them look around first.
  //  2. They have scrolled past the portfolio (seen the works, warmed up) -> show.
  //  3. Or they stay 45 s without getting that far -> show.
  //  4. They are about to leave: mouse heads for the tab bar (desktop) or a fast flick back up (phone) -> show.
  //  5. They already pressed a Telegram button this visit -> don't bother them.
  const MIN = 15000, LONG = 45000;
  const works = document.getElementById('works');
  let active = 0, lastTick = performance.now(), wantAfterMin = false, lastY = scrollY, lastT = performance.now();
  const tick = setInterval(() => {
    const now = performance.now();
    if (document.visibilityState === 'visible') active += now - lastTick;
    lastTick = now;
    if (active >= LONG || (wantAfterMin && active >= MIN)) open();
  }, 1000);
  const pastWorks = () => !!works && works.getBoundingClientRect().bottom < innerHeight * 0.5;
  let scrollQueued = false;
  const onScroll = () => { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(() => { scrollQueued = false; checkScroll(); }); } };
  const checkScroll = () => {
    if (pastWorks()) { wantAfterMin = true; if (active >= MIN) open(); }
    const now = performance.now(), v = (lastY - scrollY) / Math.max(1, now - lastT); // px per ms, upward
    if (v > 2.5 && scrollY > innerHeight && active >= 20000 && matchMedia('(pointer: coarse)').matches) open();
    lastY = scrollY; lastT = now;
  };
  const onLeave = (e: MouseEvent) => { if (!e.relatedTarget && e.clientY <= 0 && active >= 10000) open(); };
  const onOrder = (e: Event) => { if ((e.target as HTMLElement).closest('a[href*="t.me/"]') && !(e.target as HTMLElement).closest('[data-gift]')) { try { sessionStorage.setItem(KEY, '1'); } catch {} cleanup(); } };
  function cleanup() { clearInterval(tick); removeEventListener('scroll', onScroll); document.removeEventListener('mouseout', onLeave); document.removeEventListener('click', onOrder, true); }
  let ordered = false; try { ordered = !!sessionStorage.getItem(KEY); } catch {}
  if (forced) { cleanup(); setTimeout(open, 600); }
  else if (gift.hasAttribute('data-gift-auto') && due && !ordered) {
    addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('mouseout', onLeave);
    document.addEventListener('click', onOrder, true);
  } else cleanup();
}


// Letters / words blur in from above once they scroll into view (as in the 21st "Portfolio Hero")
if (!reduce) {
  const blurIo = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); blurIo.unobserve(e.target); }
  }), { threshold: 0.1 });
  document.querySelectorAll<HTMLElement>('[data-blur-text]').forEach((el) => { el.classList.add('armed'); blurIo.observe(el); });
}

// Hero capsule with group covers: slides to the next cover every few seconds while the hero is on screen.
// The track ends with a copy of the first cover, so after it the track jumps back to the start unseen.
const capTrack = document.querySelector<HTMLElement>('[data-capsule-track]');
if (capTrack) {
  const last = capTrack.children.length - 1;
  let i = last, t = 0;
  const set = (n: number, anim = true) => { capTrack.classList.toggle('no-anim', !anim); capTrack.style.setProperty('--i', String(n)); };
  set(i, false);
  const step = () => {
    i -= 1; set(i);
    if (i === 0) setTimeout(() => { i = last; set(i, false); }, 950);
  };
  new IntersectionObserver(([e]) => { clearInterval(t); if (e.isIntersecting && !matchMedia('(prefers-reduced-motion: reduce)').matches) t = window.setInterval(step, 2600); }).observe(capTrack);
}

// «Показать все работы»: reveal the hidden works (they fade in through the usual .reveal observer) and drop the button
document.querySelector<HTMLButtonElement>('[data-works-more]')?.addEventListener('click', (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  const gallery = document.querySelector<HTMLElement>('[data-gallery]')!;
  // on phones the first hidden ones are the .mob-more works (shown on desktop from the start)
  const mobMore = matchMedia('(max-width: 767px)').matches ? [...gallery.querySelectorAll<HTMLElement>('.work.mob-more')] : [];
  const hiddenWorks = [...gallery.querySelectorAll<HTMLElement>('.work[hidden]')];
  hiddenWorks.forEach((li) => li.removeAttribute('hidden'));
  gallery.classList.add('is-all');
  btn.parentElement!.remove();
  (mobMore[0] ?? hiddenWorks[0])?.querySelector<HTMLElement>('.ava')?.focus({ preventScroll: true });
});
