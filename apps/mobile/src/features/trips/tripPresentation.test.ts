import { getShortPlaceName, getTripHeaderTitle } from './tripPresentation';

describe('trip presentation', () => {
  test('shortens geocoded addresses to the place people say', () => {
    expect(getShortPlaceName('Thành Phố Lạng Sơn, Lạng Sơn, Việt Nam')).toBe('Lạng Sơn');
    expect(getShortPlaceName('Đà Lạt, Lâm Đồng, Việt Nam')).toBe('Đà Lạt');
    expect(getShortPlaceName('TP. Hồ Chí Minh, Việt Nam')).toBe('Hồ Chí Minh');
    expect(getShortPlaceName('Hội An')).toBe('Hội An');
  });

  test('keeps a custom trip name and shortens names copied from the address', () => {
    expect(getTripHeaderTitle({ name: 'Đà Lạt · Demo', destination: 'Đà Lạt, Lâm Đồng, Việt Nam' })).toBe('Đà Lạt · Demo');
    expect(getTripHeaderTitle({ name: 'Đà Nẵng, Đà Nẵng, Việt Nam', destination: 'Đà Nẵng, Đà Nẵng, Việt Nam' })).toBe('Đà Nẵng');
  });
});
