import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import type { AppIconName } from '@/design/components/AppIcon';
import type { LukiPose } from '@/design/components/BrandLuki';
import { themes } from '@/design/tokens';

const glasses: Partial<Record<LukiPose, [number, number, number, number]>> = {
  rest: [61, 34, 1, -3],
  packing: [64, 34, 0.88, -8],
  explore: [71, 38, 0.88, -8],
  celebrate: [55, 35, 0.79, -9],
};

export function LukiAccessory({ pose, icon }: { pose: LukiPose; icon: AppIconName }) {
  const anchors = glasses[pose];
  const sun = icon === 'beach' || icon === 'weather';
  if (!anchors || (!sun && icon !== 'rain')) return null;
  const [x, y, scale, angle] = anchors;
  const { ink, sun: gold, surface, accent } = themes.light.colors;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        {sun ? (
          <G transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
            <Path
              d="M-29 -5 Q-15 -9 -3 -5 Q0 -7 3 -5 Q15 -9 29 -5 L28 0 Q26 11 14 9 Q6 9 4 0 Q0 -3 -4 0 Q-6 11 -18 9 Q-28 8 -28 0Z"
              fill={ink}
              stroke={gold}
              strokeWidth={1.6}
            />
            <Path
              d="M-22 2 L-16 -3 M-17 4 L-13 1 M10 2 L16 -3 M15 4 L19 1"
              stroke={surface}
              strokeLinecap="round"
              strokeWidth={1.6}
            />
          </G>
        ) : (
          <>
            <Path
              d="M3 5L0 12 M14 2L11 9 M28 0L25 7 M99 22L96 29 M90 6L87 13"
              stroke={surface}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <G transform={`translate(${x} ${y - 20}) rotate(-7)`}>
              <Path
                d="M-32 3 Q-24 -14 0 -13 Q27 -14 32 3 Q25 -1 17 4 Q10 -1 0 4 Q-9 -1 -17 4 Q-23 0 -32 3Z"
                fill={gold}
                stroke={ink}
                strokeWidth={1.4}
              />
              <Path
                d="M-17 3 Q-12 -10 0 -13 Q-3 -6 0 3 Q-9 -1 -17 3 M0 -13 Q14 -11 17 3 Q10 -1 0 3 Q5 -6 0 -13"
                fill={accent}
              />
              <Circle cx={0} cy={-13} r={2.4} fill={ink} />
            </G>
          </>
        )}
      </Svg>
    </View>
  );
}
