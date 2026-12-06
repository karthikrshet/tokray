// Tiny argv parser: `cmd --flag value --bool --no-x -h positional`.

const SHORT = { h: 'help', v: 'version', j: 'json', o: 'out' };
const BOOLEAN = new Set(['help', 'version', 'json', 'md', 'apply', 'verbose', 'quiet', 'all', 'no-color']);

export function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      args._.push(...argv.slice(i + 1));
      break;
    }
    let key = null;
    let value;
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      key = eq === -1 ? a.slice(2) : a.slice(2, eq);
      if (eq !== -1) value = a.slice(eq + 1);
    } else if (/^-[a-zA-Z]$/.test(a)) {
      key = SHORT[a[1]] || a[1];
    } else {
      args._.push(a);
      continue;
    }
    if (key.startsWith('no-') && !BOOLEAN.has(key) && value === undefined) {
      args[camel(key.slice(3))] = false;
      continue;
    }
    if (value === undefined) {
      const next = argv[i + 1];
      if (!BOOLEAN.has(key) && next !== undefined && !next.startsWith('-')) {
        value = next;
        i++;
      } else value = true;
    }
    args[camel(key)] = value;
  }
  return args;
}

const camel = (s) => s.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());

/** "7d" | "12h" | "2w" | "all" | ISO date → epoch ms lower bound. */
export function parseSince(s, now = Date.now()) {
  if (s === undefined || s === null || s === '' || s === true) return now - 30 * 86400e3;
  if (s === 'all') return 0;
  const m = /^(\d+)([hdwm])$/.exec(String(s));
  if (m) {
    const unit = { h: 3600e3, d: 86400e3, w: 604800e3, m: 30 * 86400e3 }[m[2]];
    return now - Number(m[1]) * unit;
  }
  // Date.parse reads a short bare number as a year ("7" is 2001-07-01), which
  // would silently widen the window to decades. Ask for the unit instead.
  if (/^\d{1,3}$/.test(String(s))) {
    throw new Error(`Invalid --since value "${s}". Add a unit, like ${s}d for ${s} days or ${s}h for ${s} hours.`);
  }
  const t = Date.parse(s);
  if (Number.isNaN(t)) throw new Error(`Invalid --since value "${s}". Use 7d, 12h, 2w, 3m, all, or a date like 2026-11-01.`);
  return t;
}
