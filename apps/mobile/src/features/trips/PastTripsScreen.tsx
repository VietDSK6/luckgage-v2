import { spacing } from '@/design/tokens';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { BrandLuki } from '@/design/components/BrandLuki';
import { AppButton } from '@/design/components/AppButton';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { AppText } from '@/design/components/AppText';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import { calendarDateFromLocalDate } from './domain/calendarDate';
import { groupTripsByTimeline, groupTripsByYear, type Trip } from './domain/trip';
import { TripListRow } from './TripListRow';

type LoadState = 'loading' | 'ready' | 'error';

/** Every finished trip, newest first and grouped by year, so the hub only carries what is ahead. */
export function PastTripsScreen() {
  const repository = useTripRepository();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const { language } = usePreferences();
  const [state, setState] = useState<LoadState>('loading');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const requestId = useRef(0);
  const today = calendarDateFromLocalDate(new Date());

  const load = useCallback(async (refresh = false) => {
    const current = ++requestId.current;
    if (refresh) setRefreshing(true);
    try {
      const next = await repository.list();
      if (current !== requestId.current) return;
      setTrips(next);
      setState('ready');
    } catch {
      if (current === requestId.current && !refresh) setState('error');
    } finally {
      if (current === requestId.current) setRefreshing(false);
    }
  }, [repository]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  const sections = useMemo(
    () =>
      groupTripsByYear(groupTripsByTimeline(trips, today).past).map(({ year, trips: data }) => ({
        title: String(year),
        count: data.length,
        data,
      })),
    [today, trips],
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <AppPageHeader onBack={goBack} title={t('tripsPast')} />
      {state === 'loading' ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      ) : state === 'error' ? (
        <View style={styles.center}>
          <BrandLuki pose="offline" width={120} />
          <AppText accessibilityRole="alert" style={styles.centerText} variant="sectionTitle">{t('tripsLoadErrorTitle')}</AppText>
          <AppButton icon="retry" label={t('commonRetry')} onPress={() => void load()} variant="secondary" />
        </View>
      ) : (
        <SectionList
          contentContainerStyle={styles.content}
          keyExtractor={(trip) => trip.id}
          ListEmptyComponent={
            <View style={styles.empty}>
              <BrandLuki pose="rest" width={110} />
              <AppText style={styles.centerText} tone="muted" variant="body">{t('tripsPastEmpty')}</AppText>
            </View>
          }
          refreshControl={
            <RefreshControl
              colors={[theme.colors.primary]}
              onRefresh={() => void load(true)}
              refreshing={refreshing}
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
            <View style={styles.sectionHeader}>
              <AppText accessibilityRole="header" variant="sectionTitle">{section.title}</AppText>
              <AppText style={styles.tabular} tone="muted" variant="bodySmall">
                {t('tripsPastCount', { count: section.count })}
              </AppText>
            </View>
          )}
          sections={sections}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: spacing.x4, paddingBottom: spacing.x10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.x4, padding: spacing.x6 },
  centerText: { textAlign: 'center' },
  sectionHeader: { marginTop: spacing.x5, marginBottom: spacing.x2, marginHorizontal: spacing.x1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  tabular: { fontVariant: ['tabular-nums'] },
  empty: { marginTop: spacing.x10, alignItems: 'center', gap: spacing.x3 },
});
