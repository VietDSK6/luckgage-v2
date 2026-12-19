import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { ActivityChart } from './ActivityChart';
import { TravelMap } from './TravelMap';

test('selects a province via the map ranking and the accessible selector', async () => {
  const user = userEvent.setup();
  render(
    <TravelMap
      total={6}
      provinces={[
        { id: 'ha-noi', count: 3 },
        { id: 'da-nang', count: 2 },
      ]}
    />,
  );
  const select = screen.getByRole('combobox', { name: 'Tỉnh thành' });
  expect(select).toHaveValue('ha-noi');
  expect(screen.getByText('QĐ. Trường Sa')).toBeInTheDocument();
  expect(screen.getByText('QĐ. Hoàng Sa')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /Đà Nẵng/ }));
  expect(select).toHaveValue('da-nang');
  await user.selectOptions(select, 'hue');
  expect(screen.getByText('0 chuyến')).toBeInTheDocument();
  expect(screen.getByText(/1 chuyến ngoài bản đồ/)).toBeInTheDocument();
});

test('changes chart period and inspects counts for a single date', async () => {
  const user = userEvent.setup();
  const days = Array.from({ length: 90 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
    trips: i % 2,
    users: 1,
  }));
  render(<ActivityChart days={days} />);
  expect(screen.getByText('30 tài khoản mới')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '7 ngày' }));
  expect(screen.getByText('7 tài khoản mới')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /31\/03, 1 chuyến/ }));
  expect(screen.getByText('1 tài khoản mới')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '90 ngày' }));
  expect(screen.getByText('90 tài khoản mới')).toBeInTheDocument();
});
