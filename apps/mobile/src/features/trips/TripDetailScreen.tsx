import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useChecklistRepository } from '@/data/repositories/ChecklistRepositoryProvider';
import { useMembershipRepository } from '@/data/repositories/MembershipRepositoryProvider';
import { useExpenseRepository } from '@/data/repositories/ExpenseRepositoryProvider';
import {
  ReminderRepositoryError,
  type LocalReminder,
  type ReminderDaysBefore,
} from '@/data/repositories/ReminderRepository';
import { useReminderRepository } from '@/data/repositories/ReminderRepositoryProvider';
import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { useWeatherRepository } from '@/data/repositories/WeatherRepositoryProvider';
import { PlayfulLuki } from '@/features/discover/TravelUI';
import { tripMood } from '@/features/discover/travel';
import { AppButton } from '@/design/components/AppButton';
import { AppAvatarStack } from '@/design/components/AppAvatar';
import { AppIcon, type AppIconName } from '@/design/components/AppIcon';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { AppProgressBar } from '@/design/components/AppProgressBar';
import { TravelTicketDivider } from '@/design/components/TravelTicketDivider';
import { spacing, radius } from '@/design/tokens';
import { AppStatTile } from '@/design/components/AppStatTile';
import { AppText } from '@/design/components/AppText';
import { useAppFeedback } from '@/design/feedback/AppFeedbackProvider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import { useAuth } from '@/features/auth/AuthProvider';
import { getChecklistProgress, type ChecklistCategory } from '@/features/checklist/domain/checklist';
import { formatMoney, getMyBalance, type MyBalance } from '@/features/expenses/domain/expenses';
import { buildQuickCheckQueue, countUnpacked } from '@/features/quick-check/domain/quickCheck';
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
  const membershipRepository = useMembershipRepository();
  const { user } = useAuth();
  const router = useRouter();
  const weatherRepository = useWeatherRepository();
  const { theme } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stackActions = width < 360 || fontScale > 1.15;
  const { t } = useI18n();
  const { language } = usePreferences();
  const { choose, confirm, showToast } = useAppFeedback();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [categories, setCategories] = useState<ChecklistCategory[]>([]);
  const [packingItemId, setPackingItemId] = useState<string | null>(null);
  const packingLock = useRef(false);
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
  const [memberList, setMemberList] = useState<string[] | null>(null);
  const [membersFailed, setMembersFailed] = useState(false);
  const [expenseStatus, setExpenseStatus] = useState<'loading' | 'ready' | 'error'>('loading');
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
      setCategories(checklist);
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
      setMemberList(null);
      setMembersFailed(false);
      membershipRepository.listMembers(nextTrip.id).then((members) => {
        if (requestId === requestSequence.current) setMemberList(members.map((member) => member.displayName));
      }).catch(() => {
        if (requestId === requestSequence.current) setMembersFailed(true);
      });
      // Shared costs are a summary line only; failing to load them never blocks the trip.
      setExpenseStatus('loading');
      setExpenseSummary(null);
      expenseRepository
        .list(nextTrip.id)
        .then((ledger) => {
          if (requestId !== requestSequence.current) return;
          setExpenseStatus('ready');
          setExpenseSummary({
            total: ledger.totalSpent,
            count: ledger.expenses.length,
            mine: getMyBalance(ledger.balances, user?.id),
          });
        })
        .catch(() => {
          if (requestId === requestSequence.current) setExpenseStatus('error');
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
  }, [calendarRepository, checklistRepository, expenseRepository, language, membershipRepository, reminderRepository, repository, tripId, user?.id, weatherRepository]);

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

  const packFromDetail = async (itemId: string) => {
    if (packingLock.current) return;
    packingLock.current = true;
    setPackingItemId(itemId);
    const epoch = requestSequence.current;
    try {
      await checklistRepository.setItemPacked(itemId, true);
      const packedCategories = categories.map((category) => ({
        ...category,
        items: category.items.map((item) => item.id === itemId ? { ...item, isPacked: true } : item),
      }));
      if (epoch !== requestSequence.current) return;
      setCategories(packedCategories);
      showToast({ message: t(countUnpacked(packedCategories) === 0 ? 'checklistReadyTitle' : 'tripItemPacked'), tone: 'success' });
    } catch {
      if (epoch !== requestSequence.current) return;
      showToast({ message: t('checklistMutationError'), tone: 'danger' });
      await loadTrip();
    } finally {
      packingLock.current = false;
      setPackingItemId(null);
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
  const checklistProgress = getChecklistProgress(categories);
  const unpackedCount = countUnpacked(categories);
  const essentials = categories.flatMap((category) => category.items).filter((item) => item.isEssential && !item.isPacked);
  const essentialUnpacked = essentials.map((item) => item.name);
  const priorityItems = buildQuickCheckQueue(categories, user?.id ?? null).slice(0, 3);
  const hasItems = checklistProgress.total > 0;
  const canQuickCheck = unpackedCount > 0 && timeline.status !== 'past';
  const memberNames = memberList ?? trip.memberPreview.map((member) => member.displayName);
  const stamp = getTripStamp(trip);
  const expenseValue = expenseStatus !== 'ready'
    ? t(expenseStatus === 'loading' ? 'tripToolLoading' : 'tripToolUnavailable')
    : expenseSummary && expenseSummary.count > 0 ? formatMoney(expenseSummary.total, language) : t('tripToolExpensesEmpty');
  const mine = expenseStatus === 'ready' && expenseSummary?.count ? expenseSummary.mine : undefined;
  const expenseBalance = mine?.status === 'settled' ? t('tripExpenseSettledShort') : mine
    ? t(mine.status === 'owed' ? 'tripExpenseOwedShort' : 'tripExpenseOwesShort', { amount: formatMoney(mine.amount, language) }) : undefined;
  const forecast = weatherState.status === 'ready' ? weatherState.forecast : undefined;
  const mood = tripMood(trip.tripType, checklistProgress.packed, checklistProgress.total, forecast?.rainChancePercent, forecast?.highTemperatureCelsius);
  const ready = hasItems && unpackedCount === 0;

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
              <AppText style={styles.flex} tone="muted" variant="bodySmall">{trip.destination}</AppText>
            </View>
          </View>
          {stamp ? <TripStampImage rotate={-5} stamp={stamp} width={80} /> : null}
        </View>

        <View style={[styles.packing, { backgroundColor: theme.colors.hero, borderRadius: theme.radius.hero }]}>
          <View style={styles.packingHeader}>
            <AppText style={{ color: theme.colors.onHero }} variant="label">{hasItems ? t('tripPackedShort', { packed: checklistProgress.packed, total: checklistProgress.total }) : t('tripReadinessTitle')}</AppText>
            {ready ? <AppText style={[styles.tabular, { color: theme.colors.onHeroMuted }]} variant="label">100%</AppText> : null}
          </View>
          <View style={styles.readinessRow}>
            <AppText style={{ color: theme.colors.onHero, flex: 1 }} variant="metric">{ready ? t('checklistReadyTitle') : hasItems ? t('tripRemaining', { count: unpackedCount }) : t('tripPackingStart')}</AppText>
            <PlayfulLuki {...mood} width={stackActions ? 56 : 76} />
          </View>
          {hasItems ? <AppProgressBar fillColor={theme.colors.sun} trackColor={theme.colors.heroTrack} value={checklistProgress.percentage / 100} /> : null}
          {essentialUnpacked.length > 0 ? (
            <AppText style={{ color: theme.colors.onHeroMuted }} variant="bodySmall">
              {t('quickCheckEssentials', { items: essentialUnpacked.slice(0, 3).join(' · ') })}
            </AppText>
          ) : null}
          <TravelTicketDivider />
          <View style={[styles.packingActions, stackActions && styles.stackedActions]}>
            {!hasItems ? <HeroButton filled icon="luggage" label={t('packingTitle')} onPress={() => router.push(`/trip/${trip.id}/packing-studio`)} /> : null}
            {canQuickCheck && leavingSoon ? (
              <HeroButton filled icon="checklist" disabled={packingItemId !== null} label={t('quickCheckTitle')} onPress={() => router.push(`/trip/${trip.id}/quick-check`)} />
            ) : null}
            <HeroButton filled={hasItems && !(canQuickCheck && leavingSoon)} icon="arrowRight" disabled={packingItemId !== null} label={t('tripChecklistAction')} onPress={() => router.push(`/trip/${trip.id}/checklist`)} />
            {canQuickCheck && !leavingSoon ? (
              <HeroButton icon="checklist" disabled={packingItemId !== null} label={t('quickCheckTitle')} onPress={() => router.push(`/trip/${trip.id}/quick-check`)} />
            ) : null}
          </View>
        </View>

        {canQuickCheck ? (
          <View style={[styles.priorityGroup, { backgroundColor: theme.colors.surface }]}>
            <AppText accessibilityRole="header" variant="sectionTitle" style={styles.priorityHeading}>{t('tripPriorityTitle')}</AppText>
            {priorityItems.map(({ item, categoryName }, index) => (
              <Pressable
                key={item.id}
                accessibilityRole="checkbox"
                accessibilityLabel={t('checklistItemUnpackedLabel', { name: item.name, quantity: item.quantity })}
                accessibilityState={{ checked: false, busy: packingItemId === item.id, disabled: packingItemId !== null }}
                disabled={packingItemId !== null}
                onPress={() => void packFromDetail(item.id)}
                style={({ pressed }) => [styles.priorityRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.outline }, pressed && { backgroundColor: theme.colors.surfaceMuted }]}>
                <View style={[styles.priorityCheck, { borderColor: theme.colors.outlineStrong }]}>
                  {packingItemId === item.id ? <ActivityIndicator color={theme.colors.primary} size="small" /> : null}
                </View>
                <View style={styles.priorityCopy}>
                  <AppText variant="bodyStrong">{item.name}{item.quantity > 1 ? ` ×${item.quantity}` : ''}</AppText>
                  <AppText variant="caption" tone={item.isEssential ? 'primary' : 'muted'}>{[item.isEssential ? t('quickCheckEssentialBadge') : categoryName, user?.id && item.assignedToUserId === user.id ? t('quickCheckMineBadge') : null].filter(Boolean).join(' · ')}</AppText>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.grid}>
          <View style={[styles.gridRow, stackActions && styles.stackedActions]}>
            <AppStatTile
              icon="luggage"
              label={t('tripToolPacking')}
              onPress={() => router.push(`/trip/${trip.id}/packing-studio`)}
              value={t(weatherState.status === 'ready' ? 'tripToolPackingValue' : 'tripToolPackingGeneral')}
            />
            <AppStatTile
              accessory={<AppAvatarStack names={memberNames} ringColor={theme.colors.surface} size={24} />}
              icon="group"
              label={t('tripToolMembers')}
              onPress={() => router.push(`/trip/${trip.id}/members`)}
              value={memberList ? t('tripToolMembersValue', { count: memberList.length }) : t(membersFailed ? 'tripToolUnavailable' : 'tripToolLoading')}
            />
          </View>
          <View style={[styles.gridRow, stackActions && styles.stackedActions]}>
            <AppStatTile icon="wallet" label={t('tripToolExpenses')} onPress={() => router.push(`/trip/${trip.id}/expenses`)} value={expenseValue} detail={expenseBalance} />
            <AppStatTile
              accessory={calendarPending ? <ActivityIndicator color={theme.colors.primary} size="small" /> : undefined}
              icon={calendarLink ? 'check' : 'calendar'}
              label={t('tripToolCalendar')}
              onPress={() => void toggleCalendar()}
              value={calendarLink ? t('tripToolCalendarOn') : t('tripToolCalendarOff')}
            />
          </View>
          <View style={[styles.gridRow, stackActions && styles.stackedActions]}>
            <AppStatTile icon="join" label={t('boardingPass')} value={trip.currentUserRole==='owner'?t('membersInviteTitle'):status} onPress={() => router.push(`/trip/${trip.id}/pass`)} />
            <AppStatTile icon="checklist" label="Travel Bingo" value={language==='vi'?'9 thử thách':'9 challenges'} onPress={() => router.push(`/trip/${trip.id}/bingo`)} />
          </View>
          {timeline.status !== 'upcoming' && <AppButton icon="camera" label="Luckgage Wrapped" variant="secondary" onPress={()=>router.push({pathname:'/wrapped',params:{tripId:trip.id}})} />}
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

function HeroButton({ disabled = false, filled = false, icon, label, onPress }: { disabled?: boolean; filled?: boolean; icon: AppIconName; label: string; onPress: () => void }) {
  const { theme } = useAppTheme();
  const color = filled ? theme.colors.hero : theme.colors.onHero;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.heroButton,
        disabled && { opacity: 0.6 },
        { backgroundColor: filled ? theme.colors.onHero : theme.colors.heroControl, borderRadius: theme.radius.control },
        pressed ? styles.pressed : null,
      ]}>
      <AppText style={{ color, flexShrink: 1, textAlign: 'center' }} variant="label">{label}</AppText>
      <AppIcon color={color} name={icon} size={17} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: spacing.x4, paddingBottom: spacing.x12 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.x5, padding: spacing.x6 },
  stateTitle: { fontSize: 20, lineHeight: 27, fontWeight: '600', textAlign: 'center' },
  summaryRow: { paddingHorizontal: spacing.x1, paddingTop: spacing.x1, flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  summary: { flex: 1, gap: spacing.x2, alignItems: 'flex-start' },
  statusPill: { paddingHorizontal: spacing.x3, paddingVertical: spacing.x1, borderRadius: radius.pill },
  placeRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: spacing.x2 },
  tabular: { fontVariant: ['tabular-nums'] },
  packing: { marginTop: spacing.x4, padding: spacing.x5, gap: spacing.x3, overflow: 'hidden' },
  packingHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  packingActions: { flexDirection: 'row', gap: spacing.x2 },
  stackedActions: { flexDirection: 'column' },
  heroButton: { flexGrow: 1, flexBasis: 0, minHeight: 48, paddingVertical: spacing.x2, paddingHorizontal: spacing.x2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.x2 },
  readinessRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.x2 },
  priorityGroup: { marginTop: spacing.x3, borderRadius: radius.card, paddingHorizontal: spacing.x4, overflow: 'hidden' },
  priorityHeading: { paddingTop: spacing.x3, paddingBottom: spacing.x2 },
  priorityRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.x3, paddingVertical: spacing.x2 },
  priorityCheck: { width: 24, height: 24, borderRadius: radius.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  priorityCopy: { flex: 1, gap: spacing.x1 },
  grid: { marginTop: spacing.x3, gap: spacing.x3 },
  gridRow: { flexDirection: 'row', gap: spacing.x3 },
  section: { marginTop: spacing.x7 },
  sectionTitle: { marginBottom: spacing.x3, marginHorizontal: spacing.x1 },
  reminderOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.x2 },
  reminderOption: { minHeight: 48, paddingHorizontal: spacing.x4, flexDirection: 'row', alignItems: 'center', gap: spacing.x2 },
  reminderNote: { marginTop: spacing.x2, marginHorizontal: spacing.x1 },
  note: { padding: spacing.x4 },
  pressed: { opacity: 0.75 },
  deleteError: { marginTop: spacing.x6 },
  deleting: { marginTop: spacing.x6 },
});

function formatReminderDate(timestamp: number, language: 'vi' | 'en'): string {
  return new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp));
}
