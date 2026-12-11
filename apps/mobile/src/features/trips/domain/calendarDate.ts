declare const calendarDateBrand: unique symbol;

export type CalendarDate = string & { readonly [calendarDateBrand]: true };

const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MILLISECONDS_PER_DAY = 86_400_000;

type CalendarDateParts = {
  year: number;
  month: number;
  day: number;
};

export function parseCalendarDate(value: string): CalendarDate | null {
  const match = CALENDAR_DATE_PATTERN.exec(value);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > daysInMonth) {
    return null;
  }

  return value as CalendarDate;
}

export function calendarDateFromLocalDate(date: Date): CalendarDate {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}` as CalendarDate;
}

export function calendarDateToLocalDate(value: string): Date {
  const parsed = parseCalendarDate(value);

  if (!parsed) {
    return new Date();
  }

  const { year, month, day } = calendarDateParts(parsed);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function addCalendarDays(date: CalendarDate, amount: number): CalendarDate {
  const timestamp = calendarDateToUtcTimestamp(date) + amount * MILLISECONDS_PER_DAY;
  const nextDate = new Date(timestamp);

  return `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}-${String(
    nextDate.getUTCDate(),
  ).padStart(2, '0')}` as CalendarDate;
}

export function compareCalendarDates(first: CalendarDate, second: CalendarDate): number {
  return first.localeCompare(second);
}

export function differenceInCalendarDays(start: CalendarDate, end: CalendarDate): number {
  return Math.round(
    (calendarDateToUtcTimestamp(end) - calendarDateToUtcTimestamp(start)) / MILLISECONDS_PER_DAY,
  );
}

export function formatCalendarDate(date: CalendarDate, language: 'vi' | 'en'): string {
  const { year, month, day } = calendarDateParts(date);

  return new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function calendarDateToUtcTimestamp(date: CalendarDate): number {
  const { year, month, day } = calendarDateParts(date);
  return Date.UTC(year, month - 1, day);
}

function calendarDateParts(date: CalendarDate): CalendarDateParts {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Short month label for date tiles: "thg 12" / "Dec". */
export function formatShortMonth(date: CalendarDate, language: 'vi' | 'en'): string {
  const { month } = calendarDateParts(date);
  return language === 'vi' ? `thg ${month}` : EN_MONTHS[month - 1]!;
}

export function calendarDay(date: CalendarDate): number {
  return calendarDateParts(date).day;
}

/**
 * Compact trip range that drops what the reader already knows: the repeated month, and the year
 * when it is the current one. "17–19 thg 12", "Nov 28 – Dec 2", "Dec 30, 2026 – Jan 2, 2027".
 */
export function formatDateRange(
  start: CalendarDate,
  end: CalendarDate,
  language: 'vi' | 'en',
  today: CalendarDate,
): string {
  const a = calendarDateParts(start);
  const b = calendarDateParts(end);
  const currentYear = calendarDateParts(today).year;
  const showYear = a.year !== currentYear || b.year !== currentYear;
  const dayMonth = (parts: CalendarDateParts) =>
    language === 'vi' ? `${parts.day} thg ${parts.month}` : `${EN_MONTHS[parts.month - 1]} ${parts.day}`;
  const withYear = (text: string, year: number) => `${text}, ${year}`;

  if (a.year !== b.year) {
    return `${withYear(dayMonth(a), a.year)} – ${withYear(dayMonth(b), b.year)}`;
  }
  let range: string;
  if (start === end) range = dayMonth(a);
  else if (a.month === b.month) {
    range = language === 'vi' ? `${a.day}–${b.day} thg ${a.month}` : `${EN_MONTHS[a.month - 1]} ${a.day}–${b.day}`;
  } else range = `${dayMonth(a)} – ${dayMonth(b)}`;
  return showYear ? withYear(range, b.year) : range;
}
