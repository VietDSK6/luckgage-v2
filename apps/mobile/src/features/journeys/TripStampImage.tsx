import { Image, StyleSheet, View } from 'react-native';

import type { ProvinceStamp } from './stamps';

/** Decorative stamp artwork; the trip's name and place already carry the meaning. */
export function TripStampImage({ rotate = 0, stamp, width }: { stamp: ProvinceStamp; width: number; rotate?: number }) {
  // Stamps are 3:4. Image ignores aspectRatio inside some scroll containers, so both sides are fixed.
  const height = Math.round((width * 4) / 3);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, { width, height, transform: [{ rotate: `${rotate}deg` }] }]}>
      <Image resizeMode="contain" source={stamp.image} style={{ width, height }} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center' },
});
