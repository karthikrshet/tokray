import { LuPiggyBank, LuInfo } from 'react-icons/lu';
import { percent, shortDate } from '../lib/format.js';

export function Savings({ savings, money }) {
  if (!savings) return null;
  if (!savings.ready) {
    return (
      <section className="banner banner-muted" role="status">
        <LuInfo size={18} aria-hidden="true" />
        <p>
          Tracking savings since {shortDate(savings.mark.at)} ({savings.mark.note}). Needs sessions on both sides of that date; try <code>--since 60d</code>.
        </p>
      </section>
    );
  }
  return (
    <section className={`banner ${savings.improved ? 'banner-good' : ''}`} role="status">
      <LuPiggyBank size={20} aria-hidden="true" />
      <p>
        Since <strong>{shortDate(savings.mark.at)}</strong> ({savings.mark.note}) waste went from <strong>{percent(savings.before.pct)}</strong> to{' '}
        <strong>{percent(savings.after.pct)}</strong>
        {savings.improved ? (
          <>
            , saving about <strong>{money(savings.savedUsd)}</strong>.
          </>
        ) : (
          '. No savings yet.'
        )}
      </p>
    </section>
  );
}
