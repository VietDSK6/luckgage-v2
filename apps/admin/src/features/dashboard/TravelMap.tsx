import { useState } from 'react';
import type { DashboardSummary } from '@/api/types';
import {
  ringsToSvgPath,
  VIETNAM_ISLAND_GROUPS,
  VIETNAM_MAP_VIEWBOX,
  VIETNAM_PROVINCES,
} from '../../../../api/src/common/vietnam-map';

const regions = VIETNAM_PROVINCES.map((p) => ({ id: p.id, name: p.name, path: ringsToSvgPath(p) }));
const stamps = import.meta.glob<string>('../../../../mobile/assets/stamps/*.png', {
  eager: true,
  import: 'default',
});
const { width, height } = VIETNAM_MAP_VIEWBOX;

export function TravelMap({ provinces, total }: Pick<DashboardSummary, 'provinces'> & { total: number }) {
  const [selection, setSelection] = useState('');
  const counts = new Map(provinces.map((p) => [p.id, p.count]));
  const top = provinces.slice(0, 4);
  const mapped = provinces.reduce((n, p) => n + p.count, 0);
  const active = selection || top[0]?.id || 'ha-noi';
  const maximum = top[0]?.count || 1;
  const fill = (id: string) => {
    if (id === active) return 'var(--color-sun)';
    const n = counts.get(id);
    return n
      ? 'color-mix(in srgb, var(--color-primary) ' +
          (40 + (60 * n) / maximum) +
          '%, var(--color-primary-soft))'
      : 'var(--color-outline)';
  };
  return (
    <section className="flight-panel atlas">
      <header>
        <h3>Điểm đến Việt Nam</h3>
        <small>{provinces.length}/34 tỉnh thành</small>
      </header>
      <div className="atlas-land">
        <svg viewBox={`0 0 ${width} ${height}`} aria-label="Chọn tỉnh thành trên bản đồ" role="group">
          {regions.map(({ id, name, path }) => (
            <path
              key={id}
              d={path}
              fillRule="evenodd"
              fill={fill(id)}
              stroke={active === id ? 'var(--color-primary-deep)' : 'var(--color-surface)'}
              strokeWidth={active === id ? 4 : 2.5}
              onClick={() => setSelection(id)}
            >
              <title>
                {name} · {counts.get(id) ?? 0} chuyến
              </title>
            </path>
          ))}
          {VIETNAM_ISLAND_GROUPS.map((group) => (
            <g key={group.id} onClick={() => setSelection(group.parent)}>
              {group.points.map(([x, y], i) => (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={6}
                  fill={fill(group.parent)}
                  stroke="var(--color-primary-deep)"
                />
              ))}
              <text
                x={group.id === 'hoang-sa' ? 553 : 672}
                y={group.id === 'hoang-sa' ? 416 : 814}
                fill="var(--color-ink)"
                fontSize="32"
              >
                {group.name.replace('Quần đảo', 'QĐ.')}
              </text>
            </g>
          ))}
        </svg>
        <img key={active} src={stamps['../../../../mobile/assets/stamps/' + active + '.png']} alt="" />
        <div className="atlas-choice">
          <select aria-label="Tỉnh thành" value={active} onChange={(e) => setSelection(e.target.value)}>
            {regions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <strong aria-live="polite">{counts.get(active) ?? 0} chuyến</strong>
        </div>
      </div>
      <div className="atlas-top">
        {top.map((item, i) => (
          <button
            type="button"
            key={item.id}
            onClick={() => setSelection(item.id)}
            aria-pressed={active === item.id}
          >
            <small>0{i + 1}</small>
            <span>{regions.find((p) => p.id === item.id)?.name}</span>
            <progress max={maximum} value={item.count} aria-label="Số chuyến" />
            <b>{item.count}</b>
          </button>
        ))}
        {!mapped && <p>Chưa có điểm đến khớp bản đồ Việt Nam.</p>}
        {total > mapped && <small>{total - mapped} chuyến ngoài bản đồ hoặc thiếu tọa độ</small>}
      </div>
    </section>
  );
}
