import { useLocalSearchParams } from 'expo-router';

import { BingoScreen } from '@/features/discover/BingoScreen';

export default function BingoRoute() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();

  return <BingoScreen tripId={tripId?.trim() ?? ''} />;
}
