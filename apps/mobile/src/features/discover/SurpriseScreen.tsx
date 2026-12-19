import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import { useTripSuggestionsRepository } from '@/data/repositories/TripSuggestionsRepositoryProvider';
import { AppButton } from '@/design/components/AppButton';
import { AppText } from '@/design/components/AppText';
import { RemoteImage } from '@/design/components/RemoteImage';
import { BrandLuki } from '@/design/components/BrandLuki';
import { useReducedMotion } from '@/design/hooks/useReducedMotion';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { radius, spacing } from '@/design/tokens';
import { formatMoney } from '@/features/expenses/domain/expenses';
import { getTripStamp } from '@/features/journeys/tripStamp';
import type { TripSuggestion } from '@/features/trip-suggestions/domain/tripSuggestion';
import { getShortPlaceName } from '@/features/trips/tripPresentation';
import { useI18n } from '@/i18n/I18nProvider';
import { hapticSuccess } from '@/platform/haptics/haptics';

import { dailyBudget, drawDestination, matchingDestinations, profiles, type Preferences } from './travel';
import { Reveal, TravelPage, ui, useTravelMemory } from './TravelUI';

export function SurpriseScreen() {
  const { language } = useI18n();
  const service = useTripSuggestionsRepository();
  const [items, setItems] = useState<TripSuggestion[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const dna = useTravelMemory('dna');
  const params = useLocalSearchParams<{ style?: string }>();
  const style = Number(params.style ?? dna.value ?? -1);
  useEffect(() => {
    let live = true;
    void service
      .list(language)
      .then((list) => {
        if (live) setItems(list);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [attempt, language, service]);
  return (
    <TravelPage
      title="Surprise Me"
      loading={!failed && (!items || dna.loading)}
      retry={
        failed
          ? () => {
              setFailed(false);
              retry(attempt + 1);
            }
          : undefined
      }
    >
      {items?.length ? (
        <Spin key={language} items={items} initial={profiles[style] ? style : -1} />
      ) : (
        <AppText>
          {language === 'vi' ? 'Chưa có điểm đến được xuất bản.' : 'No destinations have been published yet.'}
        </AppText>
      )}
    </TravelPage>
  );
}

function Spin({ items, initial }: { items: TripSuggestion[]; initial: number }) {
  const { language, t } = useI18n();
  const vi = language === 'vi';
  const router = useRouter();
  const {
    theme: { colors: c },
  } = useAppTheme();
  const reduced = useReducedMotion();
  const [prefs, setPrefs] = useState<Preferences>({ days: 0, budget: 0, party: 1, style: initial });
  const [result, setResult] = useState<TripSuggestion | null>();
  const [spinning, setSpinning] = useState(false);
  const [slots, setSlots] = useState<TripSuggestion[]>();
  const eligible = matchingDestinations(items, prefs);
  const wheel = slots ?? eligible.slice(0, 9);
  const [rotation] = useState(() => new Animated.Value(0));
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => () => animation.current?.stop(), []);
  function spin() {
    if (spinning) return;
    const picked = drawDestination(items, prefs, previous.current);
    if (!picked) {
      setResult(null);
      return;
    }
    previous.current = picked.slug;
    const list = eligible.slice(0, 9);
    if (!list.includes(picked)) list[list.length - 1] = picked;
    setSlots(list);
    setSpinning(true);
    rotation.setValue(0);
    const end = 1440 - (360 * list.indexOf(picked)) / list.length;
    animation.current = Animated.timing(rotation, {
      toValue: end,
      duration: reduced ? 0 : 2100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.current.start(({ finished }) => {
      if (finished) {
        setResult(picked);
        setSpinning(false);
        hapticSuccess();
      }
    });
  }
  function field(title: string, key: keyof Preferences, choices: [number, string][]) {
    return (
      <View style={ui.stack}>
        <AppText variant="cardTitle">{title}</AppText>
        <View style={ui.wrap}>
          {choices.map(([id, label]) => {
            const on = prefs[key] === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                disabled={spinning}
                onPress={() => {
                  rotation.setValue(0);
                  setSlots(undefined);
                  setPrefs({ ...prefs, [key]: id });
                  setResult(undefined);
                }}
                style={[ui.tile, { backgroundColor: on ? c.primary : c.surface }]}
              >
                <AppText variant="label" style={{ color: on ? c.onPrimary : c.ink }}>
                  {on ? '✓ ' : ''}
                  {label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }
  if (result)
    return (
      <Reveal>
        <View style={[ui.ticket, { backgroundColor: c.hero }]}>
          <RemoteImage
            uri={result.image.url}
            alt={result.image.alt}
            fallbackSource={getTripStamp({ destinationDetails: result.destination })?.image}
            style={{ width: '100%', aspectRatio: 1.65, borderRadius: radius.control }}
          />
          <AppText variant="ticketTitle" style={{ color: c.sun }}>
            {result.title}
          </AppText>
          <AppText style={{ color: c.onHero }}>{result.summary}</AppText>
          <AppText variant="sectionTitle" style={{ color: c.onHero }}>
            {t('suggestionDuration', { count: result.suggestedDurationDays })} ·{' '}
            {formatMoney(result.suggestedDurationDays * dailyBudget(result, prefs.party), language)}
            {vi ? '/người' : ' per person'}
          </AppText>
          <AppText variant="bodySmall" style={{ color: c.onHeroMuted }}>
            {vi
              ? 'Ước tính ăn ở và vui chơi, chưa gồm vé di chuyển.'
              : 'Estimated food, lodging and activities. Travel to destination excluded.'}
          </AppText>
        </View>
        <AppButton
          label={t('tripsCreate')}
          icon="create"
          onPress={() => router.push(`/trip/new?suggestion=${encodeURIComponent(result.slug)}`)}
        />
        <AppButton
          label={vi ? 'Quay lần nữa' : 'Spin again'}
          icon="retry"
          variant="secondary"
          onPress={() => {
            setResult(undefined);
            spin();
          }}
        />
        <AppButton
          variant="ghost"
          label={vi ? 'Đổi tiêu chí' : 'Change preferences'}
          onPress={() => setResult(undefined)}
        />
      </Reveal>
    );
  const any = vi ? 'Tùy ý' : 'Any';
  const halfAngle = Math.PI / Math.max(1, wheel.length);
  const x = 116 * Math.sin(halfAngle),
    y = 120 - 116 * Math.cos(halfAngle);
  return (
    <>
      <View style={styles.stage}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { rotate: rotation.interpolate({ inputRange: [0, 1440], outputRange: ['0deg', '1440deg'] }) },
              ],
            },
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 240 240">
            <Circle cx={120} cy={120} r={119} fill={c.hero} />
            {wheel.map((item, i) => (
              <G key={item.id} rotation={(i * 360) / wheel.length} origin="120,120">
                {wheel.length > 1 && (
                  <Path
                    d={`M120 120 L${120 - x} ${y} A116 116 0 0 1 ${120 + x} ${y} Z`}
                    fill={i % 2 ? c.hero : c.heroControl}
                    stroke={c.heroTrack}
                  />
                )}
                <SvgText x={120} y={28} textAnchor="middle" fill={c.onHero} fontWeight="600" fontSize={9}>
                  {getShortPlaceName(item.destination.label).slice(0, 10)}
                </SvgText>
                <Circle cx={120} cy={43} r={3} fill={c.sun} />
              </G>
            ))}
            <Circle cx={120} cy={120} r={62} fill={c.primarySoft} />
          </Svg>
        </Animated.View>
        <BrandLuki pose="explore" width={72} />
        <View style={[styles.pointer, { borderTopColor: c.sun }]} />
      </View>
      <AppText style={ui.center} tone="muted" variant="label">
        {eligible.length} {vi ? 'điểm đến phù hợp' : 'matching destinations'}
      </AppText>
      <AppButton
        label={vi ? 'Quay điểm đến' : 'Spin the wheel'}
        icon="retry"
        onPress={spin}
        loading={spinning}
      />
      {result === null && (
        <AppText accessibilityRole="alert" tone="danger">
          {vi
            ? 'Chưa có chuyến phù hợp. Thử tăng ngân sách hoặc số ngày.'
            : 'No matches. Try a bigger budget or a longer trip.'}
        </AppText>
      )}
      {field(vi ? 'Tối đa bao nhiêu ngày?' : 'Maximum duration', 'days', [
        [0, any],
        [2, vi ? '2 ngày' : '2 days'],
        [3, vi ? '3 ngày' : '3 days'],
        [5, vi ? '5 ngày' : '5 days'],
      ])}
      {field(vi ? 'Ngân sách tại điểm đến mỗi người' : 'Local budget per person', 'budget', [
        [0, any],
        [1500000, vi ? '1,5 triệu' : '₫1.5M'],
        [3000000, vi ? '3 triệu' : '₫3M'],
        [5000000, vi ? '5 triệu' : '₫5M'],
      ])}
      {field(vi ? 'Bạn đi cùng ai?' : 'Travel party', 'party', [
        [1, vi ? 'Một mình' : 'Solo'],
        [2, vi ? 'Hai người' : 'Pair'],
        [3, vi ? 'Cả nhóm' : 'Group'],
      ])}
      {field(vi ? 'Ưu tiên theo Travel DNA' : 'Travel DNA preference', 'style', [
        [-1, any],
        ...profiles.map((p, i): [number, string] => [i, p.name]),
      ])}
    </>
  );
}
const styles = StyleSheet.create({
  stage: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 264,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointer: {
    position: 'absolute',
    top: 0,
    borderLeftWidth: spacing.x3,
    borderRightWidth: spacing.x3,
    borderTopWidth: spacing.x6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});
