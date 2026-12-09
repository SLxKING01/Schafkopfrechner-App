import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { parseFriendLink } from '../../utils/friendLink';
import { formatFriendCode, validFriendCode } from '../../utils/friends';

/**
 * The system QR scanner (VisionKit on iOS 16+, Google code scanner on
 * Android) needs expo-camera in the native build. The web version has none:
 * there the phone's own camera opens the friend link.
 */
export function canScanFriendCode() {
  if (Platform.OS === 'web') return false;
  const camera = requireOptionalNativeModule<{
    isModernBarcodeScannerAvailable?: boolean;
  }>('ExpoCamera');
  return !!camera?.isModernBarcodeScannerAvailable;
}

/**
 * Friend code from a scanned QR code: a friend link or the bare code, as
 * "XXXX-XXXX-XXXX". Any other QR code (a menu, a website) gives null.
 */
export function friendCodeFromScan(data: string | undefined) {
  if (!data) return null;
  const code = parseFriendLink(data) ?? data.trim();
  return validFriendCode(code) ? formatFriendCode(code) : null;
}

export type ScanOutcome =
  | { status: 'code'; code: string }
  | { status: 'other' }
  | { status: 'denied' }
  | { status: 'failed' };

/** Only one scanner is open at a time; a new one replaces the old listener. */
let listening: { remove: () => void } | null = null;
const stopListening = () => {
  listening?.remove();
  listening = null;
};

/**
 * Opens the system scanner. onResult gets the first QR code it reads; if the
 * user simply closes the scanner, nothing is reported. Returns a cleanup.
 */
export async function scanFriendCode(
  onResult: (outcome: ScanOutcome) => void,
): Promise<() => void> {
  const { Camera, CameraView } = await import('expo-camera');
  if (Platform.OS === 'ios') {
    // VisionKit uses the camera, so iOS asks first; Android's scanner needs
    // no permission of its own.
    const permission = await Camera.requestCameraPermissionsAsync();
    if (!permission.granted) {
      onResult({ status: 'denied' });
      return () => undefined;
    }
  }
  stopListening();
  const subscription = CameraView.onModernBarcodeScanned((event) => {
    if (listening !== subscription) return;
    stopListening();
    // Android closes its scanner itself.
    if (Platform.OS === 'ios') void CameraView.dismissScanner();
    const code = friendCodeFromScan(event.data);
    onResult(code ? { status: 'code', code } : { status: 'other' });
  });
  listening = subscription;
  try {
    await CameraView.launchScanner({
      barcodeTypes: ['qr'],
      isHighlightingEnabled: true,
    });
  } catch {
    if (listening === subscription) stopListening();
    onResult({ status: 'failed' });
  }
  return () => {
    if (listening === subscription) stopListening();
  };
}
