import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/design/components/AppButton';
import { AppText } from '@/design/components/AppText';
import { type LukiPose } from '@/design/components/BrandLuki';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { radius, spacing } from '@/design/tokens';
import { PlayfulLuki, Reveal, TravelPage, ui } from '@/features/discover/TravelUI';
import { formatMoney } from '@/features/expenses/domain/expenses';
import { getShortPlaceName } from '@/features/trips/tripPresentation';
import { useI18n } from '@/i18n/I18nProvider';
import { hapticSelection } from '@/platform/haptics/haptics';
import { summarizeRecap } from './domain/recap';
import { type JourneyTrip } from './domain/journeys';
import { PROVINCE_STAMPS, type ProvinceStampId } from './stamps';
import { TripStampImage } from './TripStampImage';
import { RecapPoster } from './RecapPoster';
import { useJourneyTrips } from './useJourneyTrips';

const titles: Record<string, [string, string]> = {
  BEACH: ['Người mê biển', 'Beach lover'],
  HIKING: ['Nhà leo núi', 'Trail seeker'],
  CAMPING: ['Bạn của rừng', 'Forest friend'],
  CITY_TRIP: ['Người mê phố', 'City explorer'],
  ROAD_TRIP: ['Tay lái đường dài', 'Road wanderer'],
  BUSINESS: ['Người bận rộn', 'Business traveler'],
  LEISURE: ['Người thích đi chơi', 'Leisure lover'],
  INTERNATIONAL: ['Công dân toàn cầu', 'Globetrotter'],
};
type Slide = { label: string; big: string; note: string; pose: LukiPose; stamp?: ProvinceStampId };

export function WrappedScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  const { trips, loading, retry } = useJourneyTrips();
  const { language } = useI18n();
  const vi = language === 'vi';
  const router = useRouter();
  const [scope, setScope] = useState(tripId ? 'trip' : 'all');
  const years = [...new Set(trips.map((item) => item.startDate.slice(0, 4)))].sort().reverse();
  const subset = useMemo(
    () =>
      trips.filter(
        (trip) =>
          scope === 'all' || (scope === 'trip' ? trip.id === tripId : trip.startDate.startsWith(scope + '-')),
      ),
    [scope, tripId, trips],
  );
  const {
    theme: { colors: c },
  } = useAppTheme();
  const options = [...(tripId ? ['trip'] : []), 'all', ...years];
  const label = (s: string) =>
    s === 'all' ? (vi ? 'Tất cả' : 'All trips') : s === 'trip' ? (vi ? 'Chuyến này' : 'This trip') : s;
  return (
    <TravelPage title="Luckgage Wrapped" loading={loading} retry={retry}>
      {options.length > 1 && (
        <View style={ui.wrap}>
          {options.map((s) => (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityState={{ checked: scope === s }}
              onPress={() => setScope(s)}
              style={[ui.tile, { backgroundColor: s === scope ? c.primary : c.surface }]}
            >
              <AppText style={{ color: s === scope ? c.onPrimary : c.ink }} variant="label">
                {label(s)}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}
      {subset.length ? (
        <Story key={scope} trips={subset} period={label(scope)} />
      ) : (
        <View style={ui.stack}>
          <PlayfulLuki pose="rest" icon="calendar" />
          <AppText style={ui.center}>
            {vi ? 'Wrapped mở từ ngày khởi hành.' : 'Wrapped unlocks on departure day.'}
          </AppText>
          <AppButton label={vi ? 'Tìm điểm đến' : 'Find a trip'} onPress={() => router.push('/surprise')} />
        </View>
      )}
    </TravelPage>
  );
}

function Story({ trips, period }: { trips: JourneyTrip[]; period: string }) {
  const { language } = useI18n();
  const vi = language === 'vi';
  const {
    theme: { colors: c },
  } = useAppTheme();
  const [index, setIndex] = useState(0);
  const stats = useMemo(() => summarizeRecap(trips), [trips]);
  const { days, packed, count, provinces, companion, costliest, longest, favorite } = stats;
  const title = titles[favorite ?? '']?.[vi ? 0 : 1] ?? (vi ? 'Nhà khám phá' : 'Explorer');
  const slides: Slide[] = [
    {
      label: vi ? 'Những ngày rong ruổi' : 'Days away',
      big: days + (vi ? ' ngày' : days === 1 ? ' day' : ' days'),
      note: count === 1 ? trips[0].name : vi ? count + ' chuyến đã khởi hành' : count + ' trips started',
      pose: 'explore',
    },
    {
      label: vi ? 'Dấu chân của bạn' : 'Your footprint',
      big: provinces[0]?.name ?? getShortPlaceName(trips[0].destinationLabel),
      note: provinces.length
        ? provinces.length + (vi ? ' tỉnh thành đã đến' : ' provinces visited')
        : trips[0].name,
      pose: 'stamp',
      stamp: provinces[0]?.id as ProvinceStampId | undefined,
    },
    {
      label: vi ? 'Hành lý cả nhóm' : 'Group packing',
      big: packed.toLocaleString(vi ? 'vi-VN' : 'en-US'),
      note: vi ? 'món đã đánh dấu trong danh sách' : 'items checked off your lists',
      pose: 'packing',
    },
  ];
  if (companion)
    slides.push({
      label: vi ? 'Bạn đồng hành' : 'Travel companion',
      big: companion.name,
      note:
        companion.count +
        (vi ? ' chuyến cùng bạn' : companion.count === 1 ? ' trip together' : ' trips together'),
      pose: 'wave',
    });
  if (longest && count > 1)
    slides.push({
      label: vi ? 'Chuyến dài nhất đến nay' : 'Longest trip so far',
      big: getShortPlaceName(longest.destinationLabel),
      note: longest.dayCount + (vi ? ' ngày' : ' days'),
      pose: 'rest',
    });
  if (costliest?.totalSpent)
    slides.push({
      label: vi ? 'Chuyến chi nhiều nhất' : 'Biggest group spend',
      big: formatMoney(costliest.totalSpent, language),
      note: costliest.name,
      pose: 'wallet',
    });
  slides.push({
    label: vi ? 'Danh hiệu của bạn' : 'Your travel title',
    big: title,
    note: vi ? 'Dựa trên loại chuyến đi phổ biến nhất.' : 'Based on your most frequent trip type.',
    pose: 'celebrate',
  });
  const end = slides.length;
  const page = Math.min(index, end);
  const slide = slides[page];
  const change = (n: number) => {
    setIndex(n);
    hapticSelection();
  };
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 50) change(Math.min(end, Math.max(0, page + (g.dx < 0 ? 1 : -1))));
    },
  });
  const [bg, fg, highlight] = [
    [c.hero, c.onHero, c.sun],
    [c.sun, c.onWarm, c.hero],
    [c.primarySoft, c.ink, c.primary],
  ][page % 3];
  return (
    <>
      <View style={styles.track}>
        {Array.from({ length: end + 1 }, (_, i) => (
          <View key={i} style={[styles.dot, { backgroundColor: i <= page ? c.primary : c.outline }]} />
        ))}
      </View>
      <View {...swipe.panHandlers} style={ui.fill}>
        {slide ? (
          <View style={[styles.story, { backgroundColor: bg }]}>
            <Reveal key={page}>
              <AppText variant="sectionTitle" style={[ui.center, { color: fg }]}>
                {slide.label}
              </AppText>
              <View style={{ alignSelf: 'center' }}>
                {slide.stamp ? (
                  <TripStampImage stamp={PROVINCE_STAMPS[slide.stamp]} width={128} rotate={-8} />
                ) : (
                  <PlayfulLuki
                    pose={slide.pose}
                    width={140}
                    icon={slide.pose === 'wallet' ? 'wallet' : 'mapPin'}
                  />
                )}
              </View>
              <AppText
                accessibilityLiveRegion="polite"
                variant="display"
                style={[ui.center, { color: highlight }, slide.big.length <= 8 && styles.large]}
              >
                {slide.big}
              </AppText>
              <AppText style={[ui.center, { color: fg }]}>{slide.note}</AppText>
            </Reveal>
          </View>
        ) : (
          <RecapPoster data={{ count, packed, days, provinces: provinces.length, title, period }} />
        )}
      </View>
      <View style={ui.row}>
        <AppButton
          size="sm"
          icon="arrowLeft"
          variant="secondary"
          disabled={!page}
          label={vi ? 'Trước' : 'Back'}
          onPress={() => change(page - 1)}
        />
        <AppButton
          style={ui.fill}
          size="sm"
          label={
            page === end
              ? vi
                ? 'Xem lại'
                : 'Replay'
              : page === end - 1
                ? vi
                  ? 'Xem poster'
                  : 'See poster'
                : vi
                  ? 'Tiếp theo'
                  : 'Next'
          }
          icon={page === end ? 'retry' : 'arrowRight'}
          onPress={() => change(page === end ? 0 : page + 1)}
        />
      </View>
    </>
  );
}
const styles = StyleSheet.create({
  track: { flexDirection: 'row', gap: spacing.x1 },
  dot: { flex: 1, height: spacing.x1, borderRadius: radius.pill },
  story: {
    borderRadius: radius.hero,
    flex: 1,
    minHeight: 368,
    padding: spacing.x5,
    justifyContent: 'center',
  },
  large: { fontSize: 52, lineHeight: 60, letterSpacing: -1.5 },
});
