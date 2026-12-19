import { Tabs, useRouter } from 'expo-router';

import { AppBottomNavigation, type AppTab } from '@/design/components/AppBottomNavigation';
import { useReducedMotion } from '@/design/hooks/useReducedMotion';
import { useAppTheme } from '@/design/theme/AppThemeProvider';

export default function MainTabsLayout() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const reducedMotion = useReducedMotion();

  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        animation: 'fade',
        headerShown: false,
        sceneStyle: { backgroundColor: theme.colors.background },
        transitionSpec: {
          animation: 'timing',
          config: { duration: reducedMotion ? 0 : theme.motion.normal },
        },
      }}
      tabBar={({ navigateToTab, state }) => {
        const currentRoute = state.routes[state.index]?.name;
        const active: AppTab =
          currentRoute === 'settings' || currentRoute === 'discover' || currentRoute === 'journeys'
            ? currentRoute
            : 'trips';

        return (
          <AppBottomNavigation
            active={active}
            onScanQr={() => router.push({ pathname: '/trip/join', params: { scan: '1' } })}
            onSelect={(tab) => {
              const routeName = tab === 'trips' ? 'index' : tab;
              const route = state.routes.find((candidate) => candidate.name === routeName);
              if (routeName !== currentRoute && route) navigateToTab(route.key);
            }}
          />
        );
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Trips' }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} />
      <Tabs.Screen name="journeys" options={{ title: 'Journeys' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
