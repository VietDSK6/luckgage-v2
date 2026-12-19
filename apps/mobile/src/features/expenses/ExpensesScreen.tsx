import { radius, spacing } from '@/design/tokens';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useExpenseRepository } from '@/data/repositories/ExpenseRepositoryProvider';
import { useMembershipRepository } from '@/data/repositories/MembershipRepositoryProvider';
import { BrandLuki } from '@/design/components/BrandLuki';
import { AppButton } from '@/design/components/AppButton';
import { AppIcon } from '@/design/components/AppIcon';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { AppSectionHeader } from '@/design/components/AppSectionHeader';
import { AppText } from '@/design/components/AppText';
import { useAppFeedback } from '@/design/feedback/AppFeedbackProvider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useAuth } from '@/features/auth/AuthProvider';
import { calendarDateFromLocalDate, formatCalendarDate } from '@/features/trips/domain/calendarDate';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import {
  canEditExpense,
  formatMoney,
  getMyBalance,
  type Expense,
  type ExpenseTransfer,
  type TripExpenses,
} from './domain/expenses';

type LoadState = 'loading' | 'ready' | 'error';

export function ExpensesScreen({ tripId }: { tripId: string }) {
  const repository = useExpenseRepository();
  const membershipRepository = useMembershipRepository();
  const router = useRouter();
  const { user } = useAuth();
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const { language } = usePreferences();
  const { confirm, showToast } = useAppFeedback();
  const [state, setState] = useState<LoadState>('loading');
  const [ledger, setLedger] = useState<TripExpenses | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [memberNames, setMemberNames] = useState<Map<string, string>>(new Map());
  const [refreshing, setRefreshing] = useState(false);
  const [settling, setSettling] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async (refresh = false) => {
    const current = ++requestId.current;
    if (refresh) setRefreshing(true);
    try {
      const [nextLedger, members] = await Promise.all([
        repository.list(tripId),
        membershipRepository.listMembers(tripId),
      ]);
      if (current !== requestId.current) return;
      setLedger(nextLedger);
      setIsOwner(members.some((member) => member.userId === user?.id && member.role === 'owner'));
      setMemberNames(new Map(members.map((member) => [member.userId, member.displayName])));
      setState('ready');
    } catch {
      if (current === requestId.current && !refresh) setState('error');
    } finally {
      if (current === requestId.current) setRefreshing(false);
    }
  }, [membershipRepository, repository, tripId, user?.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  const names = useMemo(() => {
    const result = new Map(memberNames);
    for (const balance of ledger?.balances ?? []) {
      if (!result.has(balance.userId)) {
        result.set(balance.userId, t('expensesMemberLeft', { name: balance.displayName }));
      }
    }
    return result;
  }, [ledger, memberNames, t]);

  const nameOf = (userId: string, asObject = false) => (userId === user?.id ? t(asObject ? 'expensesYouObject' : 'expensesYou') : names.get(userId) ?? '—');

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/trip/${tripId}`);
  };

  const addExpense = () => router.push(`/trip/${tripId}/expenses/new`);

  const settle = async (transfer: ExpenseTransfer) => {
    const key = `${transfer.fromUserId}:${transfer.toUserId}`;
    if (settling) return;
    const approved = await confirm({
      title: t('expensesSettleTitle'),
      body: t('expensesSettleBody', {
        from: nameOf(transfer.fromUserId),
        to: nameOf(transfer.toUserId, true),
        amount: formatMoney(transfer.amount, language),
      }),
      cancelLabel: t('commonCancel'),
      confirmLabel: t('expensesSettleConfirm'),
    });
    if (!approved) return;
    setSettling(key);
    try {
      await repository.recordSettlement(tripId, {
        ...transfer,
        spentOn: calendarDateFromLocalDate(new Date()),
      });
      showToast({ message: t('expensesSettledToast'), tone: 'success' });
      await load(true);
    } catch {
      showToast({ message: t('expensesSettleError'), tone: 'warning' });
    } finally {
      setSettling(null);
    }
  };

  const openExpense = (expense: Expense) => {
    if (!canEditExpense(expense, user?.id, isOwner)) {
      showToast({ message: t('expensesNotEditable'), tone: 'info' });
      return;
    }
    router.push(`/trip/${tripId}/expenses/${expense.id}`);
  };

  if (state !== 'ready' || !ledger) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
        <AppPageHeader onBack={goBack} title={t('expensesTitle')} />
        <View style={styles.centerState}>
          {state === 'loading' ? <ActivityIndicator color={theme.colors.primary} /> : null}
          {state === 'error' ? (
            <>
              <BrandLuki pose="offline" width={120} />
              <AppText accessibilityRole="alert" style={styles.centerText} variant="cardTitle">{t('expensesLoadError')}</AppText>
              <AppButton label={t('commonRetry')} onPress={() => void load()} variant="secondary" />
            </>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  const myBalance = getMyBalance(ledger.balances, user?.id);
  const hasExpenses = ledger.expenses.length > 0;

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <AppPageHeader
        actionIcon="create"
        actionLabel={t('expensesAdd')}
        onAction={addExpense}
        onBack={goBack}
        title={t('expensesTitle')}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: theme.spacing.x4 }]}
        refreshControl={<RefreshControl onRefresh={() => void load(true)} refreshing={refreshing} tintColor={theme.colors.primary} />}
        showsVerticalScrollIndicator={false}>
        {!hasExpenses ? (
          <View style={[styles.empty, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.card }]}>
            <BrandLuki pose="wallet" width={130} />
            <AppText accessibilityRole="header" style={styles.centerText} variant="cardTitle">{t('expensesEmptyTitle')}</AppText>
            <AppText style={styles.centerText} tone="muted" variant="bodySmall">{t('expensesEmptyBody')}</AppText>
            <AppButton icon="create" label={t('expensesAdd')} onPress={addExpense} />
          </View>
        ) : (
          <>
            <View style={[styles.summary, { backgroundColor: theme.colors.hero, borderRadius: theme.radius.hero }]}>
              <AppText style={{ color: theme.colors.onHeroMuted }} variant="label">{t('expensesTotalLabel')}</AppText>
              <AppText accessibilityRole="header" style={[styles.total, { color: theme.colors.onHero }]} variant="metric">
                {formatMoney(ledger.totalSpent, language)}
              </AppText>
              <AppText style={{ color: theme.colors.onHero }} variant="bodyStrong">
                {myBalance.status === 'settled'
                  ? t('expensesYouAreSettled')
                  : t(myBalance.status === 'owed' ? 'expensesYouAreOwed' : 'expensesYouOwe', {
                      amount: formatMoney(myBalance.amount, language),
                    })}
              </AppText>
            </View>

            <View style={styles.section}>
              <AppSectionHeader title={t('expensesTransfersTitle')} />
              <View style={[styles.panel, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.panel }]}>
                {ledger.transfers.length === 0 ? (
                  <View style={styles.settledRow}>
                    <AppIcon color={theme.colors.success} name="check" size={20} strokeWidth={2.6} />
                    <AppText variant="bodyStrong">{t('expensesAllSettled')}</AppText>
                  </View>
                ) : (
                  ledger.transfers.map((transfer, index) => {
                    const key = `${transfer.fromUserId}:${transfer.toUserId}`;
                    return (
                      <View
                        key={key}
                        style={[
                          styles.transferRow,
                          index > 0 ? { borderTopWidth: 1, borderTopColor: theme.colors.outline } : null,
                        ]}>
                        <View style={styles.rowCopy}>
                          <AppText numberOfLines={2} variant="bodyStrong">
                            {t('expensesTransferRow', { from: nameOf(transfer.fromUserId), to: nameOf(transfer.toUserId, true) })}
                          </AppText>
                          <AppText style={styles.amount} tone="muted" variant="label">{formatMoney(transfer.amount, language)}</AppText>
                        </View>
                        <AppButton
                          icon="settle"
                          label={t('expensesMarkPaid')}
                          loading={settling === key}
                          onPress={() => void settle(transfer)}
                          size="sm"
                          variant="secondary"
                        />
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            <View style={styles.section}>
              <AppSectionHeader title={t('expensesListTitle')} />
              <View style={[styles.panel, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.panel }]}>
                {ledger.expenses.map((expense, index) => {
                  const settlement = expense.kind === 'settlement';
                  const title = settlement
                    ? t('expensesSettlementRow', {
                        from: nameOf(expense.paidByUserId),
                        to: nameOf(expense.shares[0]?.userId ?? '', true),
                      })
                    : expense.title ?? '';
                  return (
                    <Pressable
                      accessibilityHint={canEditExpense(expense, user?.id, isOwner) ? t('commonEdit') : undefined}
                      accessibilityRole="button"
                      key={expense.id}
                      onPress={() => openExpense(expense)}
                      style={({ pressed }) => [
                        styles.expenseRow,
                        index > 0 ? { borderTopWidth: 1, borderTopColor: theme.colors.outline } : null,
                        pressed ? styles.pressed : null,
                      ]}>
                      <View style={[styles.expenseIcon, { backgroundColor: settlement ? theme.colors.primarySoft : theme.colors.surfaceMuted }]}>
                        <AppIcon color={theme.colors.primary} name={settlement ? 'settle' : 'receipt'} size={20} />
                      </View>
                      <View style={styles.rowCopy}>
                        <AppText numberOfLines={2} variant="bodyStrong">{title}</AppText>
                        <AppText numberOfLines={2} tone="muted" variant="caption">
                          {settlement
                            ? formatCalendarDate(expense.spentOn, language)
                            : t('expensesPaidBy', {
                                name: nameOf(expense.paidByUserId),
                                date: formatCalendarDate(expense.spentOn, language),
                              })}
                        </AppText>
                      </View>
                      <AppText style={styles.amount} variant="bodyStrong">{formatMoney(expense.amount, language)}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingBottom: spacing.x12 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.x5, padding: spacing.x6 },
  centerText: { textAlign: 'center' },
  empty: { marginTop: spacing.x4, padding: spacing.x6, alignItems: 'center', gap: spacing.x3 },
  summary: { marginTop: spacing.x2, padding: spacing.x5, gap: spacing.x2 },
  total: { fontVariant: ['tabular-nums'] },
  section: { marginTop: spacing.x6, gap: spacing.x1 },
  panel: { overflow: 'hidden' },
  settledRow: { minHeight: 56, paddingHorizontal: spacing.x4, flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  transferRow: { minHeight: 72, paddingHorizontal: spacing.x4, paddingVertical: spacing.x3, flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  rowCopy: { flex: 1, gap: spacing.x1 / 2 },
  amount: { fontVariant: ['tabular-nums'] },
  expenseRow: { minHeight: 68, paddingHorizontal: spacing.x4, paddingVertical: spacing.x3, flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  expenseIcon: { width: 36, height: 36, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.68 },
});
