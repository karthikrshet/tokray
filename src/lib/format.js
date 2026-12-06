// Terminal formatting helpers. No dependencies; colors respect NO_COLOR and non-TTY output.

const useColor = () => {
  if (process.env.NO_COLOR || process.env.TOKRAY_NO_COLOR) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0') return true;
  return Boolean(process.stdout.isTTY);
};
const wrap = (code) => (s) => (useColor() ? `\x1b[${code}m${s}\x1b[0m` : String(s));

export const c = {
  bold: wrap('1'),
  dim: wrap('2'),
  red: wrap('31'),
  green: wrap('32'),
  yellow: wrap('33'),
  blue: wrap('34'),
  magenta: wrap('35'),
  cyan: wrap('36'),
  orange: wrap('38;5;208'),
};

const ANSI = /\x1b\[[0-9;]*m/g;
export const visibleLength = (s) => String(s ?? '').replace(ANSI, '').length;

/**
 * Compact token count: 950 → "950", 12_300 → "12.3k", 4_200_000 → "4.20M".
 * Thresholds sit where rounding would print 1000 of a unit, so 999_950 is
 * "1.00M", not "1000.0k".
 */
export function tokens(n) {
  const v = Number(n) || 0;
  const a = Math.abs(v);
  if (a >= 999.995e6) return (v / 1e9).toFixed(2) + 'B';
  if (a >= 999.95e3) return (v / 1e6).toFixed(2) + 'M';
  if (a >= 999.5) return (v / 1e3).toFixed(1) + 'k';
  return String(Math.round(v));
}

export function percent(fraction, digits = 0) {
  const f = Number.isFinite(fraction) ? fraction : 0;
  return (f * 100).toFixed(digits) + '%';
}

/** Left-aligned text table. Widths ignore ANSI color codes. */
export function table(rows, headers) {
  const all = headers ? [headers, ...rows] : rows;
  if (!all.length) return '';
  const cols = Math.max(...all.map((r) => r.length));
  const widths = Array.from({ length: cols }, (_, i) => Math.max(...all.map((r) => visibleLength(r[i]))));
  const fmt = (r) =>
    widths
      .map((w, i) => {
        const s = String(r[i] ?? '');
        return s + ' '.repeat(w - visibleLength(s));
      })
      .join('  ')
      .trimEnd();
  const out = [];
  if (headers) {
    out.push(c.bold(fmt(headers)));
    out.push(c.dim(widths.map((w) => '─'.repeat(w)).join('  ')));
  }
  for (const r of rows) out.push(fmt(r));
  return out.join('\n');
}

/** Horizontal bar for a 0..1 fraction. */
export function bar(fraction, width = 20) {
  const f = Math.min(1, Math.max(0, Number(fraction) || 0));
  const full = Math.round(f * width);
  return '█'.repeat(full) + '░'.repeat(width - full);
}

export function truncate(s, max = 60) {
  const str = String(s ?? '');
  return str.length <= max ? str : str.slice(0, Math.max(0, max - 1)) + '…';
}

export const log = {
  info: (...a) => console.log(c.cyan('›'), ...a),
  ok: (...a) => console.log(c.green('✔'), ...a),
  warn: (...a) => console.log(c.yellow('!'), ...a),
  err: (...a) => console.error(c.red('✖'), ...a),
  step: (...a) => console.log(c.bold(c.magenta('◆')), c.bold(a.join(' '))),
};
