// "tokray wrapped": a 1200×630 SVG card (the size X/LinkedIn/OG previews use) plus share text.
import { percent, tokens } from '../lib/format.js';
import { AGENT_LABEL, dateRange } from '../report/shared.js';

const xml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const GRADE_FILL = { A: '#22c55e', B: '#84cc16', C: '#eab308', D: '#f97316', F: '#ef4444' };

export function headline(report) {
  const pct = report.waste.pct;
  if (!report.totals.calls) return 'No agent sessions found yet';
  if (pct < 0.1) return 'My AI agents run lean';
  return `${percent(pct)} of my AI agent spend was waste`;
}

export function renderCard(report, { money, handle = '' } = {}) {
  const t = report.totals;
  const g = report.waste;
  const agents = report.byAgent.map((a) => AGENT_LABEL[a.key] || a.key).join(' + ') || 'AI agents';
  const leak = report.topLeak ? `Biggest leak: ${report.topLeak.title.toLowerCase()} (${money.fmt(report.topLeak.usd)})` : 'No leaks found';
  const tiles = [
    ['Spent', money.fmt(t.usd)],
    ['Wasted', money.fmt(g.usd)],
    ['Cache hit', percent(t.cacheHitRate)],
    ['Tokens', tokens(t.input + t.output + t.cacheRead + t.cacheWrite)],
  ];
  const tileSvg = tiles
    .map(([label, value], i) => {
      const x = 60 + i * 275;
      return `<g transform="translate(${x},360)"><rect width="255" height="120" rx="18" fill="#ffffff" fill-opacity="0.06" stroke="#ffffff" stroke-opacity="0.12"/><text x="24" y="44" class="label">${xml(label)}</text><text x="24" y="96" class="value">${xml(value)}</text></g>`;
    })
    .join('');
  const pctWidth = Math.round(Math.min(1, Math.max(0, g.pct)) * 1080);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${xml(headline(report))}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b1020"/><stop offset="1" stop-color="#1b1036"/></linearGradient>
<linearGradient id="accent" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#a855f7"/></linearGradient>
<style>
text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif;fill:#f8fafc}
.brand{font-size:30px;font-weight:700}.sub{font-size:22px;fill:#94a3b8}
.head{font-size:58px;font-weight:800}.label{font-size:20px;fill:#94a3b8;text-transform:uppercase;letter-spacing:2px}
.value{font-size:40px;font-weight:700}.leak{font-size:24px;fill:#e2e8f0}.foot{font-size:22px;fill:#94a3b8}
.grade{font-size:64px;font-weight:800;fill:#0b1020}
</style>
</defs>
<rect width="1200" height="630" fill="url(#bg)"/>
<rect x="0" y="0" width="1200" height="8" fill="url(#accent)"/>
<text x="60" y="78" class="brand">🩻 tokray wrapped</text>
<text x="60" y="114" class="sub">${xml(agents)} · ${xml(t.sessions)} sessions · ${xml(dateRange(report.range))}</text>
<g transform="translate(1010,40)"><rect width="130" height="130" rx="26" fill="${GRADE_FILL[g.grade] || '#94a3b8'}"/><text x="65" y="88" text-anchor="middle" class="grade">${xml(g.grade)}</text></g>
<text x="60" y="230" class="head">${xml(headline(report))}</text>
<rect x="60" y="262" width="1080" height="16" rx="8" fill="#ffffff" fill-opacity="0.1"/>
<rect x="60" y="262" width="${pctWidth}" height="16" rx="8" fill="url(#accent)"/>
<text x="60" y="326" class="leak">${xml(leak)}</text>
${tileSvg}
<text x="60" y="570" class="foot">X-ray your own agents → npx tokray</text>
<text x="1140" y="570" text-anchor="end" class="foot">${xml(handle)}</text>
</svg>
`;
}

export function shareText(report, { money } = {}) {
  const t = report.totals;
  if (!t.calls) return 'Just ran npx tokray on my AI coding agents. Try it on yours.';
  const leak = report.topLeak ? ` Biggest leak: ${report.topLeak.title.toLowerCase()}.` : '';
  return `🩻 I X-rayed my AI coding agents: ${money.fmt(t.usd)} spent, ${percent(report.waste.pct)} wasted (grade ${report.waste.grade}).${leak}\n\nCheck yours: npx tokray`;
}
