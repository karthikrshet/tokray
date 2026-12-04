import { LuCpu, LuFolder, LuClock } from 'react-icons/lu';
import { agentLabel, shortDate } from '../lib/format.js';

export function Breakdown({ title, icon: Icon, rows, money, total }) {
  if (!rows.length) return null;
  return (
    <section className="card">
      <div className="section-head">
        <h2>
          <Icon size={18} aria-hidden="true" /> {title}
        </h2>
      </div>
      <div className="table-wrap">
      <table className="table">
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="mono ellipsis" title={r.key}>
                {r.key}
              </td>
              <td className="bar-cell">
                <span className="bar">
                  <span style={{ width: `${total ? (r.usd / total) * 100 : 0}%` }} />
                </span>
              </td>
              <td className="num">{money(r.usd)}</td>
              <td className="num muted">{r.calls} calls</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </section>
  );
}

export const ModelBreakdown = (p) => <Breakdown title="By model" icon={LuCpu} rows={p.report.byModel} money={p.money} total={p.report.totals.usd} />;
export const ProjectBreakdown = (p) => <Breakdown title="By project" icon={LuFolder} rows={p.report.byProject.slice(0, 10)} money={p.money} total={p.report.totals.usd} />;

export function Sessions({ report, money, onPick, active }) {
  const rows = report.sessions.slice(0, 15);
  if (!rows.length) return null;
  return (
    <section className="card">
      <div className="section-head">
        <h2>
          <LuClock size={18} aria-hidden="true" /> Most expensive sessions
        </h2>
        <span className="muted small">Click a session to see its findings</span>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Agent</th>
              <th>Project</th>
              <th>Session</th>
              <th className="num">Calls</th>
              <th className="num">Cost</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr
                key={s.id}
                className={`clickable ${active === s.id ? 'is-active' : ''}`}
                tabIndex={0}
                onClick={() => onPick(active === s.id ? null : s.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPick(active === s.id ? null : s.id);
                  }
                }}
                aria-selected={active === s.id}
              >
                <td>{shortDate(s.start)}</td>
                <td>{agentLabel(s.agent)}</td>
                <td>{s.project}</td>
                <td className="mono ellipsis" title={s.id}>
                  {s.id}
                </td>
                <td className="num">{s.calls}</td>
                <td className="num">
                  <strong>{money(s.usd)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
