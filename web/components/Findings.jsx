import { useMemo, useState } from 'react';
import { LuSearch, LuWrench, LuChevronDown, LuFolder, LuBot, LuSparkles, LuX } from 'react-icons/lu';
import { DetectorIcon } from './Icons.jsx';
import { agentLabel } from '../lib/format.js';

const SEVERITIES = ['all', 'high', 'medium', 'low'];

export function Findings({ findings, money, detector, session, onClearSession }) {
  const [severity, setSeverity] = useState('all');
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return findings.filter(
      (f) =>
        (severity === 'all' || f.severity === severity) &&
        (!detector || f.detector === detector) &&
        (!session || f.session.id === session) &&
        (!q || `${f.title} ${f.fix} ${f.session.project}`.toLowerCase().includes(q)),
    );
  }, [findings, severity, query, detector, session]);

  return (
    <section className="card" id="findings">
      <div className="section-head">
        <h2>Top fixes</h2>
        <span className="muted small">
          {shown.length} of {findings.length}
        </span>
      </div>
      {session && (
        <p className="chip-row">
          <span className="chip">
            Session <span className="mono">{session}</span>
            <button type="button" onClick={onClearSession} aria-label="Clear session filter">
              <LuX size={14} aria-hidden="true" />
            </button>
          </span>
        </p>
      )}
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Filter by severity">
          {SEVERITIES.map((s) => (
            <button key={s} type="button" className={severity === s ? 'is-active' : ''} onClick={() => setSeverity(s)} aria-pressed={severity === s}>
              {s[0].toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <label className="search">
          <LuSearch size={16} aria-hidden="true" />
          <input type="search" placeholder="Search findings" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search findings" />
        </label>
      </div>
      {shown.length ? (
        <ol className="findings">
          {shown.map((f, i) => (
            <Finding key={`${f.detector}-${f.session.id}-${i}`} f={f} money={money} />
          ))}
        </ol>
      ) : (
        <div className="empty">
          <LuSparkles size={22} aria-hidden="true" />
          <p>{findings.length ? 'No findings match these filters.' : 'No waste patterns found. Nice and lean.'}</p>
        </div>
      )}
    </section>
  );
}

function Finding({ f, money }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="finding">
      <div className="finding-head">
        <span className="icon-chip">
          <DetectorIcon id={f.detector} />
        </span>
        <div className="finding-main">
          <div className="finding-title">
            <span className={`sev sev-${f.severity}`}>{f.severity}</span>
            <h3>{f.title}</h3>
          </div>
          <p className="meta">
            <span>
              <LuFolder size={13} aria-hidden="true" /> {f.session.project || 'unknown'}
            </span>
            <span>
              <LuBot size={13} aria-hidden="true" /> {agentLabel(f.session.agent)}
            </span>
            <span className="mono">{f.session.id}</span>
          </p>
        </div>
        <strong className="amount">{money(f.wastedUsd)}</strong>
      </div>
      <div className="fix">
        <LuWrench size={16} aria-hidden="true" />
        <p>{f.fix}</p>
      </div>
      {f.evidence.length > 0 && (
        <>
          <button type="button" className="link evidence-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
            <LuChevronDown size={14} className={open ? 'rot' : ''} aria-hidden="true" /> {open ? 'Hide' : 'Show'} evidence ({f.evidence.length})
          </button>
          {open && (
            <ul className="evidence">
              {f.evidence.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  );
}
