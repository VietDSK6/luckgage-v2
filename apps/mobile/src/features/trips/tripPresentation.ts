import type { MessageKey } from '@/i18n/messages';

import type { Trip, TripType } from './domain/trip';

/** "Thành Phố Lạng Sơn, Lạng Sơn, Việt Nam" → "Lạng Sơn": the part people actually say. */
export function getShortPlaceName(destination: string): string {
  const first = destination.split(',')[0]?.trim() || destination.trim();
  const withoutPrefix = first.replace(/^(thành phố|thành phô|tp\.?|tỉnh|city of)\s+/iu, '').trim();
  return withoutPrefix || first;
}

/** The trip's own name, or the short place name when the trip is just named after its address. */
export function getTripHeaderTitle(trip: Pick<Trip, 'name' | 'destination'>): string {
  const name = trip.name.trim();
  if (name !== trip.destination.trim()) return name;
  return getShortPlaceName(name);
}

export const tripTypeMessageKeys: Record<TripType, MessageKey> = {
  leisure: 'tripTypeLeisure',
  business: 'tripTypeBusiness',
  camping: 'tripTypeCamping',
  beach: 'tripTypeBeach',
  hiking: 'tripTypeHiking',
  cityTrip: 'tripTypeCityTrip',
  roadTrip: 'tripTypeRoadTrip',
  international: 'tripTypeInternational',
  other: 'tripTypeOther',
};
