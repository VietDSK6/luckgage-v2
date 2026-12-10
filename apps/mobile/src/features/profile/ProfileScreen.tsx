import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiClientError } from '@/data/remote/ApiClient';
import type { TravelStats } from '@/data/repositories/TravelStatsRepository';
import { useTravelStatsRepository } from '@/data/repositories/TravelStatsRepositoryProvider';
import { AppButton } from '@/design/components/AppButton';
import { AppIcon } from '@/design/components/AppIcon';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { AppSectionHeader } from '@/design/components/AppSectionHeader';
import { AppText } from '@/design/components/AppText';
import { useAppFeedback } from '@/design/feedback/AppFeedbackProvider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { AuthTextField } from '@/features/auth/AuthTextField';
import { useAuth } from '@/features/auth/AuthProvider';
import { groupTripsByProvince } from '@/features/journeys/domain/journeys';
import { calendarDateFromLocalDate } from '@/features/trips/domain/calendarDate';
import { useI18n } from '@/i18n/I18nProvider';
import type { MessageKey } from '@/i18n/messages';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import { validateDisplayName, validateNewPassword } from './domain/profile';

type PasswordErrors = { current?: MessageKey; next?: MessageKey; form?: MessageKey };

export function ProfileScreen() {
  const router = useRouter();
  const statsRepository = useTravelStatsRepository();
  const { changePassword, updateDisplayName, user } = useAuth();
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const { language } = usePreferences();
  const { showToast } = useAppFeedback();
  const [stats, setStats] = useState<TravelStats | null>(null);
  const [statsState, setStatsState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [name, setName] = useState(user?.displayName ?? '');
  const [nameError, setNameError] = useState<MessageKey | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({});
  const [savingPassword, setSavingPassword] = useState(false);
  const requestId = useRef(0);

  useFocusEffect(
    useCallback(() => {
      const current = ++requestId.current;
      setStatsState((state) => (state === 'ready' ? state : 'loading'));
      statsRepository
        .get(calendarDateFromLocalDate(new Date()))
        .then((next) => {
          if (current !== requestId.current) return;
          setStats(next);
          setStatsState('ready');
        })
        .catch(() => {
          if (current === requestId.current) setStatsState('error');
        });
      return () => {
        requestId.current += 1;
      };
    }, [statsRepository]),
  );

  const provinceCount = useMemo(() => groupTripsByProvince(stats?.trips ?? []).provinces.length, [stats]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/settings');
  };

  const nameChanged = name.trim() !== (user?.displayName ?? '');

  const saveName = async () => {
    const error = validateDisplayName(name);
    setNameError(error ? 'profileNameRequired' : null);
    if (error || savingName) return;
    setSavingName(true);
    try {
      await updateDisplayName(name.trim());
      setName(name.trim());
      showToast({ message: t('profileNameSaved'), tone: 'success' });
    } catch {
      setNameError('profileNameError');
    } finally {
      setSavingName(false);
    }
  };

  const savePassword = async () => {
    if (savingPassword) return;
    const next: PasswordErrors = {};
    if (currentPassword.length === 0) next.current = 'profileCurrentPasswordInvalid';
    const newError = validateNewPassword(currentPassword, newPassword);
    if (newError === 'length') next.next = 'profileNewPasswordInvalid';
    if (newError === 'unchanged') next.next = 'profilePasswordUnchanged';
    setPasswordErrors(next);
    if (next.current || next.next) return;
    setSavingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      showToast({ message: t('profilePasswordSaved'), tone: 'success' });
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'CURRENT_PASSWORD_INVALID') {
        setPasswordErrors({ current: 'profileCurrentPasswordInvalid' });
      } else if (error instanceof ApiClientError && error.code === 'PASSWORD_UNCHANGED') {
        setPasswordErrors({ next: 'profilePasswordUnchanged' });
      } else if (error instanceof ApiClientError && error.status === 429) {
        setPasswordErrors({ form: 'profilePasswordRateLimited' });
      } else {
        setPasswordErrors({ form: 'profilePasswordError' });
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const joined = user?.createdAt
    ? new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', { month: 'long', year: 'numeric' }).format(new Date(user.createdAt))
    : null;

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <AppPageHeader onBack={goBack} title={t('profileTitle')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingHorizontal: theme.spacing.x5 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.identity}>
            <View style={[styles.avatar, { backgroundColor: theme.colors.primarySoft }]}>
              <AppText style={{ color: theme.colors.primary }} variant="screenTitle">
                {user?.displayName.trim().charAt(0).toUpperCase() || '?'}
              </AppText>
            </View>
            <View style={styles.identityCopy}>
              <AppText accessibilityRole="header" numberOfLines={2} variant="sectionTitle">{user?.displayName}</AppText>
              <AppText numberOfLines={1} tone="muted" variant="bodySmall">{user?.email}</AppText>
              {joined ? <AppText tone="muted" variant="caption">{t('profileJoined', { date: joined })}</AppText> : null}
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/journeys')}
            style={({ pressed }) => [
              styles.journey,
              { backgroundColor: theme.colors.surface, borderRadius: theme.radius.panel },
              pressed ? styles.pressed : null,
            ]}>
            <View style={[styles.journeyIcon, { backgroundColor: theme.colors.primarySoft }]}>
              <AppIcon color={theme.colors.primary} name="map" size={22} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{t('profileJourneyTitle')}</AppText>
              {statsState === 'loading' ? (
                <ActivityIndicator color={theme.colors.primary} size="small" style={styles.inlineSpinner} />
              ) : (
                <AppText style={styles.tabular} tone="muted" variant="bodySmall">
                  {statsState === 'error'
                    ? t('profileJourneyError')
                    : stats && stats.tripCount > 0
                      ? t('profileJourneySummary', { provinces: provinceCount, trips: stats.tripCount, days: stats.dayCount })
                      : t('profileJourneyEmpty')}
                </AppText>
              )}
            </View>
            <AppIcon color={theme.colors.inkMuted} name="chevronRight" size={21} />
          </Pressable>

          <View style={styles.section}>
            <AppSectionHeader title={t('profileNameTitle')} />
            <View style={[styles.panel, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.panel }]}>
              <AuthTextField
                autoCapitalize="words"
                error={nameError ? t(nameError) : undefined}
                hint={t('profileNameHint')}
                label={t('profileNameTitle')}
                maxLength={80}
                onChangeText={(value) => {
                  setName(value);
                  setNameError(null);
                }}
                value={name}
              />
              <AppButton
                disabled={!nameChanged}
                label={t('profileNameSave')}
                loading={savingName}
                onPress={() => void saveName()}
                variant="secondary"
              />
            </View>
          </View>

          <View style={styles.section}>
            <AppSectionHeader body={t('profilePasswordHint')} title={t('profilePasswordTitle')} />
            <View style={[styles.panel, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.panel }]}>
              <AuthTextField
                autoCapitalize="none"
                autoComplete="current-password"
                error={passwordErrors.current ? t(passwordErrors.current) : undefined}
                isPassword
                label={t('profileCurrentPassword')}
                onChangeText={(value) => {
                  setCurrentPassword(value);
                  setPasswordErrors((errors) => ({ ...errors, current: undefined, form: undefined }));
                }}
                textContentType="password"
                value={currentPassword}
              />
              <AuthTextField
                autoCapitalize="none"
                autoComplete="new-password"
                error={passwordErrors.next ? t(passwordErrors.next) : undefined}
                hint={t('profileNewPasswordHint')}
                isPassword
                label={t('profileNewPassword')}
                onChangeText={(value) => {
                  setNewPassword(value);
                  setPasswordErrors((errors) => ({ ...errors, next: undefined, form: undefined }));
                }}
                textContentType="newPassword"
                value={newPassword}
              />
              {passwordErrors.form ? (
                <AppText accessibilityRole="alert" tone="danger" variant="bodySmall">{t(passwordErrors.form)}</AppText>
              ) : null}
              <AppButton
                disabled={currentPassword.length === 0 || newPassword.length === 0}
                icon="key"
                label={t('profilePasswordSave')}
                loading={savingPassword}
                onPress={() => void savePassword()}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1, gap: 2 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingBottom: 48 },
  identity: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  identityCopy: { flex: 1, gap: 2 },
  journey: { marginTop: 20, minHeight: 72, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  journeyIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  inlineSpinner: { alignSelf: 'flex-start', marginTop: 2 },
  tabular: { fontVariant: ['tabular-nums'] },
  section: { marginTop: 24, gap: 8 },
  panel: { padding: 16, gap: 16 },
  pressed: { opacity: 0.68 },
});
