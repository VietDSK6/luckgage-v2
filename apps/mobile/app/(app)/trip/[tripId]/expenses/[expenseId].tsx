import { useLocalSearchParams } from 'expo-router';

import { ExpenseFormScreen } from '@/features/expenses/ExpenseFormScreen';

export default function EditExpenseRoute() {
  const { expenseId, tripId } = useLocalSearchParams<{ expenseId?: string; tripId?: string }>();

  return <ExpenseFormScreen expenseId={expenseId?.trim() ?? ''} tripId={tripId?.trim() ?? ''} />;
}
