import { spacing } from '@/design/tokens';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useAppTheme } from '@/design/theme/AppThemeProvider';

import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

export type AppSegmentedOption<Value extends string> = {
  value: Value;
  label: string;
};

type AppSegmentedControlProps<Value extends string> = {
  accessibilityLabel: string;
  onChange: (value: Value) => void;
  options: readonly AppSegmentedOption<Value>[];
  value: Value;
};

export function AppSegmentedControl<Value extends string>({
  accessibilityLabel,
  onChange,
  options,
  value,
}: AppSegmentedControlProps<Value>) {
  const { theme } = useAppTheme();
  const { fontScale } = useWindowDimensions();

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="radiogroup"
      style={[styles.group, fontScale > 1.3 && styles.groupStacked, { backgroundColor: theme.colors.surfaceMuted, borderRadius: theme.radius.control }]}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable
            accessibilityLabel={option.label}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            key={option.value}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.option,
              fontScale > 1.3 && styles.optionStacked,
              {
                // Light mode lifts the selected option to white; dark mode tints it so it reads as raised.
                backgroundColor: selected ? (theme.colorScheme === 'dark' ? theme.colors.primarySoft : theme.colors.surface) : 'transparent',
                borderRadius: theme.radius.control - spacing.x1,
              },
              pressed ? styles.pressed : null,
            ]}>
            {selected ? <AppIcon color={theme.colors.primary} name="check" size={15} strokeWidth={2.8} /> : null}
            <AppText style={{ flexShrink: 1, textAlign: 'center', color: selected ? theme.colors.primary : theme.colors.inkMuted }} variant="label">
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.x1 / 2, padding: spacing.x1 },
  groupStacked: { flexDirection: 'column', flexWrap: 'nowrap' },
  optionStacked: { flexBasis: 'auto' },
  option: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 72,
    minHeight: 48,
    paddingHorizontal: spacing.x3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x1,
  },
  pressed: { opacity: 0.72, transform: [{ scale: 0.99 }] },
});
