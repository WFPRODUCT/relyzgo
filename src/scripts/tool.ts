// Shared by the tools in the articles.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** A new answer fades in instead of jumping. */
export const appear = (el: HTMLElement) => { if (!calm.matches) el.animate([{ opacity: .35, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.215,.61,.355,1)' }); };
const seen = new Set<string>();
/** The Metrika goal, once per tool and page. */
export const used = (tool: string) => { if (!seen.has(tool)) { seen.add(tool); (window as any).goal?.('tool_use', { tool }); } };
/** Copies and says so on the button; without the clipboard the text is selected the old way. */
export async function copyText(button: HTMLElement, text: string) {
  let ok = true;
  try { await navigator.clipboard.writeText(text); } catch {
    const t = Object.assign(document.createElement('textarea'), { value: text }); t.style.cssText = 'position:fixed;opacity:0;font-size:16px';
    document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove();
  }
  const was = button.dataset.label ??= button.textContent!;
  button.style.minWidth = `${button.offsetWidth}px`; button.textContent = ok ? 'Скопировано' : 'Не вышло';
  clearTimeout(Number(button.dataset.timer)); button.dataset.timer = String(setTimeout(() => { button.textContent = was; button.style.minWidth = ''; }, 1800));
}
