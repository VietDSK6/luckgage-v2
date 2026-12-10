import { useLocalSearchParams } from 'expo-router';

import { ExpensesScreen } from '@/features/expenses/ExpensesScreen';

export default function ExpensesRoute() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();

  return <ExpensesScreen tripId={tripId?.trim() ?? ''} />;
}
