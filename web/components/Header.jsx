import { useState } from 'react';
import { LuScanLine, LuCopy, LuCheck, LuPrinter } from 'react-icons/lu';
import { dateRange, agentLabel } from '../lib/format.js';

export function Header({ report, shareText }) {
  const [copied, setCopied] = useState(false);
  const agents = report.byAgent.map((a) => agentLabel(a.key)).join(' · ') || 'No agents';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy this:', shareText);
    }
  };
  return (
    <header className="header">
      <div className="brand">
        <span className="logo" aria-hidden="true">
          <LuScanLine size={22} />
        </span>
        <div>
          <h1>tokray</h1>
          <p className="muted">
            {report.totals.sessions} session{report.totals.sessions === 1 ? '' : 's'} · {dateRange(report.range)} · {agents}
          </p>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="btn" onClick={() => window.print()}>
          <LuPrinter size={16} aria-hidden="true" /> Print
        </button>
        <button type="button" className="btn btn-primary" onClick={copy}>
          {copied ? <LuCheck size={16} aria-hidden="true" /> : <LuCopy size={16} aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy share text'}
        </button>
      </div>
    </header>
  );
}
