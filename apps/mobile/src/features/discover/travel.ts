import type { LukiPose } from '@/design/components/BrandLuki';
import type { AppIconName } from '@/design/components/AppIcon';
import type { TripSuggestion } from '@/features/trip-suggestions/domain/tripSuggestion';
import type { TripType } from '@/features/trips/domain/trip';

export const profiles = [
  {
    name: 'The Explorer',
    vi: 'Bạn mê lối mòn mới và những cung đường lạ.',
    en: 'Your best days start on a new trail.',
    pose: 'explore',
    icon: 'camping',
    tags: ['trekking', 'mountain', 'nature', 'road-trip', 'hiking', 'camping'],
  },
  {
    name: 'The Chiller',
    vi: 'Bạn chọn gió biển và những sáng không báo thức.',
    en: 'Sea breezes and slow mornings are your thing.',
    pose: 'rest',
    icon: 'beach',
    tags: ['beach', 'island', 'bay', 'leisure', 'cool-weather'],
  },
  {
    name: 'The Storyteller',
    vi: 'Bạn luôn tìm được góc chụp ít người thấy.',
    en: 'You find an unexpected angle in every place.',
    pose: 'stamp',
    icon: 'camera',
    tags: ['heritage', 'highland', 'mountain', 'bay', 'history'],
  },
  {
    name: 'The Minimalist',
    vi: 'Một chiếc ba lô là đủ cho chuyến đi của bạn.',
    en: 'All you need is a backpack and a free weekend.',
    pose: 'wave',
    icon: 'luggage',
    tags: ['weekend', 'city', 'cityTrip', 'homestay'],
  },
  {
    name: 'The Food Hunter',
    vi: 'Bạn nhớ một thành phố qua những món đã ăn.',
    en: 'You remember cities by their flavors.',
    pose: 'wallet',
    icon: 'food',
    tags: ['food', 'market', 'city', 'street-food'],
  },
  {
    name: 'The Planner',
    vi: 'Bạn đã có cả phương án dự phòng khi trời mưa.',
    en: 'You even have a plan for rainy days.',
    pose: 'packing',
    icon: 'checklist',
    tags: ['cruise', 'history', 'heritage', 'cityTrip', 'business'],
  },
] satisfies { name: string; vi: string; en: string; pose: LukiPose; icon: AppIconName; tags: string[] }[];

export const questions: { vi: string; en: string; choices: [number, string, string][] }[] = [
  {
    vi: 'Vừa đến nơi, bạn làm gì?',
    en: 'What comes first on arrival?',
    choices: [
      [0, 'Đi dạo khám phá', 'Explore on foot'],
      [4, 'Hỏi quán ăn ngon', 'Ask for local eats'],
      [1, 'Nghỉ bên cửa sổ', 'Relax by the window'],
    ],
  },
  {
    vi: 'Món nào luôn ở trong túi?',
    en: 'What stays in your bag?',
    choices: [
      [2, 'Máy ảnh', 'Camera'],
      [5, 'Lịch trình chi tiết', 'Detailed itinerary'],
      [3, 'Chỉ điện thoại thôi', 'Just my phone'],
    ],
  },
  {
    vi: 'Bạn muốn dậy sớm vì điều gì?',
    en: 'What gets you up early?',
    choices: [
      [4, 'Chợ sáng', 'Morning market'],
      [2, 'Ánh sáng bình minh', 'First light'],
      [0, 'Leo núi', 'A long hike'],
    ],
  },
  {
    vi: 'Đi chơi cuối tuần thì sao?',
    en: 'Your ideal weekend?',
    choices: [
      [1, 'Nằm dài trên biển', 'A lazy beach day'],
      [3, 'Xách túi đi ngay', 'Grab a bag and go'],
      [5, 'Đặt sẵn mọi thứ', 'Everything pre-booked'],
    ],
  },
  {
    vi: 'Trời bất ngờ đổ mưa…',
    en: 'It starts to rain…',
    choices: [
      [5, 'Đổi sang kế hoạch B', 'Switch to plan B'],
      [0, 'Mặc áo mưa đi tiếp', 'Keep exploring in a raincoat'],
      [2, 'Chụp phố trong mưa', 'Photograph the wet streets'],
    ],
  },
  {
    vi: 'Bạn mang gì về nhà?',
    en: 'What comes home with you?',
    choices: [
      [3, 'Không mua gì thêm', 'Nothing extra'],
      [1, 'Một tinh thần thư thái', 'A refreshed mind'],
      [4, 'Đặc sản địa phương', 'Local treats'],
    ],
  },
];

// Each style appears three times. Most recent preference breaks an equal score.
export function personality(answers: number[]) {
  const scores = profiles.map((_, i) => answers.filter((x) => x === i).length);
  return [...answers].reverse().find((x) => scores[x] === Math.max(...scores)) ?? 0;
}

export type Preferences = { days: number; budget: number; party: number; style: number };
export function dailyBudget(item: TripSuggestion, party: number) {
  // Approximate on-site expenses in VND, excluding transport to the destination.
  const base = item.tags.some((tag) => ['island', 'cruise'].includes(tag))
    ? 1100000
    : item.tags.some((tag) => ['mountain', 'highland', 'beach'].includes(tag))
      ? 800000
      : 600000;
  return base - (party === 2 ? 100000 : party === 3 ? 150000 : 0);
}

export function matchingDestinations(items: TripSuggestion[], prefs: Preferences) {
  return items.filter(
    (item) =>
      (!prefs.days || item.suggestedDurationDays <= prefs.days) &&
      (!prefs.budget || dailyBudget(item, prefs.party) * item.suggestedDurationDays <= prefs.budget),
  );
}

export function drawDestination(
  items: TripSuggestion[],
  prefs: Preferences,
  previous?: string,
  random = Math.random,
) {
  const eligible = matchingDestinations(items, prefs);
  const pool = eligible.length > 1 ? eligible.filter((item) => item.slug !== previous) : eligible;
  const tags = profiles[prefs.style]?.tags ?? [];
  const score = (item: TripSuggestion) => {
    const keys = [...item.tags, item.tripType ?? ''];
    const group =
      prefs.party === 3
        ? ['beach', 'kayak', 'road-trip']
        : prefs.party === 2
          ? ['heritage', 'cool-weather', 'cruise']
          : ['city', 'trekking', 'weekend'];
    return (
      1 + (keys.some((tag) => tags.includes(tag)) ? 6 : 0) + (keys.some((tag) => group.includes(tag)) ? 2 : 0)
    );
  };
  let ticket = random() * pool.reduce((n, item) => n + score(item), 0);
  return pool.find((item) => (ticket -= score(item)) < 0) ?? null;
}

export function tripMood(
  type: TripType,
  packed: number,
  total: number,
  rain?: number,
  high?: number,
): { pose: LukiPose; icon: AppIconName } {
  const icon =
    (rain ?? 0) >= 60
      ? 'rain'
      : (high ?? 0) >= 30
        ? 'weather'
        : type === 'beach'
          ? 'beach'
          : type === 'camping' || type === 'hiking'
            ? 'camping'
            : type === 'business'
              ? 'work'
              : 'mapPin';
  const pose =
    total > 0 && packed === total
      ? 'celebrate'
      : packed > 0
        ? 'packing'
        : type === 'hiking' || type === 'camping'
          ? 'explore'
          : 'rest';
  return { icon, pose };
}

export const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
export const winningLines = (checked: number[]) =>
  lines.filter((line) => line.every((i) => checked.includes(i)));

export function souvenirNumber(id: string) {
  let n = 5381;
  for (const char of id) n = Math.imul(n, 33) ^ char.charCodeAt(0);
  return 'LG' + (n >>> 0).toString(36).toUpperCase().padStart(7, '0');
}
