import { spacing } from '@/design/tokens';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/design/components/AppText';
import { getTripStamp } from '@/features/journeys/tripStamp';
import { RemoteImage } from '@/design/components/RemoteImage';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { getShortPlaceName } from '@/features/trips/tripPresentation';
import { useI18n } from '@/i18n/I18nProvider';

import type { TripSuggestion } from './domain/tripSuggestion';

const CARD_WIDTH = 236;

/** Photo cards that show the actual destinations instead of a text row pointing at them. */
export function SuggestionCarousel({ items, onOpen }: { items: readonly TripSuggestion[]; onOpen: (slug: string) => void }) {
  const { theme } = useAppTheme();
  const { t } = useI18n();

  return (
    <ScrollView
      contentContainerStyle={styles.track}
      decelerationRate="fast"
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={CARD_WIDTH + 12}
      style={styles.scroller}>
      {items.map((item) => (
        <Pressable
          accessibilityHint={t('suggestionOpen')}
          accessibilityLabel={`${item.title}, ${t('suggestionDuration', { count: item.suggestedDurationDays })}`}
          accessibilityRole="button"
          key={item.id}
          onPress={() => onOpen(item.slug)}
          style={({ pressed }) => [
            styles.card,
            { backgroundColor: theme.colors.surface, borderRadius: theme.radius.card },
            pressed ? styles.pressed : null,
          ]}>
          <RemoteImage alt={item.image.alt} fallbackSource={getTripStamp({ destinationDetails: item.destination })?.image} style={styles.image} uri={item.image.url} />
          <View style={styles.copy}>
            <AppText numberOfLines={1} variant="bodyStrong">{item.title}</AppText>
            <AppText numberOfLines={1} tone="muted" variant="bodySmall">
              {getShortPlaceName(item.destination.label)} · {t('suggestionDuration', { count: item.suggestedDurationDays })}
            </AppText>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Bleeds to the screen edges so the next card peeks in and invites a swipe.
  scroller: { marginHorizontal: -16 },
  track: { paddingHorizontal: spacing.x4, gap: spacing.x3 },
  card: { width: CARD_WIDTH, overflow: 'hidden' },
  image: { width: CARD_WIDTH, height: 140 },
  copy: { padding: spacing.x3, gap: spacing.x1 / 2 },
  pressed: { opacity: 0.85 },
});
