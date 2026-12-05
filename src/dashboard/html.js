// Builds the self-contained HTML dashboard: prebuilt React bundle + CSS + the report as JSON.
// The file works offline, can be emailed or opened from disk, and loads nothing from the network.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets');

/** JSON safe to place inside <script>: no "</script>" or HTML comment breakouts. */
export function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function renderDashboard(report, { money, shareText = '', version = '' } = {}) {
  const js = fs.readFileSync(path.join(ASSETS, 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(ASSETS, 'app.css'), 'utf8');
  const currency = money
    ? { code: money.code, rate: money.rate, symbol: money.symbol, approximate: money.approx, share: Boolean(money.share), total: report.totals.usd }
    : { code: 'usd', rate: 1, symbol: '$', approximate: false, share: false };
  const data = { version, shareText, report: { ...report, currency } };
  const title = `tokray · ${(report.waste.pct * 100).toFixed(0)}% waste`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<title>${title}</title>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#f97316"/><path d="M9 11V9h2M21 9h2v2M23 21v2h-2M11 23H9v-2M10 16h12" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>')}">
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script type="application/json" id="tokray-data">${safeJson(data)}</script>
<script>${js}</script>
</body>
</html>
`;
}
