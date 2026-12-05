// Formatting helpers for the dashboard. Mirrors src/lib/format.js and src/lib/currency.js.

export function makeMoney(currency) {
  const c = currency || { code: 'usd', rate: 1, symbol: '$', approximate: false };
  if (c.share) {
    return (usd) => {
      const pct = c.total > 0 ? ((Number(usd) || 0) / c.total) * 100 : 0;
      return `${pct >= 10 || pct === 0 ? pct.toFixed(0) : pct.toFixed(1)}% of usage`;
    };
  }
  const symbol = c.symbol || '$';
  return (usd) => {
    const v = (Number(usd) || 0) * (c.rate || 1);
    const digits = c.code === 'jpy' || v >= 1000 ? 0 : v >= 100 ? 1 : 2;
    const n = v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return `${c.approximate ? '≈' : ''}${symbol}${n}`;
  };
}

export function tokens(n) {
  const v = Number(n) || 0;
  if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
  if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
  if (v >= 1e3) return (v / 1e3).toFixed(1) + 'k';
  return String(Math.round(v));
}

export const percent = (f, digits = 0) => ((Number.isFinite(f) ? f : 0) * 100).toFixed(digits) + '%';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function shortDate(ms) {
  if (!ms) return '—';
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function dateRange(range) {
  if (!range || !range.from) return 'No dates';
  const a = shortDate(range.from);
  const b = shortDate(range.to);
  return a === b ? a : `${a} – ${b}`;
}

export const AGENT_LABEL = { 'claude-code': 'Claude Code', codex: 'Codex CLI', 'gemini-cli': 'Gemini CLI', opencode: 'OpenCode' };
export const agentLabel = (a) => AGENT_LABEL[a] || a;
