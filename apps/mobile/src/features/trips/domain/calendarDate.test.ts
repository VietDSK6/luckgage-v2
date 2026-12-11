import {
  addCalendarDays,
  calendarDateFromLocalDate,
  calendarDateToLocalDate,
  calendarDay,
  differenceInCalendarDays,
  formatDateRange,
  formatShortMonth,
  parseCalendarDate,
} from './calendarDate';

describe('calendar dates', () => {
  test('accepts real dates and rejects impossible or non-normalized dates', () => {
    expect(parseCalendarDate('2028-02-29')).toBe('2028-02-29');
    expect(parseCalendarDate('2027-02-29')).toBeNull();
    expect(parseCalendarDate('2026-2-09')).toBeNull();
    expect(parseCalendarDate('2026-13-01')).toBeNull();
  });

  test('performs date arithmetic without changing calendar-day strings', () => {
    const date = parseCalendarDate('2026-12-31');
    const start = parseCalendarDate('2026-11-05');
    const end = parseCalendarDate('2026-11-08');

    expect(date && addCalendarDays(date, 1)).toBe('2027-01-01');
    expect(start && end && differenceInCalendarDays(start, end)).toBe(3);
  });

  test('uses local calendar parts instead of converting through UTC', () => {
    const localLateNight = new Date(2026, 10, 5, 23, 45);

    expect(calendarDateFromLocalDate(localLateNight)).toBe('2026-11-05');
    expect(calendarDateFromLocalDate(calendarDateToLocalDate('2026-11-05'))).toBe('2026-11-05');
  });
});

describe('compact date ranges', () => {
  const d = (value: string) => parseCalendarDate(value)!;
  const today = d('2026-12-11');

  test('drops the repeated month and the current year', () => {
    expect(formatDateRange(d('2026-12-17'), d('2026-12-19'), 'vi', today)).toBe('17–19 thg 12');
    expect(formatDateRange(d('2026-12-17'), d('2026-12-19'), 'en', today)).toBe('Dec 17–19');
    expect(formatDateRange(d('2026-11-28'), d('2026-12-02'), 'vi', today)).toBe('28 thg 11 – 2 thg 12');
    expect(formatDateRange(d('2026-12-17'), d('2026-12-17'), 'en', today)).toBe('Dec 17');
  });

  test('keeps the year when it is not the current one', () => {
    expect(formatDateRange(d('2027-01-03'), d('2027-01-05'), 'vi', today)).toBe('3–5 thg 1, 2027');
    expect(formatDateRange(d('2026-12-30'), d('2027-01-02'), 'en', today)).toBe('Dec 30, 2026 – Jan 2, 2027');
  });

  test('labels months for date tiles', () => {
    expect(formatShortMonth(d('2026-12-17'), 'vi')).toBe('thg 12');
    expect(formatShortMonth(d('2026-12-17'), 'en')).toBe('Dec');
    expect(calendarDay(d('2026-12-07'))).toBe(7);
  });
});
