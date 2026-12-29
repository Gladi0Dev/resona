import fs from 'node:fs';
import path from 'node:path';
import type { Kimlik } from '../ortak/proje.ts';
import { crcSatiri, crcSatiriOku, satirlar } from '../cekirdek/wavDosya.ts';

export interface Niyet { proje: Kimlik | null; replik: Kimlik | null; iz: Kimlik | null; konum: number; oran: number; zaman: string; duyulan: number | null; vazgecildi: boolean }
export const kayitDizini = (klasor: string): string => path.join(klasor, 'medya', 'kayit');
const yolu = (dizin: string, kayit: Kimlik): string => path.join(dizin, `${kayit}.niyet.jsonl`);

export function niyetYaz(dizin: string, kayit: Kimlik, satir: Record<string, unknown>, yeni = false): void {
  const fd = fs.openSync(yolu(dizin, kayit), yeni ? 'wx' : 'a');
  try { fs.writeSync(fd, crcSatiri(satir)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
export function bosNiyetSil(dizinler: readonly string[], kayit: Kimlik): void {
  try {
    if (dizinler.some(d => fs.existsSync(d) && fs.readdirSync(d).some(a => a.startsWith(kayit) && a !== `${kayit}.niyet.jsonl`))) return;
    for (const d of dizinler) fs.rmSync(yolu(d, kayit), { force: true });
  } catch (e) { console.error('Boş niyet silinemedi:', (e as NodeJS.ErrnoException).code); }
}
export function niyetOku(dizin: string, kayit: Kimlik): Niyet | null {
  let b: Uint8Array;
  try { b = fs.readFileSync(yolu(dizin, kayit)); } catch { return null; }
  let n: Niyet | null = null;
  const yazi = (v: unknown): string | null => typeof v === 'string' ? v : null;
  const tamMi = (x: unknown): x is number => Number.isSafeInteger(x) && Math.abs(x as number) <= 4e10;
  for (const s of satirlar(b)) {
    const x = s.tam ? crcSatiriOku(s.satir) as Record<string, unknown> | undefined : undefined;
    if (!x) break;
    if (x['tur'] === 'niyet' && !n) {
      if (!tamMi(x['konum']) || !tamMi(x['oran'])) return null;
      n = { proje: yazi(x['proje']), replik: yazi(x['replik']), iz: yazi(x['iz']), konum: x['konum'], oran: x['oran'], zaman: String(x['zaman'] ?? '').slice(0, 40), duyulan: null, vazgecildi: false };
    } else if (n && x['tur'] === 'basladi') n.duyulan = tamMi(x['duyulan']) ? x['duyulan'] : null;
    else if (n && x['tur'] === 'vazgecildi') n.vazgecildi = true;
  }
  return n;
}
