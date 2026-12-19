import type { Trip } from '@/features/trips/domain/trip';

import { findProvinceId } from './domain/journeys';
import { PROVINCE_STAMPS, type ProvinceStamp } from './stamps';

const cache = new Map<string, ProvinceStamp | null>();

/**
 * The province stamp for a trip's destination, used as the trip's illustration. Trips without
 * coordinates, or outside Vietnam's provinces, have none.
 */
export function getTripStamp(trip: Pick<Trip, 'destinationDetails'>): ProvinceStamp | null {
  if (trip.destinationDetails?.countryCode && trip.destinationDetails.countryCode !== 'VN') return null;
  const latitude = trip.destinationDetails?.latitude;
  const longitude = trip.destinationDetails?.longitude;
  if (latitude == null || longitude == null) return null;
  const key = `${latitude},${longitude}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const id = findProvinceId(latitude, longitude);
  const stamp = id && id in PROVINCE_STAMPS ? PROVINCE_STAMPS[id as keyof typeof PROVINCE_STAMPS] : null;
  cache.set(key, stamp);
  return stamp;
}
