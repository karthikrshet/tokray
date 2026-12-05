import { LuFlame, LuWallet, LuDatabase, LuActivity, LuLayers } from 'react-icons/lu';
import { percent, tokens } from '../lib/format.js';

export function Summary({ report, money }) {
  const t = report.totals;
  const w = report.waste;
  const allTokens = t.input + t.output + t.cacheRead + t.cacheWrite;
  return (
    <section className="summary" aria-label="Summary">
      <div className="card hero">
        <div className="hero-top">
          <span className="icon-chip">
            <LuFlame size={20} aria-hidden="true" />
          </span>
          <span className={`grade grade-${w.grade}`} title={`Grade ${w.grade}: ${w.label}`}>
            {w.grade}
          </span>
        </div>
        <p className="eyebrow">Wasted</p>
        <p className="hero-value">
          {money(w.usd)} <span className="hero-pct">{percent(w.pct)}</span>
        </p>
        <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(w.pct * 100)} aria-label="Share of spend wasted">
          <span style={{ width: `${Math.min(100, w.pct * 100)}%` }} />
        </div>
        <p className="muted small">
          {w.label}
          {report.topLeak ? ` · biggest leak: ${report.topLeak.title.toLowerCase()}` : ''}
        </p>
      </div>
      {report.currency?.share ? (
        <Kpi icon={LuWallet} label="Model calls" value={t.calls.toLocaleString('en-US')} hint="subscription plan: amounts are shares of usage" />
      ) : (
        <Kpi icon={LuWallet} label="Spent" value={money(t.usd)} hint={`at API list prices · ${t.calls.toLocaleString('en-US')} calls`} />
      )}
      <Kpi icon={LuDatabase} label="Cache hit" value={percent(t.cacheHitRate)} hint="share of input read from cache" />
      <Kpi icon={LuLayers} label="Tokens" value={tokens(allTokens)} hint={`${tokens(t.output)} output`} />
      <Kpi icon={LuActivity} label="Tool calls" value={t.tools.toLocaleString('en-US')} hint={`${t.sessions} sessions`} />
    </section>
  );
}

function Kpi({ icon: Icon, label, value, hint }) {
  return (
    <div className="card kpi">
      <span className="icon-chip">
        <Icon size={18} aria-hidden="true" />
      </span>
      <p className="eyebrow">{label}</p>
      <p className="kpi-value">{value}</p>
      <p className="muted small">{hint}</p>
    </div>
  );
}
