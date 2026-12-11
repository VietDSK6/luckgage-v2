import { findMoney, guessReceiptAmount, guessReceiptTitle, readReceipt, titleAfterScan } from './receipt';

describe('receipt reading', () => {
  test('reads Vietnamese money formats and the k suffix', () => {
    expect(findMoney('Thành tiền: 450.000đ')).toEqual([450_000]);
    expect(findMoney('TOTAL 1,250,000 VND')).toEqual([1_250_000]);
    expect(findMoney('Tổng 385 000 ₫')).toEqual([385_000]);
    expect(findMoney('Trà đá 45k')).toEqual([45_000]);
    expect(findMoney('Thanh toán 120.000,00')).toEqual([120_000]);
    expect(findMoney('Ngày 10/12/2026 22:05')).toEqual([]);
    // OCR often collapses the gap between quantity and price.
    expect(findMoney('Lẩu gà lá é 2 340.000')).toEqual([340_000]);
  });

  test('prefers the amount payable over subtotals, discounts, cash and change', () => {
    const lines = [
      'NHÀ HÀNG LẨU GÀ LÁ É',
      'Đ/C: 12 Bùi Thị Xuân, Đà Lạt',
      'ĐT: 0263 3822 999',
      'Lẩu gà lá é (lớn)   2   340.000',
      'Nước suối           4    40.000',
      'Tổng tiền hàng:          420.000',
      'Giảm giá 10%:             42.000',
      'Tổng thanh toán:         378.000',
      'Tiền khách đưa:          500.000',
      'Tiền thừa:               122.000',
    ];
    expect(guessReceiptAmount(lines)).toBe(378_000);
  });

  test('takes the amount from the next line when the label stands alone', () => {
    expect(guessReceiptAmount(['Cộng tiền hàng', 'TỔNG CỘNG', '1.200.000 đ', 'Tiền mặt', '1.500.000'])).toBe(1_200_000);
  });

  test('ignores item counts next to total labels', () => {
    expect(guessReceiptAmount(['Tổng số lượng: 6', 'Thành tiền 210.000'])).toBe(210_000);
  });

  test('falls back to the largest plausible amount and ignores phone numbers and cash', () => {
    expect(guessReceiptAmount(['Hotline 0909123456', 'Cà phê sữa 29.000', 'Bánh mì 25.000', 'Tiền mặt 100.000'])).toBe(29_000);
    expect(guessReceiptAmount(['Không có số tiền nào ở đây'])).toBeNull();
    expect(guessReceiptAmount(['ĐT: 0263 3822 999', 'MST 5800123456', 'Bánh căn 35.000'])).toBe(35_000);
  });

  test('picks the shop name and skips receipt headers', () => {
    expect(guessReceiptTitle(['HÓA ĐƠN BÁN HÀNG', 'PHỞ THÌN BỜ HỒ', 'ĐC: 13 Lò Đúc'])).toBe('Phở Thìn Bờ Hồ');
    expect(guessReceiptTitle(['Highlands Coffee', 'Tel: 1900 1755'])).toBe('Highlands Coffee');
    expect(guessReceiptTitle(['12/12/2026', '0909 123 456'])).toBeNull();
  });

  test('splits recognised blocks into lines', () => {
    expect(readReceipt(['GRAB\nChuyến xe đến Bến xe Liên tỉnh', 'Tổng cộng\n86.000đ'])).toEqual({
      amount: 86_000,
      title: 'Grab',
    });
  });
});

describe('titleAfterScan', () => {
  test('fills an empty title from the receipt', () => {
    expect(titleAfterScan('', null, 'Cà Phê Đà Lạt')).toBe('Cà Phê Đà Lạt');
  });

  test('replaces a title the previous scan filled in', () => {
    expect(titleAfterScan('Cà Phê Đà Lạt', 'Cà Phê Đà Lạt', 'Vincommerce')).toBe('Vincommerce');
    expect(titleAfterScan('Cà Phê Đà Lạt', 'Cà Phê Đà Lạt', null)).toBe('');
  });

  test('keeps a title the user typed or edited', () => {
    expect(titleAfterScan('Ăn tối', null, 'Vincommerce')).toBe('Ăn tối');
    expect(titleAfterScan('Cà phê sáng', 'Cà Phê Đà Lạt', 'Vincommerce')).toBe('Cà phê sáng');
  });
});
