import type { TripSuggestion } from '@/features/trip-suggestions/domain/tripSuggestion';
import {
  dailyBudget,
  drawDestination,
  personality,
  profiles,
  questions,
  tripMood,
  winningLines,
} from './travel';

const prefs = { days: 0, party: 1, budget: 0, style: -1 };
function item(slug: string, tags: string[], days = 2): TripSuggestion {
  return {
    id: slug,
    slug,
    tags,
    title: slug,
    tripType: null,
    summary: '',
    suggestedDurationDays: days,
    image: { url: '', alt: '' },
    destination: {
      label: slug,
      latitude: null,
      longitude: null,
      country: null,
      countryCode: null,
      timezone: null,
      providerPlaceId: null,
      adminArea: null,
    },
  };
}
const coast = item('coast', ['beach', 'island'], 4);
const city = item('city', ['food'], 2);

test('all six styles have equal representation and recent answers break ties', () => {
  const ids = questions.flatMap((q) => q.choices.map((a) => a[0]));
  profiles.forEach((_, i) => expect(ids.filter((id) => id === i)).toHaveLength(3));
  expect(personality([1, 2, 3, 3, 1, 2])).toBe(2);
});
test('draw respects budget and duration even if all destinations are excluded', () => {
  expect(drawDestination([coast], { ...prefs, days: 3 })).toBeNull();
  expect(drawDestination([city], { ...prefs, budget: 1000000 })).toBeNull();
  expect(drawDestination([city], { ...prefs, budget: 1000000, party: 2 })).toBe(city);
  expect(dailyBudget(coast, 1)).toBeGreaterThan(dailyBudget(coast, 3));
});
test('uses DNA weights and avoids repeats when possible', () => {
  expect(drawDestination([city, coast], { ...prefs, style: 1 }, undefined, () => 0.5)).toBe(coast);
  expect(drawDestination([city, coast], { ...prefs, style: 4 }, undefined, () => 0.5)).toBe(city);
  expect(drawDestination([city, coast], prefs, 'coast')).toBe(city);
  expect(drawDestination([city], prefs, 'city')).toBe(city);
});
test('bingo recognizes intersecting lines, not isolated checks', () => {
  expect(winningLines([0, 1, 3])).toHaveLength(0);
  expect(winningLines([0, 2, 4, 6, 8])).toHaveLength(2);
  expect(winningLines([0, 1, 2, 3, 4, 5, 6, 7, 8])).toHaveLength(8);
});
test('packing and weather change Luki independently', () => {
  expect(tripMood('beach', 0, 0)).toEqual({ pose: 'rest', icon: 'beach' });
  expect(tripMood('beach', 1, 2, 65)).toEqual({ pose: 'packing', icon: 'rain' });
  expect(tripMood('camping', 2, 2)).toEqual({ pose: 'celebrate', icon: 'camping' });
});
