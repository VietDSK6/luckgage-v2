import { useState } from 'react';
import type { DashboardSummary } from '@/api/types';

const label = (s: string) => s.slice(8) + '/' + s.slice(5, 7);

export function ActivityChart({ days }: Pick<DashboardSummary, 'days'>) {
  const [period, setPeriod] = useState(30);
  const [index, setIndex] = useState<number | null>(null);
  const rows = days.slice(-period);
  const step = period === 7 ? 1 : period === 30 ? 3 : 9;
  const bins = [];
  for (let i = 0; i < rows.length; i += step) {
    const slice = rows.slice(i, i + step);
    const start = label(slice[0]!.date);
    const end = label(slice[slice.length - 1]!.date);
    bins.push({
      range: start === end ? start : start + ' – ' + end,
      start,
      users: slice.reduce((s, d) => s + d.users, 0),
      trips: slice.reduce((s, d) => s + d.trips, 0),
    });
  }
  const max = Math.max(1, ...bins.flatMap((b) => [b.users, b.trips]));
  const active = index === null ? null : bins[index];
  const summary = active ?? {
    users: rows.reduce((s, d) => s + d.users, 0),
    trips: rows.reduce((s, d) => s + d.trips, 0),
    range: period + ' ngày qua',
  };
  return (
    <section className="flight-panel chart">
      <header>
        <h3>Hoạt động mới</h3>
        <div className="chart-period">
          {[7, 30, 90].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={period === n}
              onClick={() => {
                setPeriod(n);
                setIndex(null);
              }}
            >
              {n} ngày
            </button>
          ))}
        </div>
      </header>
      <div className="chart-key" aria-live="polite">
        <span>{summary.trips} chuyến mới</span>
        <span>{summary.users} tài khoản mới</span>
        <small>{summary.range}</small>
      </div>
      {bins.length === 0 ? (
        <p>Chưa có dữ liệu.</p>
      ) : (
        <div className="chart-bars" onMouseLeave={() => setIndex(null)}>
          {bins.map((bin, i) => (
            <button
              type="button"
              key={bin.range}
              aria-label={bin.range + ', ' + bin.trips + ' chuyến mới, ' + bin.users + ' tài khoản mới'}
              aria-pressed={index === i}
              onFocus={() => setIndex(i)}
              onBlur={() => setIndex(null)}
              onMouseEnter={() => setIndex(i)}
              onClick={() => setIndex(i)}
            >
              <span>
                <i style={{ height: (bin.trips / max) * 100 + '%' }} />
                <i style={{ height: (bin.users / max) * 100 + '%' }} />
              </span>
              <small>{bin.start}</small>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
