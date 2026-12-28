import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { themed } from '@/lib/theme';

/** A QR code drawn with plain views, on a white card with a quiet zone. */
export function QrCode({ value, size = 280, label = 'QR code to sign in with your phone' }: { value: string; size?: number; label?: string }) {
  const cells = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
  }, [value]);
  const quiet = 4;
  const cell = Math.floor(size / (cells.length + quiet * 2));
  return (
    <View style={[styles.card, { padding: cell * quiet }]} accessibilityLabel={label}>
      {cells.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((dark, c) => (
            <View key={c} style={{ width: cell, height: cell, backgroundColor: dark ? '#000' : '#fff' }} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = themed(() => ({
  card: { backgroundColor: '#fff', borderRadius: 16, alignSelf: 'flex-start' },
  row: { flexDirection: 'row' },
}));
