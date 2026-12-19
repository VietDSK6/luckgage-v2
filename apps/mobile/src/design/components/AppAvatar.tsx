import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/design/theme/AppThemeProvider';

import { AppText } from './AppText';

export function initialOf(name: string | undefined): string {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  return parts.slice(-2).map((part) => part.charAt(0).toLocaleUpperCase('vi')).join('') || '?';
}

/** Initial in a circle; names are the only identity data the app holds. */
export function AppAvatar({ inverted = false, name, size = 36 }: { name: string | undefined; size?: number; inverted?: boolean }) {
  const { theme } = useAppTheme();
  // Inverted avatars sit on the teal hero surface, where the soft fill would disappear.
  const background = inverted ? theme.colors.onHero : theme.colors.primarySoft;
  const foreground = inverted ? theme.colors.hero : theme.colors.primary;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: background }]}>
      <AppText allowFontScaling={false} style={{ color: foreground, fontSize: size * 0.36, lineHeight: size * 0.52 }} variant="label">
        {initialOf(name)}
      </AppText>
    </View>
  );
}

/** Up to three overlapping initials and a "+n", for showing who is on a trip at a glance. */
export function AppAvatarStack({ inverted = false, names, size = 28, ringColor }: { names: readonly string[]; size?: number; ringColor: string; inverted?: boolean }) {
  const { theme } = useAppTheme();
  const shown = names.slice(0, 3);
  const extra = names.length - shown.length;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.stack}>
      {shown.map((name, index) => (
        <View key={`${name}-${index}`} style={[styles.ring, { marginLeft: index === 0 ? 0 : -size / 3, borderColor: ringColor, borderRadius: size }]}>
          <AppAvatar inverted={inverted} name={name} size={size} />
        </View>
      ))}
      {extra > 0 ? (
        <View style={[styles.ring, { marginLeft: -size / 3, borderColor: ringColor, borderRadius: size }]}>
          <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.colors.surfaceMuted }]}>
            <AppText tone="muted" variant="caption">+{extra}</AppText>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  ring: { borderWidth: 2 },
});
