import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { AppButton } from '@/design/components/AppButton';
import { AppListGroup, AppListRow } from '@/design/components/AppListRow';
import { AppText } from '@/design/components/AppText';
import { TravelTicketDivider } from '@/design/components/TravelTicketDivider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';

import { profiles } from './travel';
import { PlayfulLuki, TravelPage, ui, useTravelMemory } from './TravelUI';

export function DiscoverScreen() {
  const router = useRouter();
  const { t, language } = useI18n();
  const vi = language === 'vi';
  const {
    theme: { colors: c },
  } = useAppTheme();
  const dna = useTravelMemory('dna');
  const profile = profiles[Number(dna.value ?? -1)];
  return (
    <TravelPage home title={vi ? 'Khám phá' : 'Discover'}>
      <View style={[ui.ticket, { backgroundColor: c.hero }]}>
        <View style={ui.row}>
          <View style={[ui.fill, ui.stack]}>
            <AppText variant="ticketTitle" style={{ color: c.onHero }}>
              {vi ? 'Điểm đến bí mật' : 'Surprise me'}
            </AppText>
            <AppText style={{ color: c.onHeroMuted }}>
              {vi
                ? 'Quay chọn điểm đến theo gu và ngân sách.'
                : 'Spin for a trip that fits your style and budget.'}
            </AppText>
          </View>
          <PlayfulLuki pose="explore" icon="mapPin" width={96} />
        </View>
        <TravelTicketDivider />
        <AppButton
          icon="retry"
          label={vi ? 'Quay điểm đến' : 'Spin for a trip'}
          onPress={() => router.push('/surprise')}
          variant="secondary"
        />
      </View>
      <AppListGroup>
        <AppListRow
          title="Travel DNA"
          subtitle={profile?.name ?? (vi ? '6 câu hỏi tìm gu du lịch' : 'Find your style in 6 questions')}
          icon="appearance"
          iconTone="warm"
          onPress={() => router.push('/dna')}
        />
        <AppListRow
          title="Travel Passport"
          subtitle={vi ? 'Hộ chiếu và tem hành trình' : 'Your passport and trip stamps'}
          icon="book"
          onPress={() => router.push('/passport')}
        />
        <AppListRow
          title="Luckgage Wrapped"
          subtitle={vi ? 'Nhìn lại những chuyến đã đi' : 'Relive your trips'}
          icon="camera"
          onPress={() => router.push('/wrapped')}
        />
      </AppListGroup>
      <AppListGroup>
        <AppListRow
          icon="mapPin"
          title={t('tripsExplore')}
          onPress={() => router.push('/trip/suggestions')}
        />
        <AppListRow icon="book" title={t('guidesTitle')} onPress={() => router.push('/trip/guides')} />
      </AppListGroup>
    </TravelPage>
  );
}
