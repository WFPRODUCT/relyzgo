// The pack and the platform chosen on a promotion page come after #form (#form:rost:vk-muzyka), so the page keeps one address.
// Read before pay-form.ts: a new choice must not reopen the payment page of an older order.
const [name, pack = '', page = ''] = location.hash.slice(1).split(':');
export const pick = name === 'form' && (pack || page) ? { pack, page } : null;
if (pick) {
  try { localStorage.removeItem('relyzgo-promo-pending'); } catch { /* ignore */ }
  location.replace('#form'); // the usual jump to the form, with a plain address
}
