import fs from 'node:fs';
import { GercekTepe } from '../cekirdek/gercekTepe.ts';
import { ornekKodla, wavBasligiYaz, type Depo } from '../cekirdek/wav.ts';
import { Yukseklik } from '../cekirdek/yukseklik.ts';

const BLOK = 4096, DILIM = 64, NEFES_MS = 15;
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
export class Vazgecildi extends Error {}

export interface Olcu { tepe: number; kirpilan: number; lufs: number | null; gercek: number; yogun: number }
export interface YazAyari { oran: number; kare: number; bit: 16 | 24 | 32; gercek: boolean; caliyor(): boolean; dinlen(): Promise<void> | null; vazgecti(): boolean; ilerle(oran: number): void }

const KUTU_DB = 0.25, EN_ALT_DB = -70, YOGUN = 0.999;
class Dagilim {
  private kutular = new Uint32Array(Math.ceil(100 / KUTU_DB)); private toplam = 0; private boy: number; private dolu = 0; private tepe = 0;
  constructor(oran: number) { this.boy = Math.round(oran / 100); }
  ekle(t: Float32Array): void {
    for (let i = 0; i < t.length; i += 2) {
      this.tepe = Math.max(this.tepe, Math.abs(t[i]!), Math.abs(t[i + 1]!));
      if (++this.dolu < this.boy) continue;
      const db = 20 * Math.log10(this.tepe);
      if (db > EN_ALT_DB) { const k = Math.min(this.kutular.length - 1, Math.floor((db - EN_ALT_DB) / KUTU_DB)); this.kutular[k]!++; this.toplam++; }
      this.dolu = 0; this.tepe = 0;
    }
  }
  get yogun(): number {
    let n = this.toplam * (1 - YOGUN), k = this.kutular.length - 1;
    for (; k > 0 && n >= this.kutular[k]!; k--) n -= this.kutular[k]!;
    return 10 ** ((EN_ALT_DB + (k + 1) * KUTU_DB) / 20);
  }
}

export async function yaz(yol: string, k: YazAyari, kaynak: (n: number, hedef: Float32Array) => void | Promise<void>): Promise<Olcu> {
  const { kare } = k, depo = DEPO[k.bit], baslik = wavBasligiYaz({ oran: k.oran, kanal: 2, kare, depo }), blok = 2 * k.bit / 8, d = await fs.promises.open(yol, 'wx');
  const yukseklik = new Yukseklik(k.oran), gercek = k.gercek ? new GercekTepe(2) : null, dagilim = k.gercek ? new Dagilim(k.oran) : null, f = new Float32Array(BLOK * 2), dither = k.bit === 16 ? titreme() : null;
  let tepe = 0, kirpilan = 0, sonIleti = 0;
  try {
    await d.write(baslik, 0, baslik.length, 0);
    for (let n = 0; n < kare;) {
      if (k.vazgecti()) throw new Vazgecildi();
      const bu = Math.min(BLOK * DILIM, kare - n), cikis = new Uint8Array(bu * blok);
      for (let i = 0; i < bu;) {
        const m = Math.min(k.caliyor() ? BLOK / 8 : BLOK, bu - i), t = f.subarray(0, m * 2), hazir = kaynak(n + i, t);
        if (hazir) await hazir;
        for (let x = 0; x < t.length; x++) { const a = Math.abs(t[x]!); if (a > tepe) tepe = a; if (a > 1 && k.bit !== 32) kirpilan++; }
        yukseklik.ekle(t, 2); gercek?.ekle(t); dagilim?.ekle(t);
        if (dither) titret(t, dither);
        ornekKodla(t, depo, cikis.subarray(i * blok, (i + m) * blok));
        i += m;
        await k.dinlen();
        if (k.vazgecti()) throw new Vazgecildi();
      }
      for (let o = 0; o < cikis.length;) o += (await d.write(cikis, o, cikis.length - o, baslik.length + n * blok + o)).bytesWritten;
      n += bu;
      const s = performance.now();
      if (s - sonIleti > 100) { sonIleti = s; k.ilerle(n / kare); }
    }
    if (kare * blok % 2) await d.write(new Uint8Array(1), 0, 1, baslik.length + kare * blok);
    await d.sync();
  } finally { await d.close(); }
  return { tepe, kirpilan, lufs: yukseklik.lufs, gercek: Math.max(tepe, gercek?.bitir() ?? 0), yogun: dagilim?.yogun ?? 0 };
}
