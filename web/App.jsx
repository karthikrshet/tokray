import { useState } from 'react';
import { LuShieldCheck, LuGithub } from 'react-icons/lu';
import { Header } from './components/Header.jsx';
import { Summary } from './components/Summary.jsx';
import { Leaks } from './components/Leaks.jsx';
import { Findings } from './components/Findings.jsx';
import { ModelBreakdown, ProjectBreakdown, Sessions } from './components/Breakdown.jsx';
import { Trend } from './components/Trend.jsx';
import { Savings } from './components/Savings.jsx';
import { makeMoney } from './lib/format.js';

export function App({ data }) {
  const { report, shareText, version } = data;
  const money = makeMoney(report.currency);
  const [detector, setDetector] = useState(null);
  const [session, setSession] = useState(null);
  const pickSession = (id) => {
    setSession(id);
    if (id) document.getElementById('findings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!report.totals.calls) {
    return (
      <main className="page">
        <Header report={report} shareText={shareText} />
        <section className="card empty">
          <p>No agent sessions found in this time range. Try `tokray dashboard --since all`.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      <Header report={report} shareText={shareText} />
      <Savings savings={report.savings} money={money} />
      <Summary report={report} money={money} />
      <Trend trend={report.trend} money={money} />
      <div className="grid-2">
        <Leaks report={report} money={money} onPick={setDetector} active={detector} />
        <div className="stack">
          <ModelBreakdown report={report} money={money} />
          <ProjectBreakdown report={report} money={money} />
        </div>
      </div>
      <Findings findings={report.findings} money={money} detector={detector} session={session} onClearSession={() => setSession(null)} />
      <Sessions report={report} money={money} onPick={pickSession} active={session} />
      <footer className="footer">
        <span>
          <LuShieldCheck size={16} aria-hidden="true" /> Generated locally by tokray {version}. Nothing left your machine.
          {report.currency?.approximate ? ` Currency at an approximate rate of ${report.currency.rate}/USD.` : ''}
          {report.currency?.share ? ' Amounts are shares of usage, weighted by API list price.' : ' Dollar amounts are API list-price estimates, not subscription costs.'}
        </span>
        <span>
          <a href="https://github.com/karthikrshet/tokray" target="_blank" rel="noreferrer">
            <LuGithub size={16} aria-hidden="true" /> karthikrshet/tokray
          </a>
          <span aria-hidden="true">·</span>
          <a href="https://github.com/karthikrshet/saarthi" target="_blank" rel="noreferrer">
            Built with Saarthi
          </a>
        </span>
      </footer>
    </main>
  );
}
