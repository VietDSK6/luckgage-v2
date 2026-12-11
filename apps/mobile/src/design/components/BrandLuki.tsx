import { Image, type ImageStyle, StyleSheet, View } from 'react-native';

// Each pose ships trimmed to its artwork, so every file keeps its own aspect ratio.
const lukiPoses = {
  hero: { source: require('../../../assets/brand/luki-mascot.png'), aspectRatio: 1312 / 1199 },
  celebrate: { source: require('../../../assets/brand/luki-celebrate.png'), aspectRatio: 768 / 728 },
  explore: { source: require('../../../assets/brand/luki-explore.png'), aspectRatio: 697 / 768 },
  offline: { source: require('../../../assets/brand/luki-offline.png'), aspectRatio: 713 / 768 },
  packing: { source: require('../../../assets/brand/luki-packing.png'), aspectRatio: 768 / 749 },
  rest: { source: require('../../../assets/brand/luki-rest.png'), aspectRatio: 612 / 768 },
  stamp: { source: require('../../../assets/brand/luki-stamp.png'), aspectRatio: 717 / 768 },
  wallet: { source: require('../../../assets/brand/luki-wallet.png'), aspectRatio: 747 / 768 },
  wave: { source: require('../../../assets/brand/luki-wave.png'), aspectRatio: 726 / 768 },
} as const;

export type LukiPose = keyof typeof lukiPoses;

const appIconSource = require('../../../assets/brand/app-icon.png');

type BrandLukiProps = {
  pose?: LukiPose;
  width?: number;
  accessibilityLabel?: string;
};

export function BrandLuki({ accessibilityLabel, pose = 'hero', width = 140 }: BrandLukiProps) {
  const { aspectRatio, source } = lukiPoses[pose];

  return (
    <Image
      accessibilityElementsHidden={!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessible={Boolean(accessibilityLabel)}
      importantForAccessibility={accessibilityLabel ? 'auto' : 'no-hide-descendants'}
      resizeMode="contain"
      source={source}
      style={[styles.luki, { aspectRatio, width }]}
    />
  );
}

export function BrandMark({ size = 46 }: { size?: number }) {
  const imageStyle: ImageStyle = {
    width: size,
    height: size,
    borderRadius: Math.round(size * 0.28),
  };

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image resizeMode="cover" source={appIconSource} style={imageStyle} />
    </View>
  );
}

const styles = StyleSheet.create({
  luki: { height: undefined },
});
