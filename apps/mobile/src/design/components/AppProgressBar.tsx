import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '@/design/hooks/useReducedMotion';
import { motion, spacing } from '@/design/tokens';

/** Thin progress track; pair it with a text value, since color alone carries no meaning. */
export function AppProgressBar({
  fillColor,
  height = spacing.x2,
  trackColor,
  value,
}: {
  value: number;
  fillColor: string;
  trackColor: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const reducedMotion = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(clamped));
  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(clamped);
      return;
    }
    const animation = Animated.timing(progress, { toValue: clamped, duration: motion.normal, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [clamped, progress, reducedMotion]);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.track, { height, borderRadius: height / 2, backgroundColor: trackColor }]}>
      <Animated.View style={{ width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height, borderRadius: height / 2, backgroundColor: fillColor }} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', overflow: 'hidden' },
});
