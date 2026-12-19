import { useLocalSearchParams } from 'expo-router';

import { MembersScreen } from '@/features/members/MembersScreen';

export default function BoardingPassRoute() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();

  return <MembersScreen pass tripId={tripId?.trim() ?? ''} />;
}
