// "tokray wrapped": a 1200×630 SVG card (the size X/LinkedIn/OG previews use) plus share text.
import { percent, tokens } from '../lib/format.js';
import { AGENT_LABEL, dateRange } from '../report/shared.js';
import { ICONS } from './icons.js';

const xml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function headline(report) {
  const pct = report.waste.pct;
  if (!report.totals.calls) return 'No agent sessions found yet';
  if (pct < 0.1) return 'My AI agents run lean';
  return `${percent(pct)} of my AI agent spend was waste`;
}

const GRADE_FILL = { A: '#16a34a', B: '#16a34a', C: '#f59e0b', D: '#ea580c', F: '#dc2626' };

/** Inline a react-icons glyph (pre-rendered in icons.js) at x,y in the given color. */
function icon(name, x, y, size, color) {
  const i = ICONS[name];
  if (!i) return '';
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${i.viewBox}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${i.body}</svg>`;
}

export function renderCard(report, { money, handle = '' } = {}) {
  const t = report.totals;
  const g = report.waste;
  const agents = report.byAgent.map((a) => AGENT_LABEL[a.key] || a.key).join(' + ') || 'AI agents';
  const leak = report.topLeak ? `Biggest leak: ${report.topLeak.title.toLowerCase()} (${money.fmt(report.topLeak.usd)})` : 'No leaks found';
  const tiles = [
    money.share ? ['wallet', 'Calls', t.calls.toLocaleString('en-US')] : ['wallet', 'Spent*', money.fmt(t.usd)],
    ['flame', 'Wasted', money.share ? percent(g.pct) : money.fmt(g.usd)],
    ['database', 'Cache hit', percent(t.cacheHitRate)],
    ['layers', 'Tokens', tokens(t.input + t.output + t.cacheRead + t.cacheWrite)],
  ];
  const tileSvg = tiles
    .map(([ic, label, value], i) => {
      const x = 60 + i * 275;
      return `<g transform="translate(${x},372)"><rect width="255" height="132" rx="18" fill="#ffffff" stroke="#f0e6dc" stroke-width="2"/><rect x="22" y="22" width="40" height="40" rx="11" fill="#fff7ed" stroke="#ffedd5" stroke-width="2"/>${icon(ic, 31, 31, 22, '#ea580c')}<text x="76" y="49" class="label">${xml(label)}</text><text x="22" y="110" class="value">${xml(value)}</text></g>`;
    })
    .join('');
  const pctWidth = Math.round(Math.min(1, Math.max(0, g.pct)) * 1080);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${xml(headline(report))}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7ed"/><stop offset="0.55" stop-color="#ffffff"/></linearGradient>
<linearGradient id="accent" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fdba74"/><stop offset="0.5" stop-color="#f97316"/><stop offset="1" stop-color="#ea580c"/></linearGradient>
<style>
text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif;fill:#1c1917}
.brand{font-size:30px;font-weight:750}.sub{font-size:22px;fill:#78716c}
.head{font-size:56px;font-weight:800}.label{font-size:18px;font-weight:650;fill:#78716c;text-transform:uppercase;letter-spacing:2px}
.value{font-size:38px;font-weight:750}.leak{font-size:24px;fill:#9a3412}.foot{font-size:22px;fill:#78716c}
.cmd{font-size:22px;font-weight:700;fill:#c2410c;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.grade{font-size:62px;font-weight:800;fill:#ffffff}.note{font-size:16px;fill:#a8a29e}
</style>
</defs>
<rect width="1200" height="630" fill="url(#bg)"/>
<rect x="0" y="0" width="1200" height="8" fill="url(#accent)"/>
<rect x="60" y="44" width="52" height="52" rx="14" fill="#f97316"/>${icon('scan', 72, 56, 28, '#ffffff')}
<text x="128" y="80" class="brand">tokray wrapped</text>
<text x="60" y="134" class="sub">${xml(agents)} · ${xml(t.sessions)} sessions · ${xml(dateRange(report.range))}</text>
<g transform="translate(1010,44)"><rect width="130" height="130" rx="28" fill="${GRADE_FILL[g.grade] || '#78716c'}"/><text x="65" y="88" text-anchor="middle" class="grade">${xml(g.grade)}</text></g>
<text x="60" y="244" class="head">${xml(headline(report))}</text>
<rect x="60" y="272" width="1080" height="16" rx="8" fill="#f5f0eb"/>
<rect x="60" y="272" width="${pctWidth}" height="16" rx="8" fill="url(#accent)"/>
<text x="60" y="334" class="leak">${xml(leak)}</text>
${tileSvg}
${icon('terminal', 60, 554, 24, '#ea580c')}<text x="94" y="574" class="foot">X-ray your own agents:</text><text x="342" y="574" class="cmd">npx github:karthikrshet/tokray</text>
<text x="1140" y="574" text-anchor="end" class="foot">${xml(handle)}</text>
${money.share ? '' : '<text x="1140" y="608" text-anchor="end" class="note">*at API list prices</text>'}
</svg>
`;
}

export function shareText(report, { money } = {}) {
  const t = report.totals;
  if (!t.calls) return 'Just ran tokray on my AI coding agents. Try it on yours.';
  const leak = report.topLeak ? ` Biggest leak: ${report.topLeak.title.toLowerCase()}.` : '';
  const spend = money.share ? `${t.calls.toLocaleString('en-US')} calls` : `${money.fmt(t.usd)} spent at API prices`;
  return `🩻 I X-rayed my AI coding agents: ${spend}, ${percent(report.waste.pct)} wasted (grade ${report.waste.grade}).${leak}\n\nCheck yours: npx github:karthikrshet/tokray`;
}
