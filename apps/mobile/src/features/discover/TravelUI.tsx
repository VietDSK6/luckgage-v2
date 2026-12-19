import { useFocusEffect, useRouter } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppAvatar } from '@/design/components/AppAvatar';
import { AppButton } from '@/design/components/AppButton';
import { AppIcon, type AppIconName } from '@/design/components/AppIcon';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { AppText } from '@/design/components/AppText';
import { BrandLuki, type LukiPose } from '@/design/components/BrandLuki';
import { useReducedMotion } from '@/design/hooks/useReducedMotion';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { control, motion, radius, spacing } from '@/design/tokens';
import { useAuth } from '@/features/auth/AuthProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { hapticSuccess } from '@/platform/haptics/haptics';

import { profiles } from './travel';
import { LukiAccessory } from './LukiAccessory';

export function TravelAvatar({ size, inverted = false }: { size: number; inverted?: boolean }) {
  const { user } = useAuth();
  const avatar = useTravelMemory('avatar');
  const profile = profiles[Number(avatar.value ?? -1)];
  if (!profile) return <AppAvatar name={user?.displayName} size={size} inverted={inverted} />;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View>
        <BrandLuki pose={profile.pose} width={size * 0.8} />
        <LukiAccessory pose={profile.pose} icon={profile.icon} />
      </View>
    </View>
  );
}

export function TravelPage({
  title,
  children,
  loading,
  retry,
  home,
}: PropsWithChildren<{
  title: string;
  loading?: boolean;
  retry?: () => void;
  home?: boolean;
}>) {
  const {
    theme: { colors },
  } = useAppTheme();
  const { t, language } = useI18n();
  const router = useRouter();
  return (
    <SafeAreaView
      edges={home ? ['top', 'left', 'right'] : undefined}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      {!home && (
        <AppPageHeader
          title={title}
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      )}
      <ScrollView contentContainerStyle={ui.page} showsVerticalScrollIndicator={false}>
        {home && (
          <AppText accessibilityRole="header" variant="display">
            {title}
          </AppText>
        )}
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : retry ? (
          <>
            <BrandLuki pose="offline" width={112} />
            <AppText accessibilityRole="alert">
              {language === 'vi' ? 'Chưa tải được dữ liệu.' : 'Could not load data.'}
            </AppText>
            <AppButton label={t('commonRetry')} onPress={retry} />
          </>
        ) : (
          children
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Reveal({ children, flip = false }: PropsWithChildren<{ flip?: boolean }>) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, { toValue: 1, duration: motion.slow, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [progress, reduced]);
  return (
    <Animated.View
      style={{
        opacity: progress,
        gap: spacing.x4,
        transform: flip
          ? [
              { perspective: 900 },
              { rotateY: progress.interpolate({ inputRange: [0, 1], outputRange: ['-72deg', '0deg'] }) },
            ]
          : [{ scale: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1.12, 0.98, 1] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

export function PlayfulLuki({
  pose,
  icon,
  width = 112,
}: {
  pose: LukiPose;
  icon: AppIconName;
  width?: number;
}) {
  const {
    theme: { colors },
  } = useAppTheme();
  const { language } = useI18n();
  const [bounce, setBounce] = useState(false);
  const taps = useRef(0);
  useEffect(() => {
    if (!bounce) return;
    const timer = setTimeout(() => setBounce(false), 1800);
    return () => clearTimeout(timer);
  }, [bounce]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={language === 'vi' ? 'Chạm ba lần để gọi Luki' : 'Tap three times to call Luki'}
      style={({ pressed }) => ({ alignSelf: 'center', opacity: pressed ? 0.78 : 1 })}
      onPress={() => {
        if (++taps.current % 3 === 0) {
          hapticSuccess();
          setBounce(true);
        }
      }}
    >
      <Reveal key={bounce ? 'party' : pose}>
        <View>
          <BrandLuki pose={bounce ? 'celebrate' : pose} width={width} />
          {!bounce && <LukiAccessory pose={pose} icon={icon} />}
        </View>
      </Reveal>
      <View style={[ui.pin, { backgroundColor: colors.sun }]}>
        <AppIcon color={colors.onWarm} size={18} name={bounce ? 'check' : icon} />
      </View>
    </Pressable>
  );
}

// Only cosmetic preferences and personal bingo progress live on this device.
export function useTravelMemory(scope: string) {
  const { user } = useAuth();
  const key = 'travel.v1.' + user?.id + '.' + scope;
  const [entry, setEntry] = useState<{ key: string; value: string | null }>();
  const [failed, setFailed] = useState(false);
  const pending = useRef(Promise.resolve());
  const revision = useRef(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const snapshot = revision.current;
      void pending.current
        .then(() => Storage.getItem(key))
        .then((value) => {
          if (active && snapshot === revision.current) {
            setEntry({ key, value });
            setFailed(false);
          }
        })
        .catch(() => {
          if (active && snapshot === revision.current) {
            setEntry({ key, value: null });
            setFailed(true);
          }
        });
      return () => {
        active = false;
      };
    }, [key]),
  );
  function save(value: string) {
    revision.current += 1;
    setEntry({ key, value });
    pending.current = pending.current
      .then(() => Storage.setItem(key, value))
      .then(() => setFailed(false))
      .catch(() => setFailed(true));
  }
  return { value: entry?.key === key ? entry.value : null, loading: entry?.key !== key, failed, save };
}

export const ui = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: control.pageMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.x5,
    paddingTop: spacing.x3,
    paddingBottom: spacing.x10,
    gap: spacing.x4,
    flexGrow: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.x3 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.x2 },
  fill: { flex: 1 },
  center: { textAlign: 'center' },
  stack: { gap: spacing.x3 },
  ticket: { padding: spacing.x5, borderRadius: radius.hero, gap: spacing.x4 },
  panel: { padding: spacing.x4, borderRadius: radius.panel, gap: spacing.x3 },
  pin: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: spacing.x8,
    height: spacing.x8,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tile: {
    minHeight: control.minTouchTarget,
    paddingHorizontal: spacing.x3,
    paddingVertical: spacing.x2,
    borderRadius: radius.control,
    justifyContent: 'center',
  },
});
