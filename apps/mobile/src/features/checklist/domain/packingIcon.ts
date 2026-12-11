export type PackingIconName =
  | 'document'
  | 'wallet'
  | 'clothes'
  | 'shoes'
  | 'electronics'
  | 'camera'
  | 'medicine'
  | 'toiletries'
  | 'food'
  | 'camping'
  | 'beach'
  | 'kids'
  | 'rain'
  | 'work'
  | 'luggage';

// First match wins, so specific phrases come before broad words ("giấy tờ" before shoes,
// "áo mưa" before clothes, "kem chống nắng" before toiletries).
const RULES: readonly (readonly [PackingIconName, readonly string[]])[] = [
  ['document', ['giay to', 'ho chieu', 'passport', 'cccd', 'cmnd', 'can cuoc', 'visa', 've may bay', 'ticket', 'document', 'bang lai', 'license']],
  ['wallet', ['tien', 'vi tien', 'wallet', 'the atm', 'the ngan hang', 'cash', 'money']],
  ['rain', ['ao mua', 'o du', 'umbrella', 'rain']],
  ['beach', ['do boi', 'kinh boi', 'phao boi', 'kem chong nang', 'bien', 'beach', 'swim', 'sunscreen']],
  ['camping', ['cam trai', 'leu', 'tui ngu', 'den pin', 'camping', 'tent', 'sleeping bag', 'flashlight']],
  ['camera', ['may anh', 'camera', 'gopro', 'flycam', 'drone']],
  ['electronics', ['sac', 'dien thoai', 'pin du phong', 'tai nghe', 'laptop', 'may tinh', 'cap ', 'adapter', 'o cam', 'charger', 'phone', 'headphone', 'electronic', 'dien tu']],
  ['medicine', ['thuoc', 'y te', 'so cuu', 'khau trang', 'vitamin', 'medicine', 'first aid', 'mask']],
  ['toiletries', ['ve sinh', 'ban chai', 'kem danh rang', 'sua tam', 'dau goi', 'my pham', 'khan giay', 'toiletr', 'toothbrush', 'shampoo', 'skincare']],
  ['shoes', ['giay dep', 'dep', 'sandal', 'shoe', 'giay the thao', 'sneaker']],
  ['clothes', ['quan ao', 'ao ', 'quan ', 'vay', 'dam', 'khan', 'mu ', 'non ', 'tat', 'gang tay', 'clothes', 'shirt', 'jacket', 'sock', 'hat', 'pants']],
  ['food', ['do an', 'an vat', 'nuoc uong', 'banh', 'food', 'snack', 'drink']],
  ['kids', ['tre em', 'em be', 'bim', 'sua bot', 'baby', 'kid']],
  ['work', ['cong tac', 'cong viec', 'business', 'work']],
];

function normalize(value: string): string {
  return ` ${value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

/** Picks an icon from the first text that matches a known packing group; falls back to luggage. */
export function packingIconFor(...texts: readonly (string | null | undefined)[]): PackingIconName {
  for (const text of texts) {
    if (!text) continue;
    const normalized = normalize(text);
    for (const [icon, words] of RULES) {
      if (words.some((word) => normalized.includes(` ${word.trimEnd()}${word.endsWith(' ') ? ' ' : ''}`))) return icon;
    }
  }
  return 'luggage';
}
