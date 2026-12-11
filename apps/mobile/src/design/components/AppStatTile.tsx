import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/design/theme/AppThemeProvider';

import { AppIcon, type AppIconName } from './AppIcon';
import { AppText } from './AppText';

/** Square-ish tile for a trip tool: icon, name, and the live value instead of a description. */
export function AppStatTile({
  accessory,
  icon,
  iconTone = 'primary',
  label,
  onPress,
  value,
}: {
  icon: AppIconName;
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
      accessibilityLabel={`${label}, ${value}`}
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
        <AppText numberOfLines={1} variant="bodyStrong">{label}</AppText>
        <AppText numberOfLines={1} style={styles.tabular} tone="muted" variant="bodySmall">{value}</AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minHeight: 112, padding: 14, justifyContent: 'space-between', gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  copy: { gap: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
