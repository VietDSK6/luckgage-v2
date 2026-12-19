import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { spacing } from '@/design/tokens';
import { useAppTheme } from '@/design/theme/AppThemeProvider';

import { AppIcon, type AppIconName } from './AppIcon';

type AppButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerFilled';
  /** `sm` is for inline actions inside rows and cards; it keeps a 48 dp hit area. */
  size?: 'md' | 'sm';
  disabled?: boolean;
  loading?: boolean;
  icon?: AppIconName;
  accessibilityHint?: string;
  style?: ViewStyle;
};

export function AppButton({
  accessibilityHint,
  disabled = false,
  icon,
  label,
  loading = false,
  onPress,
  size = 'md',
  style,
  variant = 'primary',
}: AppButtonProps) {
  const small = size === 'sm';
  const { theme } = useAppTheme();
  const isDisabled = disabled || loading;
  const colors = {
    primary: { background: theme.colors.primary, text: theme.colors.onPrimary },
    secondary: { background: theme.colors.primarySoft, text: theme.colors.primary },
    ghost: { background: 'transparent', text: theme.colors.ink },
    danger: { background: 'transparent', text: theme.colors.danger },
    dangerFilled: { background: theme.colors.danger, text: theme.colors.onDanger },
  }[variant];

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors.background,
          borderRadius: theme.radius.control,
          minHeight: theme.control.minTouchTarget,
          paddingHorizontal: small ? theme.spacing.x3 : theme.spacing.x5,
        },
        isDisabled ? styles.disabled : null,
        pressed ? styles.pressed : null,
        style,
      ]}>
      {loading ? <ActivityIndicator color={colors.text} size="small" /> : null}
      {!loading && icon ? <AppIcon color={colors.text} name={icon} size={small ? 17 : 19} /> : null}
      <Text style={[small ? theme.typography.label : theme.typography.bodyStrong, styles.label, { color: colors.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.x1,
    paddingVertical: spacing.x2,
  },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
  disabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.99 }],
  },
});
