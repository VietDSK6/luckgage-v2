import { useEffect, useState } from 'react';
import { useTravelStatsRepository } from '@/data/repositories/TravelStatsRepositoryProvider';
import { calendarDateFromLocalDate } from '@/features/trips/domain/calendarDate';
import type { JourneyTrip } from './domain/journeys';

export function useJourneyTrips() {
  const repo = useTravelStatsRepository();
  const [trips, setTrips] = useState<JourneyTrip[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void repo
      .get(calendarDateFromLocalDate(new Date()))
      .then((stats) => {
        if (active) {
          setTrips(stats.trips);
          setState('ready');
        }
      })
      .catch(() => {
        if (active) setState('error');
      });
    return () => {
      active = false;
    };
  }, [repo, attempt]);
  return {
    trips,
    loading: state === 'loading',
    retry:
      state === 'error'
        ? () => {
            setState('loading');
            setAttempt((n) => n + 1);
          }
        : undefined,
  };
}
