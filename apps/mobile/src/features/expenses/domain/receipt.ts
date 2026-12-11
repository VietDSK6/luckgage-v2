import { MAX_EXPENSE_AMOUNT } from './expenses';

export type ReceiptGuess = { amount: number | null; title: string | null };

/** Total labels, strongest first; a later label of the same rank wins (it usually comes after discounts). */
const TOTAL_LABELS: readonly (readonly string[])[] = [
  ['tong thanh toan', 'can thanh toan', 'khach can tra', 'khach phai tra', 'phai thanh toan', 'grand total', 'amount due', 'total due'],
  ['tong cong', 'tong so tien', 'thanh toan'],
  ['tong tien', 'thanh tien', 'total', 'tong'],
];

/** Lines that hold money but never the bill total: cash handed over, change, savings. */
/** Lines whose numbers are contact details, not money. */
const CONTACT_LABELS = ['tel', 'dt:', 'dt ', 'sdt', 'dien thoai', 'hotline', 'phone', 'mst', 'ma so thue', 'so hd', 'stk'];

const IGNORED_MONEY_LABELS = [
  'tien khach dua',
  'khach dua',
  'tien mat',
  'tien thua',
  'tien tra lai',
  'tra lai khach',
  'giam gia',
  'chiet khau',
  'khuyen mai',
  'tiet kiem',
  'change',
  'cash',
  'discount',
  'subtotal',
  'tam tinh',
];

/** Header lines that are not the shop name. */
const NOT_A_TITLE = [
  'hoa don',
  'phieu',
  'receipt',
  'invoice',
  'bill',
  'dia chi',
  'd/c',
  'dc:',
  'tel',
  'dien thoai',
  'hotline',
  'sdt',
  'mst',
  'ma so thue',
  'ngay',
  'date',
  'gio',
  'wifi',
  'pass',
  'ban',
  'thu ngan',
  'cashier',
  'so hd',
  'so:',
];

// Grouped thousands (450.000 / 1,250,000), space-grouped thousands that start with two or three
// digits (385 000; a lone digit before a space is usually a quantity, as in "2 340.000"), or a
// plain run of 4–9 digits, then an optional ",00" tail and an optional currency or "k" suffix.
const MONEY = /(?<![\d/:.,])(\d{1,3}(?:[.,]\d{3})+|\d{2,3}(?: \d{3})+|\d{4,9})(?:[.,]0{1,2})?\s*(k\b|vnd\b|vnđ\b|đ|₫|d\b)?(?![\d/:])/gi;
const SMALL_K = /(?<![\d.,])(\d{1,4})\s*k\b/gi;

export function normalizeReceiptText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Money values on one line, in đồng. */
export function findMoney(line: string): number[] {
  const values: number[] = [];
  for (const match of line.matchAll(MONEY)) {
    const digits = match[1]!.replace(/[.,\s]/g, '');
    // Prices never start with 0; phone numbers, codes and dates often do.
    if (digits.startsWith('0')) continue;
    let value = Number(digits);
    if (match[2]?.toLowerCase() === 'k') value *= 1000;
    if (Number.isSafeInteger(value) && value >= 1 && value <= MAX_EXPENSE_AMOUNT) values.push(value);
  }
  // "45k" style amounts are shorter than four digits, so MONEY skips them.
  for (const match of line.matchAll(SMALL_K)) {
    const value = Number(match[1]) * 1000;
    if (value >= 1 && value <= MAX_EXPENSE_AMOUNT && !values.includes(value)) values.push(value);
  }
  return values;
}

function labelRank(normalized: string): number | null {
  if (IGNORED_MONEY_LABELS.some((label) => normalized.includes(label))) return null;
  // "Tổng số lượng" and similar count lines are not money.
  if (/tong (so luong|sl|so mon|mon)/.test(normalized)) return null;
  for (const [rank, labels] of TOTAL_LABELS.entries()) {
    if (labels.some((label) => new RegExp(`(^|[^a-z])${label}([^a-z]|$)`).test(normalized))) return rank;
  }
  return null;
}

/**
 * Guesses the bill total from recognised text. Lines with a total label win; the amount may sit on
 * the label line or the next one. Without any label, the largest plausible amount is used.
 */
export function guessReceiptAmount(lines: readonly string[]): number | null {
  let best: { rank: number; amount: number } | null = null;
  for (const [index, line] of lines.entries()) {
    const rank = labelRank(normalizeReceiptText(line));
    if (rank === null) continue;
    const amounts = findMoney(line);
    const next = lines[index + 1];
    const candidate = amounts.at(-1) ?? (next !== undefined && labelRank(normalizeReceiptText(next)) === null ? findMoney(next).at(-1) : undefined);
    if (candidate !== undefined && (best === null || rank <= best.rank)) best = { rank, amount: candidate };
  }
  if (best) return best.amount;

  let largest: number | null = null;
  for (const line of lines) {
    const normalized = normalizeReceiptText(line);
    if (IGNORED_MONEY_LABELS.some((label) => normalized.includes(label))) continue;
    if (CONTACT_LABELS.some((label) => normalized.startsWith(label) || normalized.includes(` ${label}`))) continue;
    for (const value of findMoney(line)) {
      if (value >= 1000 && (largest === null || value > largest)) largest = value;
    }
  }
  return largest;
}

/** Picks the first header line that reads like a shop name, tidied for the title field. */
export function guessReceiptTitle(lines: readonly string[]): string | null {
  for (const raw of lines.slice(0, 6)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    const normalized = normalizeReceiptText(line);
    const letters = normalized.replace(/[^a-z]/g, '').length;
    if (letters < 3 || letters < normalized.replace(/\s/g, '').length / 2) continue;
    if (NOT_A_TITLE.some((word) => new RegExp(`(^|[^a-z])${word.replace(/[/:]/g, '\\$&')}`).test(normalized))) continue;
    if (labelRank(normalized) !== null || findMoney(line).length > 0) continue;
    const tidy = line === line.toLocaleUpperCase('vi') ? toTitleCase(line) : line;
    return tidy.slice(0, 120);
  }
  return null;
}

export function readReceipt(blocks: readonly string[]): ReceiptGuess {
  const lines = blocks.flatMap((block) => block.split(/\r?\n/)).map((line) => line.trim()).filter(Boolean);
  return { amount: guessReceiptAmount(lines), title: guessReceiptTitle(lines) };
}

function toTitleCase(value: string): string {
  return value
    .toLocaleLowerCase('vi')
    .replace(/(^|\s)(\p{L})/gu, (_match, space: string, letter: string) => space + letter.toLocaleUpperCase('vi'));
}

/**
 * Title after a scan: a title the last scan filled in (or an empty field) follows the new receipt;
 * a title the user typed is kept.
 */
export function titleAfterScan(current: string, lastScanned: string | null, scanned: string | null): string {
  const filledByScan = current.trim().length === 0 || (lastScanned !== null && current === lastScanned);
  if (!filledByScan) return current;
  return scanned ?? (current === lastScanned ? '' : current);
}
