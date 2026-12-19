import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { AppButton } from '@/design/components/AppButton';
import { AppIcon } from '@/design/components/AppIcon';
import { AppProgressBar } from '@/design/components/AppProgressBar';
import { AppText } from '@/design/components/AppText';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { hapticSelection, hapticSuccess } from '@/platform/haptics/haptics';

import { personality, profiles, questions } from './travel';
import { PlayfulLuki, Reveal, TravelPage, ui, useTravelMemory } from './TravelUI';

export function DnaScreen() {
  const router = useRouter();
  const { language } = useI18n();
  const vi = language === 'vi';
  const {
    theme: { colors: c },
  } = useAppTheme();
  const memory = useTravelMemory('dna');
  const avatar = useTravelMemory('avatar');
  const [answers, setAnswers] = useState<number[] | null>(null);
  const [shareError, setShareError] = useState(false);
  const index = answers?.length ?? 0;
  const question = questions[index];
  const result = answers
    ? index === questions.length
      ? profiles[personality(answers)]
      : null
    : profiles[Number(memory.value ?? -1)];
  function answer(option: number) {
    const next = [...(answers ?? []), option];
    setAnswers(next);
    if (next.length === questions.length) {
      memory.save(String(personality(next)));
      hapticSuccess();
    } else hapticSelection();
  }
  return (
    <TravelPage title="Travel DNA" loading={memory.loading}>
      {result ? (
        <Reveal>
          <View style={[ui.ticket, { backgroundColor: c.hero, alignItems: 'center' }]}>
            <PlayfulLuki pose={result.pose} icon={result.icon} width={152} />
            <AppText accessibilityRole="header" variant="ticketTitle" style={[ui.center, { color: c.sun }]}>
              {result.name}
            </AppText>
            <AppText style={[ui.center, { color: c.onHero }]}>{result[language]}</AppText>
          </View>
          <AppButton
            icon="user"
            variant="secondary"
            disabled={avatar.loading}
            label={
              avatar.value === String(profiles.indexOf(result))
                ? vi
                  ? 'Dùng lại tên viết tắt'
                  : 'Restore initials'
                : vi
                  ? 'Dùng làm avatar'
                  : 'Use as avatar'
            }
            onPress={() =>
              avatar.save(
                avatar.value === String(profiles.indexOf(result)) ? '-1' : String(profiles.indexOf(result)),
              )
            }
          />
          {(memory.failed || avatar.failed) && (
            <AppText tone="danger">
              {vi ? 'Chưa lưu được kết quả trên máy.' : 'Could not save your result on this device.'}
            </AppText>
          )}
          <AppButton
            icon="mapPin"
            label={vi ? 'Chọn điểm đến' : 'Find a trip'}
            onPress={() =>
              router.push({ pathname: '/surprise', params: { style: String(profiles.indexOf(result)) } })
            }
          />
          <View style={ui.row}>
            <AppButton
              style={ui.fill}
              size="sm"
              variant="secondary"
              icon="share"
              label={vi ? 'Chia sẻ' : 'Share'}
              onPress={() =>
                void Share.share({ message: 'Luckgage · Travel DNA — ' + result.name }).catch(() =>
                  setShareError(true),
                )
              }
            />
            <AppButton
              style={ui.fill}
              size="sm"
              variant="ghost"
              label={vi ? 'Làm lại' : 'Retake'}
              onPress={() => setAnswers([])}
            />
          </View>
          {shareError && <AppText tone="danger">{vi ? 'Chưa chia sẻ được.' : 'Could not share.'}</AppText>}
        </Reveal>
      ) : (
        <>
          <AppText tone="primary" variant="label">
            {vi ? 'Câu' : 'Question'} {index + 1} / {questions.length}
          </AppText>
          <AppProgressBar
            fillColor={c.primary}
            trackColor={c.outline}
            value={(index + 1) / questions.length}
          />
          <Reveal key={index}>
            <PlayfulLuki pose={profiles[index].pose} icon={profiles[index].icon} width={104} />
            <AppText accessibilityRole="header" accessibilityLiveRegion="polite" variant="screenTitle">
              {question[language]}
            </AppText>
            {question.choices.map(([id, v, e]) => (
              <Pressable
                accessibilityRole="button"
                key={id}
                onPress={() => answer(id)}
                style={({ pressed }) => [
                  ui.row,
                  ui.panel,
                  { backgroundColor: pressed ? c.primarySoft : c.surface },
                ]}
              >
                <AppIcon name={profiles[id].icon} color={c.primary} />
                <AppText variant="bodyStrong" style={ui.fill}>
                  {vi ? v : e}
                </AppText>
                <AppIcon name="chevronRight" color={c.inkMuted} size={18} />
              </Pressable>
            ))}
          </Reveal>
          {index > 0 && (
            <AppButton
              variant="ghost"
              label={vi ? 'Câu trước' : 'Previous'}
              onPress={() => setAnswers(answers?.slice(0, -1) ?? [])}
            />
          )}
        </>
      )}
    </TravelPage>
  );
}
