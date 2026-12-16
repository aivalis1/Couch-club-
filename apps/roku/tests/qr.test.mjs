// The TV's sign-in QR code is drawn by our own encoder (components/lib/Qr.brs).
// This runs it in the BrightScript simulator and reads the result back with a QR decoder.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import jsQR from 'jsqr';

const dir = mkdtempSync(join(tmpdir(), 'qr-'));
const main = readFileSync(new URL('./qr-main.brs', import.meta.url), 'utf8');
const qr = readFileSync(new URL('../components/lib/Qr.brs', import.meta.url), 'utf8');

function render(text) {
  const file = join(dir, 'qr.brs');
  writeFileSync(file, main.replace('https://couchclubtv.com/link-tv?code=K7Q4MDX2', text) + '\n' + qr);
  const out = execFileSync('npx', ['brs-cli', file, '-c', '0'], { encoding: 'utf8' });
  return out.split('\n').map((l) => l.trim()).filter((l) => /^[01]+$/.test(l));
}

function decode(rows) {
  const n = rows.length, scale = 8, quiet = 4, w = (n + quiet * 2) * scale;
  const px = new Uint8ClampedArray(w * w * 4).fill(255);
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '1') return;
    for (let i = 0; i < scale; i++) for (let j = 0; j < scale; j++) {
      const o = (((y + quiet) * scale + i) * w + (x + quiet) * scale + j) * 4;
      px[o] = px[o + 1] = px[o + 2] = 0;
    }
  }));
  return jsQR(px, w, w)?.data;
}

let failed = 0;
for (const text of ['https://couchclubtv.com/link-tv?code=K7Q4MDX2', 'hi', 'https://couchclubtv.com/link-tv?code=ZZZZZZZZ&from=roku-tv-app-v1']) {
  const rows = render(text);
  const got = rows.length ? decode(rows) : undefined;
  const ok = got === text;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${rows.length}x${rows.length} ${JSON.stringify(text)}${ok ? '' : ` -> ${JSON.stringify(got)}`}`);
}
process.exit(failed ? 1 : 0);
