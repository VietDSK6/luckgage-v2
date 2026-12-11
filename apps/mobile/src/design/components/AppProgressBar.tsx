import { StyleSheet, View } from 'react-native';

/** Thin progress track; pair it with a text value, since color alone carries no meaning. */
export function AppProgressBar({
  fillColor,
  height = 6,
  trackColor,
  value,
}: {
  value: number;
  fillColor: string;
  trackColor: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.track, { height, borderRadius: height / 2, backgroundColor: trackColor }]}>
      <View style={{ width: `${clamped * 100}%`, height, borderRadius: height / 2, backgroundColor: fillColor }} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', overflow: 'hidden' },
});
