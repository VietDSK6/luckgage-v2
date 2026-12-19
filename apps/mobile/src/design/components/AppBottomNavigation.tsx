import { spacing } from '@/design/tokens';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useReducedMotion } from '@/design/hooks/useReducedMotion';
import { useI18n } from '@/i18n/I18nProvider';

import { AppIcon, type AppIconName } from './AppIcon';

export type AppTab = 'trips' | 'discover' | 'journeys' | 'settings';

type AppBottomNavigationProps = {
  active: AppTab;
  onSelect: (tab: AppTab) => void;
  onScanQr: () => void;
};

export function AppBottomNavigation({ active, onSelect, onScanQr }: AppBottomNavigationProps) {
  const insets = useSafeAreaInsets();
  const { theme } = useAppTheme();
  const { t } = useI18n();

  return (
    <View
      style={[
        styles.safeArea,
        {
          backgroundColor: theme.colors.background,
          paddingLeft: insets.left + spacing.x3,
          paddingRight: insets.right + spacing.x3,
          paddingBottom: Math.max(insets.bottom, spacing.x2),
        },
      ]}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.navigation,
          {
            backgroundColor: theme.colors.hero,
            borderRadius: theme.radius.hero,
            maxWidth: theme.control.pageMaxWidth,
          },
        ]}>
        <NavigationItem active={active === 'trips'} label={t('navTrips')} icon="luggage" onPress={() => onSelect('trips')} />
        <NavigationItem active={active === 'discover'} label={t('navDiscover')} icon="mapPin" onPress={() => onSelect('discover')} />
        <Pressable
          accessibilityLabel={t('navScanQr')}
          accessibilityRole="button"
          onPress={onScanQr}
          style={({ pressed }) => [
            styles.item,
            styles.scan,
            {
              backgroundColor: theme.colors.sun,
              borderRadius: theme.radius.card,
            },
            pressed && styles.pressed,
          ]}>
          <AppIcon color={theme.colors.onWarm} name="qr" size={24} />
          <Text style={[theme.typography.nav, styles.label, { color: theme.colors.onWarm }]}>
            {t('navScanQr')}
          </Text>
          <View
            pointerEvents="none"
            accessible={false}
            style={[styles.notch, styles.leftNotch, { backgroundColor: theme.colors.hero }]}
          />
          <View
            pointerEvents="none"
            accessible={false}
            style={[styles.notch, styles.rightNotch, { backgroundColor: theme.colors.hero }]}
          />
        </Pressable>
        <NavigationItem active={active === 'journeys'} label={t('navJourneys')} icon="map" onPress={() => onSelect('journeys')} />
        <NavigationItem active={active === 'settings'} label={t('navSettings')} icon="settings" onPress={() => onSelect('settings')} />
      </View>
    </View>
  );
}

function NavigationItem({
  active,
  label,
  icon,
  onPress,
}: {
  active: boolean;
  label: string;
  icon: AppIconName;
  onPress: () => void;
}) {
  const { theme } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(active ? 1 : 0));

  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(active ? 1 : 0);
      return;
    }

    const transition = Animated.timing(progress, {
      duration: theme.motion.normal,
      easing: Easing.out(Easing.cubic),
      toValue: active ? 1 : 0,
      useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [active, progress, reducedMotion, theme.motion.normal]);

  const iconScale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1],
  });
  const foreground = active ? theme.colors.hero : theme.colors.onHeroMuted;

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={() => {
        if (!active) onPress();
      }}
      style={({ pressed }) => [
        styles.item,
        {
          backgroundColor: active ? theme.colors.onHeroMuted : undefined,
          borderRadius: theme.radius.card,
        },
        pressed && styles.pressed,
      ]}>
      <Animated.View style={{ transform: [{ scale: iconScale }] }}>
        <AppIcon color={foreground} name={icon} size={24} />
      </Animated.View>
      <Text style={[theme.typography.nav, styles.label, { color: foreground }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    alignItems: 'center',
    paddingTop: spacing.x1,
  },
  navigation: {
    width: '100%',
    padding: spacing.x2,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  item: {
    minHeight: spacing.x14,
    minWidth: spacing.x12,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.x1,
    paddingVertical: spacing.x2,
  },
  scan: {
    overflow: 'hidden',
    marginHorizontal: spacing.x1,
  },
  notch: {
    position: 'absolute',
    top: '50%',
    marginTop: -spacing.x1,
    width: spacing.x2,
    height: spacing.x2,
    borderRadius: spacing.x1,
  },
  leftNotch: { left: -spacing.x1 },
  rightNotch: { right: -spacing.x1 },
  label: {
    textAlign: 'center',
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.8,
  },
});
