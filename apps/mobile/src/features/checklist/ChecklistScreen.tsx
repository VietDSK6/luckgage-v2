import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChecklistRepositoryError } from '@/data/repositories/ChecklistRepository';
import { useChecklistRepository } from '@/data/repositories/ChecklistRepositoryProvider';
import { useMembershipRepository } from '@/data/repositories/MembershipRepositoryProvider';
import type { TripMember } from '@/data/repositories/MembershipRepository';
import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { BrandLuki } from '@/design/components/BrandLuki';
import { AppText } from '@/design/components/AppText';
import { AppButton } from '@/design/components/AppButton';
import { AppBottomSheet } from '@/design/components/AppBottomSheet';
import { AppIcon } from '@/design/components/AppIcon';
import { AppIconButton } from '@/design/components/AppIconButton';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { AppProgressBar } from '@/design/components/AppProgressBar';
import { packingIconFor } from './domain/packingIcon';
import { radius, spacing, control } from '@/design/tokens';
import { useAppFeedback } from '@/design/feedback/AppFeedbackProvider';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';
import type { MessageKey } from '@/i18n/messages';
import type { Trip } from '@/features/trips/domain/trip';
import { getTripHeaderTitle } from '@/features/trips/tripPresentation';

import {
  filterChecklist,
  getChecklistProgress,
  type ChecklistCategory,
  type ChecklistFilter,
  type ChecklistItem,
} from './domain/checklist';
import { findRemotePackedChanges } from './domain/packedChanges';
import { useChecklistAutoRefresh } from './useChecklistAutoRefresh';

type ScreenState = 'loading' | 'content' | 'notFound' | 'error';
type ItemEditor = { item: ChecklistItem; name: string; quantity: string; note: string; isEssential: boolean; assignedToUserId: string | null };

const filterKeys: Record<ChecklistFilter, MessageKey> = {
  all: 'checklistFilterAll',
  unpacked: 'checklistFilterUnpacked',
  packed: 'checklistFilterPacked',
};

export function ChecklistScreen({ tripId }: { tripId: string }) {
  const checklistRepository = useChecklistRepository();
  const membershipRepository = useMembershipRepository();
  const tripRepository = useTripRepository();
  const { user } = useAuth();
  const userId = user?.id;
  const router = useRouter();
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const { choose, confirm, showToast } = useAppFeedback();
  const [screenState, setScreenState] = useState<ScreenState>('loading');
  const [trip, setTrip] = useState<Trip | null>(null);
  const [categories, setCategories] = useState<ChecklistCategory[]>([]);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ChecklistFilter>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const [showSearchTools, setShowSearchTools] = useState(false);
  const [showTeamProgress, setShowTeamProgress] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [quickAddNames, setQuickAddNames] = useState<Record<string, string>>({});
  const [itemEditor, setItemEditor] = useState<ItemEditor | null>(null);
  const [pendingOperation, setPendingOperation] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mutationError, setMutationError] = useState<'generic' | 'conflict' | null>(null);
  const [undoItem, setUndoItem] = useState<ChecklistItem | null>(null);
  const requestSequence = useRef(0);
  const hasLoaded = useRef(false);
  // Bumped whenever an edit, a mutation, or a full load makes an in-flight background read stale.
  const autoRefreshEpoch = useRef(0);

  const load = useCallback(async (refresh = false, preserveMutationError = false) => {
    const requestId = ++requestSequence.current;
    autoRefreshEpoch.current += 1;
    if (!tripId) {
      setScreenState('notFound');
      return;
    }

    if (refresh) setIsRefreshing(true);
    try {
      const [nextTrip, nextCategories] = await Promise.all([
        tripRepository.getById(tripId),
        checklistRepository.getChecklist(tripId),
      ]);
      if (requestId !== requestSequence.current) return;
      if (!nextTrip) {
        setScreenState('notFound');
        return;
      }
      setTrip(nextTrip);
      setCategories(nextCategories);
      void membershipRepository.listMembers(tripId).then(setMembers).catch(() => setMembers([]));
      setScreenState('content');
      if (!preserveMutationError) setMutationError(null);
      hasLoaded.current = true;
    } catch {
      if (requestId === requestSequence.current) {
        if (hasLoaded.current) setMutationError('generic');
        else setScreenState('error');
      }
    } finally {
      if (requestId === requestSequence.current) setIsRefreshing(false);
    }
  }, [checklistRepository, membershipRepository, tripId, tripRepository]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        requestSequence.current += 1;
        autoRefreshEpoch.current += 1;
      };
    }, [load]),
  );

  const autoRefresh = useCallback(async () => {
    const epoch = autoRefreshEpoch.current;
    try {
      const next = await checklistRepository.refreshChecklist(tripId, () => epoch === autoRefreshEpoch.current);
      if (!next) return true;
      const changes = findRemotePackedChanges(categories, next, userId);
      setCategories(next);
      if (changes.length === 0) return true;
      const [change] = changes;
      const known = members.find((member) => member.userId === change.packedChangedByUserId);
      if (!known) void membershipRepository.listMembers(tripId).then(setMembers).catch(() => undefined);
      showToast({
        message:
          changes.length > 1
            ? t('checklistRemoteChanged', { count: changes.length })
            : t(change.isPacked ? 'checklistRemotePacked' : 'checklistRemoteUnpacked', {
                member: known?.displayName ?? t('checklistRemoteSomeone'),
                item: change.name,
              }),
      });
      return true;
    } catch (error) {
      if (epoch !== autoRefreshEpoch.current) return true;
      // The member was removed or the trip was deleted: a full load shows the not-found state.
      if (error instanceof ChecklistRepositoryError && error.code === 'NOT_FOUND') void load();
      return false;
    }
  }, [categories, checklistRepository, load, members, membershipRepository, showToast, t, tripId, userId]);

  useChecklistAutoRefresh(
    screenState === 'content' && !pendingOperation && !itemEditor && !editingCategoryId && !isRefreshing,
    autoRefresh,
  );

  useEffect(() => {
    if (!undoItem) return;
    const timer = setTimeout(() => setUndoItem(null), 6000);
    return () => clearTimeout(timer);
  }, [undoItem]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(`/trip/${tripId}`);
  };

  const progress = useMemo(() => getChecklistProgress(categories), [categories]);
  const visibleCategories = useMemo(
    () => filterChecklist(categories, query, filter).map((category) => ({
      ...category,
      items: mineOnly ? category.items.filter((item) => item.assignedToUserId === user?.id) : category.items,
    })).filter((category) => !mineOnly || category.items.length > 0),
    [categories, filter, mineOnly, query, user?.id],
  );
  const memberProgress = useMemo(() => members.map((member) => {
    const items = categories.flatMap((category) => category.items).filter((item) => item.assignedToUserId === member.userId);
    return { ...member, packed: items.filter((item) => item.isPacked).length, total: items.length };
  }), [categories, members]);

  const ready = progress.total > 0 && progress.packed === progress.total;
  const wasReady = useRef<boolean | null>(null);
  const wasSaving = useRef(false);
  useEffect(() => {
    if (screenState !== 'content') return;
    if (pendingOperation) {
      wasSaving.current = true;
      return;
    }
    if (ready && wasReady.current === false && wasSaving.current) {
      showToast({ message: t('checklistReadyTitle'), tone: 'success' });
    }
    wasReady.current = ready;
    wasSaving.current = false;
  }, [pendingOperation, ready, screenState, showToast, t]);

  const beginOperation = (operation: string): boolean => {
    if (pendingOperation) return false;
    autoRefreshEpoch.current += 1;
    setPendingOperation(operation);
    setMutationError(null);
    return true;
  };

  const finishOperation = () => setPendingOperation(null);

  const handleMutationFailure = async (error: unknown) => {
    if (error instanceof ChecklistRepositoryError && error.code === 'CONFLICT') {
      setMutationError('conflict');
      await load(true, true);
      return;
    }
    setMutationError('generic');
  };

  const createCategory = async () => {
    const name = newCategoryName.trim();
    if (!name || !beginOperation('category:new')) return;
    try {
      const category = await checklistRepository.createCategory(tripId, name);
      setCategories((current) => [...current, category]);
      setNewCategoryName('');
      setShowCategoryForm(false);
    } catch (error) {
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const saveCategory = async (categoryId: string) => {
    const name = editingCategoryName.trim();
    if (!name || !beginOperation(`category:${categoryId}`)) return;
    try {
      const updated = await checklistRepository.updateCategory(categoryId, name);
      setCategories((current) =>
        current.map((category) =>
          category.id === categoryId ? { ...updated, items: category.items } : category,
        ),
      );
      setEditingCategoryId(null);
      setEditingCategoryName('');
    } catch (error) {
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const deleteCategory = async (category: ChecklistCategory) => {
    if (!beginOperation(`category:delete:${category.id}`)) return;
    try {
      await checklistRepository.deleteCategory(category.id);
      setCategories((current) => current.filter((candidate) => candidate.id !== category.id));
      if (editingCategoryId === category.id) setEditingCategoryId(null);
      if (itemEditor?.item.categoryId === category.id) setItemEditor(null);
    } catch (error) {
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const requestCategoryDelete = async (category: ChecklistCategory) => {
    if (category.items.length === 0) {
      await deleteCategory(category);
      return;
    }
    const approved = await confirm({
      body: t('checklistCategoryDeleteBody', { name: category.name, count: category.items.length }),
      cancelLabel: t('checklistCategoryKeep'),
      confirmLabel: t('checklistCategoryDelete'),
      title: t('checklistCategoryDeleteTitle'),
      tone: 'danger',
    });
    if (approved) await deleteCategory(category);
  };

  const openCategoryActions = async (category: ChecklistCategory) => {
    const categoryProgress = getChecklistProgress([category]);
    const allPacked = categoryProgress.total > 0 && categoryProgress.packed === categoryProgress.total;
    const action = await choose({
      actions: [
        ...(category.items.length > 0
          ? [
              {
                icon: 'checklist' as const,
                id: 'toggle',
                label: t(allPacked ? 'checklistCategoryUnpackAll' : 'checklistCategoryPackAll'),
                tone: 'primary' as const,
              },
            ]
          : []),
        { icon: 'edit', id: 'edit', label: t('commonEdit') },
        {
          icon: 'minus',
          id: 'delete',
          label: t('checklistCategoryDelete'),
          tone: 'danger',
        },
      ],
      cancelLabel: t('commonCancel'),
      message: t('checklistCategoryProgress', categoryProgress),
      title: category.name,
    });
    if (action === 'toggle') await toggleCategory(category);
    if (action === 'edit') {
      autoRefreshEpoch.current += 1;
      setEditingCategoryId(category.id);
      setEditingCategoryName(category.name);
    }
    if (action === 'delete') await requestCategoryDelete(category);
  };

  const quickAdd = async (category: ChecklistCategory) => {
    const name = quickAddNames[category.id]?.trim() ?? '';
    if (!name || !beginOperation(`item:new:${category.id}`)) return;
    try {
      const item = await checklistRepository.createItem(category.id, { name });
      setCategories((current) =>
        current.map((candidate) =>
          candidate.id === category.id
            ? { ...candidate, items: [...candidate.items, item] }
            : candidate,
        ),
      );
      setQuickAddNames((current) => ({ ...current, [category.id]: '' }));
    } catch (error) {
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const toggleItem = async (item: ChecklistItem) => {
    const nextPacked = !item.isPacked;
    if (!beginOperation(`item:toggle:${item.id}`)) return;
    setCategories((current) => updateItem(current, item.id, (candidate) => ({ ...candidate, isPacked: nextPacked })));
    try {
      await checklistRepository.setItemPacked(item.id, nextPacked);
    } catch (error) {
      setCategories((current) => updateItem(current, item.id, (candidate) => ({ ...candidate, isPacked: item.isPacked })));
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const toggleCategory = async (category: ChecklistCategory) => {
    if (category.items.length === 0) return;
    const nextPacked = category.items.some((item) => !item.isPacked);
    if (!beginOperation(`category:toggle:${category.id}`)) return;
    const original = new Map(category.items.map((item) => [item.id, item.isPacked]));
    setCategories((current) =>
      current.map((candidate) =>
        candidate.id === category.id
          ? { ...candidate, items: candidate.items.map((item) => ({ ...item, isPacked: nextPacked })) }
          : candidate,
      ),
    );
    try {
      await checklistRepository.setCategoryPacked(category.id, nextPacked);
    } catch (error) {
      setCategories((current) =>
        current.map((candidate) =>
          candidate.id === category.id
            ? {
                ...candidate,
                items: candidate.items.map((item) => ({
                  ...item,
                  isPacked: original.get(item.id) ?? item.isPacked,
                })),
              }
            : candidate,
        ),
      );
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const openItemEditor = (item: ChecklistItem) => {
    autoRefreshEpoch.current += 1;
    setItemEditor({
      item,
      name: item.name,
      quantity: String(item.quantity),
      note: item.note ?? '',
      isEssential: item.isEssential,
      assignedToUserId: item.assignedToUserId,
    });
  };

  const saveItem = async () => {
    if (!itemEditor) return;
    const quantity = Number(itemEditor.quantity);
    if (!itemEditor.name.trim() || !Number.isInteger(quantity) || quantity < 1) return;
    if (!beginOperation(`item:edit:${itemEditor.item.id}`)) return;
    try {
      const updated = await checklistRepository.updateItem(itemEditor.item.id, {
        name: itemEditor.name,
        quantity,
        note: itemEditor.note,
        isEssential: itemEditor.isEssential,
        assignedToUserId: itemEditor.assignedToUserId,
      });
      setCategories((current) => updateItem(current, updated.id, () => updated));
      setItemEditor(null);
    } catch (error) {
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const deleteItem = async (item: ChecklistItem) => {
    if (!beginOperation(`item:delete:${item.id}`)) return;
    setCategories((current) => removeItem(current, item.id));
    setItemEditor(null);
    try {
      const deleted = await checklistRepository.deleteItem(item.id);
      setUndoItem(deleted);
    } catch (error) {
      setCategories((current) => insertItem(current, item));
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const restoreDeletedItem = async () => {
    const item = undoItem;
    if (!item || !beginOperation(`item:restore:${item.id}`)) return;
    setUndoItem(null);
    try {
      const restored = await checklistRepository.restoreItem(item);
      setCategories((current) => insertItem(current, restored));
    } catch (error) {
      await handleMutationFailure(error);
    } finally {
      finishOperation();
    }
  };

  const shareChecklist = async () => {
    if (!trip) return;
    try {
      const lines = [trip.name, trip.destination, ''];
      for (const category of categories) {
        lines.push(category.name);
        for (const item of category.items) {
          const assignee = members.find((member) => member.userId === item.assignedToUserId);
          lines.push(`${item.isPacked ? '✓' : '☐'} ${item.name}${item.quantity > 1 ? ` ×${item.quantity}` : ''}${item.isEssential ? ` · ${t('checklistEssential')}` : ''}${assignee ? ` · ${assignee.displayName}` : ''}`);
        }
        lines.push('');
      }
      await Share.share({ message: lines.join('\n').trim() });
    } catch {
      showToast({ message: t('checklistShareError'), tone: 'danger' });
    }
  };

  const openChecklistTools = async () => {
    const action = await choose({
      title: t('checklistTools'),
      cancelLabel: t('commonCancel'),
      actions: [
        { id: 'reuse', icon: 'retry', label: t('checklistReuseShort') },
        ...(progress.total > 0 ? [{ id: 'share', icon: 'share' as const, label: t('checklistShare') }] : []),
      ],
    });
    if (action === 'reuse') router.push(`/trip/${tripId}/checklist/import`);
    if (action === 'share') await shareChecklist();
  };

  if (screenState !== 'content' || !trip) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
        <AppPageHeader onBack={goBack} title={t('checklistTitle')} />
        <View style={styles.centerState}>
          {screenState === 'loading' ? <ActivityIndicator color={theme.colors.primary} /> : null}
          {screenState === 'notFound' ? (
            <Text accessibilityRole="alert" style={[styles.stateTitle, { color: theme.colors.ink }]}>
              {t('tripNotFound')}
            </Text>
          ) : null}
          {screenState === 'error' ? (
            <>
              <BrandLuki pose="offline" width={120} />
              <Text accessibilityRole="alert" style={[styles.stateTitle, { color: theme.colors.ink }]}>
                {t('checklistLoadError')}
              </Text>
              <AppButton label={t('commonRetry')} onPress={() => void load()} variant="secondary" />
            </>
          ) : null}
          {screenState === 'notFound' ? (
            <AppButton label={t('commonBack')} onPress={goBack} variant="secondary" />
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.safeArea}>
        <AppPageHeader onBack={goBack} title={t('tripPackingOpen')} actionIcon="more" actionLabel={t('checklistTools')} onAction={() => void openChecklistTools()} />

        <View
          accessibilityLabel={t('checklistProgress', { packed: progress.packed, total: progress.total })}
          accessibilityRole="summary"
          style={[styles.progressPanel, { backgroundColor: theme.colors.hero }]}>
          <View style={styles.progressCopy}>
            <View style={styles.progressMain}>
              <AppText style={{ color: theme.colors.onHeroMuted }} variant="caption">{getTripHeaderTitle(trip)}</AppText>
              <AppText style={[styles.tabular, { color: theme.colors.onHero }]} variant="sectionTitle">
                {ready ? t('checklistReadyTitle') : progress.total ? t('tripRemaining', { count: progress.total - progress.packed }) : t('tripNoItemsYet')}
              </AppText>
            </View>
            {ready ? <View style={styles.readyMark}><AppText style={{ color: theme.colors.onHeroMuted }} variant="label">100%</AppText><BrandLuki pose="celebrate" width={60} /></View> : <AppText style={{ color: theme.colors.onHeroMuted }} variant="label">{t('tripPackedShort', { packed: progress.packed, total: progress.total })}</AppText>}
          </View>
          <AppProgressBar fillColor={theme.colors.sun} trackColor={theme.colors.heroTrack} value={progress.percentage / 100} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              colors={[theme.colors.primary]}
              onRefresh={() => void load(true)}
              refreshing={isRefreshing}
              tintColor={theme.colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}>
          {categories.length > 0 ? (
            <>
              <View style={styles.featureActions}>
                <View accessibilityRole="tablist" style={styles.filterRow}>
                  {(Object.keys(filterKeys) as ChecklistFilter[]).map((option) => {
                    const selected = filter === option;
                    return (
                      <Pressable
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        key={option}
                        onPress={() => setFilter(option)}
                        style={({ pressed }) => [styles.filterChip, {
                          backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
                        }, pressed && styles.pressed]}>
                        <AppText style={{ color: selected ? theme.colors.onPrimary : theme.colors.ink }} variant="label">
                          {t(filterKeys[option])}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
                <AppIconButton
                  icon="search"
                  accessibilityLabel={t('checklistSearchShort')}
                  onPress={() => {
                    if (showSearchTools) setQuery('');
                    setShowSearchTools((current) => !current);
                  }}
                  variant={showSearchTools ? 'soft' : 'plain'}
                  tone={showSearchTools ? 'primary' : 'default'}
                />
              </View>
              {showSearchTools ? (
                <View style={[styles.searchBox, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineStrong }]}>
                  <View style={styles.searchMark}><AppIcon color={theme.colors.primary} name="search" size={20} /></View>
                  <TextInput
                    accessibilityLabel={t('checklistSearchPlaceholder')}
                    onChangeText={setQuery}
                    placeholder={t('checklistSearchPlaceholder')}
                    placeholderTextColor={theme.colors.inkMuted}
                    style={[styles.searchInput, { color: theme.colors.ink }]}
                    value={query}
                  />
                </View>
              ) : null}
              {userId ? (
                <View style={[styles.teamToolbar, { borderBottomColor: theme.colors.outline }]}>
                  <Pressable accessibilityLabel={t('checklistMineOnly')} accessibilityRole="checkbox" accessibilityState={{ checked: mineOnly }}
                    onPress={() => setMineOnly((current) => !current)} style={styles.mineToggle}>
                    <AppIcon color={theme.colors.primary} name={mineOnly ? 'check' : 'user'} size={18} />
                    <AppText tone="primary" variant="label">{t('checklistMineShort')}</AppText>
                  </Pressable>
                  {members.length > 1 && memberProgress.some((member) => member.total > 0) ? (
                    <Pressable accessibilityRole="button" accessibilityState={{ expanded: showTeamProgress }}
                      onPress={() => setShowTeamProgress((current) => !current)} style={styles.teamToggle}>
                      <AppIcon color={theme.colors.inkMuted} name="group" size={18} />
                      <AppText style={styles.teamLabel} tone="muted" variant="label">{t('checklistTeamProgress')}</AppText>
                      <AppIcon color={theme.colors.inkMuted} name={showTeamProgress ? 'minus' : 'create'} size={16} />
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {showTeamProgress ? (
                <View style={[styles.teamProgress, { backgroundColor: theme.colors.surface }]}>
                  {memberProgress.filter((member) => member.total > 0).map((member) => (
                    <View key={member.userId} style={styles.teamMember}>
                      <View style={styles.progressCopy}>
                        <AppText style={styles.progressMain} variant="bodySmall">{member.displayName}</AppText>
                        <AppText tone="muted" variant="caption">{t('checklistCategoryProgress', { packed: member.packed, total: member.total })}</AppText>
                      </View>
                      <AppProgressBar value={member.packed / member.total} fillColor={theme.colors.primary} trackColor={theme.colors.surfaceMuted} />
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <View style={styles.featureActions}>
              <AppButton icon="luggage" label={t('packingTitle')} onPress={() => router.push(`/trip/${tripId}/packing-studio`)} style={styles.flexButton} />
              <AppButton icon="retry" label={t('checklistReuseShort')} onPress={() => router.push(`/trip/${tripId}/checklist/import`)} variant="secondary" />
            </View>
          )}

          {mutationError ? (
            <Pressable
              accessibilityRole="alert"
              onPress={() => setMutationError(null)}
              style={[styles.errorBanner, { borderColor: theme.colors.danger }]}>
              <Text style={[styles.errorText, { color: theme.colors.danger }]}>
                {t(mutationError === 'conflict' ? 'checklistConflictError' : 'checklistMutationError')}
              </Text>
            </Pressable>
          ) : null}

          {categories.length === 0 ? (
            <View style={styles.emptyState}>
              <BrandLuki pose="packing" width={150} />
              <Text accessibilityRole="header" style={[styles.emptyTitle, { color: theme.colors.ink }]}>
                {t('checklistEmptyTitle')}
              </Text>
              <Text style={[styles.emptyBody, { color: theme.colors.inkMuted }]}>
                {t('checklistEmptyBody')}
              </Text>
            </View>
          ) : visibleCategories.length === 0 ? (
            <Text style={[styles.noMatches, { color: theme.colors.inkMuted }]}>
              {t('checklistNoMatches')}
            </Text>
          ) : (
            <View style={styles.categoryList}>
              {visibleCategories.map((visibleCategory) => {
                const category = categories.find((candidate) => candidate.id === visibleCategory.id) ?? visibleCategory;
                const categoryProgress = getChecklistProgress([category]);
                const editingCategory = editingCategoryId === category.id;

                return (
                  <View
                    key={category.id}
                    style={[styles.category, { backgroundColor: theme.colors.surface }]}>
                    <View style={styles.categoryHeader}>
                      <View style={[styles.categoryIcon, { backgroundColor: theme.colors.primarySoft }]}>
                        <AppIcon color={theme.colors.primary} name={packingIconFor(category.name)} size={18} />
                      </View>
                      <View style={styles.categoryHeading}>
                        {editingCategory ? (
                          <TextInput
                            autoFocus
                            onChangeText={setEditingCategoryName}
                            onSubmitEditing={() => void saveCategory(category.id)}
                            placeholder={t('checklistCategoryNamePlaceholder')}
                            placeholderTextColor={theme.colors.inkMuted}
                            style={[
                              styles.categoryNameInput,
                              { color: theme.colors.ink, borderColor: theme.colors.primary },
                            ]}
                            value={editingCategoryName}
                          />
                        ) : (
                          <Text accessibilityRole="header" style={[styles.categoryName, { color: theme.colors.ink }]}>
                            {category.name}
                          </Text>
                        )}
                        <Text style={[styles.categoryCount, { color: theme.colors.inkMuted }]}>
                          {t('checklistCategoryProgress', {
                            packed: categoryProgress.packed,
                            total: categoryProgress.total,
                          })}
                        </Text>
                      </View>
                      <AppIconButton
                        accessibilityLabel={editingCategory ? t('commonCancel') : t('commonMore')}
                        icon={editingCategory ? 'close' : 'more'}
                        onPress={() =>
                          editingCategory
                            ? setEditingCategoryId(null)
                            : void openCategoryActions(category)
                        }
                        tone="primary"
                      />
                    </View>

                    {editingCategory ? (
                      <View style={styles.inlineActions}>
                        <AppButton
                          disabled={!editingCategoryName.trim()}
                          label={t('commonSave')}
                          loading={pendingOperation === `category:${category.id}`}
                          onPress={() => void saveCategory(category.id)}
                          style={styles.flexButton}
                        />
                        <AppButton
                          label={t('commonCancel')}
                          onPress={() => setEditingCategoryId(null)}
                          style={styles.flexButton}
                          variant="ghost"
                        />
                      </View>
                    ) : null}

                    <View style={[styles.itemList, { borderTopColor: theme.colors.outline }]}>
                      {visibleCategory.items.map((item) => (
                        <View key={item.id}>
                          <View style={[styles.itemRow, { borderBottomColor: theme.colors.outline }]}>
                            <Pressable
                              accessibilityLabel={t(
                                item.isPacked ? 'checklistItemPackedLabel' : 'checklistItemUnpackedLabel',
                                { name: item.name, quantity: item.quantity },
                              )}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: item.isPacked }}
                              onPress={() => void toggleItem(item)}
                              style={({ pressed }) => [styles.checkboxHit, pressed ? styles.pressed : null]}>
                              <View
                                style={[
                                  styles.checkboxVisual,
                                  {
                                    backgroundColor: item.isPacked ? theme.colors.primary : 'transparent',
                                    borderColor: item.isPacked ? theme.colors.primary : theme.colors.outlineStrong,
                                  },
                                ]}>
                                {item.isPacked ? (
                                  <AppIcon color={theme.colors.onPrimary} name="check" size={16} strokeWidth={3} />
                                ) : null}
                              </View>
                            </Pressable>
                            <Pressable
                              accessibilityLabel={t('checklistItemEditLabel', { name: item.name })}
                              accessibilityRole="button"
                              onPress={() => openItemEditor(item)}
                              style={({ pressed }) => [styles.itemCopy, pressed ? styles.pressed : null]}>
                              <View style={styles.itemNameRow}>
                                <Text
                                  style={[
                                    styles.itemName,
                                    { color: item.isPacked ? theme.colors.inkMuted : theme.colors.ink },
                                    item.isPacked ? styles.itemPacked : null,
                                  ]}>
                                  {item.name}
                                </Text>
                                {item.quantity > 1 ? (
                                  <Text style={[styles.quantity, { color: theme.colors.primary }]}>×{item.quantity}</Text>
                                ) : null}
                              </View>
                              {item.note ? (
                                <Text numberOfLines={2} style={[styles.itemNote, { color: theme.colors.inkMuted }]}>
                                  {item.note}
                                </Text>
                              ) : null}
                              {item.isEssential || item.assignedToUserId ? (
                                <Text numberOfLines={1} style={[styles.itemNote, { color: theme.colors.primary }]}>
                                  {[item.isEssential ? t('checklistEssential') : null, members.find((member) => member.userId === item.assignedToUserId)?.displayName].filter(Boolean).join(' · ')}
                                </Text>
                              ) : null}
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </View>

                    <View style={styles.quickAddRow}>
                      <TextInput
                        blurOnSubmit={false}
                        onChangeText={(name) => setQuickAddNames((current) => ({ ...current, [category.id]: name }))}
                        onSubmitEditing={() => void quickAdd(category)}
                        placeholder={t('checklistQuickAddPlaceholder')}
                        placeholderTextColor={theme.colors.inkMuted}
                        returnKeyType="done"
                        style={[styles.quickAddInput, { color: theme.colors.ink }]}
                        value={quickAddNames[category.id] ?? ''}
                      />
                      <Pressable
                        accessibilityLabel={t('checklistQuickAddLabel', { name: category.name })}
                        accessibilityRole="button"
                        disabled={!quickAddNames[category.id]?.trim() || Boolean(pendingOperation)}
                        onPress={() => void quickAdd(category)}
                        style={({ pressed }) => [
                          styles.quickAddButton,
                          { backgroundColor: quickAddNames[category.id]?.trim() ? theme.colors.primary : theme.colors.primarySoft },
                          pressed ? styles.pressed : null,
                        ]}>
                        {pendingOperation === `item:new:${category.id}` ? (
                          <ActivityIndicator color={theme.colors.onPrimary} size="small" />
                        ) : (
                          <AppIcon color={quickAddNames[category.id]?.trim() ? theme.colors.onPrimary : theme.colors.primary} name="create" size={22} />
                        )}
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.newCategory}>
            {categories.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showCategoryForm }}
                onPress={() => setShowCategoryForm((current) => !current)}
                style={styles.addCategoryToggle}>
                <AppIcon color={theme.colors.primary} name={showCategoryForm ? 'close' : 'create'} size={19} />
                <Text style={[theme.typography.label, { color: theme.colors.primary }]}>
                  {t(showCategoryForm ? 'commonClose' : 'checklistAddCategory')}
                </Text>
              </Pressable>
            ) : (
              <Text accessibilityRole="header" style={[styles.newCategoryTitle, { color: theme.colors.ink }]}>
                {t('checklistAddCategory')}
              </Text>
            )}
            {categories.length === 0 || showCategoryForm ? (
            <View style={styles.newCategoryRow}>
              <TextInput
                onChangeText={setNewCategoryName}
                onSubmitEditing={() => void createCategory()}
                placeholder={t('checklistCategoryNamePlaceholder')}
                placeholderTextColor={theme.colors.inkMuted}
                style={[styles.newCategoryInput, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineStrong, color: theme.colors.ink }]}
                value={newCategoryName}
              />
              <AppButton
                disabled={!newCategoryName.trim()}
                label={t('checklistAddCategory')}
                loading={pendingOperation === 'category:new'}
                onPress={() => void createCategory()}
                style={styles.newCategoryButton}
              />
            </View>
            ) : null}
          </View>
        </ScrollView>

        <AppBottomSheet
          closeLabel={t('commonClose')}
          onClose={() => setItemEditor(null)}
          title={itemEditor?.item.name ?? t('checklistTitle')}
          visible={Boolean(itemEditor)}>
          {itemEditor ? (
            <View style={styles.sheetForm}>
              <FieldLabel label={t('checklistItemNameLabel')} />
              <TextInput
                autoFocus
                onChangeText={(name) => setItemEditor((current) => (current ? { ...current, name } : null))}
                style={[styles.input, { backgroundColor: theme.colors.background, borderColor: theme.colors.outlineStrong, color: theme.colors.ink }]}
                value={itemEditor.name}
              />
              <FieldLabel label={t('checklistItemQuantityLabel')} />
              <TextInput
                keyboardType="number-pad"
                onChangeText={(quantity) => setItemEditor((current) => (current ? { ...current, quantity } : null))}
                style={[styles.input, styles.quantityInput, { backgroundColor: theme.colors.background, borderColor: theme.colors.outlineStrong, color: theme.colors.ink }]}
                value={itemEditor.quantity}
              />
              <FieldLabel label={t('checklistItemNoteLabel')} />
              <TextInput
                multiline
                onChangeText={(note) => setItemEditor((current) => (current ? { ...current, note } : null))}
                placeholder={t('checklistItemNotePlaceholder')}
                placeholderTextColor={theme.colors.inkMuted}
                style={[styles.input, styles.noteInput, { backgroundColor: theme.colors.background, borderColor: theme.colors.outlineStrong, color: theme.colors.ink }]}
                value={itemEditor.note}
              />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: itemEditor.isEssential }}
                onPress={() => setItemEditor((current) => current ? { ...current, isEssential: !current.isEssential } : null)}
                style={[styles.editorToggle, { borderColor: theme.colors.outlineStrong }]}>
                <AppIcon color={theme.colors.primary} name={itemEditor.isEssential ? 'check' : 'checklist'} size={20} />
                <Text style={[styles.fieldLabel, { color: theme.colors.ink }]}>{t('checklistEssential')}</Text>
              </Pressable>
              {members.length > 0 ? (
                <>
                  <FieldLabel label={t('checklistAssignee')} />
                  <View style={styles.assigneeOptions}>
                    {[{ userId: null, displayName: t('checklistUnassigned') }, ...members].map((member) => {
                      const selected = itemEditor.assignedToUserId === member.userId;
                      return <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        key={member.userId ?? 'none'}
                        onPress={() => setItemEditor((current) => current ? { ...current, assignedToUserId: member.userId } : null)}
                        style={[styles.assigneeOption, { borderColor: selected ? theme.colors.primary : theme.colors.outlineStrong, backgroundColor: selected ? theme.colors.primarySoft : theme.colors.surface }]}>
                        <Text style={[styles.assigneeText, { color: theme.colors.ink }]}>{member.displayName}</Text>
                      </Pressable>;
                    })}
                  </View>
                </>
              ) : null}
              <View style={styles.editorActions}>
                <AppButton
                  disabled={!itemEditor.name.trim() || Number(itemEditor.quantity) < 1}
                  label={t('checklistItemSave')}
                  loading={pendingOperation === `item:edit:${itemEditor.item.id}`}
                  onPress={() => void saveItem()}
                  style={styles.editorSave}
                />
              </View>
              <AppButton label={t('checklistItemDelete')} onPress={() => void deleteItem(itemEditor.item)} variant="danger" />
            </View>
          ) : null}
        </AppBottomSheet>

        {undoItem ? (
          <View style={[styles.undoBar, { backgroundColor: theme.colors.ink }]}>
            <Text numberOfLines={2} style={[styles.undoText, { color: theme.colors.background }]}>
              {t('checklistUndoMessage', { name: undoItem.name })}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void restoreDeletedItem()}
              style={({ pressed }) => [styles.undoAction, pressed ? styles.pressed : null]}>
              <Text style={[styles.undoActionText, { color: theme.colorScheme === 'dark' ? theme.colors.background : theme.colors.sun }]}>
                {t('checklistUndoAction')}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FieldLabel({ label }: { label: string }) {
  const { theme } = useAppTheme();
  return <Text style={[styles.fieldLabel, { color: theme.colors.ink }]}>{label}</Text>;
}

function updateItem(
  categories: ChecklistCategory[],
  itemId: string,
  transform: (item: ChecklistItem) => ChecklistItem,
): ChecklistCategory[] {
  return categories.map((category) => ({
    ...category,
    items: category.items.map((item) => (item.id === itemId ? transform(item) : item)),
  }));
}

function removeItem(categories: ChecklistCategory[], itemId: string): ChecklistCategory[] {
  return categories.map((category) => ({
    ...category,
    items: category.items.filter((item) => item.id !== itemId),
  }));
}

function insertItem(categories: ChecklistCategory[], item: ChecklistItem): ChecklistCategory[] {
  return categories.map((category) =>
    category.id === item.categoryId
      ? {
          ...category,
          items: [...category.items.filter((candidate) => candidate.id !== item.id), item].sort(
            (left, right) => left.position - right.position || left.createdAt - right.createdAt,
          ),
        }
      : category,
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.x5, padding: spacing.x6 },
  stateTitle: { maxWidth: 420, fontSize: 18, lineHeight: 24, fontWeight: '600', textAlign: 'center' },
  progressPanel: { alignSelf: 'stretch', marginHorizontal: spacing.x4, borderRadius: radius.card, padding: spacing.x4, gap: spacing.x2 },
  progressMain: { flex: 1, gap: spacing.x1 },
  readyMark: { flexDirection: 'row', alignItems: 'center', gap: spacing.x1 },
  teamToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', borderBottomWidth: StyleSheet.hairlineWidth, marginBottom: spacing.x3 },
  teamToggle: { minHeight: control.minTouchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.x1, flexShrink: 1 },
  teamLabel: { flexShrink: 1 },
  teamMember: { gap: spacing.x1 },
  tabular: { fontVariant: ['tabular-nums'] },
  progressCopy: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.x4 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: spacing.x4, paddingTop: spacing.x3, paddingBottom: spacing.x30 },
  featureActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.x2, marginBottom: spacing.x2 },
  teamProgress: { borderRadius: radius.panel, padding: spacing.x3, gap: spacing.x3, marginBottom: spacing.x3 },
  mineToggle: { minHeight: control.minTouchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.x1 },
  editorToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.x3, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: spacing.x3 },
  assigneeOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.x2 },
  assigneeOption: { minHeight: 48, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: spacing.x3, justifyContent: 'center' },
  assigneeText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  searchBox: { minHeight: 52, borderWidth: 1, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.x3 },
  searchMark: { width: 30 },
  searchInput: { flex: 1, minHeight: 50, fontSize: 16, lineHeight: 22 },
  filterRow: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.x1 },
  filterChip: { minHeight: control.minTouchTarget, flexGrow: 1, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.x2, paddingVertical: spacing.x1 },
  errorBanner: { borderWidth: 1, borderRadius: radius.control, padding: spacing.x3, marginBottom: spacing.x4 },
  errorText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  emptyState: { alignItems: 'center', paddingVertical: spacing.x7, paddingHorizontal: spacing.x3 },
  emptyTitle: { marginTop: spacing.x5, fontSize: 20, lineHeight: 26, fontWeight: '600', textAlign: 'center' },
  emptyBody: { maxWidth: 410, marginTop: spacing.x2, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  noMatches: { paddingVertical: spacing.x10, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  categoryList: { gap: spacing.x3 },
  category: { overflow: 'hidden', borderRadius: radius.panel },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.x3, paddingLeft: spacing.x3, paddingRight: spacing.x2, paddingTop: spacing.x3 },
  categoryHeading: { flex: 1, gap: spacing.x1 / 4 },
  categoryIcon: { width: 34, height: 34, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  categoryName: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  categoryNameInput: { minHeight: 48, borderBottomWidth: 2, fontSize: 16, lineHeight: 22, fontWeight: '600', paddingVertical: spacing.x2 },
  categoryCount: { fontSize: 12, lineHeight: 17, fontWeight: '500', fontVariant: ['tabular-nums'] },
  inlineActions: { flexDirection: 'row', gap: spacing.x2, paddingHorizontal: spacing.x4, paddingTop: spacing.x2 },
  flexButton: { flex: 1 },
  itemList: { marginTop: spacing.x1 },
  itemRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.x1, paddingLeft: spacing.x2, paddingRight: spacing.x3, paddingVertical: spacing.x1 / 2, borderBottomWidth: StyleSheet.hairlineWidth },
  checkboxHit: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  checkboxVisual: { width: 24, height: 24, borderWidth: 1.5, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  itemCopy: { flex: 1, minHeight: 48, justifyContent: 'center', paddingVertical: spacing.x1 },
  itemNameRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.x2 },
  itemName: { flexShrink: 1, fontSize: 16, lineHeight: 22, fontWeight: '400' },
  itemPacked: { textDecorationLine: 'line-through' },
  quantity: { fontSize: 13, lineHeight: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  itemNote: { marginTop: spacing.x1 / 2, fontSize: 13, lineHeight: 18 },
  sheetForm: { gap: spacing.x2, paddingBottom: spacing.x2 },
  fieldLabel: { marginTop: spacing.x1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: spacing.x3, fontSize: 16, lineHeight: 22 },
  quantityInput: { width: 100 },
  noteInput: { minHeight: 80, paddingTop: spacing.x3, textAlignVertical: 'top' },
  editorActions: { flexDirection: 'row', gap: spacing.x2, marginTop: spacing.x2 },
  editorSave: { flex: 1 },
  quickAddRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.x2, paddingLeft: spacing.x4, paddingRight: spacing.x2, paddingVertical: spacing.x1 },
  quickAddInput: { flex: 1, minHeight: 48, fontSize: 15, lineHeight: 21 },
  quickAddButton: { width: control.minTouchTarget, height: control.minTouchTarget, borderRadius: radius.hero, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.66, transform: [{ scale: 0.985 }] },
  newCategory: { marginTop: spacing.x4 },
  addCategoryToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.x2 },
  newCategoryTitle: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  newCategoryRow: { gap: spacing.x3, marginTop: spacing.x3 },
  newCategoryInput: { minHeight: 52, borderWidth: 1, borderRadius: radius.panel, paddingHorizontal: spacing.x4, fontSize: 16, lineHeight: 22 },
  newCategoryButton: { alignSelf: 'stretch' },
  undoBar: { position: 'absolute', left: 20, right: 20, bottom: 16, minHeight: 64, maxWidth: 600, alignSelf: 'center', borderRadius: radius.card, flexDirection: 'row', alignItems: 'center', gap: spacing.x3, paddingLeft: spacing.x5, paddingRight: spacing.x2, paddingVertical: spacing.x2 },
  undoText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  undoAction: { minWidth: 72, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.x2 },
  undoActionText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
});
