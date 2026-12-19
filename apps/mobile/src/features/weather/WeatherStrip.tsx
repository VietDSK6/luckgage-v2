import { radius, spacing } from '@/design/tokens';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { AppIcon } from '@/design/components/AppIcon';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import {
  formatTemperature,
  weatherConditionLabel,
  type WeatherForecast,
} from './domain/weather';

export type WeatherUiState =
  | { status: 'loading' }
  | { status: 'ready'; forecast: WeatherForecast }
  | { status: 'unavailable' };

export function WeatherStrip({
  onRefresh,
  state,
}: {
  state: WeatherUiState;
  onRefresh: () => void;
}) {
  const { theme } = useAppTheme();
  const { language, t } = useI18n();
  const { temperatureUnit } = usePreferences();

  if (state.status === 'loading') {
    return (
      <View style={[styles.strip, { backgroundColor: theme.colors.surface }]}>
        <ActivityIndicator color={theme.colors.primary} />
        <Text style={[styles.loadingText, { color: theme.colors.inkMuted }]}>{t('weatherLoading')}</Text>
      </View>
    );
  }

  if (state.status === 'unavailable') {
    return (
      <View style={[styles.strip, { backgroundColor: theme.colors.surface }]}>
        <View style={styles.unavailableCopy}>
          <AppIcon color={theme.colors.warning} name="warning" size={22} />
          <Text style={[styles.unavailableText, { color: theme.colors.inkMuted }]}>
            {t('weatherUnavailable')}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={onRefresh}
          style={({ pressed }) => [styles.refresh, pressed ? styles.pressed : null]}>
          <Text style={[styles.refreshText, { color: theme.colors.primary }]}>{t('weatherRefresh')}</Text>
        </Pressable>
      </View>
    );
  }

  const { forecast } = state;
  const source = forecast.source === 'cached' ? t('weatherCached') : t('weatherFresh');
  return (
    <Pressable
      accessibilityHint={t('weatherRefresh')}
      accessibilityRole="button"
      onPress={onRefresh}
      style={({ pressed }) => [styles.strip, styles.readyContent, { backgroundColor: theme.colors.surface }, pressed ? styles.pressed : null]}>
      <View style={[styles.icon, { backgroundColor: theme.colors.primarySoft }]}>
        <AppIcon color={theme.colors.primary} name="weather" size={22} />
      </View>
      <View style={styles.weatherMain}>
        <Text numberOfLines={1} style={[theme.typography.bodyStrong, { color: theme.colors.ink }]}>
          {weatherConditionLabel(forecast.weatherCode, language)}
        </Text>
        <Text numberOfLines={2} style={[theme.typography.bodySmall, { color: theme.colors.inkMuted }]}>
          {t('weatherRain', { count: forecast.rainChancePercent })} · {source}
        </Text>
      </View>
      <Text numberOfLines={1} style={[theme.typography.cardTitle, styles.temperature, { color: theme.colors.ink }]}>
        {t('weatherRange', {
          low: formatTemperature(forecast.lowTemperatureCelsius, temperatureUnit),
          high: formatTemperature(forecast.highTemperatureCelsius, temperatureUnit),
        })}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: { minHeight: 72, borderRadius: radius.panel, padding: spacing.x3, justifyContent: 'center' },
  loadingText: { marginTop: spacing.x2, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  unavailableCopy: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.x3 },
  unavailableText: { flex: 1, fontSize: 14, lineHeight: 20 },
  refresh: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center', marginTop: spacing.x1, paddingLeft: spacing.x8 },
  refreshText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  readyContent: { flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  icon: { width: 40, height: 40, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  weatherMain: { flex: 1, gap: spacing.x1 / 4 },
  temperature: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.68 },
});
