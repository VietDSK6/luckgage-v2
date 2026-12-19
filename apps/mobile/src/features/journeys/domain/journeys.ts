import { findProvinceId, VIETNAM_PROVINCES } from '../vietnamMap';
export { findProvinceId, projectToMap, ringsToSvgPath } from '../vietnamMap';

export type JourneyTrip = {
  id: string;
  name: string;
  destinationLabel: string;
  countryCode?: string | null;
  tripType?: string;
  companions?: { id: string; name: string }[];
  totalSpent?: number;
  latitude: number | null;
  longitude: number | null;
  startDate: string;
  endDate: string;
  dayCount: number;
  packedItemCount: number;
};

export type VisitedProvince = { id: string; name: string; trips: JourneyTrip[] };

/** Groups trips by the province containing their destination; trips without a match are returned apart. */
export function groupTripsByProvince(trips: readonly JourneyTrip[]): {
  provinces: VisitedProvince[];
  unmapped: JourneyTrip[];
} {
  const byId = new Map<string, VisitedProvince>();
  const unmapped: JourneyTrip[] = [];
  for (const trip of trips) {
    const id = (trip.countryCode && trip.countryCode !== 'VN') || trip.latitude === null || trip.longitude === null ? null : findProvinceId(trip.latitude, trip.longitude);
    const province = id ? VIETNAM_PROVINCES.find((candidate) => candidate.id === id) : undefined;
    if (!province) {
      unmapped.push(trip);
      continue;
    }
    const entry = byId.get(province.id) ?? { id: province.id, name: province.name, trips: [] };
    entry.trips.push(trip);
    byId.set(province.id, entry);
  }
  return {
    provinces: [...byId.values()].sort((first, second) => second.trips.length - first.trips.length || first.name.localeCompare(second.name, 'vi')),
    unmapped,
  };
}
