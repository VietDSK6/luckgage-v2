import { radius, spacing } from '@/design/tokens';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/design/components/AppButton';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';

import { useAuth } from './AuthProvider';

export function AuthRecoveryScreen() {
  const { clearLocalSession, retryRestore } = useAuth();
  const { theme } = useAppTheme();
  const { t } = useI18n();

  return (
    <SafeAreaView
      edges={['top', 'right', 'bottom', 'left']}
      style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <View style={styles.content}>
        <View
          style={[
            styles.tag,
            { backgroundColor: theme.colors.surface },
          ]}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.ink }]}>
            {t('authRestoreTitle')}
          </Text>
          <Text style={[styles.body, { color: theme.colors.inkMuted }]}>{t('authRestoreBody')}</Text>
          <View style={styles.actions}>
            <AppButton label={t('authRetrySession')} onPress={() => void retryRestore()} />
            <AppButton
              label={t('authClearSession')}
              onPress={() => void clearLocalSession()}
              variant="danger"
            />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', width: '100%', maxWidth: 600, alignSelf: 'center', padding: spacing.x6 },
  tag: { borderRadius: radius.card, padding: spacing.x6 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  body: { marginTop: spacing.x3, fontSize: 17, lineHeight: 26 },
  actions: { marginTop: spacing.x7, gap: spacing.x3 },
});
