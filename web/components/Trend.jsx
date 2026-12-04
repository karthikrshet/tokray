import { LuTrendingDown, LuTrendingUp } from 'react-icons/lu';
import { shortDate, percent } from '../lib/format.js';

/** Stacked weekly bars: the orange part of each bar is waste, the pale part is useful spend. */
export function Trend({ trend, money }) {
  if (!trend || trend.length < 2) return null;
  const weeks = trend.slice(-12);
  const max = Math.max(...weeks.map((w) => w.usd), 0.000001);
  const first = weeks[0].pct;
  const last = weeks[weeks.length - 1].pct;
  const down = last < first;
  const Icon = down ? LuTrendingDown : LuTrendingUp;
  return (
    <section className="card">
      <div className="section-head">
        <h2>
          <Icon size={18} aria-hidden="true" /> Weekly trend
        </h2>
        <span className={`pill ${down ? 'pill-good' : 'pill-bad'}`}>
          waste {percent(first)} → {percent(last)}
        </span>
      </div>
      <div className="trend" role="img" aria-label={`Weekly spend and waste, ${weeks.length} weeks`}>
        {weeks.map((w) => (
          <div className="trend-col" key={w.week} title={`Week of ${shortDate(w.week)}: ${money(w.usd)} spent, ${percent(w.pct)} waste`}>
            <div className="trend-bar" style={{ height: `${Math.max(4, (w.usd / max) * 100)}%` }}>
              <span className="trend-waste" style={{ height: `${Math.min(100, w.pct * 100)}%` }} />
            </div>
            <span className="trend-label">{shortDate(w.week)}</span>
            <span className="trend-pct">{percent(w.pct)}</span>
          </div>
        ))}
      </div>
      <p className="muted small legend">
        <span className="dot dot-waste" /> waste <span className="dot dot-useful" /> useful spend · weeks start Monday (UTC)
      </p>
    </section>
  );
}
