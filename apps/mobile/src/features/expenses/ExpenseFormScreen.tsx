import { spacing } from '@/design/tokens';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExpenseRepositoryError } from '@/data/repositories/ExpenseRepository';
import { useExpenseRepository } from '@/data/repositories/ExpenseRepositoryProvider';
import { useMembershipRepository } from '@/data/repositories/MembershipRepositoryProvider';
import { AppButton } from '@/design/components/AppButton';
import { AppIcon } from '@/design/components/AppIcon';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { AppText } from '@/design/components/AppText';
import { useAppFeedback } from '@/design/feedback/AppFeedbackProvider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { AuthTextField } from '@/features/auth/AuthTextField';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  calendarDateFromLocalDate,
  calendarDateToLocalDate,
  formatCalendarDate,
  type CalendarDate,
} from '@/features/trips/domain/calendarDate';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';
import { isReceiptScanSupported, scanReceipt, type ReceiptSource } from '@/platform/receipts/receiptScanner';

import {
  formatMoney,
  formatMoneyInput,
  parseMoneyInput,
  previewShare,
  type Expense,
} from './domain/expenses';
import { readReceipt, titleAfterScan } from './domain/receipt';

type Person = { userId: string; name: string; left: boolean };
type FormData =
  | { kind: 'new'; people: Person[] }
  | { kind: 'edit'; people: Person[]; expense: Expense }
  | { kind: 'notFound' };
type FormErrors = { title?: boolean; amount?: boolean; split?: boolean };

export function ExpenseFormScreen({ tripId, expenseId }: { tripId: string; expenseId?: string }) {
  const repository = useExpenseRepository();
  const membershipRepository = useMembershipRepository();
  const router = useRouter();
  const { user } = useAuth();
  const currentUserId = user?.id;
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const { language } = usePreferences();
  const { choose, confirm, showToast } = useAppFeedback();
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'notFound'>('loading');
  const [people, setPeople] = useState<Person[]>([]);
  const [existing, setExisting] = useState<Expense | null>(null);
  const [title, setTitle] = useState('');
  // Raw digits only; separators are added for display in the current language.
  const [amountDigits, setAmountDigits] = useState('');
  const [paidByUserId, setPaidByUserId] = useState('');
  const [participants, setParticipants] = useState<string[]>([]);
  const [spentOn, setSpentOn] = useState<CalendarDate>(calendarDateFromLocalDate(new Date()));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scannedTitle, setScannedTitle] = useState<string | null>(null);
  const canScan = !expenseId && isReceiptScanSupported();

  const fetchForm = useCallback(async (): Promise<FormData> => {
    const [members, ledger] = await Promise.all([
      membershipRepository.listMembers(tripId),
      expenseId ? repository.list(tripId) : Promise.resolve(null),
    ]);
    const active: Person[] = members.map((member) => ({ userId: member.userId, name: member.displayName, left: false }));
    if (!expenseId || !ledger) return { kind: 'new', people: active };
    const expense = ledger.expenses.find((candidate) => candidate.id === expenseId);
    if (!expense) return { kind: 'notFound' };
    // People who left the trip can stay on an expense they were already part of.
    const known = new Set(active.map((person) => person.userId));
    const names = new Map(ledger.balances.map((balance) => [balance.userId, balance.displayName]));
    const departed = [...new Set([expense.paidByUserId, ...expense.shares.map((share) => share.userId)])]
      .filter((userId) => !known.has(userId))
      .map((userId) => ({ userId, name: names.get(userId) ?? '—', left: true }));
    return { kind: 'edit', people: [...active, ...departed], expense };
  }, [expenseId, membershipRepository, repository, tripId]);

  const applyForm = useCallback((data: FormData) => {
    if (data.kind === 'notFound') {
      setState('notFound');
      return;
    }
    setPeople(data.people);
    if (data.kind === 'new') {
      setPaidByUserId(currentUserId ?? data.people[0]?.userId ?? '');
      setParticipants(data.people.map((person) => person.userId));
    } else {
      const { expense } = data;
      setExisting(expense);
      setTitle(expense.title ?? '');
      setAmountDigits(String(expense.amount));
      setPaidByUserId(expense.paidByUserId);
      setParticipants(expense.shares.map((share) => share.userId));
      setSpentOn(expense.spentOn);
      setNote(expense.note ?? '');
    }
    setState('ready');
  }, [currentUserId]);

  const reload = useCallback(() => {
    setState('loading');
    fetchForm().then(applyForm, () => setState('error'));
  }, [applyForm, fetchForm]);

  useEffect(() => {
    let active = true;
    fetchForm().then(
      (data) => {
        if (active) applyForm(data);
      },
      () => {
        if (active) setState('error');
      },
    );
    return () => {
      active = false;
    };
  }, [applyForm, fetchForm]);

  const isSettlement = existing?.kind === 'settlement';
  const amount = parseMoneyInput(amountDigits);
  const share = previewShare(amount, participants.length);
  const nameOf = useMemo(() => {
    const names = new Map(
      people.map((person) => [person.userId, person.left ? t('expensesMemberLeft', { name: person.name }) : person.name]),
    );
    return (userId: string, asObject = false) =>
      userId === currentUserId ? t(asObject ? 'expensesYouObject' : 'expensesYou') : names.get(userId) ?? '—';
  }, [currentUserId, people, t]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/trip/${tripId}/expenses`);
  };

  const toggleParticipant = (userId: string) => {
    setErrors((current) => ({ ...current, split: false }));
    setParticipants((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId],
    );
  };

  const allSelected = people.length > 0 && people.every((person) => participants.includes(person.userId));

  const handleDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS !== 'ios') setShowDatePicker(false);
    if (event.type === 'dismissed' || !selected) return;
    setSpentOn(calendarDateFromLocalDate(selected));
  };

  const save = async () => {
    if (saving) return;
    const nextErrors: FormErrors = {
      title: !isSettlement && title.trim().length === 0,
      amount: amount === null,
      split: !isSettlement && participants.length === 0,
    };
    setErrors(nextErrors);
    setSaveError(null);
    if (nextErrors.title || nextErrors.amount || nextErrors.split || amount === null) {
      showToast({ message: t(nextErrors.title ? 'expenseTitleRequired' : nextErrors.amount ? 'expenseAmountInvalid' : 'expenseSplitRequired'), tone: 'warning' });
      return;
    }
    const draft = {
      title: title.trim(),
      amount,
      paidByUserId,
      participantUserIds: participants,
      spentOn,
      note: note.trim() || null,
    };
    setSaving(true);
    try {
      if (existing) await repository.update(existing, draft);
      else await repository.create(tripId, draft);
      showToast({ message: t('expenseSavedToast'), tone: 'success' });
      goBack();
    } catch (error) {
      if (error instanceof ExpenseRepositoryError && error.code === 'CONFLICT') {
        showToast({ message: t('expenseConflict'), tone: 'warning' });
        reload();
      } else if (error instanceof ExpenseRepositoryError && error.code === 'INVALID_MEMBER') {
        setSaveError(t('expenseMemberInvalid'));
      } else {
        setSaveError(t('expenseSaveError'));
      }
    } finally {
      setSaving(false);
    }
  };

  // Fills only what the photo could tell; the user still reviews and saves the form.
  const scan = async () => {
    if (scanning) return;
    const source = await choose({
      title: t('receiptScan'),
      actions: [
        { icon: 'scan', id: 'camera', label: t('receiptScanCamera') },
        { icon: 'receipt', id: 'library', label: t('receiptScanLibrary') },
      ],
      cancelLabel: t('commonCancel'),
    });
    if (source !== 'camera' && source !== 'library') return;
    setScanning(true);
    try {
      const result = await scanReceipt(source as ReceiptSource);
      if (result.status === 'permissionDenied') {
        showToast({ message: t('receiptScanDenied'), tone: 'warning' });
        return;
      }
      if (result.status === 'cancelled') return;
      const guess = readReceipt(result.blocks);
      setTitle(titleAfterScan(title, scannedTitle, guess.title));
      setScannedTitle(guess.title);
      if (guess.amount === null) {
        showToast({ message: t('receiptScanNoAmount'), tone: 'warning' });
        return;
      }
      setAmountDigits(String(guess.amount));
      setErrors((current) => ({ ...current, amount: false, title: false }));
      showToast({ message: t('receiptScanFilled', { amount: formatMoney(guess.amount, language) }), tone: 'success' });
    } catch {
      showToast({ message: t('receiptScanError'), tone: 'warning' });
    } finally {
      setScanning(false);
    }
  };

  const remove = async () => {
    if (!existing || deleting) return;
    const approved = await confirm({
      title: t('expenseDeleteTitle'),
      body: t('expenseDeleteBody'),
      cancelLabel: t('commonCancel'),
      confirmLabel: t('expenseDeleteConfirm'),
      tone: 'danger',
    });
    if (!approved) return;
    setDeleting(true);
    try {
      await repository.delete(existing.id);
      showToast({ message: t('expenseDeletedToast'), tone: 'success' });
      goBack();
    } catch {
      setSaveError(t('expenseSaveError'));
    } finally {
      setDeleting(false);
    }
  };

  const headerTitle = !expenseId
    ? t('expenseFormNewTitle')
    : isSettlement
      ? t('expenseFormSettlementTitle')
      : t('expenseFormEditTitle');

  if (state !== 'ready') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
        <AppPageHeader onBack={goBack} title={headerTitle} />
        <View style={styles.centerState}>
          {state === 'loading' ? <ActivityIndicator color={theme.colors.primary} /> : null}
          {state === 'notFound' ? (
            <AppText accessibilityRole="alert" variant="cardTitle">{t('expenseNotFound')}</AppText>
          ) : null}
          {state === 'error' ? (
            <>
              <AppText accessibilityRole="alert" variant="cardTitle">{t('expensesLoadError')}</AppText>
              <AppButton
                label={t('commonRetry')}
                onPress={reload}
                variant="secondary"
              />
            </>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <AppPageHeader onBack={goBack} title={headerTitle} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingHorizontal: theme.spacing.x5, gap: theme.spacing.x5 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {canScan ? (
            <AppButton
              icon="scan"
              label={scanning ? t('receiptScanning') : t('receiptScan')}
              loading={scanning}
              onPress={() => void scan()}
              variant="secondary"
            />
          ) : null}

          {isSettlement && existing ? (
            <View style={[styles.parties, { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.panel }]}>
              <AppIcon color={theme.colors.primary} name="settle" size={22} />
              <AppText style={styles.flex} variant="bodyStrong">
                {t('expenseSettlementParties', {
                  from: nameOf(existing.paidByUserId),
                  to: nameOf(existing.shares[0]?.userId ?? '', true),
                })}
              </AppText>
            </View>
          ) : (
            <AuthTextField
              error={errors.title ? t('expenseTitleRequired') : undefined}
              label={t('expenseTitleLabel')}
              maxLength={120}
              onChangeText={(value) => {
                setTitle(value);
                setErrors((current) => ({ ...current, title: false }));
              }}
              placeholder={t('expenseTitlePlaceholder')}
              returnKeyType="next"
              value={title}
            />
          )}

          <AuthTextField
            error={errors.amount ? t('expenseAmountInvalid') : undefined}
            inputMode="numeric"
            keyboardType="number-pad"
            label={t('expenseAmountLabel')}
            onChangeText={(value) => {
              setAmountDigits(value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10));
              setErrors((current) => ({ ...current, amount: false }));
            }}
            placeholder="0"
            value={formatMoneyInput(amountDigits, language)}
          />

          {!isSettlement ? (
            <>
              <View style={styles.group}>
                <AppText variant="label">{t('expensePaidByLabel')}</AppText>
                <View accessibilityRole="radiogroup" style={styles.chips}>
                  {people.map((person) => {
                    const selected = person.userId === paidByUserId;
                    return (
                      <Chip
                        key={person.userId}
                        label={nameOf(person.userId)}
                        onPress={() => setPaidByUserId(person.userId)}
                        role="radio"
                        selected={selected}
                      />
                    );
                  })}
                </View>
              </View>

              <View style={styles.group}>
                <View style={styles.groupHeader}>
                  <AppText style={styles.flex} variant="label">{t('expenseSplitLabel')}</AppText>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: allSelected }}
                    hitSlop={8}
                    onPress={() => {
                      setErrors((current) => ({ ...current, split: false }));
                      setParticipants(allSelected ? [] : people.map((person) => person.userId));
                    }}
                    style={({ pressed }) => [styles.linkButton, pressed ? styles.pressed : null]}>
                    <AppText style={{ color: theme.colors.primary }} variant="label">{t('expenseSplitAll')}</AppText>
                  </Pressable>
                </View>
                <View style={styles.chips}>
                  {people.map((person) => (
                    <Chip
                      key={person.userId}
                      label={nameOf(person.userId)}
                      onPress={() => toggleParticipant(person.userId)}
                      role="checkbox"
                      selected={participants.includes(person.userId)}
                    />
                  ))}
                </View>
                {errors.split ? (
                  <AppText accessibilityRole="alert" tone="danger" variant="bodySmall">{t('expenseSplitRequired')}</AppText>
                ) : share !== null ? (
                  <AppText style={styles.tabular} tone="muted" variant="bodySmall">
                    {t('expenseSplitPreview', { amount: formatMoney(share, language) })}
                  </AppText>
                ) : null}
              </View>
            </>
          ) : null}

          <View style={styles.group}>
            <AppText variant="label">{t('expenseDateLabel')}</AppText>
            <Pressable
              accessibilityLabel={`${t('expenseDateLabel')}, ${formatCalendarDate(spentOn, language)}`}
              accessibilityRole="button"
              onPress={() => setShowDatePicker((current) => !current)}
              style={({ pressed }) => [
                styles.dateRow,
                {
                  backgroundColor: theme.colors.background,
                  borderColor: theme.colors.outlineStrong,
                  borderRadius: theme.radius.control,
                  minHeight: theme.control.fieldHeight,
                },
                pressed ? styles.pressed : null,
              ]}>
              <AppIcon color={theme.colors.primary} name="calendar" size={20} />
              <AppText style={[styles.flex, styles.tabular]} variant="body">{formatCalendarDate(spentOn, language)}</AppText>
            </Pressable>
            {showDatePicker ? (
              Platform.OS === 'ios' ? (
                <View style={[styles.datePanel, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.panel }]}>
                  <DateTimePicker
                    accentColor={theme.colors.primary}
                    display="inline"
                    locale={language === 'vi' ? 'vi-VN' : 'en-US'}
                    mode="date"
                    onChange={handleDateChange}
                    themeVariant={theme.colorScheme}
                    value={calendarDateToLocalDate(spentOn)}
                  />
                  <AppButton label={t('commonClose')} onPress={() => setShowDatePicker(false)} variant="ghost" />
                </View>
              ) : (
                <DateTimePicker display="default" mode="date" onChange={handleDateChange} value={calendarDateToLocalDate(spentOn)} />
              )
            ) : null}
          </View>

          <AuthTextField
            label={t('expenseNoteLabel')}
            maxLength={500}
            multiline
            onChangeText={setNote}
            placeholder={t('expenseNotePlaceholder')}
            value={note}
          />

          {existing ? <AppButton label={t('expenseDelete')} loading={deleting} disabled={saving} onPress={() => void remove()} variant="danger" /> : null}
        </ScrollView>
        <View style={[styles.footer, { backgroundColor: theme.colors.background, borderColor: theme.colors.outline }]}>
          {saveError ? <AppText accessibilityRole="alert" tone="danger" variant="bodySmall">{saveError}</AppText> : null}
          <AppButton icon="check" label={t('expenseSave')} loading={saving} disabled={deleting || scanning} onPress={() => void save()} /></View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Chip({ label, onPress, role, selected }: {
  label: string;
  onPress: () => void;
  role: 'radio' | 'checkbox';
  selected: boolean;
}) {
  const { theme } = useAppTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { selected } : { checked: selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          minHeight: theme.control.minTouchTarget,
          borderRadius: theme.radius.control,
          backgroundColor: selected ? theme.colors.primarySoft : theme.colors.surface,
          borderColor: selected ? theme.colors.primary : theme.colors.outlineStrong,
        },
        pressed ? styles.pressed : null,
      ]}>
      {selected ? <AppIcon color={theme.colors.primary} name="check" size={16} strokeWidth={2.8} /> : null}
      <AppText style={{ flexShrink: 1, color: selected ? theme.colors.primary : theme.colors.ink }} variant="label">
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingTop: spacing.x2, paddingBottom: spacing.x12 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.x5, padding: spacing.x6 },
  parties: { padding: spacing.x4, flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  group: { gap: spacing.x2 },
  groupHeader: { flexDirection: 'row', alignItems: 'center' },
  linkButton: { minHeight: 48, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.x2 },
  chip: { borderWidth: 1, paddingHorizontal: spacing.x3, flexDirection: 'row', alignItems: 'center', gap: spacing.x2, maxWidth: '100%' },
  dateRow: { borderWidth: 1, paddingHorizontal: spacing.x4, flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  datePanel: { padding: spacing.x2 },
  tabular: { fontVariant: ['tabular-nums'] },
  footer: { paddingHorizontal: spacing.x5, paddingVertical: spacing.x2, borderTopWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.68 },
});
