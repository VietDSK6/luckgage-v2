import { radius, spacing } from '@/design/tokens';
import { Children, Fragment, isValidElement, type PropsWithChildren, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useAppTheme } from '@/design/theme/AppThemeProvider';

import { AppIcon, type AppIconName } from './AppIcon';
import { AppText } from './AppText';

type AppListRowProps = {
  title: string;
  /** One short line of live data (count, amount, state), never a description of the feature. */
  subtitle?: string;
  /** Right-aligned value such as "0/3" or "2,2 tr ₫". */
  value?: string;
  icon?: AppIconName;
  iconTone?: 'primary' | 'warm' | 'danger';
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  loading?: boolean;
  tone?: 'default' | 'danger';
  accessibilityHint?: string;
};

/** The default way to show a tappable item: icon, title, one line of data, chevron. */
export function AppListRow({
  accessibilityHint,
  icon,
  iconTone = 'primary',
  leading,
  loading = false,
  onPress,
  subtitle,
  title,
  tone = 'default',
  trailing,
  value,
}: AppListRowProps) {
  const { theme } = useAppTheme();
  const iconColors = {
    primary: { background: theme.colors.primarySoft, foreground: theme.colors.primary },
    warm: { background: theme.colors.sun, foreground: theme.colors.onWarm },
    danger: { background: theme.colors.surfaceMuted, foreground: theme.colors.danger },
  }[tone === 'danger' ? 'danger' : iconTone];

  const content = (
    <>
      {leading ??
        (icon ? (
          <View style={[styles.icon, { backgroundColor: iconColors.background }]}>
            <AppIcon color={iconColors.foreground} name={icon} size={20} />
          </View>
        ) : null)}
      <View style={styles.copy}>
        <AppText numberOfLines={2} style={tone === 'danger' ? { color: theme.colors.danger } : null} variant="bodyStrong">
          {title}
        </AppText>
        {subtitle ? (
          <AppText numberOfLines={2} style={styles.tabular} tone="muted" variant="bodySmall">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText style={[styles.tabular, styles.value]} tone="muted" variant="bodySmall">
          {value}
        </AppText>
      ) : null}
      {loading ? <ActivityIndicator color={theme.colors.primary} size="small" /> : null}
      {!loading && trailing !== undefined ? trailing : null}
      {!loading && trailing === undefined && onPress ? (
        <AppIcon color={theme.colors.inkMuted} name="chevronRight" size={18} />
      ) : null}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityRole="button"
      accessibilityState={{ busy: loading }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? { backgroundColor: theme.colors.surfaceMuted } : null]}>
      {content}
    </Pressable>
  );
}

/** Groups rows on one surface with inset dividers, the way settings lists do. */
export function AppListGroup({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  const { theme } = useAppTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.group, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.panel }, style]}>
      {items.map((child, index) => (
        <Fragment key={child.key ?? index}>
          {index > 0 ? <View style={[styles.divider, { backgroundColor: theme.colors.outline }]} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 60, paddingHorizontal: spacing.x4, paddingVertical: spacing.x3, flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  icon: { width: 36, height: 36, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: spacing.x1 / 4 },
  value: { maxWidth: '40%', flexShrink: 1, textAlign: 'right' },
  tabular: { fontVariant: ['tabular-nums'] },
  group: { overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.x16 },
});
