import * as Clipboard from 'expo-clipboard';
import { useRef, useState } from 'react';
import { Platform, Share, View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as Label } from 'react-native-svg';
import { AppButton } from '@/design/components/AppButton';
import { AppText } from '@/design/components/AppText';
import { useAppTheme } from '@/design/theme/AppThemeProvider';
import { ui } from '@/features/discover/TravelUI';
import { useI18n } from '@/i18n/I18nProvider';

type PosterData = {
  count: number;
  days: number;
  packed: number;
  provinces: number;
  title: string;
  period: string;
};

export function RecapPoster({ data }: { data: PosterData }) {
  const { language } = useI18n();
  const vi = language === 'vi';
  const {
    theme: { colors: c },
  } = useAppTheme();
  const ref = useRef<Svg>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const rows: [string, number][] = [
    [vi ? 'Chuyến đi' : 'Trips', data.count],
    [vi ? 'Ngày đi' : 'Trip days', data.days],
    [vi ? 'Tỉnh thành' : 'Provinces', data.provinces],
    [vi ? 'Món đã xếp' : 'Packed items', data.packed],
  ];
  const message = [
    'Luckgage Wrapped · ' + data.period,
    data.title,
    ...rows.map(([name, n]) => name + ' · ' + n),
  ].join('\n');

  async function exportPoster(copy = false) {
    if (busy || !ref.current) return;
    setBusy(true);
    setStatus('');
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Render timeout')), 8000);
        ref.current?.toDataURL(
          (value) => {
            clearTimeout(timer);
            resolve(value);
          },
          { width: 1080, height: 1620 },
        );
      });
      if (!image) throw new Error('Empty poster');
      if (copy) {
        await Clipboard.setImageAsync(image);
        setStatus(vi ? 'Đã sao chép ảnh.' : 'Image copied.');
        return;
      }
      const fs = await import('expo-file-system/legacy');
      const name = 'luckgage-wrapped-' + Date.now() + '.png';
      if (Platform.OS === 'android') {
        const saf = fs.StorageAccessFramework;
        const folder = await saf.requestDirectoryPermissionsAsync();
        if (!folder.granted) return;
        const path = await saf.createFileAsync(folder.directoryUri, name, 'image/png');
        await saf.writeAsStringAsync(path, image, { encoding: fs.EncodingType.Base64 });
        setStatus(vi ? 'Đã lưu ảnh.' : 'Image saved.');
      } else {
        if (!fs.cacheDirectory) throw new Error('No cache directory');
        const path = fs.cacheDirectory + name;
        await fs.writeAsStringAsync(path, image, { encoding: fs.EncodingType.Base64 });
        try {
          await Share.share({ url: path });
        } finally {
          await fs.deleteAsync(path, { idempotent: true }).catch(() => undefined);
        }
      }
    } catch {
      setStatus(vi ? 'Chưa xuất được ảnh. Thử lại nhé.' : 'Could not export this image. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={ui.stack}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={message}
        style={{ width: '100%', maxWidth: 360, alignSelf: 'center', aspectRatio: 2 / 3 }}
      >
        <Svg ref={ref} width="100%" height="100%" viewBox="0 0 360 540">
          <Rect width={360} height={540} rx={24} fill={c.hero} />
          <Label x={24} y={40} fill={c.onHero} fontSize={18} fontWeight="bold">
            luckgage
          </Label>
          <Label x={336} y={40} fill={c.sun} fontSize={13} textAnchor="end" fontWeight="bold">
            {data.period}
          </Label>
          <Label x={20} y={120} fontWeight="bold" fill={c.onHero} fontSize={66} letterSpacing={-4}>
            Wrapped
          </Label>
          <Circle cx={251} cy={202} r={55} fill={c.sun} />
          <Path d="M0 174 L67 137 L175 233 L207 198 L293 263 L360 196 V330 H0Z" fill={c.heroControl} />
          <Path d="M0 218 L120 277 L179 248 L214 281 L360 222 V332 H0Z" fill={c.onHeroMuted} />
          <Path d="M0 267 Q98 244 150 292 T360 271 V320 H0Z" fill={c.hero} />
          <Path
            d="M32 219 Q136 260 152 187 T260 183"
            stroke={c.onHero}
            strokeWidth={2}
            strokeDasharray="6 6"
            fill="none"
          />
          <Circle cx={32} cy={219} r={6} fill={c.sun} />
          <Path d="M244 188L276 175L260 202L257 190Z" fill={c.onWarm} />
          <Label x={180} y={340} fontSize={24} fontWeight="bold" fill={c.sun} textAnchor="middle">
            {data.title}
          </Label>
          <Path d="M20 361H340" stroke={c.onHeroMuted} strokeDasharray="4 6" />
          {rows.map(([label, value], i) => {
            const x = i % 2 === 0 ? 32 : 196;
            const y = i < 2 ? 406 : 486;
            return (
              <Label key={label} x={x} y={y} fill={c.onHero} fontWeight="bold" fontSize={32}>
                {value}
              </Label>
            );
          })}
          {rows.map(([label], i) => (
            <Label
              key={label}
              x={i % 2 === 0 ? 32 : 196}
              y={i < 2 ? 429 : 509}
              fill={c.onHeroMuted}
              fontSize={14}
            >
              {label}
            </Label>
          ))}
        </Svg>
      </View>
      <AppButton
        loading={busy}
        icon="share"
        label={
          Platform.OS === 'android' ? (vi ? 'Lưu ảnh' : 'Save image') : vi ? 'Chia sẻ ảnh' : 'Share image'
        }
        onPress={() => void exportPoster()}
      />
      <AppButton
        variant="secondary"
        disabled={busy}
        label={vi ? 'Sao chép ảnh' : 'Copy image'}
        onPress={() => void exportPoster(true)}
      />
      {status && (
        <AppText accessibilityLiveRegion="polite" variant="bodySmall">
          {status}
        </AppText>
      )}
    </View>
  );
}
