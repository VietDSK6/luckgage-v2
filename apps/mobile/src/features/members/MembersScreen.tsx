import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';

import {
  type TripInvite,
  type TripMember,
} from '@/data/repositories/MembershipRepository';
import { useMembershipRepository } from '@/data/repositories/MembershipRepositoryProvider';
import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { AppIcon } from '@/design/components/AppIcon';
import { initialOf } from '@/design/components/AppAvatar';
import { AppButton } from '@/design/components/AppButton';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { useAppFeedback } from '@/design/feedback/AppFeedbackProvider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { radius, spacing, themes, type AppTheme } from '@/design/tokens';
import type { Trip } from '@/features/trips/domain/trip';
import { getTripHeaderTitle } from '@/features/trips/tripPresentation';
import { useI18n } from '@/i18n/I18nProvider';
import { usePreferences } from '@/platform/preferences/PreferencesProvider';

import { BoardingPass } from './BoardingPass';

type ScreenState = 'loading' | 'content' | 'notFound' | 'error';

export function MembersScreen({ tripId, pass = false }: { tripId: string; pass?: boolean }) {
  const membershipRepository = useMembershipRepository();
  const tripRepository = useTripRepository();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const { language } = usePreferences();
  const { choose, confirm, showToast } = useAppFeedback();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [screenState, setScreenState] = useState<ScreenState>('loading');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState(false);
  const [invite, setInvite] = useState<TripInvite | null>(null);
  const [expiresInHours, setExpiresInHours] = useState(24);
  const requestSequence = useRef(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (!invite) return;
    const timer = setTimeout(() => setInvite(null), Math.max(0, invite.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [invite]);

  const load = useCallback(
    async (refresh = false) => {
      const requestId = ++requestSequence.current;
      if (!tripId) {
        setScreenState('notFound');
        return;
      }
      if (refresh) setIsRefreshing(true);
      try {
        const [nextTrip, nextMembers] = await Promise.all([
          tripRepository.getById(tripId),
          membershipRepository.listMembers(tripId),
        ]);
        if (requestId !== requestSequence.current) return;
        if (!nextTrip) {
          setScreenState('notFound');
          return;
        }
        setTrip(nextTrip);
        setMembers(nextMembers);
        setScreenState('content');
        setActionError(false);
      } catch {
        if (requestId === requestSequence.current) {
          setScreenState((current) => (current === 'content' ? 'content' : 'error'));
          setActionError(true);
        }
      } finally {
        if (requestId === requestSequence.current) setIsRefreshing(false);
      }
    },
    [membershipRepository, tripId, tripRepository],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        requestSequence.current += 1;
      };
    }, [load]),
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/trip/${tripId}`);
  };

  const createInvite = async () => {
    if (pendingAction) return;
    setPendingAction('create-invite');
    setActionError(false);
    try {
      setInvite(
        await membershipRepository.createInvite(tripId, {
          expiresInHours,
          maxUses: 5,
        }),
      );
    } catch {
      setActionError(true);
    } finally {
      setPendingAction(null);
    }
  };

  const revokeInvite = async () => {
    if (!invite || pendingAction) return;
    setPendingAction('revoke-invite');
    setActionError(false);
    try {
      await membershipRepository.revokeInvite(tripId, invite.id);
      setInvite(null);
    } catch {
      setActionError(true);
    } finally {
      setPendingAction(null);
    }
  };

  const copyInvite = async () => {
    if (!invite) return;
    setActionError(false);
    try {
      await Clipboard.setStringAsync(invite.code);
      showToast({ message: t('membersCopied'), tone: 'success' });
    } catch {
      setActionError(true);
    }
  };

  const shareInvite = async () => {
    if (!invite || !trip) return;
    setActionError(false);
    try {
      await Share.share({
        message: t('membersShareMessage', { name: trip.name, code: invite.code }),
      });
    } catch {
      setActionError(true);
    }
  };

  const removeMember = async (member: TripMember) => {
    if (pendingAction) return;
    setPendingAction(`remove:${member.userId}`);
    setActionError(false);
    try {
      await membershipRepository.removeMember(tripId, member.userId);
      setMembers((current) => current.filter((candidate) => candidate.userId !== member.userId));
    } catch {
      setActionError(true);
    } finally {
      setPendingAction(null);
    }
  };

  const confirmRemove = async (member: TripMember) => {
    const approved = await confirm({
      body: t('membersRemoveBody', { name: member.displayName }),
      cancelLabel: t('membersKeepMember'),
      confirmLabel: t('membersRemoveAction'),
      title: t('membersRemoveTitle'),
      tone: 'danger',
    });
    if (approved) await removeMember(member);
  };

  if (screenState !== 'content' || !trip) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
        <AppPageHeader onBack={goBack} title={pass ? t('boardingPass') : t('membersTitle')} />
        <View style={styles.centerState}>
          {screenState === 'loading' ? <ActivityIndicator color={theme.colors.primary} /> : null}
          {screenState === 'notFound' ? (
            <Text accessibilityRole="alert" style={[styles.stateTitle, { color: theme.colors.ink }]}>
              {t('tripNotFound')}
            </Text>
          ) : null}
          {screenState === 'error' ? (
            <>
              <Text accessibilityRole="alert" style={[styles.stateTitle, { color: theme.colors.ink }]}>
                {t('membersLoadError')}
              </Text>
              <AppButton label={t('commonRetry')} onPress={() => void load()} variant="secondary" />
            </>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  const isOwner = trip.currentUserRole === 'owner';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <AppPageHeader onBack={goBack} title={pass ? t('boardingPass') : t('membersTitle')} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            colors={[theme.colors.primary]}
            onRefresh={() => void load(true)}
            refreshing={isRefreshing}
            tintColor={theme.colors.primary}
          />
        }
        showsVerticalScrollIndicator={false}>
        {pass ? <BoardingPass trip={trip} /> : <Text style={[styles.body, { color: theme.colors.inkMuted }]}>
          {getTripHeaderTitle(trip)} · {t('membersBody', { count: members.length })}
        </Text>}

        {actionError ? (
          <Pressable
            accessibilityRole="alert"
            onPress={() => setActionError(false)}
            style={[styles.errorBanner, { borderColor: theme.colors.danger }]}>
            <Text style={[styles.errorText, { color: theme.colors.danger }]}>{t('membersActionError')}</Text>
          </Pressable>
        ) : null}

        {isOwner ? (
          <View style={[styles.inviteSection, (pass || invite) && { marginTop: spacing.x2 }]}>
            {!(pass && invite) && <><Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.colors.ink }]}>
              {t('membersInviteTitle')}
            </Text>
            <Text style={[styles.sectionBody, { color: theme.colors.inkMuted }]}>
              {t('membersInviteBody')}
            </Text></>}

            {invite ? (
              <View onLayout={() => scrollRef.current?.scrollTo({ y: 0, animated: false })} style={[styles.inviteTag, { backgroundColor: theme.colors.surface }]}>
                <Text style={[styles.inviteLabel, { color: theme.colors.primary }]}>
                  {t('membersInviteCodeLabel')}
                </Text>
                <Text selectable style={[styles.inviteCode, { color: theme.colors.ink }]}>
                  {invite.code}
                </Text>
                <View accessible accessibilityLabel={t('membersInviteQrLabel')} accessibilityRole="image" style={styles.inviteQr}>
                  <QRCode value={invite.code} size={180} color={themes.light.colors.ink} backgroundColor={themes.light.colors.surface} quietZone={spacing.x3} />
                </View>
                <Text style={[theme.typography.bodySmall, { color: theme.colors.inkMuted }]}>
                  {t('membersInviteQrHint')}
                </Text>
                <Text style={[styles.inviteMeta, { color: theme.colors.inkMuted }]}>
                  {t('membersInviteExpires', {
                    date: formatDateTime(invite.expiresAt, language),
                  })}
                </Text>
                <View style={styles.inviteActions}>
                  <AppButton
                    label={t('membersCopy')}
                    onPress={() => void copyInvite()}
                    style={styles.inviteAction}
                    variant="ghost"
                  />
                  <AppButton
                    label={t('membersShare')}
                    onPress={() => void shareInvite()}
                    style={styles.inviteAction}
                    variant="ghost"
                  />
                </View>
                <AppButton
                  label={t('membersRevoke')}
                  loading={pendingAction === 'revoke-invite'}
                  onPress={() => void revokeInvite()}
                  variant="danger"
                />
              </View>
            ) : (
              <>
                <View accessibilityRole="radiogroup" style={styles.expiryRow}>
                  {(
                    [
                      [24, 'membersExpiry24'],
                      [72, 'membersExpiry72'],
                      [168, 'membersExpiry168'],
                    ] as const
                  ).map(([hours, labelKey]) => {
                    const selected = expiresInHours === hours;
                    return (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        key={hours}
                        onPress={() => setExpiresInHours(hours)}
                        style={({ pressed }) => [
                          styles.expiryOption,
                          {
                            backgroundColor: selected ? theme.colors.primarySoft : theme.colors.surface,
                          },
                          pressed ? styles.pressed : null,
                        ]}>
                        <Text
                          style={[
                            styles.expiryText,
                            { color: selected ? theme.colors.primary : theme.colors.ink },
                          ]}>
                          {t(labelKey)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <AppButton
                  label={t('membersCreateInvite')}
                  loading={pendingAction === 'create-invite'}
                  onPress={() => void createInvite()}
                  style={styles.createInvite}
                />
              </>
            )}
          </View>
        ) : (
          <View style={[styles.memberNote, { backgroundColor: theme.colors.primarySoft }]}>
            <Text style={[styles.memberNoteText, { color: theme.colors.primary }]}>
              {t('membersMemberNote')}
            </Text>
          </View>
        )}
        {!pass && <View style={styles.memberList}>
          {members.map((member) => (
            <MemberRow
              canRemove={isOwner && member.role !== 'owner'}
              key={member.userId}
              member={member}
              onRemove={() => void (async () => {
                const action = await choose({ title: member.displayName, cancelLabel: t('commonCancel'), actions: [{ id: 'remove', icon: 'minus', label: t('membersRemove'), tone: 'danger' }] });
                if (action === 'remove') await confirmRemove(member);
              })()}
              pending={pendingAction === `remove:${member.userId}`}
              theme={theme}
            />
          ))}
        </View>}

      </ScrollView>
    </SafeAreaView>
  );
}

function MemberRow({
  canRemove,
  member,
  onRemove,
  pending,
  theme,
}: {
  canRemove: boolean;
  member: TripMember;
  onRemove: () => void;
  pending: boolean;
  theme: AppTheme;
}) {
  const { t } = useI18n();
  return (
    <View style={[styles.memberRow, { borderColor: theme.colors.outline }]}>
      <View style={[styles.avatar, { backgroundColor: member.role === 'owner' ? theme.colors.sun : theme.colors.primarySoft }]}>
        <Text style={[styles.avatarText, { color: member.role === 'owner' ? theme.colors.onWarm : theme.colors.primary }]}>
          {initialOf(member.displayName)}
        </Text>
      </View>
      <View style={styles.memberCopy}>
        <Text style={[styles.memberName, { color: theme.colors.ink }]}>{member.displayName}</Text>
        <Text style={[styles.memberRole, { color: theme.colors.inkMuted }]}>
          {member.role === 'owner' ? t('membersOwnerRole') : t('membersMemberRole')}
        </Text>
      </View>
      {canRemove ? (
        <Pressable
          accessibilityLabel={`${t('commonMore')}: ${member.displayName}`}
          accessibilityRole="button"
          disabled={pending}
          onPress={onRemove}
          style={({ pressed }) => [styles.removeButton, pressed ? styles.pressed : null]}>
          {pending ? (
            <ActivityIndicator color={theme.colors.danger} size="small" />
          ) : (
            <AppIcon name="more" color={theme.colors.inkMuted} size={20} />
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

function formatDateTime(timestamp: number, language: 'vi' | 'en'): string {
  return new Intl.DateTimeFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp));
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: spacing.x5, paddingBottom: spacing.x12 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.x5, padding: spacing.x6 },
  stateTitle: { fontSize: 18, lineHeight: 24, fontWeight: '600', textAlign: 'center' },
  body: { marginTop: spacing.x1, fontSize: 14, lineHeight: 20 },
  errorBanner: { minHeight: 48, marginTop: spacing.x5, borderWidth: 1, borderRadius: radius.control, padding: spacing.x3, justifyContent: 'center' },
  errorText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  memberList: { marginTop: spacing.x3 },
  memberRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.x3, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.x3 },
  avatar: { width: 40, height: 40, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  memberCopy: { flex: 1 },
  memberName: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  memberRole: { marginTop: spacing.x1 / 4, fontSize: 13, lineHeight: 18, fontWeight: '400' },
  removeButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.x1 },
  inviteSection: { marginTop: spacing.x8 },
  sectionTitle: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  sectionBody: { marginTop: spacing.x1, fontSize: 14, lineHeight: 20 },
  expiryRow: { marginTop: spacing.x3, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.x2 },
  expiryOption: { minHeight: 48, borderRadius: radius.card, paddingHorizontal: spacing.x4, alignItems: 'center', justifyContent: 'center' },
  expiryText: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  createInvite: { marginTop: spacing.x4 },
  inviteTag: { overflow: 'hidden', marginTop: spacing.x3, borderRadius: radius.card, padding: spacing.x4, gap: spacing.x2 },
  inviteLabel: { fontSize: 10, lineHeight: 14, fontWeight: '600', letterSpacing: 1.2 },
  inviteCode: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: 1.2 },
  inviteQr: { alignSelf: 'center', marginVertical: spacing.x1, borderRadius: radius.panel, overflow: 'hidden' },
  inviteMeta: { fontSize: 13, lineHeight: 19, fontWeight: '600',  },
  inviteActions: { flexDirection: 'row', gap: spacing.x2 },
  inviteAction: { flex: 1 },
  memberNote: { marginTop: spacing.x8, borderRadius: radius.panel, padding: spacing.x4 },
  memberNoteText: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  pressed: { opacity: 0.68 },
});
