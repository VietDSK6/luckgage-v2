import { packingIconFor } from './packingIcon';

describe('packing icons', () => {
  test('maps common Vietnamese and English groups', () => {
    expect(packingIconFor('Giấy tờ tùy thân')).toBe('document');
    expect(packingIconFor('Quần áo')).toBe('clothes');
    expect(packingIconFor('Sạc điện thoại')).toBe('electronics');
    expect(packingIconFor('Thuốc cá nhân')).toBe('medicine');
    expect(packingIconFor('Đồ vệ sinh')).toBe('toiletries');
    expect(packingIconFor('Toiletries')).toBe('toiletries');
    expect(packingIconFor('Camping gear')).toBe('camping');
  });

  test('prefers specific phrases over broad words', () => {
    expect(packingIconFor('Áo mưa')).toBe('rain');
    expect(packingIconFor('Kem chống nắng')).toBe('beach');
    expect(packingIconFor('Áo khoác nhẹ')).toBe('clothes');
    expect(packingIconFor('Giày thể thao')).toBe('shoes');
  });

  test('tries each text in order and falls back to luggage', () => {
    expect(packingIconFor('Lều', 'Đồ thiết yếu')).toBe('camping');
    expect(packingIconFor('Món lạ', 'Đồ thiết yếu')).toBe('luggage');
    expect(packingIconFor(null, undefined)).toBe('luggage');
  });
});
