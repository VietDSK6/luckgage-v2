import { radius, spacing } from '@/design/tokens';
import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/design/components/AppIcon';
import { AppText } from '@/design/components/AppText';
import { BrandMark } from '@/design/components/BrandLuki';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';

import { AuthLanguageToggle } from './AuthLanguageToggle';

type AuthFrameProps = PropsWithChildren<{
  title: string;
  /** Only when it tells the user something the title does not. */
  body?: string;
  onBack?: () => void;
  footer?: ReactNode;
}>;

export function AuthFrame({ body, children, footer, onBack, title }: AuthFrameProps) {
  const { theme } = useAppTheme();
  const { t } = useI18n();

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <View style={styles.topBar}>
        {onBack ? (
          <Pressable
            accessibilityLabel={t('commonBack')}
            accessibilityRole="button"
            onPress={onBack}
            style={({ pressed }) => [styles.backButton, pressed ? { backgroundColor: theme.colors.surfaceMuted } : null]}>
            <AppIcon color={theme.colors.ink} name="arrowLeft" size={24} />
          </Pressable>
        ) : (
          <View style={styles.backButton} />
        )}
        <AuthLanguageToggle />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.content}>
            <BrandMark size={44} />
            <AppText accessibilityRole="header" style={styles.title} variant="display">
              {title}
            </AppText>
            {body ? (
              <AppText style={styles.body} tone="muted" variant="body">
                {body}
              </AppText>
            ) : null}
            <View style={styles.form}>{children}</View>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    minHeight: 56,
    paddingHorizontal: spacing.x3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: { width: 48, height: 48, borderRadius: radius.hero, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { flexGrow: 1, paddingHorizontal: spacing.x6, paddingBottom: spacing.x8 },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingTop: spacing.x2 },
  title: { marginTop: spacing.x5 },
  body: { marginTop: spacing.x2 },
  form: { marginTop: spacing.x7, gap: spacing.x4 },
  footer: { marginTop: spacing.x5, alignItems: 'center' },
});
