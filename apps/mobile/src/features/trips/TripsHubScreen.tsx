import { TravelAvatar } from '@/features/discover/TravelUI';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { useChecklistRepository } from '@/data/repositories/ChecklistRepositoryProvider';
import { useTripSuggestionsRepository } from '@/data/repositories/TripSuggestionsRepositoryProvider';
import { SuggestionCarousel } from '@/features/trip-suggestions/SuggestionCarousel';
import type { TripSuggestion } from '@/features/trip-suggestions/domain/tripSuggestion';
import { AppAvatarStack } from '@/design/components/AppAvatar';
import { AppIcon } from '@/design/components/AppIcon';
import { AppButton } from '@/design/components/AppButton';
import { AppListGroup, AppListRow } from '@/design/components/AppListRow';
import { AppProgressBar } from '@/design/components/AppProgressBar';
import { AppText } from '@/design/components/AppText';
import { BrandLuki } from '@/design/components/BrandLuki';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { spacing, radius, type AppTheme } from '@/design/tokens';
import { TravelTicketDivider } from '@/design/components/TravelTicketDivider';
import { useAuth } from '@/features/auth/AuthProvider';
import { getChecklistProgress, type ChecklistProgress } from '@/features/checklist/domain/checklist';
import { findProvinceId } from '@/features/journeys/domain/journeys';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import { calendarDateFromLocalDate, formatDateRange, type CalendarDate } from './domain/calendarDate';
import { groupTripsByTimeline, type Trip } from './domain/trip';
import { getShortPlaceName, getTripHeaderTitle } from './tripPresentation';
import { TripListRow, tripTimelineLabel } from './TripListRow';
import { getTripStamp } from '@/features/journeys/tripStamp';
import { TripStampImage } from '@/features/journeys/TripStampImage';

type TripSection = {
  key: 'current' | 'upcoming';
  title: string;
  data: Trip[];
};

export function TripsHubScreen() {
  const repository = useTripRepository();
  const checklistRepository = useChecklistRepository();
  const suggestionsRepository = useTripSuggestionsRepository();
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
  const [heroProgressFailed, setHeroProgressFailed] = useState(false);
  const [suggestions, setSuggestions] = useState<TripSuggestion[]>([]);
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
        setHeroProgressFailed(false);
        if (featuredTrip) {
          void checklistRepository.getChecklist(featuredTrip.id)
            .then((categories) => {
              if (requestId === requestSequence.current) setHeroProgress(getChecklistProgress(categories));
            })
            .catch(() => { if (requestId === requestSequence.current) setHeroProgressFailed(true); });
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
      // Photo ideas are optional; a failure just leaves the text row in their place.
      suggestionsRepository
        .list(language)
        .then(setSuggestions)
        .catch(() => setSuggestions([]));
      return () => {
        requestSequence.current += 1;
      };
    }, [language, loadTrips, suggestionsRepository]),
  );

  const { heroTrip, journeys, pastCount, sections } = useMemo(() => {
    const groups = groupTripsByTimeline(trips, today);
    const featuredTrip = groups.current[0] ?? groups.upcoming[0] ?? null;
    const sectionCandidates: TripSection[] = [
      { key: 'current', title: t('tripsCurrent'), data: groups.current },
      { key: 'upcoming', title: t('tripsUpcoming'), data: groups.upcoming },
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
      // Finished trips live on their own screen so the hub stays about what is ahead.
      pastCount: groups.past.length,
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

  const displayName = user?.displayName.trim() ?? '';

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
                {displayName ? (
                  <AppText numberOfLines={1} tone="muted" variant="bodySmall">
                    {t('tripsGreeting', { name: displayName })}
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
                <TravelAvatar size={44} />
              </Pressable>
            </View>

            {isLoading ? <LoadingTrips theme={theme} /> : null}
            {hasError && trips.length === 0 ? <ErrorState onRetry={() => void loadTrips('initial')} /> : null}
            {heroTrip ? (
              <TripHeroCard
                checklistProgress={heroProgress}
                progressFailed={heroProgressFailed}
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
          <TripListRow
            first={index === 0}
            language={language}
            last={index === section.data.length - 1}
            onPress={() => router.push(`/trip/${item.id}`)}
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
              {pastCount > 0 || journeys.trips > 0 ? (
                <AppListGroup style={styles.pastGroup}>
                  {pastCount > 0 ? <AppListRow
                    icon="calendar"
                    onPress={() => router.push('/past-trips')}
                    title={t('tripsPast')}
                    value={t('tripsPastCount', { count: pastCount })}
                  /> : null}
                  {journeys.trips > 0 ? <AppListRow
                    icon="map"
                    onPress={() => router.push('/journeys')}
                    title={t('tripsJourneysRow')}
                    value={t('tripsStampCount', { count: journeys.provinces })}
                  /> : null}
                </AppListGroup>
              ) : null}
              <AppText accessibilityRole="header" style={styles.sectionTitle} variant="sectionTitle">
                {t('tripsDiscoverTitle')}
              </AppText>
              {suggestions.length > 0 ? (
                <SuggestionCarousel items={suggestions.slice(0, 8)} onOpen={(slug) => router.push(`/trip/suggestions/${slug}`)} />
              ) : null}
              <AppListGroup style={suggestions.length > 0 ? styles.discoverLinks : undefined}>
                <AppListRow
                  icon="mapPin"
                  onPress={() => router.push('/trip/suggestions')}
                  title={t('tripsExplore')}
                  value={suggestions.length > 0 ? t('tripsSuggestionCount', { count: suggestions.length }) : undefined}
                />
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

function TripHeroCard({
  checklistProgress,
  progressFailed,
  language,
  onPress,
  theme,
  today,
  trip,
}: {
  checklistProgress: ChecklistProgress | null;
  progressFailed: boolean;
  language: 'vi' | 'en';
  onPress: () => void;
  theme: AppTheme;
  today: CalendarDate;
  trip: Trip;
}) {
  const { t } = useI18n();
  const title = getTripHeaderTitle(trip);
  const place = getShortPlaceName(trip.destination);
  const status = tripTimelineLabel(trip, today, t);
  const meta = [place !== title ? place : null, formatDateRange(trip.startDate, trip.endDate, language, today)].filter(Boolean).join(' · ');
  const hasItems = checklistProgress !== null && checklistProgress.total > 0;
  const readiness = checklistProgress === null
    ? t(progressFailed ? 'tripToolUnavailable' : 'tripToolLoading')
    : !hasItems ? t('tripPackingStart')
    : checklistProgress.packed === checklistProgress.total ? t('checklistReadyTitle')
    : t('tripRemaining', { count: checklistProgress.total - checklistProgress.packed });
  const stamp = getTripStamp(trip);

  return (
    <Pressable
      accessibilityLabel={[title, meta, status, hasItems ? t('tripReadinessProgress', { packed: checklistProgress.packed, total: checklistProgress.total }) : null].filter(Boolean).join(', ')}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.hero, { backgroundColor: theme.colors.hero, borderRadius: theme.radius.hero }, pressed ? styles.pressed : null]}>
      <View style={styles.heroTop}>
        {status ? (
          <View style={[styles.pill, { backgroundColor: theme.colors.heroControl }]}>
            <AppText style={{ color: theme.colors.onHero }} variant="caption">{status}</AppText>
          </View>
        ) : <View />}
        <AppAvatarStack inverted names={trip.memberPreview.map((member) => member.displayName)} ringColor={theme.colors.hero} size={28} />
      </View>
      <View style={styles.heroBody}>
        <View style={styles.heroCopy}>
          <AppText numberOfLines={2} style={[styles.heroTitle, { color: theme.colors.onHero }]} variant="ticketTitle">
            {title}
          </AppText>
          <AppText numberOfLines={2} style={[styles.tabular, { color: theme.colors.onHeroMuted }]} variant="bodySmall">
            {meta}
          </AppText>
        </View>
        {stamp ? <TripStampImage rotate={6} stamp={stamp} width={80} /> : null}
      </View>
      <TravelTicketDivider />
      <View style={styles.heroProgress}>
        <View style={styles.heroProgressLabels}>
          <AppText style={[styles.heroStatus, { color: theme.colors.onHero }]} variant="cardTitle">{readiness}</AppText>
          <AppText style={[styles.tabular, { color: theme.colors.onHeroMuted }]} variant="label">
            {hasItems ? t('tripPackedShort', { packed: checklistProgress.packed, total: checklistProgress.total }) : ''}
          </AppText>
        </View>
        {hasItems ? <AppProgressBar
          fillColor={theme.colors.sun}
          trackColor={theme.colors.heroTrack}
          value={checklistProgress.packed / checklistProgress.total}
        /> : null}
      </View>
      <View style={styles.heroOpen}><AppText style={{ color: theme.colors.onHero }} variant="label">{t('tripsHeroAction')}</AppText><AppIcon name="arrowRight" color={theme.colors.sun} size={20} /></View>
    </Pressable>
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
        <BrandLuki pose="wave" width={124} />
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
        <AppListRow icon="mapPin" onPress={onExplore} title={t('tripsExplore')} />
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
      <BrandLuki pose="offline" width={112} />
      <AppText accessibilityRole="alert" variant="sectionTitle">{t('tripsLoadErrorTitle')}</AppText>
      <AppText tone="muted" variant="bodySmall">{t('tripsLoadErrorBody')}</AppText>
      <AppButton icon="retry" label={t('commonRetry')} onPress={onRetry} variant="secondary" />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  list: { flex: 1 },
  listContent: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: spacing.x4, paddingTop: spacing.x3, paddingBottom: spacing.x10 },
  topRow: { minHeight: 64, paddingHorizontal: spacing.x1, flexDirection: 'row', alignItems: 'center', gap: spacing.x4 },
  headingBlock: { flex: 1 },
  tripActions: { marginTop: spacing.x3, flexDirection: 'row', gap: spacing.x2 },
  tripAction: { flex: 1, paddingHorizontal: spacing.x2 },
  hero: { marginTop: spacing.x4, padding: spacing.x5, gap: spacing.x3, overflow: 'hidden' },
  heroStatus: { flex: 1 },
  heroOpen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.x1 },
  heroTop: { minHeight: 32, marginBottom: spacing.x2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { flexShrink: 1, paddingHorizontal: spacing.x3, paddingVertical: spacing.x1, borderRadius: radius.pill },
  heroTitle: { marginTop: spacing.x1 / 2 },
  heroBody: { flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  heroCopy: { flex: 1, gap: spacing.x1 },
  heroProgress: { gap: spacing.x2 },
  heroProgressLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.x3 },
  tabular: { fontVariant: ['tabular-nums'] },
  sectionTitle: { marginTop: spacing.x7, marginBottom: spacing.x2, marginHorizontal: spacing.x1 },
  pastGroup: { marginTop: spacing.x6 },
  discoverLinks: { marginTop: spacing.x3 },
  empty: { marginTop: spacing.x6, alignItems: 'center' },
  emptyStage: { width: 168, height: 168, borderRadius: 84, alignItems: 'center', justifyContent: 'center' },
  emptySun: { position: 'absolute', top: 18, right: 22, width: 20, height: 20, borderRadius: radius.control },
  emptyTitle: { marginTop: spacing.x6, textAlign: 'center' },
  emptyBody: { marginTop: spacing.x2, maxWidth: 320, textAlign: 'center' },
  emptyActions: { marginTop: spacing.x6, alignSelf: 'stretch', gap: spacing.x2 },
  emptyLinks: { marginTop: spacing.x6, alignSelf: 'stretch' },
  loading: { marginTop: spacing.x4, gap: spacing.x3 },
  loadingHero: { height: 188 },
  loadingLine: { height: 18, width: '72%', borderRadius: 9 },
  loadingLineShort: { height: 14, width: '48%', borderRadius: 7 },
  error: { marginTop: spacing.x6, gap: spacing.x3, alignItems: 'flex-start' },
  inlineError: { minHeight: 48, marginTop: spacing.x3, padding: spacing.x3, justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
