import { create } from 'qrcode';
import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

/** Quiet zone around the code, in modules; scanners need it. */
const MARGIN = 4;

/** Dark modules as one SVG path: each run of dark cells in a row is a bar. */
export function qrPath(value: string) {
  const { modules } = create(value, { errorCorrectionLevel: 'M' });
  const parts: string[] = [];
  for (let row = 0; row < modules.size; row++) {
    let start = -1;
    for (let col = 0; col <= modules.size; col++) {
      const dark = col < modules.size && modules.get(row, col);
      if (dark && start < 0) start = col;
      if (!dark && start >= 0) {
        parts.push(
          `M${start + MARGIN} ${row + MARGIN}h${col - start}v1H${start + MARGIN}z`,
        );
        start = -1;
      }
    }
  }
  return { path: parts.join(''), size: modules.size + 2 * MARGIN };
}

/**
 * A scannable QR code. Always black on white: inverted codes on the dark
 * table surface fail on many phone cameras.
 */
export function QrCode({
  value,
  size,
  accessibilityLabel,
}: {
  value: string;
  size: number;
  accessibilityLabel: string;
}) {
  const qr = useMemo(() => qrPath(value), [value]);
  return (
    <Svg
      accessible
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="image"
      width={size}
      height={size}
      viewBox={`0 0 ${qr.size} ${qr.size}`}
    >
      <Rect width={qr.size} height={qr.size} fill="#FFFFFF" />
      <Path d={qr.path} fill="#000000" />
    </Svg>
  );
}
