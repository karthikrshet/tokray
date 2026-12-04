import { DetectorIcon } from './Icons.jsx';

export function Leaks({ report, money, onPick, active }) {
  const rows = report.byDetector.filter((d) => d.count > 0);
  const max = Math.max(...rows.map((r) => r.usd), 0.000001);
  if (!rows.length) return null;
  return (
    <section className="card">
      <div className="section-head">
        <h2>Where it leaked</h2>
        {active && (
          <button type="button" className="link" onClick={() => onPick(null)}>
            Show all
          </button>
        )}
      </div>
      <ul className="leaks">
        {rows.map((d) => (
          <li key={d.id}>
            <button type="button" className={`leak ${active === d.id ? 'is-active' : ''}`} onClick={() => onPick(active === d.id ? null : d.id)} aria-pressed={active === d.id}>
              <span className="icon-chip">
                <DetectorIcon id={d.id} />
              </span>
              <span className="leak-body">
                <span className="leak-title">{d.title}</span>
                <span className="bar">
                  <span style={{ width: `${(d.usd / max) * 100}%` }} />
                </span>
              </span>
              <span className="leak-num">
                <strong>{money(d.usd)}</strong>
                <span className="muted small">
                  {d.count} finding{d.count === 1 ? '' : 's'}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
