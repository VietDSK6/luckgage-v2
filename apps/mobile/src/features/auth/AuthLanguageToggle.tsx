import { radius, spacing } from '@/design/tokens';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

export function AuthLanguageToggle() {
  const { theme } = useAppTheme();
  const { language, setLanguage } = usePreferences();

  return (
    <View
      accessibilityLabel="Language / Ngôn ngữ"
      accessibilityRole="tablist"
      style={[styles.container, { backgroundColor: theme.colors.surface }]}>
      {(['vi', 'en'] as const).map((option) => {
        const selected = option === language;
        return (
          <Pressable
            key={option}
            accessibilityLabel={option === 'vi' ? 'Tiếng Việt' : 'English'}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => void setLanguage(option)}
            style={({ pressed }) => [
              styles.option,
              selected ? { backgroundColor: theme.colors.primary } : null,
              pressed ? styles.pressed : null,
            ]}>
            <Text
              style={[
                styles.label,
                { color: selected ? theme.colors.onPrimary : theme.colors.inkMuted },
              ]}>
              {option.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.x1,
    borderRadius: radius.card,
    flexDirection: 'row',
  },
  option: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: spacing.x3,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.6 },
  pressed: { opacity: 0.72 },
});
