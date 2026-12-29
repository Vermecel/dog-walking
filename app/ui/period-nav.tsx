import Link from 'next/link';
import type { ReactNode } from 'react';
import { toISODate, today } from '@/lib/calendar';
import { periodViews, stepPeriod, type Period, type PeriodView } from '@/lib/period';
import { segment, segmentGroup, smallButton } from './styles';

type PeriodNavProps = {
  path: string; // the page itself, e.g. "/en/schedule"
  period: Period;
  text: Record<'previous' | 'today' | 'next' | PeriodView, string>;
  children?: ReactNode; // extra buttons, before Week/Month
};

// Previous / Today / Next and Week / Month (see lib/period.ts)
export function PeriodNav({ path, period, text, children }: PeriodNavProps) {
  const href = ({ view, date }: Period) => `${path}?view=${view}&date=${toISODate(date)}`;

  return (
    <nav className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex gap-2">
        <Link className={smallButton} href={href(stepPeriod(period, -1))} aria-label={text.previous}>
          ‹
        </Link>
        <Link className={smallButton} href={href({ ...period, date: today() })}>
          {text.today}
        </Link>
        <Link className={smallButton} href={href(stepPeriod(period, 1))} aria-label={text.next}>
          ›
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {children}
        <div className={segmentGroup}>
          {periodViews.map((view) => (
            <Link
              key={view}
              href={href({ ...period, view })}
              aria-current={view === period.view ? 'page' : undefined}
              className={segment(view === period.view)}
            >
              {text[view]}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
