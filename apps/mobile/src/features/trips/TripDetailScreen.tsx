import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useChecklistRepository } from '@/data/repositories/ChecklistRepositoryProvider';
import { useExpenseRepository } from '@/data/repositories/ExpenseRepositoryProvider';
import {
  ReminderRepositoryError,
  type LocalReminder,
  type ReminderDaysBefore,
} from '@/data/repositories/ReminderRepository';
import { useReminderRepository } from '@/data/repositories/ReminderRepositoryProvider';
import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { useWeatherRepository } from '@/data/repositories/WeatherRepositoryProvider';
import { AppButton } from '@/design/components/AppButton';
import { AppAvatarStack } from '@/design/components/AppAvatar';
import { AppIcon, type AppIconName } from '@/design/components/AppIcon';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { AppProgressBar } from '@/design/components/AppProgressBar';
import { AppStatTile } from '@/design/components/AppStatTile';
import { AppText } from '@/design/components/AppText';
import { useAppFeedback } from '@/design/feedback/AppFeedbackProvider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import { useAuth } from '@/features/auth/AuthProvider';
import { getChecklistProgress, type ChecklistProgress } from '@/features/checklist/domain/checklist';
import { formatMoney, getMyBalance, type MyBalance } from '@/features/expenses/domain/expenses';
import { countUnpacked } from '@/features/quick-check/domain/quickCheck';
import { CalendarRepositoryError, type CalendarLink } from '@/data/repositories/CalendarRepository';
import { useCalendarRepository } from '@/data/repositories/CalendarRepositoryProvider';
import { WeatherStrip, type WeatherUiState } from '@/features/weather/WeatherStrip';
import { getTripStamp } from '@/features/journeys/tripStamp';
import { TripStampImage } from '@/features/journeys/TripStampImage';
import { calendarDateFromLocalDate, formatDateRange } from './domain/calendarDate';
import { getTripDurationDays, getTripTimeline, type Trip } from './domain/trip';
import { getTripHeaderTitle, tripTypeMessageKeys } from './tripPresentation';

export function TripDetailScreen({ tripId }: { tripId: string }) {
  const repository = useTripRepository();
  const checklistRepository = useChecklistRepository();
  const reminderRepository = useReminderRepository();
  const calendarRepository = useCalendarRepository();
  const expenseRepository = useExpenseRepository();
  const { user } = useAuth();
  const router = useRouter();
  const weatherRepository = useWeatherRepository();
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const { language } = usePreferences();
  const { choose, confirm, showToast } = useAppFeedback();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [checklistProgress, setChecklistProgress] = useState<ChecklistProgress>({
    packed: 0,
    total: 0,
    percentage: 0,
  });
  const [essentialUnpacked, setEssentialUnpacked] = useState<string[]>([]);
  const [unpackedCount, setUnpackedCount] = useState(0);
  const [calendarLink, setCalendarLink] = useState<CalendarLink | null>(null);
  const [calendarPending, setCalendarPending] = useState(false);
  const [state, setState] = useState<'loading' | 'content' | 'notFound' | 'error'>('loading');
  const [weatherState, setWeatherState] = useState<WeatherUiState>({ status: 'loading' });
  const [reminder, setReminder] = useState<LocalReminder | null>(null);
  const [reminderError, setReminderError] = useState<'permission' | 'date' | 'storage' | null>(null);
  const [pendingReminder, setPendingReminder] = useState<ReminderDaysBefore | 0 | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [expenseSummary, setExpenseSummary] = useState<{ total: number; count: number; mine: MyBalance } | null>(null);
  const requestSequence = useRef(0);

  const loadTrip = useCallback(async () => {
    const requestId = ++requestSequence.current;
    if (!tripId.trim()) {
      setState('notFound');
      return;
    }

    try {
      const [nextTrip, checklist] = await Promise.all([
        repository.getById(tripId),
        checklistRepository.getChecklist(tripId),
      ]);
      if (requestId !== requestSequence.current) {
        return;
      }
      if (!nextTrip) {
        // Deleted, or the user was removed from it: drop any calendar event this device created.
        void calendarRepository.remove(tripId);
        setState('notFound');
        return;
      }
      setTrip(nextTrip);
      void calendarRepository.sync(nextTrip).then((link) => {
        if (requestId === requestSequence.current) setCalendarLink(link);
      });
      setChecklistProgress(getChecklistProgress(checklist));
      setEssentialUnpacked(checklist.flatMap((category) => category.items)
        .filter((item) => item.isEssential && !item.isPacked).map((item) => item.name));
      setUnpackedCount(countUnpacked(checklist));
      setState('content');
      setWeatherState({ status: 'loading' });
      weatherRepository
        .getWeather(nextTrip, language)
        .then((forecast) => {
          if (requestId === requestSequence.current) {
            setWeatherState({ status: 'ready', forecast });
          }
        })
        .catch(() => {
          if (requestId === requestSequence.current) setWeatherState({ status: 'unavailable' });
        });
      // Shared costs are a summary line only; failing to load them never blocks the trip.
      expenseRepository
        .list(nextTrip.id)
        .then((ledger) => {
          if (requestId !== requestSequence.current) return;
          setExpenseSummary({
            total: ledger.totalSpent,
            count: ledger.expenses.length,
            mine: getMyBalance(ledger.balances, user?.id),
          });
        })
        .catch(() => {
          if (requestId === requestSequence.current) setExpenseSummary(null);
        });
      reminderRepository
        .get(nextTrip.id)
        .then((nextReminder) => {
          if (requestId === requestSequence.current) setReminder(nextReminder);
        })
        .catch(() => {
          if (requestId === requestSequence.current) setReminderError('storage');
        });
    } catch {
      if (requestId === requestSequence.current) {
        setState('error');
      }
    }
  }, [calendarRepository, checklistRepository, expenseRepository, language, reminderRepository, repository, tripId, user?.id, weatherRepository]);

  useFocusEffect(
    useCallback(() => {
      void loadTrip();
      return () => {
        requestSequence.current += 1;
      };
    }, [loadTrip]),
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const deleteTrip = async () => {
    setIsDeleting(true);
    setDeleteError(false);

    try {
      await reminderRepository.cancel(tripId).catch(() => undefined);
      await repository.delete(tripId);
      void calendarRepository.remove(tripId);
      router.replace('/');
    } catch {
      setDeleteError(true);
    } finally {
      setIsDeleting(false);
    }
  };

  const confirmDelete = async () => {
    const approved = await confirm({
      body: t('tripDeleteBody'),
      cancelLabel: t('commonKeep'),
      confirmLabel: t('commonDelete'),
      title: t('tripDeleteTitle'),
      tone: 'danger',
    });
    if (approved) await deleteTrip();
  };

  const openTripActions = async () => {
    if (!trip || trip.currentUserRole !== 'owner') return;
    const action = await choose({
      actions: [
        { icon: 'edit', id: 'edit', label: t('commonEdit') },
        { icon: 'minus', id: 'delete', label: t('commonDelete'), tone: 'danger' },
      ],
      cancelLabel: t('commonCancel'),
      title: getTripHeaderTitle(trip),
    });
    if (action === 'edit') router.push(`/trip/${trip.id}/edit`);
    if (action === 'delete') await confirmDelete();
  };

  const toggleCalendar = async () => {
    if (!trip || calendarPending) return;
    if (calendarLink) {
      const action = await choose({
        actions: [{ icon: 'minus', id: 'remove', label: t('calendarRemove'), tone: 'danger' }],
        cancelLabel: t('commonCancel'),
        title: t('calendarAdded'),
      });
      if (action !== 'remove') return;
      setCalendarPending(true);
      await calendarRepository.remove(trip.id);
      setCalendarLink(null);
      setCalendarPending(false);
      showToast({ message: t('calendarRemovedToast'), tone: 'success' });
      return;
    }
    setCalendarPending(true);
    try {
      setCalendarLink(await calendarRepository.add(trip));
      showToast({ message: t('calendarAddedToast'), tone: 'success' });
    } catch (error) {
      showToast({
        message: t(error instanceof CalendarRepositoryError && error.code === 'PERMISSION_DENIED' ? 'calendarPermissionDenied' : 'calendarError'),
        tone: 'warning',
      });
    } finally {
      setCalendarPending(false);
    }
  };

  const refreshWeather = async () => {
    if (!trip) return;
    setWeatherState({ status: 'loading' });
    try {
      const forecast = await weatherRepository.getWeather(trip, language, true);
      setWeatherState({ status: 'ready', forecast });
    } catch {
      setWeatherState({ status: 'unavailable' });
    }
  };

  const updateReminder = async (daysBefore: ReminderDaysBefore | 0) => {
    if (!trip || pendingReminder !== null) return;
    setPendingReminder(daysBefore);
    setReminderError(null);
    try {
      if (daysBefore === 0) {
        await reminderRepository.cancel(trip.id);
        setReminder(null);
      } else {
        setReminder(await reminderRepository.schedule(trip, daysBefore, language));
      }
    } catch (error) {
      setReminderError(
        error instanceof ReminderRepositoryError && error.code === 'PERMISSION_DENIED'
          ? 'permission'
          : error instanceof ReminderRepositoryError && error.code === 'INVALID_DATE'
            ? 'date'
            : 'storage',
      );
    } finally {
      setPendingReminder(null);
    }
  };

  if (state !== 'content' || !trip) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
        <AppPageHeader onBack={goBack} title={t('navTrips')} />
        <View style={styles.centerState}>
          {state === 'loading' ? <ActivityIndicator color={theme.colors.primary} /> : null}
          {state === 'notFound' ? (
            <Text accessibilityRole="alert" style={[styles.stateTitle, { color: theme.colors.ink }]}>
              {t('tripNotFound')}
            </Text>
          ) : null}
          {state === 'error' ? (
            <>
              <Text accessibilityRole="alert" style={[styles.stateTitle, { color: theme.colors.ink }]}>
                {t('tripLoadError')}
              </Text>
              <AppButton label={t('commonRetry')} onPress={() => void loadTrip()} variant="secondary" />
            </>
          ) : null}
          {state === 'notFound' ? (
            <AppButton label={t('commonBack')} onPress={goBack} variant="secondary" />
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  const today = calendarDateFromLocalDate(new Date());
  const timeline = getTripTimeline(trip, today);
  // The quick check is emphasised from three days before departure until the trip ends.
  const leavingSoon =
    timeline.status === 'startsToday' ||
    timeline.status === 'inProgress' ||
    (timeline.status === 'upcoming' && timeline.daysUntilStart <= 3);
  const status =
    timeline.status === 'startsToday'
      ? t('tripStartsToday')
      : timeline.status === 'inProgress'
        ? t('tripInProgress')
        : timeline.status === 'past'
          ? t('tripPast')
          : t('tripStartsIn', { count: timeline.daysUntilStart });
  const facts = [
    formatDateRange(trip.startDate, trip.endDate, language, today),
    t('tripDuration', { count: getTripDurationDays(trip) }),
    t(tripTypeMessageKeys[trip.tripType]),
  ].join(' · ');
  const hasItems = checklistProgress.total > 0;
  const canQuickCheck = unpackedCount > 0 && timeline.status !== 'past';
  const memberNames = trip.memberPreview.map((member) => member.displayName);
  const stamp = getTripStamp(trip);
  const expenseValue =
    expenseSummary && expenseSummary.count > 0 ? formatMoney(expenseSummary.total, language) : t('tripToolExpensesEmpty');

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <AppPageHeader
        actionIcon={trip.currentUserRole === 'owner' ? 'more' : undefined}
        actionLabel={trip.currentUserRole === 'owner' ? t('commonMore') : undefined}
        onAction={trip.currentUserRole === 'owner' ? () => void openTripActions() : undefined}
        onBack={goBack}
        title={getTripHeaderTitle(trip)}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryRow}>
          <View style={styles.summary}>
            <View style={[styles.statusPill, { backgroundColor: theme.colors.primarySoft }]}>
              <AppText tone="primary" variant="caption">{status}</AppText>
            </View>
            <AppText style={styles.tabular} variant="body">{facts}</AppText>
            <View style={styles.placeRow}>
              <AppIcon color={theme.colors.inkMuted} name="mapPin" size={15} />
              <AppText numberOfLines={2} style={styles.flex} tone="muted" variant="bodySmall">{trip.destination}</AppText>
            </View>
          </View>
          {stamp ? <TripStampImage rotate={-5} stamp={stamp} width={68} /> : null}
        </View>

        <View style={[styles.packing, { backgroundColor: theme.colors.hero, borderRadius: theme.radius.hero }]}>
          <View style={styles.packingHeader}>
            <AppText style={{ color: theme.colors.onHero }} variant="label">{t('tripReadinessTitle')}</AppText>
            {hasItems ? (
              <AppText style={[styles.tabular, { color: theme.colors.onHeroMuted }]} variant="label">{checklistProgress.percentage}%</AppText>
            ) : null}
          </View>
          <AppText style={{ color: theme.colors.onHero }} variant="metric">
            {hasItems ? t('tripPackedShort', { packed: checklistProgress.packed, total: checklistProgress.total }) : t('tripNoItemsYet')}
          </AppText>
          <AppProgressBar fillColor={theme.colors.onHero} trackColor={theme.colors.heroTrack} value={checklistProgress.percentage / 100} />
          {essentialUnpacked.length > 0 ? (
            <AppText numberOfLines={2} style={{ color: theme.colors.onHeroMuted }} variant="bodySmall">
              {t('quickCheckEssentials', { items: essentialUnpacked.slice(0, 3).join(' · ') })}
            </AppText>
          ) : null}
          <View style={styles.packingActions}>
            {canQuickCheck && leavingSoon ? (
              <HeroButton filled icon="checklist" label={t('quickCheckTitle')} onPress={() => router.push(`/trip/${trip.id}/quick-check`)} />
            ) : null}
            <HeroButton filled={!(canQuickCheck && leavingSoon)} icon="arrowRight" label={t('tripChecklistAction')} onPress={() => router.push(`/trip/${trip.id}/checklist`)} />
            {canQuickCheck && !leavingSoon ? (
              <HeroButton icon="checklist" label={t('quickCheckTitle')} onPress={() => router.push(`/trip/${trip.id}/quick-check`)} />
            ) : null}
          </View>
        </View>

        <View style={styles.grid}>
          <View style={styles.gridRow}>
            <AppStatTile
              icon="luggage"
              label={t('tripToolPacking')}
              onPress={() => router.push(`/trip/${trip.id}/packing-studio`)}
              value={t('tripToolPackingValue')}
            />
            <AppStatTile
              accessory={<AppAvatarStack names={memberNames} ringColor={theme.colors.surface} size={24} />}
              icon="group"
              label={t('tripToolMembers')}
              onPress={() => router.push(`/trip/${trip.id}/members`)}
              value={t('tripToolMembersValue', { count: memberNames.length })}
            />
          </View>
          <View style={styles.gridRow}>
            <AppStatTile icon="wallet" label={t('tripToolExpenses')} onPress={() => router.push(`/trip/${trip.id}/expenses`)} value={expenseValue} />
            <AppStatTile
              accessory={calendarPending ? <ActivityIndicator color={theme.colors.primary} size="small" /> : undefined}
              icon={calendarLink ? 'check' : 'calendar'}
              label={t('tripToolCalendar')}
              onPress={() => void toggleCalendar()}
              value={calendarLink ? t('tripToolCalendarOn') : t('tripToolCalendarOff')}
            />
          </View>
        </View>

        <View style={styles.section}>
          <AppText accessibilityRole="header" style={styles.sectionTitle} variant="sectionTitle">{t('weatherTitle')}</AppText>
          <WeatherStrip onRefresh={() => void refreshWeather()} state={weatherState} />
        </View>

        <View style={styles.section}>
          <AppText accessibilityRole="header" style={styles.sectionTitle} variant="sectionTitle">{t('reminderTitle')}</AppText>
          <View style={styles.reminderOptions}>
            {(
              [
                [0, 'reminderOff'],
                [1, 'reminderOneDay'],
                [3, 'reminderThreeDays'],
              ] as const
            ).map(([value, labelKey]) => {
              const selected = value === 0 ? reminder === null : reminder?.daysBefore === value;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ busy: pendingReminder === value, selected }}
                  disabled={pendingReminder !== null}
                  key={value}
                  onPress={() => void updateReminder(value)}
                  style={({ pressed }) => [
                    styles.reminderOption,
                    {
                      borderRadius: theme.radius.pill,
                      backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
                    },
                    pressed ? styles.pressed : null,
                  ]}>
                  {pendingReminder === value ? <ActivityIndicator color={selected ? theme.colors.onPrimary : theme.colors.primary} size="small" /> : null}
                  <AppText style={{ color: selected ? theme.colors.onPrimary : theme.colors.ink }} variant="label">{t(labelKey)}</AppText>
                </Pressable>
              );
            })}
          </View>
          {reminder ? (
            <AppText style={styles.reminderNote} tone="muted" variant="bodySmall">
              {t('reminderScheduled', { date: formatReminderDate(reminder.scheduledFor, language) })}
            </AppText>
          ) : null}
          {reminderError ? (
            <AppText accessibilityRole="alert" style={styles.reminderNote} tone="danger" variant="bodySmall">
              {t(
                reminderError === 'permission'
                  ? 'reminderPermissionDenied'
                  : reminderError === 'date'
                    ? 'reminderDateError'
                    : 'reminderSaveError',
              )}
            </AppText>
          ) : null}
        </View>

        {trip.note ? (
          <View style={styles.section}>
            <AppText accessibilityRole="header" style={styles.sectionTitle} variant="sectionTitle">{t('tripNotesTitle')}</AppText>
            <View style={[styles.note, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.panel }]}>
              <AppText variant="body">{trip.note}</AppText>
            </View>
          </View>
        ) : null}

        {deleteError ? (
          <AppText accessibilityRole="alert" style={styles.deleteError} tone="danger" variant="label">{t('tripDeleteError')}</AppText>
        ) : null}
        {isDeleting ? <ActivityIndicator color={theme.colors.danger} style={styles.deleting} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function HeroButton({ filled = false, icon, label, onPress }: { filled?: boolean; icon: AppIconName; label: string; onPress: () => void }) {
  const { theme } = useAppTheme();
  const color = filled ? theme.colors.hero : theme.colors.onHero;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.heroButton,
        { backgroundColor: filled ? theme.colors.onHero : theme.colors.heroTrack, borderRadius: theme.radius.control },
        pressed ? styles.pressed : null,
      ]}>
      <AppText numberOfLines={1} style={{ color }} variant="label">{label}</AppText>
      <AppIcon color={color} name={icon} size={17} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 48 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  stateTitle: { fontSize: 20, lineHeight: 27, fontWeight: '600', textAlign: 'center' },
  summaryRow: { paddingHorizontal: 4, paddingTop: 4, flexDirection: 'row', alignItems: 'center', gap: 12 },
  summary: { flex: 1, gap: 6, alignItems: 'flex-start' },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  placeRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabular: { fontVariant: ['tabular-nums'] },
  packing: { marginTop: 16, padding: 20, gap: 10 },
  packingHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  packingActions: { marginTop: 6, flexDirection: 'row', gap: 8 },
  heroButton: { flex: 1, minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  grid: { marginTop: 12, gap: 12 },
  gridRow: { flexDirection: 'row', gap: 12 },
  section: { marginTop: 28 },
  sectionTitle: { marginBottom: 10, marginHorizontal: 4 },
  reminderOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reminderOption: { minHeight: 40, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  reminderNote: { marginTop: 8, marginHorizontal: 4 },
  note: { padding: 16 },
  pressed: { opacity: 0.75 },
  deleteError: { marginTop: 24 },
  deleting: { marginTop: 24 },
});

function formatReminderDate(timestamp: number, language: 'vi' | 'en'): string {
  return new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp));
}
