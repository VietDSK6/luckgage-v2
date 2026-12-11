import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { useChecklistRepository } from '@/data/repositories/ChecklistRepositoryProvider';
import { AppAvatar, AppAvatarStack } from '@/design/components/AppAvatar';
import { AppButton } from '@/design/components/AppButton';
import { AppListGroup, AppListRow } from '@/design/components/AppListRow';
import { AppProgressBar } from '@/design/components/AppProgressBar';
import { AppText } from '@/design/components/AppText';
import { BrandLuki } from '@/design/components/BrandLuki';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import type { AppTheme } from '@/design/tokens';
import { useAuth } from '@/features/auth/AuthProvider';
import { getChecklistProgress, type ChecklistProgress } from '@/features/checklist/domain/checklist';
import { findProvinceId } from '@/features/journeys/domain/journeys';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import { calendarDateFromLocalDate, calendarDay, formatDateRange, formatShortMonth, type CalendarDate } from './domain/calendarDate';
import {
  getTripDurationDays,
  getTripTimeline,
  groupTripsByTimeline,
  type Trip,
} from './domain/trip';
import { getShortPlaceName, getTripHeaderTitle } from './tripPresentation';

type TripSection = {
  key: 'current' | 'upcoming' | 'past';
  title: string;
  data: Trip[];
};

export function TripsHubScreen() {
  const repository = useTripRepository();
  const checklistRepository = useChecklistRepository();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { user } = useAuth();
  const { t } = useI18n();
  const { language } = usePreferences();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [heroProgress, setHeroProgress] = useState<ChecklistProgress | null>(null);
  const hasLoaded = useRef(false);
  const requestSequence = useRef(0);
  const today = calendarDateFromLocalDate(new Date());

  const loadTrips = useCallback(
    async (mode: 'initial' | 'refresh' | 'focus') => {
      const requestId = ++requestSequence.current;
      if (mode === 'initial') {
        setIsLoading(true);
      }
      if (mode === 'refresh') {
        setIsRefreshing(true);
      }

      try {
        const nextTrips = await repository.list();
        if (requestId !== requestSequence.current) {
          return;
        }
        setTrips(nextTrips);
        setHasError(false);
        hasLoaded.current = true;
        const groups = groupTripsByTimeline(nextTrips, calendarDateFromLocalDate(new Date()));
        const featuredTrip = groups.current[0] ?? groups.upcoming[0];
        setHeroProgress(null);
        if (featuredTrip) {
          void checklistRepository.getChecklist(featuredTrip.id)
            .then((categories) => {
              if (requestId === requestSequence.current) setHeroProgress(getChecklistProgress(categories));
            })
            .catch(() => {});
        }
      } catch {
        if (requestId === requestSequence.current) {
          setHasError(true);
        }
      } finally {
        if (requestId === requestSequence.current) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [checklistRepository, repository],
  );

  useFocusEffect(
    useCallback(() => {
      void loadTrips(hasLoaded.current ? 'focus' : 'initial');
      return () => {
        requestSequence.current += 1;
      };
    }, [loadTrips]),
  );

  const { heroTrip, journeys, sections } = useMemo(() => {
    const groups = groupTripsByTimeline(trips, today);
    const featuredTrip = groups.current[0] ?? groups.upcoming[0] ?? null;
    const sectionCandidates: TripSection[] = [
      { key: 'current', title: t('tripsCurrent'), data: groups.current },
      { key: 'upcoming', title: t('tripsUpcoming'), data: groups.upcoming },
      { key: 'past', title: t('tripsPast'), data: groups.past },
    ];

    // Started trips feed the journeys entry; provinces come from destination coordinates only.
    const started = [...groups.current, ...groups.past];
    const provinces = new Set(
      started
        .map((trip) => trip.destinationDetails)
        .map((details) =>
          details?.latitude != null && details.longitude != null ? findProvinceId(details.latitude, details.longitude) : null,
        )
        .filter((id): id is string => id !== null),
    );

    return {
      journeys: { trips: started.length, provinces: provinces.size },
      heroTrip: featuredTrip,
      sections: sectionCandidates
        .map((section) => ({
          ...section,
          data: featuredTrip
            ? section.data.filter((trip) => trip.id !== featuredTrip.id)
            : section.data,
        }))
        .filter((section) => section.data.length > 0),
    };
  }, [today, t, trips]);

  const firstName = user?.displayName.split(/\s+/)[0] ?? '';

  return (
    <SafeAreaView edges={['top', 'right', 'left']} style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <SectionList
        contentContainerStyle={styles.listContent}
        keyExtractor={(trip) => String(trip.id)}
        ListEmptyComponent={
          !isLoading && trips.length === 0 && !hasError ? (
            <EmptyJourney
              onCreate={() => router.push('/trip/new')}
              onExplore={() => router.push('/trip/suggestions')}
              onGuides={() => router.push('/trip/guides')}
              onJoin={() => router.push('/trip/join')}
              theme={theme}
            />
          ) : undefined
        }
        ListHeaderComponent={
          <View>
            <View style={styles.topRow}>
              <View style={styles.headingBlock}>
                {firstName ? (
                  <AppText numberOfLines={1} tone="muted" variant="bodySmall">
                    {t('tripsGreeting', { name: firstName })}
                  </AppText>
                ) : null}
                <AppText accessibilityRole="header" variant="display">
                  {t('tripsTitle')}
                </AppText>
              </View>
              <Pressable
                accessibilityLabel={t('profileOpen')}
                accessibilityRole="button"
                hitSlop={6}
                onPress={() => router.push('/profile')}
                style={({ pressed }) => (pressed ? styles.pressed : null)}>
                <AppAvatar name={user?.displayName} size={44} />
              </Pressable>
            </View>

            {isLoading ? <LoadingTrips theme={theme} /> : null}
            {hasError && trips.length === 0 ? <ErrorState onRetry={() => void loadTrips('initial')} /> : null}
            {heroTrip ? (
              <TripHeroCard
                checklistProgress={heroProgress}
                language={language}
                onPress={() => router.push(`/trip/${heroTrip.id}`)}
                theme={theme}
                today={today}
                trip={heroTrip}
              />
            ) : null}
            {trips.length > 0 ? (
              <View style={styles.tripActions}>
                <AppButton icon="create" label={t('tripsCreate')} onPress={() => router.push('/trip/new')} style={styles.tripAction} />
                <AppButton icon="join" label={t('tripsJoin')} onPress={() => router.push('/trip/join')} style={styles.tripAction} variant="secondary" />
              </View>
            ) : null}
            {hasError && trips.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void loadTrips('refresh')}
                style={[styles.inlineError, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.control }]}>
                <AppText tone="danger" variant="label">
                  {t('tripsLoadErrorBody')} · {t('commonRetry')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        }
        refreshControl={
          <RefreshControl
            colors={[theme.colors.primary]}
            onRefresh={() => void loadTrips('refresh')}
            refreshing={isRefreshing}
            tintColor={theme.colors.primary}
          />
        }
        renderItem={({ index, item, section }) => (
          <TripRow
            first={index === 0}
            language={language}
            last={index === section.data.length - 1}
            onPress={() => router.push(`/trip/${item.id}`)}
            theme={theme}
            today={today}
            trip={item}
          />
        )}
        renderSectionHeader={({ section }) => (
          <AppText accessibilityRole="header" style={styles.sectionTitle} variant="sectionTitle">
            {section.title}
          </AppText>
        )}
        ListFooterComponent={
          trips.length > 0 ? (
            <View>
              <AppText accessibilityRole="header" style={styles.sectionTitle} variant="sectionTitle">
                {t('tripsDiscoverTitle')}
              </AppText>
              <AppListGroup>
                {journeys.trips > 0 ? (
                  <AppListRow
                    icon="map"
                    onPress={() => router.push('/journeys')}
                    title={t('tripsJourneysRow')}
                    value={t('tripsJourneysValue', { provinces: journeys.provinces })}
                  />
                ) : null}
                <AppListRow icon="mapPin" iconTone="warm" onPress={() => router.push('/trip/suggestions')} title={t('tripsExplore')} />
                <AppListRow icon="book" onPress={() => router.push('/trip/guides')} title={t('guidesTitle')} />
              </AppListGroup>
            </View>
          ) : undefined
        }
        sections={sections}
        showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        style={styles.list}
      />
    </SafeAreaView>
  );
}

function timelineLabel(trip: Trip, today: CalendarDate, t: ReturnType<typeof useI18n>['t']): string | null {
  const timeline = getTripTimeline(trip, today);
  if (timeline.status === 'past') return null;
  if (timeline.status === 'startsToday') return t('tripStartsToday');
  if (timeline.status === 'inProgress') return t('tripInProgress');
  return t('tripStartsIn', { count: timeline.daysUntilStart });
}

function TripHeroCard({
  checklistProgress,
  language,
  onPress,
  theme,
  today,
  trip,
}: {
  checklistProgress: ChecklistProgress | null;
  language: 'vi' | 'en';
  onPress: () => void;
  theme: AppTheme;
  today: CalendarDate;
  trip: Trip;
}) {
  const { t } = useI18n();
  const title = getTripHeaderTitle(trip);
  const place = getShortPlaceName(trip.destination);
  const status = timelineLabel(trip, today, t);
  const meta = [place !== title ? place : null, formatDateRange(trip.startDate, trip.endDate, language, today)].filter(Boolean).join(' · ');
  const hasItems = checklistProgress !== null && checklistProgress.total > 0;

  return (
    <Pressable
      accessibilityLabel={[title, meta, status, hasItems ? t('tripReadinessProgress', { packed: checklistProgress.packed, total: checklistProgress.total }) : null].filter(Boolean).join(', ')}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.hero, { backgroundColor: theme.colors.hero, borderRadius: theme.radius.hero }, pressed ? styles.pressed : null]}>
      <View style={styles.heroTop}>
        {status ? (
          <View style={[styles.pill, { backgroundColor: theme.colors.heroTrack }]}>
            <AppText style={{ color: theme.colors.onHero }} variant="caption">{status}</AppText>
          </View>
        ) : <View />}
        <AppAvatarStack inverted names={trip.memberPreview.map((member) => member.displayName)} ringColor={theme.colors.hero} size={28} />
      </View>
      <AppText numberOfLines={2} style={[styles.heroTitle, { color: theme.colors.onHero }]} variant="screenTitle">
        {title}
      </AppText>
      <AppText numberOfLines={1} style={[styles.tabular, { color: theme.colors.onHeroMuted }]} variant="bodySmall">
        {meta}
      </AppText>
      <View style={styles.heroProgress}>
        <View style={styles.heroProgressLabels}>
          <AppText style={{ color: theme.colors.onHero }} variant="label">{t('tripReadinessTitle')}</AppText>
          <AppText style={[styles.tabular, { color: theme.colors.onHeroMuted }]} variant="label">
            {hasItems ? t('tripPackedShort', { packed: checklistProgress.packed, total: checklistProgress.total }) : t('tripNoItemsYet')}
          </AppText>
        </View>
        <AppProgressBar
          fillColor={theme.colors.onHero}
          trackColor={theme.colors.heroTrack}
          value={hasItems ? checklistProgress.packed / checklistProgress.total : 0}
        />
      </View>
    </Pressable>
  );
}

function TripRow({
  first,
  language,
  last,
  onPress,
  theme,
  today,
  trip,
}: {
  first: boolean;
  last: boolean;
  language: 'vi' | 'en';
  onPress: () => void;
  theme: AppTheme;
  today: CalendarDate;
  trip: Trip;
}) {
  const { t } = useI18n();
  const title = getTripHeaderTitle(trip);
  const place = getShortPlaceName(trip.destination);
  // The date tile already shows when it starts, so the subtitle says where and for how long.
  const subtitle = [
    place !== title ? place : null,
    t('tripDuration', { count: getTripDurationDays(trip) }),
    timelineLabel(trip, today, t),
  ].filter(Boolean).join(' · ');

  return (
    <View
      style={[
        styles.rowShell,
        { backgroundColor: theme.colors.surface },
        first ? { borderTopLeftRadius: theme.radius.panel, borderTopRightRadius: theme.radius.panel } : null,
        last ? { borderBottomLeftRadius: theme.radius.panel, borderBottomRightRadius: theme.radius.panel } : null,
      ]}>
      {!first ? <View style={[styles.rowDivider, { backgroundColor: theme.colors.outline }]} /> : null}
      <AppListRow
        leading={
          <View style={[styles.dateTile, { backgroundColor: theme.colors.surfaceMuted }]}>
            <AppText style={styles.dateMonth} tone="muted" variant="caption">{formatShortMonth(trip.startDate, language)}</AppText>
            <AppText style={styles.dateDay} variant="cardTitle">{calendarDay(trip.startDate)}</AppText>
          </View>
        }
        onPress={onPress}
        subtitle={subtitle}
        title={title}
      />
    </View>
  );
}

function EmptyJourney({
  onCreate,
  onExplore,
  onGuides,
  onJoin,
  theme,
}: {
  onCreate: () => void;
  onExplore: () => void;
  onGuides: () => void;
  onJoin: () => void;
  theme: AppTheme;
}) {
  const { t } = useI18n();

  return (
    <View style={styles.empty}>
      <View style={[styles.emptyStage, { backgroundColor: theme.colors.primarySoft }]}>
        <View style={[styles.emptySun, { backgroundColor: theme.colors.sun }]} />
        <BrandLuki width={128} />
      </View>
      <AppText accessibilityRole="header" style={styles.emptyTitle} variant="screenTitle">
        {t('tripsEmptyTitle')}
      </AppText>
      <AppText style={styles.emptyBody} tone="muted" variant="body">
        {t('tripsEmptyBody')}
      </AppText>
      <View style={styles.emptyActions}>
        <AppButton icon="create" label={t('tripsCreate')} onPress={onCreate} />
        <AppButton icon="join" label={t('tripsJoin')} onPress={onJoin} variant="secondary" />
      </View>
      <AppListGroup style={styles.emptyLinks}>
        <AppListRow icon="mapPin" iconTone="warm" onPress={onExplore} title={t('tripsExplore')} />
        <AppListRow icon="book" onPress={onGuides} title={t('guidesTitle')} />
      </AppListGroup>
    </View>
  );
}

function LoadingTrips({ theme }: { theme: AppTheme }) {
  const { t } = useI18n();

  return (
    <View accessibilityLabel={t('loading')} style={styles.loading}>
      <View style={[styles.loadingHero, { backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.hero }]} />
      <View style={[styles.loadingLine, { backgroundColor: theme.colors.surfaceMuted }]} />
      <View style={[styles.loadingLineShort, { backgroundColor: theme.colors.surfaceMuted }]} />
    </View>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();

  return (
    <View style={styles.error}>
      <AppText accessibilityRole="alert" variant="sectionTitle">{t('tripsLoadErrorTitle')}</AppText>
      <AppText tone="muted" variant="bodySmall">{t('tripsLoadErrorBody')}</AppText>
      <AppButton icon="retry" label={t('commonRetry')} onPress={onRetry} variant="secondary" />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  list: { flex: 1 },
  listContent: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40 },
  topRow: { minHeight: 64, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', gap: 16 },
  headingBlock: { flex: 1 },
  tripActions: { marginTop: 12, flexDirection: 'row', gap: 8 },
  tripAction: { flex: 1, paddingHorizontal: 8 },
  hero: { marginTop: 16, padding: 20, gap: 4 },
  heroTop: { minHeight: 32, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  heroTitle: { marginTop: 2 },
  heroProgress: { marginTop: 16, gap: 8 },
  heroProgressLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  tabular: { fontVariant: ['tabular-nums'] },
  sectionTitle: { marginTop: 28, marginBottom: 8, marginHorizontal: 4 },
  rowShell: { overflow: 'hidden' },
  rowDivider: { height: StyleSheet.hairlineWidth, marginLeft: 76 },
  dateTile: { width: 48, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dateMonth: { fontSize: 11, lineHeight: 14 },
  dateDay: { fontVariant: ['tabular-nums'] },
  empty: { marginTop: 24, alignItems: 'center' },
  emptyStage: { width: 168, height: 168, borderRadius: 84, alignItems: 'center', justifyContent: 'center' },
  emptySun: { position: 'absolute', top: 18, right: 22, width: 20, height: 20, borderRadius: 10 },
  emptyTitle: { marginTop: 24, textAlign: 'center' },
  emptyBody: { marginTop: 6, maxWidth: 320, textAlign: 'center' },
  emptyActions: { marginTop: 24, alignSelf: 'stretch', gap: 8 },
  emptyLinks: { marginTop: 24, alignSelf: 'stretch' },
  loading: { marginTop: 16, gap: 12 },
  loadingHero: { height: 188 },
  loadingLine: { height: 18, width: '72%', borderRadius: 9 },
  loadingLineShort: { height: 14, width: '48%', borderRadius: 7 },
  error: { marginTop: 24, gap: 10, alignItems: 'flex-start' },
  inlineError: { minHeight: 48, marginTop: 12, padding: 12, justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
