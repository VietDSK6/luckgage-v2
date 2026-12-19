import { groupTripsByProvince, type JourneyTrip } from './journeys';

export function summarizeRecap(trips: JourneyTrip[]) {
  const companions = new Map<string, { name: string; count: number }>();
  const types = new Map<string, number>();
  const countries = new Set<string>();
  let days = 0;
  let packed = 0;
  let costliest: JourneyTrip | undefined;
  let longest: JourneyTrip | undefined;
  for (const trip of trips) {
    days += trip.dayCount;
    packed += trip.packedItemCount;
    if (trip.countryCode) countries.add(trip.countryCode);
    if (trip.tripType) types.set(trip.tripType, (types.get(trip.tripType) ?? 0) + 1);
    if ((trip.totalSpent ?? 0) > (costliest?.totalSpent ?? 0)) costliest = trip;
    if (trip.dayCount > (longest?.dayCount ?? 0)) longest = trip;
    for (const person of trip.companions ?? []) {
      companions.set(person.id, { name: person.name, count: (companions.get(person.id)?.count ?? 0) + 1 });
    }
  }
  const provinces = groupTripsByProvince(trips).provinces;
  if (provinces.length) countries.add('VN');
  const favorite = [...types].sort((a, b) => b[1] - a[1])[0]?.[0];
  const companion = [...companions.values()].sort((a, b) => b.count - a.count)[0];
  return {
    days,
    packed,
    countries: countries.size,
    provinces,
    favorite,
    companion,
    costliest,
    longest,
    count: trips.length,
  };
}
