import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { muhurle, type WavDosya } from '../cekirdek/wavDosya.ts';
import { ornekKodla, wavBasligiYaz } from '../cekirdek/wav.ts';

export type Kanallar = Float32Array[];
export type Akis = AsyncIterable<Kanallar>;
export class Iptal extends Error {}
export const nefes = (): Promise<void> => new Promise(c => setImmediate(c));
export async function iptalBak(s: AbortSignal): Promise<void> { await nefes(); if (s.aborted) throw new Iptal(); }

export function dizKanal(x: Float32Array, kanal: number): Kanallar {
  if (kanal === 1) return [x];
  const n = x.length / kanal;
  return Array.from({ length: kanal }, (_, k) => { const c = new Float32Array(n); for (let i = 0, j = k; i < n; i++, j += kanal) c[i] = x[j]!; return c; });
}
export const kanallariOku = (w: WavDosya, bas: number, kare: number): Kanallar => dizKanal(w.oku(bas, kare), w.bilgi.kanal);
export async function* kaynakAkisi(w: WavDosya, parca: number, iptal: AbortSignal, bas = 0, son = w.bilgi.kare): AsyncGenerator<Kanallar> {
  for (let k = bas; k < son; k += parca) { await iptalBak(iptal); yield kanallariOku(w, k, Math.min(parca, son - k)); }
}

export const yarimAdi = (hedef: string): string => `${hedef}.yarim`;
export async function wavaYaz(akis: Akis, hedef: string, b: { oran: number; kanal: number; kare: number }, iptal: AbortSignal, her: (k: Kanallar, yazilan: number) => void): Promise<{ boy: number; sha256: string }> {
  const yarim = yarimAdi(hedef), baslik = wavBasligiYaz({ ...b, depo: 'f32' }), ozet = createHash('sha256');
  await fs.promises.rm(yarim, { force: true });
  const d = await fs.promises.open(yarim, 'wx');
  let boy = 0, kare = 0, tamam = false;
  const yaz = async (x: Uint8Array): Promise<void> => { ozet.update(x); for (let o = 0; o < x.length;) o += (await d.write(x, o, x.length - o, boy + o)).bytesWritten; boy += x.length; };
  try {
    await yaz(baslik);
    for await (const k of akis) {
      await iptalBak(iptal);
      const n = k[0]!.length, x = new Float32Array(n * b.kanal);
      k.forEach((y, c) => { for (let i = 0, j = c; i < n; i++, j += b.kanal) { const v = y[i]!; if (v - v !== 0) throw new Error('İşlenen ses bozuk çıktı.'); x[j] = v; } });
      const bayt = new Uint8Array(x.length * 4);
      ornekKodla(x, 'f32', bayt);
      await yaz(bayt);
      kare += n;
      her(k, kare);
    }
    if (kare !== b.kare) throw new Error('İşlenen sesin boyu tutmadı.');
    await d.sync(); await d.close();
    if (iptal.aborted) throw new Iptal();
    await fs.promises.rename(yarim, hedef);
    muhurle(hedef);
    tamam = true;
    return { boy, sha256: ozet.digest('hex') };
  } finally { if (!tamam) { await d.close().catch(() => {}); await fs.promises.rm(yarim, { force: true }).catch(() => {}); } }
}
