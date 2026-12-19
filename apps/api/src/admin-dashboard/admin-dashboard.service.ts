import { Inject, Injectable } from '@nestjs/common';

import { dateToCalendarDate } from '../common/calendar-date.js';
import { findProvinceId } from '../common/vietnam-map.js';
import { PrismaService } from '../database/prisma.service.js';
import { ContentStatus, TripMemberRole, UserStatus } from '../generated/prisma/enums.js';
import type { AdminDashboardDto, TravelDayDto } from './admin-dashboard.dto.js';

const DAY = 86_400_000;
const VIETNAM_OFFSET = 7 * 3_600_000;

export function dailyActivity(today: Date, rows: TravelDayDto[]) {
  const lookup = new Map(rows.map((row) => [row.date, row]));
  return Array.from({ length: 90 }, (_, i) => {
    const date = dateToCalendarDate(new Date(today.getTime() - (89 - i) * DAY));
    return lookup.get(date) ?? { date, users: 0, trips: 0 };
  });
}

@Injectable()
export class AdminDashboardService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getSummary(): Promise<AdminDashboardDto> {
    const now = new Date();
    const today = new Date(dateToCalendarDate(new Date(now.getTime() + VIETNAM_OFFSET)));
    const since = new Date(today.getTime() - VIETNAM_OFFSET - 89 * DAY);
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalTrips,
      activeTrips,
      joinsLast7Days,
      publishedPackingRules,
      publishedTripSuggestions,
      publishedGuides,
      activity,
      locations,
      departures,
      recent,
    ] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
      this.prisma.trip.count(),
      this.prisma.trip.count({ where: { startDate: { lte: today }, endDate: { gte: today } } }),
      this.prisma.tripMember.count({
        where: {
          joinedAt: { gte: new Date(now.getTime() - 7 * DAY) },
          role: TripMemberRole.MEMBER,
          removedAt: null,
        },
      }),
      this.prisma.packingRule.count({ where: { status: ContentStatus.PUBLISHED } }),
      this.prisma.tripSuggestion.count({ where: { status: ContentStatus.PUBLISHED } }),
      this.prisma.guide.count({ where: { status: ContentStatus.PUBLISHED } }),
      this.prisma.$queryRaw<TravelDayDto[]>`
          SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS date,
                 count(*) FILTER (WHERE account)::int AS users,
                 count(*) FILTER (WHERE NOT account)::int AS trips
          FROM (SELECT created_at, true AS account FROM users WHERE created_at >= ${since}
                UNION ALL SELECT created_at, false FROM trips WHERE created_at >= ${since}) activity
          GROUP BY 1`,
      this.prisma.trip.groupBy({
        by: ['latitude', 'longitude'],
        _count: { _all: true },
        where: {
          latitude: { not: null },
          longitude: { not: null },
          OR: [{ countryCode: 'VN' }, { countryCode: null }],
        },
      }),
      this.prisma.$queryRaw<AdminDashboardDto['departures']>`
          SELECT t.destination_label AS destination, to_char(t.start_date,'YYYY-MM-DD') AS date,
            (SELECT count(*)::int FROM trip_members m WHERE m.trip_id=t.id AND removed_at IS NULL) AS members,
            count(i.id) FILTER (WHERE i.is_packed)::int AS packed, count(i.id)::int AS total
          FROM (SELECT id, start_date, destination_label FROM trips WHERE start_date >= ${today}::date
                ORDER BY start_date, id LIMIT 5) t
          LEFT JOIN checklist_categories c ON c.trip_id=t.id
          LEFT JOIN checklist_items i ON i.category_id=c.id
          GROUP BY t.id, t.destination_label, t.start_date ORDER BY t.start_date, t.id`,
      this.prisma.$queryRaw<
        Array<{
          id: string;
          title: string;
          image: string;
          section: 'guides' | 'trip-suggestions';
          published: Date;
        }>
      >`
          SELECT id, title_vi AS title, cover_url AS image, 'guides' AS section, published_at AS published
          FROM guides WHERE status='PUBLISHED' AND published_at IS NOT NULL
          UNION ALL
          SELECT id, title_vi, image_url, 'trip-suggestions', published_at
          FROM trip_suggestions WHERE status='PUBLISHED' AND published_at IS NOT NULL
          ORDER BY published DESC, id LIMIT 3`,
    ]);
    const counts = new Map<string, number>();
    for (const place of locations) {
      const id = findProvinceId(Number(place.latitude), Number(place.longitude));
      if (id) counts.set(id, (counts.get(id) ?? 0) + place._count._all);
    }
    return {
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalTrips,
      activeTrips,
      joinsLast7Days,
      publishedPackingRules,
      publishedTripSuggestions,
      publishedGuides,
      departures,
      recent: recent.map(({ published, ...story }) => ({ ...story, publishedAt: published.toISOString() })),
      days: dailyActivity(today, activity),
      provinces: Array.from(counts, ([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
      generatedAt: now.toISOString(),
    };
  }
}
