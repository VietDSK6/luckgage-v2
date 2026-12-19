import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CircleAlert, PlaneTakeoff, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { ApiError } from '@/api/ApiClient';
import { adminDataApi } from '@/api/adminDataApi';
import { useSessionAwareError } from '@/app/auth/useSessionAwareError';

import { TravelMap } from './TravelMap';
import { ActivityChart } from './ActivityChart';
import { ContentImage } from '../content/ContentImage';
import './dashboard.css';

export function DashboardPage() {
  const summary = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: ({ signal }) => adminDataApi.getDashboard(signal),
  });
  useSessionAwareError(summary.error);

  if (summary.isPending) return <DashboardSkeleton />;
  if (summary.isError) {
    return (
      <DashboardError
        error={summary.error}
        isRetrying={summary.isFetching}
        onRetry={() => void summary.refetch()}
      />
    );
  }

  const data = summary.data;
  if (!data.days || !data.provinces || !data.departures) {
    return (
      <section className="data-error">
        <h2>Máy chủ cần cập nhật</h2>
        <p>Chưa có dữ liệu cho bản đồ và lịch khởi hành.</p>
        <button className="button button--secondary" onClick={() => void summary.refetch()}>
          Tải lại
        </button>
      </section>
    );
  }
  return (
    <div className="dashboard-page">
      <section className="dashboard-intro" aria-labelledby="dashboard-title">
        <div>
          <h2 id="dashboard-title">Tổng quan hệ thống</h2>
          <p className="dashboard-timestamp">
            Cập nhật <time dateTime={data.generatedAt}>{formatDateTime(data.generatedAt)}</time>
          </p>
        </div>
        <button
          aria-label="Làm mới dashboard"
          className="button button--quiet"
          disabled={summary.isFetching}
          onClick={() => void summary.refetch()}
          type="button"
        >
          <RefreshCw className={summary.isFetching ? 'spin' : undefined} size={16} />
          Làm mới
        </button>
      </section>

      <section className="flight-ledger" aria-label="Chỉ số hệ thống">
        <Link to="/trips">
          <span>Chuyến đi</span>
          <Counter key={data.totalTrips} count={data.totalTrips} />
          <small>{data.activeTrips} đang diễn ra</small>
        </Link>
        <Link to="/users">
          <span>Tài khoản</span>
          <Counter key={data.totalUsers} count={data.totalUsers} />
          <small>{data.suspendedUsers} đang tạm khóa</small>
        </Link>
        <Link to="/trips">
          <span>Lượt tham gia</span>
          <Counter key={data.joinsLast7Days} count={data.joinsLast7Days} />
          <small>Trong 7 ngày qua</small>
        </Link>
        <Link to="/guides">
          <span>Cẩm nang</span>
          <Counter key={data.publishedGuides} count={data.publishedGuides} />
          <small>Đã xuất bản</small>
        </Link>
      </section>
      <div className="flight-grid">
        <TravelMap provinces={data.provinces} total={data.totalTrips} />
        <ActivityChart days={data.days} />
        <section className="flight-panel flight-board">
          <header>
            <h3>
              <PlaneTakeoff size={20} /> Lịch khởi hành
            </h3>
            <Link to="/trips">
              Tất cả <ArrowRight size={16} />
            </Link>
          </header>
          {data.departures.length ? (
            data.departures.map((trip, i) => (
              <div key={i} className="flight-row">
                <time dateTime={trip.date}>
                  {trip.date.slice(8)}/{trip.date.slice(5, 7)}
                </time>
                <div>
                  <strong>{trip.destination}</strong>
                  <small>{trip.members} thành viên</small>
                </div>
                {trip.total ? (
                  <div className="flight-meter">
                    <small>
                      {trip.packed === trip.total ? 'Đủ đồ' : trip.packed + '/' + trip.total + ' món'}
                    </small>
                    <progress value={trip.packed} max={trip.total} aria-label="Tiến độ xếp đồ" />
                  </div>
                ) : (
                  <small>Chưa có danh sách</small>
                )}
              </div>
            ))
          ) : (
            <p>Chưa có chuyến khởi hành từ hôm nay.</p>
          )}
        </section>
      </div>
      {data.recent?.length > 0 && (
        <section className="flight-panel">
          <h3>Vừa xuất bản</h3>
          <div className="flight-publications">
            {data.recent.map((story) => (
              <Link key={story.id} to={'/' + story.section + '/' + story.id}>
                <ContentImage src={story.image} alt="" className="flight-cover" />
                <span>
                  <small>
                    {story.section === 'guides' ? 'Cẩm nang' : 'Gợi ý'} · {formatDateTime(story.publishedAt)}
                  </small>
                  {story.title}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <nav className="flight-links" aria-label="Nội dung đã xuất bản">
        <strong>Đã xuất bản</strong>
        <Link to="/packing-rules">
          {data.publishedPackingRules} quy tắc hành lý <ArrowRight size={16} />
        </Link>
        <Link to="/trip-suggestions">
          {data.publishedTripSuggestions} gợi ý chuyến đi <ArrowRight size={16} />
        </Link>
        <Link to="/guides">
          {data.publishedGuides} cẩm nang <ArrowRight size={16} />
        </Link>
      </nav>
    </div>
  );
}

function Counter({ count }: { count: number }) {
  const [value, setValue] = useState(count);
  useEffect(() => {
    if (
      !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      const start = performance.now();
      let frame = requestAnimationFrame(tick);
      function tick(now: number) {
        const ratio = Math.min(1, Math.max(0, now - start) / 480);
        setValue(Math.round(count * (1 - (1 - ratio) ** 3)));
        if (ratio < 1) frame = requestAnimationFrame(tick);
      }
      return () => cancelAnimationFrame(frame);
    }
  }, [count]);
  return <strong>{value.toLocaleString('vi-VN')}</strong>;
}

function DashboardSkeleton() {
  return (
    <div aria-label="Đang tải dashboard" className="dashboard-skeleton" role="status">
      <span className="skeleton skeleton--title" />
      <div className="dashboard-grid">
        <span className="skeleton skeleton--ledger" />
        <span className="skeleton skeleton--ledger" />
        <span className="skeleton skeleton--ledger" />
      </div>
    </div>
  );
}

function DashboardError({
  error,
  isRetrying,
  onRetry,
}: {
  error: Error;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  const apiError = error instanceof ApiError ? error : null;
  return (
    <section className="data-error" aria-labelledby="dashboard-error-title">
      <CircleAlert aria-hidden="true" size={28} />
      <h2 id="dashboard-error-title">Chưa tải được dữ liệu tổng quan</h2>
      <p>{apiError?.detail ?? 'Kiểm tra kết nối rồi thử lại.'}</p>
      {apiError?.requestId ? <small>Request ID: {apiError.requestId}</small> : null}
      <button className="button button--primary" disabled={isRetrying} onClick={onRetry} type="button">
        <RefreshCw size={16} /> {isRetrying ? 'Đang tải lại…' : 'Tải lại'}
      </button>
    </section>
  );
}

function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}
