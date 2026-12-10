import { useLocalSearchParams } from 'expo-router';

import { ExpenseFormScreen } from '@/features/expenses/ExpenseFormScreen';

export default function NewExpenseRoute() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();

  return <ExpenseFormScreen tripId={tripId?.trim() ?? ''} />;
}
