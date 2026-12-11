import { getTripStamp } from './tripStamp';

describe('trip stamps', () => {
  test('finds the province stamp from destination coordinates', () => {
    expect(getTripStamp({ destinationDetails: { label: 'Đà Lạt', latitude: 11.9404, longitude: 108.4583 } as never })?.nameVi).toBe('Lâm Đồng');
    expect(getTripStamp({ destinationDetails: { label: 'Hà Nội', latitude: 21.0285, longitude: 105.8542 } as never })?.nameVi).toBe('Hà Nội');
  });

  test('has no stamp without coordinates or outside Vietnam', () => {
    expect(getTripStamp({ destinationDetails: undefined })).toBeNull();
    expect(getTripStamp({ destinationDetails: { label: 'Paris', latitude: 48.8566, longitude: 2.3522 } as never })).toBeNull();
  });
});
