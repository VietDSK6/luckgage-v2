import { createContext, type PropsWithChildren, useContext, useMemo } from 'react';

import { useApiClient } from '@/data/remote/ApiClientProvider';

import { RemoteExpenseRepository, type ExpenseRepository } from './ExpenseRepository';

const ExpenseRepositoryContext = createContext<ExpenseRepository | null>(null);

export function ExpenseRepositoryProvider({ children }: PropsWithChildren) {
  const api = useApiClient();
  const repository = useMemo(() => new RemoteExpenseRepository(api), [api]);

  return <ExpenseRepositoryContext.Provider value={repository}>{children}</ExpenseRepositoryContext.Provider>;
}

export function useExpenseRepository(): ExpenseRepository {
  const repository = useContext(ExpenseRepositoryContext);
  if (!repository) throw new Error('useExpenseRepository must be used inside ExpenseRepositoryProvider');
  return repository;
}
