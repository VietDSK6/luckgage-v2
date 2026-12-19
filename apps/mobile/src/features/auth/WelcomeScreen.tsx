import { spacing } from '@/design/tokens';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/design/components/AppButton';
import { AppText } from '@/design/components/AppText';
import { BrandLuki } from '@/design/components/BrandLuki';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';

import { AuthLanguageToggle } from './AuthLanguageToggle';

export function WelcomeScreen() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const stage = height < 700 ? 176 : 216;

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <AuthLanguageToggle />
        </View>

        <View style={styles.hero}>
          <View style={[styles.stage, { width: stage, height: stage, borderRadius: stage / 2, backgroundColor: theme.colors.primarySoft }]}>
            <View style={[styles.sun, { backgroundColor: theme.colors.sun }]} />
            <BrandLuki width={stage * 0.78} />
          </View>
          <AppText accessibilityRole="header" style={styles.title} variant="display">
            {t('authWelcomeTitle')}
          </AppText>
          <AppText style={styles.body} tone="muted" variant="body">
            {t('authWelcomeBody')}
          </AppText>
        </View>

        <View style={styles.actions}>
          <AppButton label={t('authStart')} onPress={() => router.push('/sign-up')} />
          <AppButton label={t('authSwitchToSignIn')} onPress={() => router.push('/sign-in')} variant="ghost" />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: spacing.x6, paddingBottom: spacing.x4 },
  topBar: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  hero: { flexGrow: 1, paddingVertical: spacing.x6, alignItems: 'center', justifyContent: 'center' },
  stage: { alignItems: 'center', justifyContent: 'center' },
  sun: { position: 'absolute', top: '12%', right: '14%', width: 22, height: 22, borderRadius: 11 },
  title: { marginTop: spacing.x8, textAlign: 'center' },
  body: { marginTop: spacing.x2, maxWidth: 320, textAlign: 'center' },
  actions: { gap: spacing.x1 },
});
