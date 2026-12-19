import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import RootLayout from '../app/_layout';
import MainTabsLayout from '../app/(app)/(tabs)/_layout';
import IndexRoute from '../app/(app)/(tabs)/index';
import JourneysRoute from '../app/(app)/(tabs)/journeys';
import DiscoverRoute from '../app/(app)/(tabs)/discover';
import DnaRoute from '../app/(app)/dna';
import SurpriseRoute from '../app/(app)/surprise';
import WrappedRoute from '../app/(app)/wrapped';
import PassportRoute from '../app/(app)/passport';
import BingoRoute from '../app/(app)/trip/[tripId]/bingo';
import BoardingPassRoute from '../app/(app)/trip/[tripId]/pass';
import SettingsRoute from '../app/(app)/(tabs)/settings';
import TripDetailRoute from '../app/(app)/trip/[tripId]/index';
import ChecklistRoute from '../app/(app)/trip/[tripId]/checklist';
import MembersRoute from '../app/(app)/trip/[tripId]/members';
import PackingStudioRoute from '../app/(app)/trip/[tripId]/packing-studio';
import EditTripRoute from '../app/(app)/trip/[tripId]/edit';
import JoinTripRoute from '../app/(app)/trip/join';
import NewTripRoute from '../app/(app)/trip/new';
import type {
  ApiChecklistCategory,
  ApiChecklistItem,
  ApiTrip,
} from '../src/data/remote/apiTypes';

const persistedTrip: ApiTrip = {
  id: 'trip-1',
  name: 'Hội An',
  destination: {
    label: 'Hội An',
    providerPlaceId: null,
    latitude: null,
    longitude: null,
    timezone: null,
    countryCode: null,
    adminArea: null,
    country: null,
  },
  startDate: '2026-11-05',
  endDate: '2026-11-08',
  tripType: 'LEISURE',
  timelineStatus: 'ACTIVE',
  daysUntilStart: 0,
  checklistProgress: { packedItems: 0, totalItems: 0, percentage: 0 },
  memberPreview: [{ userId: 'owner-1', displayName: 'Luckgage Demo', role: 'OWNER' }],
  currentUserRole: 'OWNER',
  note: null,
  version: 1,
  updatedAt: '2026-11-05T00:00:00.000Z',
};

const fetchMock = globalThis.fetch as jest.Mock;
let serverTrip: ApiTrip | null;
let serverCategories: ApiChecklistCategory[];
let serverMembers: { userId: string; displayName: string; role: 'OWNER' | 'MEMBER'; joinedAt: string }[];
let appliedPackingRequest: unknown;

function apiResponse(status: number, body?: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  };
}

function installApiMock() {
  fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const path = url.pathname.replace('/api/v1', '');
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;

    if (path === '/trips' && method === 'GET') {
      const items = serverTrip ? [serverTrip] : [];
      return apiResponse(200, {
        items,
        page: 1,
        pageSize: 100,
        totalItems: items.length,
        totalPages: items.length ? 1 : 0,
      });
    }
    if (path === '/me/travel-stats') {
      return apiResponse(200,{tripCount:1, dayCount:3, packedItemCount:8, trips:[
        {id:'trip-1',name:'Nghỉ hè',destinationLabel:'Hội An',latitude:15.88,longitude:108.338,
          dayCount:3,packedItemCount:8,startDate:'2026-07-01',endDate:'2026-07-03',tripType:'BEACH'},
      ]});
    }
    if (path === '/trip-suggestions') {
      return apiResponse(200,{items:[{id:'1',slug:'hoi-an',title:'Ghé phố cổ',summary:'Phố bên sông',tags:['city'],
        image:{url:'https://example.invalid/hoi-an.png',alt:'Phố cổ'},tripPrefill:{destination:persistedTrip.destination,tripType:'LEISURE',suggestedDurationDays:2}}]});
    }
    if (path === '/locations/search' && method === 'GET') {
      return apiResponse(200, { items: [] });
    }
    if (path === '/trip-invites/preview' && method === 'POST') {
      return apiResponse(200, {
        tripId: 'trip-1',
        tripName: 'Hội An',
        destinationLabel: 'Hội An',
        startDate: '2026-11-05',
        endDate: '2026-11-08',
        ownerDisplayName: 'Luckgage Demo',
        memberCount: serverMembers.length,
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      });
    }
    if (path === '/trip-invites/join' && method === 'POST') {
      serverTrip = { ...persistedTrip, currentUserRole: 'MEMBER' };
      return apiResponse(200, serverTrip);
    }
    if (path === '/trips' && method === 'POST') {
      serverTrip = {
        ...persistedTrip,
        name: body.name,
        destination: { ...persistedTrip.destination, ...body.destination },
        startDate: body.startDate,
        endDate: body.endDate,
        tripType: body.tripType,
        note: body.note,
      };
      return apiResponse(201, serverTrip);
    }
    if (path === '/trips/trip-1' && method === 'GET') {
      return serverTrip ? apiResponse(200, serverTrip) : apiResponse(404, apiProblem(404));
    }
    if (path === '/trips/trip-1' && method === 'PATCH') {
      if (!serverTrip) return apiResponse(404, apiProblem(404));
      serverTrip = {
        ...serverTrip,
        ...body,
        destination: { ...serverTrip.destination, ...body.destination },
        version: serverTrip.version + 1,
        updatedAt: '2026-11-06T00:00:00.000Z',
      };
      return apiResponse(200, serverTrip);
    }
    if (path === '/trips/trip-1' && method === 'DELETE') {
      serverTrip = null;
      return apiResponse(204);
    }
    if (path === '/trips/trip-1/checklist' && method === 'GET') {
      return apiResponse(200, {
        tripId: 'trip-1',
        progress: { packedItems: 0, totalItems: 0, percentage: 0 },
        categories: serverCategories,
      });
    }
    if (path === '/trips/trip-1/members' && method === 'GET') {
      return apiResponse(200, { items: serverMembers });
    }
    if (path === '/trips/trip-1/invites' && method === 'POST') {
      return apiResponse(201, {
        id: 'invite-1',
        code: 'LUCK-8K4M2P7Q',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        maxUses: body.maxUses,
        useCount: 0,
      });
    }
    if (path === '/trips/trip-1/invites/invite-1' && method === 'DELETE') {
      return apiResponse(204);
    }
    if (path.startsWith('/trips/trip-1/members/') && method === 'DELETE') {
      const userId = path.split('/').at(-1);
      serverMembers = serverMembers.filter((member) => member.userId !== userId);
      return apiResponse(204);
    }
    if (path === '/trips/trip-1/checklist/categories' && method === 'POST') {
      const category: ApiChecklistCategory = {
        id: 'category-1',
        name: body.name,
        position: 0,
        version: 1,
        items: [],
      };
      serverCategories.push(category);
      return apiResponse(201, category);
    }
    if (path === '/checklist-categories/category-1/items' && method === 'POST') {
      const item: ApiChecklistItem = {
        id: `item-${serverCategories[0].items.length + 1}`,
        name: body.name,
        quantity: body.quantity ?? 1,
        note: body.note ?? null,
        isPacked: false,
        isEssential: false,
        assignedToUserId: null,
        position: serverCategories[0].items.length,
        version: 1,
        createdAt: '2026-11-05T00:00:00.000Z',
        updatedAt: '2026-11-05T00:00:00.000Z',
      };
      serverCategories[0].items.push(item);
      return apiResponse(201, item);
    }
    if (path === '/checklist-items/item-1' && method === 'PATCH') {
      const item = serverCategories[0].items[0];
      Object.assign(item, body, {
        version: item.version + 1,
        updatedAt: '2026-11-06T00:00:00.000Z',
      });
      return apiResponse(200, item);
    }
    if (path === '/trips/trip-1/weather' && method === 'GET') {
      return apiResponse(200, {
        status: 'UNAVAILABLE',
        fetchedAt: null,
        daily: [],
        lowTemperatureCelsius: null,
        highTemperatureCelsius: null,
        rainChancePercent: null,
      });
    }
    if (path === '/trips/trip-1/packing-suggestions/preview' && method === 'POST') {
      return apiResponse(200, {
        source: 'RULE_BASED',
        sourceLabel: 'Gợi ý theo quy tắc; thời tiết không bắt buộc',
        generatedAt: '2026-11-06T00:00:00.000Z',
        weatherStatus: 'UNAVAILABLE',
        categories: [
          {
            clientKey: 'documents',
            name: 'Giấy tờ',
            items: [
              {
                clientKey: 'photo-id',
                name: 'Giấy tờ tùy thân',
                quantity: 1,
                note: null,
                reason: 'Giấy tờ thiết yếu',
                matchedRules: [{ ruleId: 'rule-1', version: 1 }],
              },
            ],
          },
        ],
      });
    }
    if (path === '/trips/trip-1/packing-suggestions/apply' && method === 'POST') {
      appliedPackingRequest = body;
      return apiResponse(201, {
        addedCategoryCount: body.categories.length,
        addedItemCount: body.categories.flatMap((category: { items: unknown[] }) => category.items)
          .length,
        checklistProgress: { packedItems: 0, totalItems: 1, percentage: 0 },
      });
    }
    return apiResponse(404, apiProblem(404));
  });
}

function apiProblem(status: number) {
  return { status, code: 'NOT_FOUND', title: 'Not found', detail: 'Not found' };
}

beforeEach(() => {
  jest.clearAllMocks();
  serverTrip = null;
  serverCategories = [];
  serverMembers = [
    {
      userId: 'owner-1',
      displayName: 'Luckgage Demo',
      role: 'OWNER',
      joinedAt: '2026-11-05T00:00:00.000Z',
    },
  ];
  appliedPackingRequest = null;
  installApiMock();
});

describe('app navigation', () => {
  test('opens Discover and turns six quiz answers into a real trip suggestion', async () => {
    const user = userEvent.setup();
    await renderRouter({ _layout:RootLayout,'(tabs)/_layout':MainTabsLayout,'(tabs)/index':IndexRoute,
      '(tabs)/journeys':JourneysRoute,'(tabs)/settings':SettingsRoute,'(tabs)/discover':DiscoverRoute,dna:DnaRoute,surprise:SurpriseRoute });
    await screen.findByText('Chưa có chuyến đi nào');
    await user.press(await screen.findByRole('tab',{name:'Khám phá'}));
    await user.press(await screen.findByText('Travel DNA'));
    for (const label of ['Đi dạo khám phá','Máy ảnh','Leo núi','Đặt sẵn mọi thứ','Mặc áo mưa đi tiếp','Đặc sản địa phương']) {
      await user.press(await screen.findByText(label));
    }
    expect(await screen.findByText('The Explorer')).toBeTruthy();
    await user.press(screen.getByText('Chọn điểm đến'));
    await user.press(await screen.findByRole('button',{name:'Quay điểm đến'}));
    expect(await screen.findByText('Ghé phố cổ',{}, {timeout:4500})).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url, init]) => url.endsWith('/trips') && init?.method === 'POST')).toBe(false);
  }, 12000);

  test('opens a passport stamp, its trip recap and a privacy-safe poster', async () => {
    const user = userEvent.setup();
    await renderRouter({_layout:RootLayout,index:IndexRoute,passport:PassportRoute,wrapped:WrappedRoute},{initialUrl:'/passport'});
    await user.press(await screen.findByText('Mở hộ chiếu'));
    expect(await screen.findByText('Nghỉ hè')).toBeTruthy();
    await user.press(screen.getByText('Luckgage Wrapped'));
    expect(await screen.findByText('3 ngày')).toBeTruthy();
    for(let i=0;i<3;i++)await user.press(await screen.findByText('Tiếp theo'));
    expect(screen.getByText('Người mê biển')).toBeTruthy();
    await user.press(screen.getByText('Xem poster'));
    expect(await screen.findByText('Sao chép ảnh')).toBeTruthy();
  });

  test('marks a bingo line and undoes it without changing the checklist', async () => {
    serverTrip={...persistedTrip};
    const user=userEvent.setup();
    await renderRouter({_layout:RootLayout,index:IndexRoute,'trip/[tripId]/bingo':BingoRoute},{initialUrl:'/trip/trip-1/bingo'});
    for(const label of ['Thử món mới','Chụp bình minh','Ghé chợ địa phương'])await user.press(await screen.findByText(label));
    expect(await screen.findByText('BINGO × 1')).toBeTruthy();
    await user.press(screen.getByText('Thử món mới'));
    expect(screen.queryByText('BINGO × 1')).toBeNull();
    expect(serverCategories).toEqual([]);
  });

  test('keeps invite creation owner-only on the boarding pass', async () => {
    serverTrip={...persistedTrip,currentUserRole:'MEMBER'};
    await renderRouter({_layout:RootLayout,index:IndexRoute,'trip/[tripId]/pass':BoardingPassRoute},{initialUrl:'/trip/trip-1/pass'});
    expect(await screen.findByText('Ngày đi')).toBeTruthy();
    expect(screen.queryByText('Tạo mã mời')).toBeNull();
    expect(fetchMock.mock.calls.some(([url])=>url.endsWith('/invites'))).toBe(false);
  });

  test('moves from an empty Trips Hub to settings and changes preferences', async () => {
    const user = userEvent.setup();

    await renderRouter({
      _layout: RootLayout,
      '(tabs)/_layout': MainTabsLayout,
      '(tabs)/index': IndexRoute,
      '(tabs)/settings': SettingsRoute,
      '(tabs)/discover': DiscoverRoute,
      '(tabs)/journeys': JourneysRoute,
      'trip/new': NewTripRoute,
    });

    expect(await screen.findByRole('header', { name: 'Chuyến đi' })).toBeTruthy();
    expect(screen.getByText('Chưa có chuyến đi nào')).toBeTruthy();

    await user.press(screen.getByRole('tab', { name: 'Cài đặt' }));
    expect(await screen.findByRole('header', { name: 'Cài đặt' })).toBeTruthy();

    await user.press(screen.getByRole('radio', { name: 'Tối' }));
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: 'Tối', checked: true })).toBeTruthy();
    });

    await user.press(screen.getByRole('radio', { name: 'English' }));
    expect(await screen.findByRole('header', { name: 'Settings' })).toBeTruthy();
  });

  test('validates create-trip input and reaches review without writing early', async () => {
    const user = userEvent.setup();

    await renderRouter(
      {
        _layout: RootLayout,
        index: IndexRoute,
        settings: SettingsRoute,
        'trip/new': NewTripRoute,
      },
      { initialUrl: '/trip/new' },
    );

    expect(await screen.findByText('Điểm đến & lịch trình')).toBeTruthy();
    await user.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(await screen.findByText('Hãy nhập điểm đến.')).toBeTruthy();

    await user.type(screen.getByLabelText('Điểm đến'), 'Hội An');
    await user.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(await screen.findByRole('header', { name: 'Kiểu chuyến đi' })).toBeTruthy();

    await user.press(screen.getByRole('button', { name: 'Xem lại chuyến đi' }));
    expect(await screen.findByRole('header', { name: 'Xem lại chuyến đi' })).toBeTruthy();
    expect(screen.getAllByText('Hội An').length).toBeGreaterThan(0);
  });

  test('creates a trip and opens its persisted detail', async () => {
    const user = userEvent.setup();
    await renderRouter(
      {
        _layout: RootLayout,
        index: IndexRoute,
        settings: SettingsRoute,
        'trip/new': NewTripRoute,
        'trip/[tripId]/index': TripDetailRoute,
      },
      { initialUrl: '/trip/new' },
    );

    await user.type(await screen.findByLabelText('Điểm đến'), 'Hội An');
    await user.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    await user.press(await screen.findByRole('button', { name: 'Xem lại chuyến đi' }));
    await user.press(await screen.findByRole('button', { name: 'Lưu chuyến đi' }));

    expect(await screen.findByText('Mở danh sách đồ')).toBeTruthy();
    expect(screen.getAllByText('Hội An').length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/trips$/),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  test('loads the edit flow and persists an update before returning to detail', async () => {
    const user = userEvent.setup();
    serverTrip = { ...persistedTrip };

    await renderRouter(
      {
        _layout: RootLayout,
        index: IndexRoute,
        'trip/[tripId]/index': TripDetailRoute,
        'trip/[tripId]/edit': EditTripRoute,
      },
      { initialUrl: '/trip/trip-1/edit' },
    );

    expect((await screen.findByLabelText('Điểm đến')).props.value).toBe('Hội An');
    await user.press(await screen.findByRole('button', { name: 'Lưu thay đổi' }));

    expect(await screen.findByText('Mở danh sách đồ')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/trips\/trip-1$/),
      expect.objectContaining({ method: 'PATCH' }),
    );
  });

  test('confirms and deletes a persisted trip', async () => {
    const user = userEvent.setup();
    serverTrip = { ...persistedTrip };

    await renderRouter(
      {
        _layout: RootLayout,
        index: IndexRoute,
        'trip/[tripId]/index': TripDetailRoute,
      },
      { initialUrl: '/trip/trip-1' },
    );

    await user.press(await screen.findByRole('button', { name: 'Thêm tùy chọn' }));
    await user.press(await screen.findByRole('button', { name: 'Xóa chuyến đi' }));
    expect(await screen.findByRole('header', { name: 'Xóa chuyến đi này?' })).toBeTruthy();
    await user.press(screen.getByRole('button', { name: 'Xóa chuyến đi' }));

    await waitFor(() => {
      expect(serverTrip).toBeNull();
    });
    expect(await screen.findByRole('header', { name: 'Chuyến đi' })).toBeTruthy();
  });

  test('creates a checklist category, quick-adds an item, and packs it', async () => {
    const user = userEvent.setup();
    serverTrip = { ...persistedTrip };

    await renderRouter(
      {
        _layout: RootLayout,
        index: IndexRoute,
        'trip/[tripId]/index': TripDetailRoute,
        'trip/[tripId]/checklist': ChecklistRoute,
      },
      { initialUrl: '/trip/trip-1/checklist' },
    );

    expect(await screen.findByText('Danh sách đang trống')).toBeTruthy();
    await user.type(screen.getByPlaceholderText('Ví dụ: Quần áo'), 'Tài liệu');
    await user.press(screen.getByRole('button', { name: 'Thêm danh mục' }));

    expect(await screen.findByRole('header', { name: 'Tài liệu' })).toBeTruthy();
    await user.type(screen.getByPlaceholderText('Thêm nhanh vật dụng…'), 'Hộ chiếu');
    await user.press(screen.getByRole('button', { name: 'Thêm vật dụng vào Tài liệu' }));

    const item = await screen.findByRole('checkbox', {
      name: 'Hộ chiếu, số lượng 1, chưa xếp',
    });
    await user.press(item);

    expect(await screen.findByRole('checkbox', { name: 'Hộ chiếu, số lượng 1, đã xếp' })).toBeTruthy();
    expect(serverCategories[0].items[0].isPacked).toBe(true);
  });

  test('shows what another member packed, but not while an item is being edited', async () => {
    const user = userEvent.setup();
    serverTrip = { ...persistedTrip };
    const tent: ApiChecklistItem = {
      id: 'item-1', name: 'Lều', quantity: 1, note: null, isPacked: false, isEssential: false,
      assignedToUserId: null, packedChangedByUserId: null, position: 0, version: 1,
      createdAt: '2026-11-05T00:00:00.000Z', updatedAt: '2026-11-05T00:00:00.000Z',
    };
    const withTent = (item: ApiChecklistItem): ApiChecklistCategory[] => [
      { id: 'category-1', name: 'Cắm trại', position: 0, version: 1, items: [item] },
    ];
    serverCategories = withTent(tent);
    serverMembers = [...serverMembers, { userId: 'friend-1', displayName: 'Phúc', role: 'MEMBER', joinedAt: '2026-11-05T00:00:00.000Z' }];

    await renderRouter(
      { _layout: RootLayout, index: IndexRoute, 'trip/[tripId]/checklist': ChecklistRoute },
      { initialUrl: '/trip/trip-1/checklist' },
    );
    await screen.findByRole('checkbox', { name: 'Lều, số lượng 1, chưa xếp' });

    await user.press(screen.getByRole('button', { name: 'Sửa vật dụng Lều' }));
    serverCategories = withTent({ ...tent, isPacked: true, packedChangedByUserId: 'friend-1', version: 2 });
    await act(async () => { await jest.advanceTimersByTimeAsync(12_000); });
    expect(screen.queryByText('Phúc vừa xếp Lều')).toBeNull();

    await user.press(screen.getAllByRole('button', { name: 'Đóng' })[0]);
    await act(async () => { await jest.advanceTimersByTimeAsync(5_500); });
    expect(await screen.findByText('Phúc vừa xếp Lều')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Lều, số lượng 1, đã xếp' })).toBeTruthy();
  });

  test('packs a priority item on trip detail using the checklist write endpoint', async () => {
    const user = userEvent.setup();
    serverTrip = { ...persistedTrip, startDate: '2099-01-01', endDate: '2099-01-04' };
    serverCategories = [{
      id: 'category-1', name: 'Giấy tờ', position: 0, version: 1,
      items: [{
        id: 'item-1', name: 'Hộ chiếu', quantity: 1, isPacked: false, isEssential: true,
        assignedToUserId: null, note: null, position: 0, version: 1,
        createdAt: '2026-11-05T00:00:00.000Z', updatedAt: '2026-11-05T00:00:00.000Z',
      }],
    }];
    await renderRouter(
      { _layout: RootLayout, index: IndexRoute, 'trip/[tripId]/index': TripDetailRoute },
      { initialUrl: '/trip/trip-1' },
    );
    expect(await screen.findByText('Còn 1 món')).toBeTruthy();
    await user.press(await screen.findByRole('checkbox', { name: 'Hộ chiếu, số lượng 1, chưa xếp' }));
    await waitFor(() => expect(serverCategories[0].items[0].isPacked).toBe(true));
    expect((await screen.findAllByText('Sẵn sàng lên đường')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('checkbox', { name: 'Hộ chiếu, số lượng 1, chưa xếp' })).toBeNull();
  });

  test('keeps the Smart List setup weather when its response arrives after the trip', async () => {
    serverTrip = { ...persistedTrip };
    const originalFetch = fetchMock.getMockImplementation()!;
    let deliverWeather: (() => void) | undefined;
    fetchMock.mockImplementation((input: string, init?: RequestInit) => {
      if (!input.includes('/weather')) return originalFetch(input, init);
      return new Promise((resolve) => {
        deliverWeather = () => resolve(apiResponse(200, {
          status: 'FRESH', fetchedAt: '2026-11-05T00:00:00.000Z',
          daily: [{ date: '2026-11-05', weatherCode: 3, highTemperatureCelsius: 27, lowTemperatureCelsius: 21, rainChancePercent: 35 }],
          lowTemperatureCelsius: 21, highTemperatureCelsius: 27, rainChancePercent: 35,
        }));
      });
    });
    await renderRouter(
      { _layout: RootLayout, index: IndexRoute, 'trip/[tripId]/packing-studio': PackingStudioRoute },
      { initialUrl: '/trip/trip-1/packing-studio' },
    );
    expect(await screen.findByRole('button', { name: 'Tạo bản gợi ý' })).toBeTruthy();
    expect(deliverWeather).toBeDefined();
    await act(async () => deliverWeather?.());
    expect(await screen.findByText(/Khả năng mưa 35%/)).toBeTruthy();
  });

  test('keeps packing suggestions as an editable preview until confirmation, then appends them', async () => {
    const user = userEvent.setup();
    serverTrip = { ...persistedTrip };

    await renderRouter(
      {
        _layout: RootLayout,
        index: IndexRoute,
        'trip/[tripId]/index': TripDetailRoute,
        'trip/[tripId]/checklist': ChecklistRoute,
        'trip/[tripId]/packing-studio': PackingStudioRoute,
      },
      { initialUrl: '/trip/trip-1/packing-studio' },
    );

    await user.press(await screen.findByRole('button', { name: 'Tạo bản gợi ý' }));
    expect(await screen.findByText('Kiểm tra từng món')).toBeTruthy();

    await user.press(screen.getByRole('button', { name: 'Chỉnh sửa Giấy tờ tùy thân' }));
    const idInput = screen.getByDisplayValue('Giấy tờ tùy thân');
    await user.clear(idInput);
    await user.type(idInput, 'CCCD');
    await user.press(screen.getByRole('button', { name: 'Đổi hoạt động' }));
    await user.press(await screen.findByRole('button', { name: 'Về bản gợi ý' }));
    expect(await screen.findByText('CCCD')).toBeTruthy();
    await user.press(screen.getByRole('button', { name: /Thêm \d+ món vào danh sách/ }));
    expect(await screen.findByRole('header', { name: 'Xác nhận thêm vào danh sách?' })).toBeTruthy();
    await user.press(screen.getByRole('button', { name: /Xác nhận thêm \d+ món/ }));

    expect(await screen.findByText('Đã thêm vào danh sách hành lý')).toBeTruthy();
    expect(appliedPackingRequest).toEqual({
      categories: [
        {
          name: 'Giấy tờ',
          items: [{ name: 'CCCD', quantity: 1, note: null }],
        },
      ],
    });
  });

  test('previews an invite before joining and opens the shared trip', async () => {
    const user = userEvent.setup();

    await renderRouter(
      {
        _layout: RootLayout,
        index: IndexRoute,
        'trip/join': JoinTripRoute,
        'trip/[tripId]/index': TripDetailRoute,
      },
      { initialUrl: '/trip/join' },
    );

    await user.type(await screen.findByLabelText('Mã tham gia'), 'luck-8k4m2p7q');
    await user.press(screen.getByRole('button', { name: 'Xem trước chuyến đi' }));

    expect(await screen.findByText('MÃ HỢP LỆ')).toBeTruthy();
    expect(screen.getByText('Luckgage Demo')).toBeTruthy();
    expect(serverTrip).toBeNull();

    await user.press(screen.getByRole('button', { name: 'Xác nhận tham gia' }));
    expect(await screen.findByText('Mở danh sách đồ')).toBeTruthy();
    expect(serverTrip?.currentUserRole).toBe('MEMBER');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/trip-invites\/join$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ code: 'LUCK-8K4M2P7Q' }),
      }),
    );
  });

  test('lets an owner create a one-time-visible invite from the members screen', async () => {
    const user = userEvent.setup();
    serverTrip = { ...persistedTrip };

    await renderRouter(
      {
        _layout: RootLayout,
        index: IndexRoute,
        'trip/[tripId]/index': TripDetailRoute,
        'trip/[tripId]/members': MembersRoute,
      },
      { initialUrl: '/trip/trip-1/members' },
    );

    expect(await screen.findByRole('header', { name: 'Thành viên' })).toBeTruthy();
    expect(screen.getByText('Luckgage Demo')).toBeTruthy();
    await user.press(screen.getByRole('button', { name: 'Tạo mã mời' }));

    expect(await screen.findByText('LUCK-8K4M2P7Q')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/trips\/trip-1\/invites$/),
      expect.objectContaining({ method: 'POST' }),
    );
  });
});
