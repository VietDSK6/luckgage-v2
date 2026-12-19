import { radius, spacing } from '@/design/tokens';
import { StyleSheet, View } from 'react-native';

import { AppListRow } from '@/design/components/AppListRow';
import { AppText } from '@/design/components/AppText';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';

import { getTripStamp } from '@/features/journeys/tripStamp';
import { TripStampImage } from '@/features/journeys/TripStampImage';

import { calendarDay, formatDateRange, formatShortMonth, type CalendarDate } from './domain/calendarDate';
import { getTripDurationDays, getTripTimeline, type Trip } from './domain/trip';
import { getShortPlaceName, getTripHeaderTitle } from './tripPresentation';

/** Countdown or in-progress label; past trips get none because their section already says so. */
export function tripTimelineLabel(trip: Trip, today: CalendarDate, t: ReturnType<typeof useI18n>['t']): string | null {
  const timeline = getTripTimeline(trip, today);
  if (timeline.status === 'past') return null;
  if (timeline.status === 'startsToday') return t('tripStartsToday');
  if (timeline.status === 'inProgress') return t('tripInProgress');
  return t('tripStartsIn', { count: timeline.daysUntilStart });
}

/** One trip inside a grouped list: date tile, name, then where and for how long. */
export function TripListRow({
  first,
  language,
  last,
  onPress,
  today,
  trip,
}: {
  first: boolean;
  last: boolean;
  language: 'vi' | 'en';
  onPress: () => void;
  today: CalendarDate;
  trip: Trip;
}) {
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const title = getTripHeaderTitle(trip);
  const place = getShortPlaceName(trip.destination);
  // Finished trips show their province stamp like a collection, so the date moves into the text;
  // otherwise the date tile already shows when it starts and the text says where and how long.
  const stamp = getTripTimeline(trip, today).status === 'past' ? getTripStamp(trip) : null;
  const subtitle = [
    place !== title ? place : null,
    stamp ? formatDateRange(trip.startDate, trip.endDate, language, today) : t('tripDuration', { count: getTripDurationDays(trip) }),
    tripTimelineLabel(trip, today, t),
  ].filter(Boolean).join(' · ');

  return (
    <View
      style={[
        styles.shell,
        { backgroundColor: theme.colors.surface },
        first ? { borderTopLeftRadius: theme.radius.panel, borderTopRightRadius: theme.radius.panel } : null,
        last ? { borderBottomLeftRadius: theme.radius.panel, borderBottomRightRadius: theme.radius.panel } : null,
      ]}>
      {!first ? <View style={[styles.divider, { backgroundColor: theme.colors.outline }]} /> : null}
      <AppListRow
        leading={
          stamp ? (
            <View style={styles.stampSlot}>
              <TripStampImage stamp={stamp} width={42} />
            </View>
          ) : (
          <View style={[styles.dateTile, { backgroundColor: theme.colors.surfaceMuted }]}>
            <AppText style={styles.dateMonth} tone="muted" variant="caption">{formatShortMonth(trip.startDate, language)}</AppText>
            <AppText style={styles.dateDay} variant="cardTitle">{calendarDay(trip.startDate)}</AppText>
          </View>
          )
        }
        onPress={onPress}
        subtitle={subtitle}
        title={title}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.x19 },
  dateTile: { width: 48, height: 52, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  dateMonth: { fontSize: 11, lineHeight: 14 },
  dateDay: { fontVariant: ['tabular-nums'] },
  stampSlot: { width: 48, alignItems: 'center' },
});
