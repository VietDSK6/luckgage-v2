import { View } from 'react-native';
import { AppText } from '@/design/components/AppText';
import { BrandLuki } from '@/design/components/BrandLuki';
import { TravelTicketDivider } from '@/design/components/TravelTicketDivider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useAuth } from '@/features/auth/AuthProvider';
import { ui } from '@/features/discover/TravelUI';
import { souvenirNumber } from '@/features/discover/travel';
import { TripStampImage } from '@/features/journeys/TripStampImage';
import { getTripStamp } from '@/features/journeys/tripStamp';
import { formatCalendarDate } from '@/features/trips/domain/calendarDate';
import type { Trip } from '@/features/trips/domain/trip';
import { getShortPlaceName } from '@/features/trips/tripPresentation';
import { useI18n } from '@/i18n/I18nProvider';

export function BoardingPass({ trip }: { trip: Trip }) {
  const { user } = useAuth();
  const { language } = useI18n();
  const {
    theme: { colors: c },
  } = useAppTheme();
  const vi = language === 'vi';
  const stamp = getTripStamp(trip);
  return (
    <View style={[ui.ticket, { backgroundColor: c.hero }]}>
      <View style={ui.row}>
        <AppText style={[ui.fill, { color: c.sun }]} variant="sectionTitle">
          luckgage
        </AppText>
        <AppText style={{ color: c.onHeroMuted }} variant="eyebrow">
          {souvenirNumber(trip.id)}
        </AppText>
      </View>
      <View style={ui.row}>
        <View style={ui.fill}>
          <AppText variant="ticketTitle" style={{ color: c.onHero }}>
            {getShortPlaceName(trip.destination)}
          </AppText>
          {trip.name !== trip.destination && <AppText style={{ color: c.onHeroMuted }}>{trip.name}</AppText>}
        </View>
        {stamp ? (
          <TripStampImage stamp={stamp} width={64} rotate={7} />
        ) : (
          <BrandLuki pose="wave" width={72} />
        )}
      </View>
      <TravelTicketDivider />
      <View style={ui.row}>
        {([trip.startDate, trip.endDate] as const).map((date, i) => (
          <View key={i} style={ui.fill}>
            <AppText variant="caption" style={{ color: c.onHeroMuted }}>
              {i ? (vi ? 'Ngày về' : 'Return') : vi ? 'Ngày đi' : 'Departure'}
            </AppText>
            <AppText variant="label" style={{ color: c.onHero }}>
              {formatCalendarDate(date, language)}
            </AppText>
          </View>
        ))}
      </View>
      <AppText style={{ color: c.sun }} variant="sectionTitle">
        {user?.displayName}
      </AppText>
    </View>
  );
}
