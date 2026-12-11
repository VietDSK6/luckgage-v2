import { useRouter } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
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
      <View style={styles.content}>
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
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 24, paddingBottom: 16 },
  topBar: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stage: { alignItems: 'center', justifyContent: 'center' },
  sun: { position: 'absolute', top: '12%', right: '14%', width: 22, height: 22, borderRadius: 11 },
  title: { marginTop: 32, textAlign: 'center' },
  body: { marginTop: 8, maxWidth: 320, textAlign: 'center' },
  actions: { gap: 4 },
});
