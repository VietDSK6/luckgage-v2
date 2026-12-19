import { summarizeRecap } from './recap';
import type { JourneyTrip } from './journeys';

const trip: JourneyTrip = {
  id: 'a',
  destinationLabel: 'Hà Nội',
  name: 'Hà Nội',
  startDate: '2026-06-10',
  endDate: '2026-06-15',
  latitude: 21.0285,
  longitude: 105.8542,
  countryCode: 'VN',
  dayCount: 6,
  packedItemCount: 12,
  totalSpent: 2000,
  tripType: 'CITY_TRIP',
  companions: [
    { id: 'x', name: 'Lan' },
    { id: 'y', name: 'An' },
  ],
};

test('groups by member id, counts provinces once and leaves foreign trips off the local map', () => {
  const stats = summarizeRecap([
    trip,
    { ...trip, id: 'b', totalSpent: 5000, companions: [{ id: 'y', name: 'An' }] },
    { ...trip, id: 'c', countryCode: 'TH', tripType: 'BEACH', companions: [{ id: 'z', name: 'Lan' }] },
  ]);
  expect(stats).toMatchObject({
    count: 3,
    days: 18,
    packed: 36,
    countries: 2,
    companion: { name: 'An', count: 2 },
    favorite: 'CITY_TRIP',
    costliest: { id: 'b' },
  });
  expect(stats.provinces).toHaveLength(1);
  expect(stats.provinces[0].trips).toHaveLength(2);
});
test('omits personal stats unavailable from earlier API versions', () => {
  const stats = summarizeRecap([{ ...trip, totalSpent: undefined, companions: undefined }]);
  expect(stats.costliest).toBeUndefined();
  expect(stats.companion).toBeUndefined();
});
