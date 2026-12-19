import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppButton } from '@/design/components/AppButton';
import { AppIcon } from '@/design/components/AppIcon';
import { AppText } from '@/design/components/AppText';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { radius, spacing } from '@/design/tokens';
import { useAuth } from '@/features/auth/AuthProvider';
import { Reveal, TravelAvatar, TravelPage, ui, useTravelMemory } from '@/features/discover/TravelUI';
import { souvenirNumber } from '@/features/discover/travel';
import { getShortPlaceName } from '@/features/trips/tripPresentation';
import { formatCalendarDate, parseCalendarDate } from '@/features/trips/domain/calendarDate';
import { useI18n } from '@/i18n/I18nProvider';
import { hapticSelection, hapticSuccess } from '@/platform/haptics/haptics';
import { findProvinceId } from './domain/journeys';
import { summarizeRecap } from './domain/recap';
import { PROVINCE_STAMPS, type ProvinceStampId } from './stamps';
import { TripStampImage } from './TripStampImage';
import { useJourneyTrips } from './useJourneyTrips';

export function PassportScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const { language } = useI18n();
  const vi = language === 'vi';
  const {
    theme: { colors: c },
  } = useAppTheme();
  const { trips, loading, retry } = useJourneyTrips();
  const memory = useTravelMemory('passport');
  const [page, setPage] = useState(0);
  const recap = useMemo(() => summarizeRecap(trips), [trips]);
  const covers = [
    { bg: c.hero, fg: c.onHero, accent: c.sun, min: 0, name: vi ? 'Ngọc bích' : 'Jade' },
    { bg: c.accentStrong, fg: c.onPrimary, accent: c.onPrimary, min: 1, name: vi ? 'San hô' : 'Coral' },
    { bg: c.sun, fg: c.onWarm, accent: c.hero, min: 3, name: vi ? 'Nắng' : 'Sun' },
  ];
  const choice = covers[Number(memory.value)];
  const cover = choice && choice.min <= trips.length ? choice : covers[0];
  const current = Math.min(page, trips.length);
  const trip = trips[current - 1];
  const region =
    trip?.latitude != null && trip.longitude != null && (!trip.countryCode || trip.countryCode === 'VN')
      ? findProvinceId(trip.latitude, trip.longitude)
      : null;
  const date = trip && parseCalendarDate(trip.startDate);
  const stamp = region ? PROVINCE_STAMPS[region as ProvinceStampId] : null;
  const change = (n: number) => {
    if (n) hapticSuccess();
    else hapticSelection();
    setPage(n);
  };
  return (
    <TravelPage title="Travel Passport" loading={loading || memory.loading} retry={retry}>
      <Reveal key={trip?.id ?? 'cover'} flip>
        {!trip ? (
          <View style={[styles.book, { backgroundColor: cover.bg }]}>
            <View style={[styles.inset, { borderColor: cover.accent }]}>
              <AppText variant="eyebrow" style={{ color: cover.accent }}>
                LUCKGAGE
              </AppText>
              <AppText variant="ticketTitle" style={[ui.center, { color: cover.fg }]}>
                PASSPORT
              </AppText>
              <View style={[styles.seal, { borderColor: cover.accent }]}>
                <TravelAvatar size={88} inverted />
              </View>
              <AppText variant="screenTitle" style={[ui.center, { color: cover.fg }]}>
                {user?.displayName}
              </AppText>
              <AppText variant="label" style={{ color: cover.accent, letterSpacing: 3 }}>
                {souvenirNumber(user?.id ?? '')}
              </AppText>
              <AppText variant="bodySmall" style={[ui.center, { color: cover.fg }]}>
                {trips.length} {vi ? 'chuyến' : 'trips'} · {recap.provinces.length}/34{' '}
                {vi ? 'tỉnh thành' : 'provinces'} · {recap.countries} {vi ? 'quốc gia' : 'countries'}
              </AppText>
            </View>
          </View>
        ) : (
          <View style={[styles.book, { backgroundColor: c.surface }]}>
            <View style={[styles.inset, { borderColor: c.outline }]}>
              <AppText variant="eyebrow" tone="primary">
                LUCKGAGE / {current} — {trips.length}
              </AppText>
              <AppText variant="screenTitle" style={ui.center}>
                {getShortPlaceName(trip.destinationLabel)}
              </AppText>
              <Reveal>
                {stamp ? (
                  <TripStampImage stamp={stamp} rotate={current % 2 ? 6 : -6} width={132} />
                ) : (
                  <View style={[styles.seal, { borderColor: c.primary }]}>
                    <AppIcon name="mapPin" color={c.primary} size={44} />
                    <AppText tone="primary" variant="label">
                      {trip.countryCode ?? 'LG'}
                    </AppText>
                  </View>
                )}
              </Reveal>
              {stamp && (
                <AppText style={ui.center} variant="bodySmall" tone="muted">
                  {vi ? stamp.captionVi : stamp.captionEn}
                </AppText>
              )}
              <AppText style={ui.center} variant="cardTitle">
                {trip.name}
              </AppText>
              <AppText tone="primary" variant="label">
                {date ? formatCalendarDate(date, language) : trip.startDate}
              </AppText>
            </View>
          </View>
        )}
      </Reveal>
      {trips.length > 0 ? (
        <View style={ui.row}>
          {current > 0 && (
            <AppButton
              size="sm"
              variant="secondary"
              icon="arrowLeft"
              label={vi ? 'Trang trước' : 'Previous'}
              onPress={() => change(current - 1)}
            />
          )}
          <AppButton
            style={ui.fill}
            size="sm"
            icon={current === trips.length ? 'retry' : 'arrowRight'}
            label={
              current === 0
                ? vi
                  ? 'Mở hộ chiếu'
                  : 'Open passport'
                : current === trips.length
                  ? vi
                    ? 'Về bìa'
                    : 'Cover'
                  : vi
                    ? 'Trang sau'
                    : 'Next page'
            }
            onPress={() => change(current === trips.length ? 0 : current + 1)}
          />
        </View>
      ) : (
        <AppText tone="muted">
          {vi ? 'Trang đầu tiên mở vào ngày khởi hành.' : 'Your first page opens on departure day.'}
        </AppText>
      )}
      {!trip ? (
        <View style={ui.stack}>
          <AppText variant="cardTitle">{vi ? 'Màu bìa' : 'Cover color'}</AppText>
          <View style={ui.wrap}>
            {covers.map((item, i) => {
              const locked = trips.length < item.min;
              return (
                <Pressable
                  key={i}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: cover === item, disabled: locked }}
                  disabled={locked}
                  onPress={() => memory.save(String(i))}
                  style={[ui.tile, { backgroundColor: item.bg }]}
                >
                  <AppText variant="label" style={{ color: item.fg }}>
                    {cover === item ? '✓ ' : ''}
                    {item.name}
                    {locked ? ' · ' + item.min + (vi ? ' chuyến' : ' trips') : ''}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {memory.failed && (
            <AppText tone="danger">{vi ? 'Không lưu được màu bìa.' : 'Could not save cover color.'}</AppText>
          )}
          <AppButton
            label={vi ? 'Xem sổ tem' : 'View stamp book'}
            variant="ghost"
            icon="book"
            onPress={() => router.navigate('/journeys')}
          />
        </View>
      ) : (
        <AppButton
          label="Luckgage Wrapped"
          icon="camera"
          variant="ghost"
          onPress={() => router.push({ pathname: '/wrapped', params: { tripId: trip.id } })}
        />
      )}
    </TravelPage>
  );
}
const styles = StyleSheet.create({
  book: {
    padding: spacing.x3,
    paddingLeft: spacing.x5,
    borderTopLeftRadius: radius.small,
    borderBottomLeftRadius: radius.small,
    borderTopRightRadius: radius.hero,
    borderBottomRightRadius: radius.hero,
  },
  inset: {
    padding: spacing.x4,
    gap: spacing.x4,
    alignItems: 'center',
    borderRadius: radius.panel,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 368,
  },
  seal: {
    width: 112,
    height: 112,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
