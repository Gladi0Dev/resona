import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { MiksGoruntusu } from '../ortak/sozlesme.ts';
import { ornekKodla, wavBasligiYaz, type Depo } from '../cekirdek/wav.ts';
import { Yukseklik } from '../cekirdek/yukseklik.ts';
import { MiksAkisi } from './akis.ts';
import type { Efektler } from './efekt.ts';
import type { KaynakOku } from './karistir.ts';
import type { Okuyucu } from './okuyucu.ts';

const BLOK = 4096, NEFES_MS = 15;
const DEPO: Record<16 | 24 | 32, Depo> = { 16: 's16', 24: 's24', 32: 'f32' };

function titreme(): () => number {
  let s = 0x9e3779b9;
  const r = (): number => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  return () => (r() - r()) / 32768;
}

function titret(t: Float32Array, d: () => number): void {
  for (let x = 0; x < t.length; x++) t[x] = t[x]! + d();
}

export function nefes(caliyor: () => boolean): () => Promise<void> | null {
  let son = performance.now();
  return () => caliyor() || performance.now() - son > NEFES_MS ? new Promise(c => setImmediate(() => { son = performance.now(); c(); })) : null;
}
export const dosyaAkisi = (e: Efektler | null, g: MiksGoruntusu, oku: KaynakOku, konum: number): MiksAkisi => new MiksAkisi({ e, oku: () => oku, boy: 2 * BLOK, kati: true }, g, konum);

export class Vazgecildi extends Error {}
const YARIM_ESKI_MS = 10 * 60_000;
async function yarimlariSil(yol: string): Promise<void> {
  const klasor = path.dirname(yol), bas = `.${path.basename(yol)}.`;
  try {
    for (const a of await fs.promises.readdir(klasor)) if (a.startsWith(bas) && /^[0-9a-f]{8}\.yarim$/.test(a.slice(bas.length))) {
      const y = path.join(klasor, a), s = await fs.promises.lstat(y);
      if (s.isFile() && Date.now() - s.mtimeMs > YARIM_ESKI_MS) await fs.promises.unlink(y).catch(() => {});
    }
  } catch { }
}

export async function aktar(
  g: MiksGoruntusu, k: { yol: string; bit: 16 | 24 | 32; bas: number; son: number }, okuyucu: Okuyucu, e: Efektler | null, caliyor: () => boolean, ilerle: (oran: number) => void, vazgecti: () => boolean = () => false,
): Promise<{ kare: number; tepe: number; kirpilan: number; lufs: number | null; uyarilar: string[] }> {
  const kare = k.son - k.bas;
  if (!(kare > 0)) throw new Error('aralık boş');
  for (const h of await Promise.all(g.kaynaklar.map(s => okuyucu.ac(s)))) if (h) throw new Error(`bir ses dosyası açılamadı (${h})`);
  const depo = DEPO[k.bit], baslik = wavBasligiYaz({ oran: g.oran, kanal: 2, kare, depo }), blok = 2 * k.bit / 8;
  await yarimlariSil(k.yol);
  const gecici = path.join(path.dirname(k.yol), `.${path.basename(k.yol)}.${randomBytes(4).toString('hex')}.yarim`);
  const d = await fs.promises.open(gecici, 'wx');
  const yukseklik = new Yukseklik(g.oran), dinlen = nefes(caliyor);
  let tepe = 0, kirpilan = 0, tamam = false, akis: MiksAkisi | null = null;
  try {
    await d.write(baslik, 0, baslik.length, 0);
    const f = new Float32Array(BLOK * 2), dither = k.bit === 16 ? titreme() : null;
    const oku = (kaynak: number, bas: number, n: number): Float32Array | null => {
      const v = okuyucu.al(g.kaynaklar[kaynak]!.yol, bas, n, true);
      if (!v) throw new Error('ses dosyası okunamadı');
      return v;
    };
    const DILIM = 64;
    akis = dosyaAkisi(e, g, oku, k.bas);
    let sonIleti = 0;
    for (let n = 0; n < kare;) {
      if (vazgecti()) throw new Vazgecildi();
      const bu = Math.min(BLOK * DILIM, kare - n), cikis = new Uint8Array(bu * blok);
      for (let i = 0; i < bu;) {
        const m = Math.min(caliyor() ? BLOK / 8 : BLOK, bu - i), t = f.subarray(0, m * 2);
        akis.uret(k.bas + n + i, m, t);
        for (let x = 0; x < t.length; x++) { const a = Math.abs(t[x]!); if (a > tepe) tepe = a; if (a > 1 && k.bit !== 32) kirpilan++; }
        yukseklik.ekle(t, 2);
        if (dither) titret(t, dither);
        ornekKodla(t, depo, cikis.subarray(i * blok, (i + m) * blok));
        i += m;
        await dinlen();
        if (vazgecti()) throw new Vazgecildi();
      }
      for (let o = 0; o < cikis.length;) o += (await d.write(cikis, o, cikis.length - o, baslik.length + n * blok + o)).bytesWritten;
      n += bu;
      const s = performance.now();
      if (s - sonIleti > 100) { sonIleti = s; ilerle(n / kare); }
    }
    if (kare * blok % 2) await d.write(new Uint8Array(1), 0, 1, baslik.length + kare * blok);
    await d.sync(); await d.close();
    tamam = true;
    try { await fs.promises.rename(gecici, k.yol); } catch (e) { await fs.promises.unlink(gecici).catch(() => {}); throw e; }
  } finally { akis?.sil(); if (!tamam) { await d.close().catch(() => {}); await fs.promises.unlink(gecici).catch(() => {}); } }
  return { kare, tepe, kirpilan, lufs: yukseklik.lufs, uyarilar: [...akis!.sorunlar] };
}
