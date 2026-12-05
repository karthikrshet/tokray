// Stable JSON output for scripts and dashboards. `schemaVersion` changes only on breaking changes.
export const SCHEMA_VERSION = 1;

export function renderJson(report, { money } = {}) {
  const round = (n) => Math.round(n * 1e6) / 1e6;
  const out = {
    schemaVersion: SCHEMA_VERSION,
    ...report,
    currency: money ? { code: money.code, rate: money.rate, approximate: money.approx, basis: money.basis || 'API list price' } : { code: 'usd', rate: 1, approximate: false, basis: 'API list price' },
    findings: report.findings.map((f) => ({ ...f, wastedUsd: round(f.wastedUsd) })),
  };
  return JSON.stringify(out, null, 2) + '\n';
}
