import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { spacing } from '@/design/tokens';

/** The perforation separates trip identity from the packing status on a luggage tag. */
export function TravelTicketDivider() {
  const { theme } = useAppTheme();
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.container}>
      <View style={[styles.rule, { borderColor: theme.colors.onHeroMuted }]} />
      <View style={[styles.notch, styles.left, { backgroundColor: theme.colors.background }]} />
      <View style={[styles.notch, styles.right, { backgroundColor: theme.colors.background }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: spacing.x4, justifyContent: 'center', marginHorizontal: -spacing.x5 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', opacity: 0.65, marginHorizontal: spacing.x4 },
  notch: { position: 'absolute', height: spacing.x4, width: spacing.x4, borderRadius: spacing.x2 },
  left: { left: -spacing.x2 },
  right: { right: -spacing.x2 },
});
