import { create } from 'qrcode';

import { qrPath } from '../components/friends/QrCode';
import { friendCodeFromScan } from '../services/friends/scanFriendCode';
import { friendLink } from '../utils/friendLink';

const CODE = 'ABCD-EFGH-JKLM';

describe('friend QR code (#47)', () => {
  it('draws every dark module of the friend link with a quiet zone', () => {
    const link = friendLink(CODE);
    const { modules } = create(link, { errorCorrectionLevel: 'M' });
    const { path, size } = qrPath(link);
    expect(size).toBe(modules.size + 8);
    // Each bar is "M x y h w v1 H x z"; summed widths = dark modules.
    const drawn = [...path.matchAll(/h(\d+)/g)].reduce(
      (sum, [, width]) => sum + Number(width),
      0,
    );
    let dark = 0;
    for (let row = 0; row < modules.size; row++)
      for (let col = 0; col < modules.size; col++)
        if (modules.get(row, col)) dark++;
    expect(drawn).toBe(dark);
    expect(path.startsWith('M4 4')).toBe(true);
  });

  it('reads the code from a scanned friend link or a bare code', () => {
    const code = CODE;
    expect(friendCodeFromScan(friendLink(CODE))).toBe(code);
    expect(friendCodeFromScan(`stammtischrechner://freund/${CODE}`)).toBe(code);
    expect(friendCodeFromScan(CODE)).toBe(code);
    expect(friendCodeFromScan(' abcdefghjklm ')).toBe(code);
  });

  it('ignores other QR codes', () => {
    expect(friendCodeFromScan('https://example.com/menu')).toBeNull();
    expect(friendCodeFromScan('')).toBeNull();
    expect(friendCodeFromScan(undefined)).toBeNull();
  });
});
