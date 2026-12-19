import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { AppIcon, type AppIconName } from '@/design/components/AppIcon';
import { AppText } from '@/design/components/AppText';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { spacing, radius } from '@/design/tokens';
import { getShortPlaceName } from '@/features/trips/tripPresentation';
import type { Trip } from '@/features/trips/domain/trip';
import { useI18n } from '@/i18n/I18nProvider';
import { hapticSelection, hapticSuccess } from '@/platform/haptics/haptics';

import { winningLines } from './travel';
import { PlayfulLuki, TravelPage, ui, useTravelMemory } from './TravelUI';

const tasks: [AppIconName, string, string][] = [
  ['food', 'Thử món mới', 'Try a new dish'],
  ['camera', 'Chụp bình minh', 'Capture sunrise'],
  ['mapPin', 'Ghé chợ địa phương', 'Visit a market'],
  ['shoes', 'Đi bộ 1 km', 'Walk 1 km'],
  ['user', 'Chụp ảnh kỷ niệm', 'Take a selfie'],
  ['book', 'Học một từ mới', 'Learn a local word'],
  ['map', 'Thử đường mới', 'Try a new route'],
  ['weather', 'Ngắm hoàng hôn', 'Watch sunset'],
  ['share', 'Gửi lời chúc', 'Send a postcard'],
];

export function BingoScreen({ tripId }: { tripId: string }) {
  const { language, t } = useI18n();
  const vi = language === 'vi';
  const {
    theme: { colors: c },
  } = useAppTheme();
  const trips = useTripRepository();
  const [trip, setTrip] = useState<Trip | null>();
  const [attempt, retry] = useState(0);
  const [error, setError] = useState(false);
  const memory = useTravelMemory('bingo.' + tripId);
  useEffect(() => {
    let active = true;
    void trips
      .getById(tripId)
      .then((value) => {
        if (active) {
          setTrip(value);
          setError(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [trips, tripId, attempt]);
  const checked = tasks.flatMap((_, i) => (memory.value?.includes(String(i)) ? [i] : []));
  const wins = winningLines(checked);
  function toggle(i: number) {
    const next = checked.includes(i) ? checked.filter((id) => id !== i) : [...checked, i];
    if (winningLines(next).length > wins.length) hapticSuccess();
    else hapticSelection();
    memory.save(next.join(''));
  }
  return (
    <TravelPage
      title="Travel Bingo"
      loading={!error && (trip === undefined || memory.loading)}
      retry={
        error
          ? () => {
              setError(false);
              retry(attempt + 1);
            }
          : undefined
      }
    >
      {trip ? (
        <>
          <View style={[ui.ticket, ui.row, { backgroundColor: c.hero }]}>
            <View style={[ui.stack, ui.fill]}>
              <AppText variant="label" style={{ color: c.onHeroMuted }}>
                {getShortPlaceName(trip.destination)} · {checked.length}/9
              </AppText>
              <AppText variant="screenTitle" accessibilityLiveRegion="polite" style={{ color: c.sun }}>
                {wins.length ? 'BINGO × ' + wins.length : vi ? 'Nối 3 ô liên tiếp' : 'Complete a line'}
              </AppText>
            </View>
            <PlayfulLuki pose={wins.length ? 'celebrate' : 'explore'} icon="check" width={80} />
          </View>
          <AppText tone="muted" variant="bodySmall">
            {vi
              ? 'Chạm vào việc bạn đã làm. Đủ hàng ngang, dọc hoặc chéo là thắng.'
              : 'Tap completed challenges. Finish a row, column or diagonal to win.'}
          </AppText>
          <View style={{ gap: spacing.x2 }}>
            {[0, 3, 6].map((start) => (
              <View key={start} style={{ flexDirection: 'row', gap: spacing.x2 }}>
                {tasks.slice(start, start + 3).map(([icon, v, e], offset) => {
                  const id = start + offset;
                  const done = checked.includes(id);
                  const win = wins.some((line) => line.includes(id));
                  const color = win ? c.onWarm : done ? c.onPrimary : c.ink;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: done }}
                      style={[styles.square, { backgroundColor: win ? c.sun : done ? c.primary : c.surface }]}
                      onPress={() => toggle(id)}
                    >
                      <AppIcon name={done ? 'check' : icon} color={done ? color : c.primary} size={24} />
                      <AppText variant="label" style={[ui.center, { color }]}>
                        {vi ? v : e}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
          <AppText tone={memory.failed ? 'danger' : 'muted'} variant="caption">
            {memory.failed
              ? vi
                ? 'Không lưu được tiến độ.'
                : 'Could not save progress.'
              : vi
                ? 'Bảng cá nhân được lưu trên máy này.'
                : 'Your board is saved on this device.'}
          </AppText>
        </>
      ) : (
        <AppText>{t('tripNotFound')}</AppText>
      )}
    </TravelPage>
  );
}
const styles = StyleSheet.create({
  square: {
    flex: 1,
    minHeight: 108,
    padding: spacing.x2,
    borderRadius: radius.panel,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x2,
  },
});
