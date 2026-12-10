import { requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';

type TextExtractorModule = {
  isSupported: boolean;
  extractTextFromImage(uri: string): Promise<string[]>;
};

// expo-text-extractor's own entry point throws when its native module is missing (Expo Go, web),
// so the module is looked up optionally and the scan action is hidden when it is absent.
const textExtractor = requireOptionalNativeModule<TextExtractorModule>('ExpoTextExtractor');

export type ReceiptSource = 'camera' | 'library';

export type ReceiptScanResult =
  | { status: 'recognized'; blocks: string[] }
  | { status: 'cancelled' }
  | { status: 'permissionDenied' };

/** True when this build and device can read text from photos without a network call. */
export function isReceiptScanSupported(): boolean {
  return textExtractor?.isSupported === true;
}

/**
 * Lets the user take or pick a receipt photo and reads its text on the device. The photo stays in
 * the picker's temporary cache: it is never uploaded or kept by the app.
 */
export async function scanReceipt(source: ReceiptSource): Promise<ReceiptScanResult> {
  if (!textExtractor) throw new Error('Text recognition is not available in this build');
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { status: 'permissionDenied' };

  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, exif: false };
  const picked =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const uri = picked.canceled ? undefined : picked.assets[0]?.uri;
  if (!uri) return { status: 'cancelled' };

  const blocks = await textExtractor.extractTextFromImage(uri.replace('file://', ''));
  return { status: 'recognized', blocks };
}
