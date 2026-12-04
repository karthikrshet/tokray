// Show money in the user's currency. Rates are user-supplied; tokray never goes online.
// The built-in rates are rough defaults and are labelled "≈" in output.

export const DEFAULT_RATES = { usd: 1, inr: 88, eur: 0.86, gbp: 0.75, jpy: 155, brl: 5.4, cny: 7.1 };
const SYMBOL = { usd: '$', inr: '₹', eur: '€', gbp: '£', jpy: '¥', brl: 'R$', cny: '¥' };

export function makeMoney({ currency = 'usd', rate } = {}) {
  const code = String(currency || 'usd').toLowerCase();
  const explicit = rate !== undefined && rate !== true;
  const r = explicit ? Number(rate) : DEFAULT_RATES[code];
  if (!Number.isFinite(r) || r <= 0) {
    throw new Error(`Unknown currency "${currency}". Pass a rate, e.g. --currency ${code} --rate 1.5`);
  }
  const symbol = SYMBOL[code] || code.toUpperCase() + ' ';
  const approx = code !== 'usd' && !explicit;
  const fmt = (usd) => {
    const v = (Number(usd) || 0) * r;
    const digits = code === 'jpy' || v >= 1000 ? 0 : v >= 100 ? 1 : 2;
    const n = v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return `${approx ? '≈' : ''}${symbol}${n}`;
  };
  return { code, rate: r, symbol, approx, fmt };
}
