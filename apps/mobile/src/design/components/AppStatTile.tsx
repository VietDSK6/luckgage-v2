import { spacing, radius } from '@/design/tokens';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/design/theme/AppThemeProvider';

import { AppIcon, type AppIconName } from './AppIcon';
import { AppText } from './AppText';

/** Square-ish tile for a trip tool: icon, name, and the live value instead of a description. */
export function AppStatTile({
  accessory,
  detail,
  icon,
  iconTone = 'primary',
  label,
  onPress,
  value,
}: {
  icon: AppIconName;
  detail?: string;
  iconTone?: 'primary' | 'warm';
  label: string;
  value: string;
  accessory?: ReactNode;
  onPress: () => void;
}) {
  const { theme } = useAppTheme();
  const warm = iconTone === 'warm';
  return (
    <Pressable
      accessibilityLabel={[label, value, detail].filter(Boolean).join(', ')}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: pressed ? theme.colors.surfaceMuted : theme.colors.surface, borderRadius: theme.radius.panel },
      ]}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: warm ? theme.colors.sun : theme.colors.primarySoft }]}>
          <AppIcon color={warm ? theme.colors.onWarm : theme.colors.primary} name={icon} size={19} />
        </View>
        {accessory}
      </View>
      <View style={styles.copy}>
        <AppText variant="bodyStrong">{label}</AppText>
        <AppText style={styles.tabular} tone="muted" variant="bodySmall">{value}</AppText>
        {detail ? <AppText tone="primary" variant="caption">{detail}</AppText> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minHeight: 96, padding: spacing.x3, justifyContent: 'space-between', gap: spacing.x2 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.x1 },
  icon: { width: 36, height: 36, borderRadius: radius.small, alignItems: 'center', justifyContent: 'center' },
  copy: { gap: spacing.x1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
