import { radius, spacing } from '@/design/tokens';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useChecklistRepository } from '@/data/repositories/ChecklistRepositoryProvider';
import { useTripRepository } from '@/data/repositories/TripRepositoryProvider';
import { AppButton } from '@/design/components/AppButton';
import { AppIcon } from '@/design/components/AppIcon';
import { AppPageHeader } from '@/design/components/AppPageHeader';
import { useAppFeedback } from '@/design/feedback/AppFeedbackProvider';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';
import type { Trip } from '@/features/trips/domain/trip';

import type { ChecklistCategory, ChecklistImportItemDraft } from './domain/checklist';

type EditableItem = ChecklistImportItemDraft & { selected: boolean; categoryId: string; quantityText: string };

export function ChecklistImportScreen({ tripId }: { tripId: string }) {
  const router = useRouter();
  const trips = useTripRepository();
  const checklist = useChecklistRepository();
  const { confirm } = useAppFeedback();
  const { theme } = useAppTheme();
  const { t } = useI18n();
  const [sources, setSources] = useState<Trip[]>([]);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [categories, setCategories] = useState<ChecklistCategory[]>([]);
  const [items, setItems] = useState<EditableItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingSource, setLoadingSource] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState(false);
  const [sourceError, setSourceError] = useState(false);
  const sourceRequest = useRef(0);

  const loadSources = useCallback(async () => {
    setLoading(true);
    setError(false);
    try { setSources((await trips.list()).filter((trip) => trip.id !== tripId)); }
    catch { setError(true); }
    finally { setLoading(false); }
  }, [tripId, trips]);

  useFocusEffect(useCallback(() => { void loadSources(); }, [loadSources]));

  const chooseSource = async (id: string) => {
    if (importing) return;
    const requestId = ++sourceRequest.current;
    setSourceId(id);
    setEditingId(null);
    setCategories([]);
    setItems([]);
    setLoadingSource(true);
    setSourceError(false);
    try {
      const next = await checklist.getChecklist(id);
      if (requestId !== sourceRequest.current) return;
      setCategories(next);
      setItems(next.flatMap((category) => category.items.map((item) => ({
        sourceItemId: item.id,
        categoryId: category.id,
        name: item.name,
        quantity: item.quantity,
        quantityText: String(item.quantity),
        note: item.note,
        selected: true,
      }))));
    } catch { if (requestId === sourceRequest.current) setSourceError(true); }
    finally { if (requestId === sourceRequest.current) setLoadingSource(false); }
  };

  const updateItem = (id: string, change: Partial<EditableItem>) =>
    setItems((current) => current.map((item) => item.sourceItemId === id ? { ...item, ...change } : item));

  const selected = items.filter((item) => item.selected);
  const valid = selected.length > 0 && selected.length <= 200 && selected.every((item) =>
    item.name.trim().length > 0 && item.name.trim().length <= 120 &&
    Number.isInteger(Number(item.quantityText)) && Number(item.quantityText) >= 1 && Number(item.quantityText) <= 99 &&
    (item.note?.length ?? 0) <= 500);

  const apply = async () => {
    if (!sourceId || !valid || importing) return;
    const approved = await confirm({
      title: t('checklistImportConfirmTitle'),
      body: t('checklistImportConfirmBody', { count: selected.length }),
      cancelLabel: t('commonCancel'),
      confirmLabel: t('checklistImportAction'),
    });
    if (!approved) return;
    setImporting(true);
    setSourceError(false);
    try {
      await checklist.importFromTrip(tripId, sourceId, selected.map((item) => ({
        sourceItemId: item.sourceItemId,
        name: item.name.trim(),
        quantity: Number(item.quantityText),
        note: item.note?.trim() || null,
      })));
      router.replace(`/trip/${tripId}/checklist`);
    } catch { setSourceError(true); }
    finally { setImporting(false); }
  };

  return <SafeAreaView style={[styles.safe, { backgroundColor: theme.colors.background }]}>
    <AppPageHeader title={t('checklistReuse')} onBack={() => router.back()} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.safe}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={[styles.intro, { color: theme.colors.inkMuted }]}>{t('checklistImportIntro')}</Text>
      {loading ? <ActivityIndicator color={theme.colors.primary} /> : error ? <View style={styles.state}>
        <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{t('checklistImportLoadError')}</Text>
        <AppButton label={t('commonRetry')} onPress={() => void loadSources()} variant="secondary" />
      </View> : sources.length === 0 ? <Text style={{ color: theme.colors.inkMuted }}>{t('checklistImportNoTrips')}</Text> : <>
        <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.ink }]}>{t('checklistImportSource')}</Text>
        {(sourceId && !sourceError ? sources.filter((trip) => trip.id === sourceId) : sources).map((trip) => <Pressable key={trip.id} accessibilityRole="radio" accessibilityState={{ checked: sourceId === trip.id }} disabled={importing || loadingSource || (sourceId === trip.id && !sourceError)}
          onPress={() => void chooseSource(trip.id)} style={[styles.source, { backgroundColor: sourceId === trip.id ? theme.colors.primarySoft : theme.colors.surface }]}>
          <Text style={[styles.sourceName, { color: theme.colors.ink }]}>{trip.name}</Text>
          {trip.name.trim() !== trip.destination.trim() ? (
            <Text style={[styles.sourceDestination, { color: theme.colors.inkMuted }]}>{trip.destination}</Text>
          ) : null}
        </Pressable>)}
        {sourceId && !sourceError && !loadingSource ? <AppButton label={t('checklistImportChangeSource')} variant="ghost" disabled={importing} onPress={() => { setSourceId(null); setEditingId(null); setCategories([]); setItems([]); }} /> : null}
      </>}
      {loadingSource ? <ActivityIndicator color={theme.colors.primary} style={styles.state} /> : null}
      {sourceError ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{t('checklistImportError')}</Text> : null}
      {sourceId && !loadingSource && !sourceError && items.length === 0 ? <Text style={{ color: theme.colors.inkMuted }}>{t('checklistImportEmpty')}</Text> : null}
      {categories.map((category) => {
        const group = items.filter((item) => item.categoryId === category.id);
        if (group.length === 0) return null;
        return <View key={category.id} style={styles.group}>
          <Text accessibilityRole="header" style={[styles.heading, { color: theme.colors.ink }]}>{category.name}</Text>
          {group.map((item) => <View key={item.sourceItemId} style={[styles.item, { backgroundColor: theme.colors.surface }]}>
            <Pressable accessibilityLabel={t('checklistImportSelectItem', { name: item.name })} accessibilityRole="checkbox" accessibilityState={{ checked: item.selected }} onPress={() => updateItem(item.sourceItemId, { selected: !item.selected })} style={styles.itemToggle}>
              <View style={[styles.check, { borderColor: item.selected ? theme.colors.primary : theme.colors.outlineStrong, backgroundColor: item.selected ? theme.colors.primary : theme.colors.surface }]}>{item.selected ? <AppIcon color={theme.colors.onPrimary} name="check" size={16} /> : null}</View>
              <Text style={[styles.itemLabel, { flex: 1, color: theme.colors.ink }]}>{item.name} · ×{item.quantityText}</Text>
            </Pressable>
            {item.selected ? <Pressable accessibilityRole="button" accessibilityLabel={t('packingEditItem', { name: item.name })} accessibilityState={{ expanded: editingId === item.sourceItemId }} style={styles.editRow} onPress={() => setEditingId((current) => current === item.sourceItemId ? null : item.sourceItemId)}><AppIcon name="edit" color={theme.colors.primary} size={16} /><Text style={{ color: theme.colors.primary }}>{t('commonEdit')}</Text></Pressable> : null}
            {item.selected && editingId === item.sourceItemId ? <>
              <TextInput accessibilityLabel={t('checklistItemNameLabel')} maxLength={120} onChangeText={(name) => updateItem(item.sourceItemId, { name })} style={[styles.input, { color: theme.colors.ink, borderColor: theme.colors.outlineStrong }]} value={item.name} />
              <View style={styles.itemFields}>
                <TextInput accessibilityLabel={t('checklistItemQuantityLabel')} keyboardType="number-pad" maxLength={2} onChangeText={(quantityText) => updateItem(item.sourceItemId, { quantityText })} style={[styles.input, styles.quantity, { color: theme.colors.ink, borderColor: theme.colors.outlineStrong }]} value={item.quantityText} />
                <TextInput accessibilityLabel={t('checklistItemNoteLabel')} maxLength={500} onChangeText={(note) => updateItem(item.sourceItemId, { note })} placeholder={t('checklistItemNoteLabel')} placeholderTextColor={theme.colors.inkMuted} style={[styles.input, styles.note, { color: theme.colors.ink, borderColor: theme.colors.outlineStrong }]} value={item.note ?? ''} />
              </View>
            </> : null}
          </View>)}
        </View>;
      })}
      {selected.length > 200 ? <Text accessibilityRole="alert" style={[styles.error, { color: theme.colors.danger }]}>{t('checklistImportLimit')}</Text> : null}
    </ScrollView>
    {items.length > 0 ? <View style={[styles.footer, { backgroundColor: theme.colors.background, borderColor: theme.colors.outline }]}><Text style={{ color: theme.colors.inkMuted, textAlign: 'center' }}>{t('checklistImportSelected', { selected: selected.length, total: items.length })}</Text><AppButton disabled={!valid} label={t('checklistImportAction')} loading={importing} onPress={() => void apply()} /></View> : null}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: spacing.x5, paddingBottom: spacing.x16, gap: spacing.x3 },
  intro: { fontSize: 14, lineHeight: 20 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '700', marginTop: spacing.x3 },
  source: { minHeight: 60, borderRadius: radius.panel, padding: spacing.x3 },
  sourceName: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  sourceDestination: { fontSize: 13, lineHeight: 19 },
  state: { paddingVertical: spacing.x5, alignItems: 'center', gap: spacing.x3 },
  error: { fontSize: 14, lineHeight: 20 },
  group: { gap: spacing.x2 },
  item: { borderRadius: radius.panel, padding: spacing.x3, gap: spacing.x2 },
  itemToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.x2 },
  check: { width: 24, height: 24, borderRadius: radius.control, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  editRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.x2 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, padding: spacing.x4, gap: spacing.x2 },
  itemLabel: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: spacing.x3, fontSize: 16, lineHeight: 22 },
  itemFields: { flexDirection: 'row', gap: spacing.x2 },
  quantity: { width: 64 },
  note: { flex: 1 },
});
