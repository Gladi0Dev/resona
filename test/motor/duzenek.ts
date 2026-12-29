import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect } from 'vitest';
import type { MiksGoruntusu, MotorKomut, MotorOlay } from '../../src/ortak/sozlesme.ts';
import type { Efektler } from '../../src/motor/efekt.ts';
import { Motor } from '../../src/motor/motor.ts';
import { ornekCoz, ornekKodla, wavBasligiOku, wavBasligiYaz, type Depo } from '../../src/cekirdek/wav.ts';

export let k = '';
beforeAll(() => { const t = process.env['RESONA_GECICI'] ?? os.tmpdir(); fs.mkdirSync(t, { recursive: true }); k = fs.mkdtempSync(path.join(t, 'motor-')); });
afterAll(() => { fs.rmSync(k, { recursive: true, force: true }); });

export function wavYap(ad: string, oran: number, kanal: number, kare: number, depo: Depo, f: (n: number, c: number) => number): string {
  const v = new Float32Array(kare * kanal), y = path.join(k, ad);
  for (let n = 0; n < kare; n++) for (let c = 0; c < kanal; c++) v[n * kanal + c] = f(n, c);
  const b = new Uint8Array(v.length * { s16: 2, s24: 3, s32: 4, f32: 4, f64: 8 }[depo]);
  ornekKodla(v, depo, b);
  fs.writeFileSync(y, Buffer.concat([wavBasligiYaz({ oran, kanal, kare, depo }), b]));
  return y;
}
export async function wavOku(y: string): Promise<{ f: Float32Array; b: Awaited<ReturnType<typeof wavBasligiOku>> }> {
  const h = fs.readFileSync(y), b = await wavBasligiOku(async (p, n) => h.subarray(p, p + n), h.length), f = new Float32Array(b.kare * b.kanal);
  ornekCoz(h.subarray(b.veriBas), b.depo, b.kanal, f);
  return { f, b };
}

class Alici {
  sunucu!: net.Server; soket: net.Socket | null = null; kareler = new Map<number, [number, number]>(); sonuncu = -Infinity; blok = 0; yeniden = 0;
  readonly boru = randomBytes(16).toString('hex'); readonly sir = randomBytes(32).toString('hex');
  ac(): Promise<void> {
    return new Promise(c => {
      this.sunucu = net.createServer(s => {
        let b = Buffer.alloc(0), tamam = false;
        this.soket = s;
        s.on('data', d => {
          b = Buffer.concat([b, d as Buffer]);
          if (!tamam) { if (b.length < 32) return; expect(b.subarray(0, 32).toString('hex')).toBe(this.sir); b = b.subarray(32); tamam = true; }
          while (b.length >= 32) {
            const kanal = b.readUInt16LE(6), kare = b.readUInt32LE(8), n = 32 + kare * kanal * 4;
            if (b.length < n) break;
            const konum = Number(b.readBigInt64LE(16));
            if (konum < this.sonuncu) this.yeniden++;
            for (let i = 0; i < kare; i++) this.kareler.set(konum + i, [b.readFloatLE(32 + i * 8), b.readFloatLE(36 + i * 8)]);
            this.sonuncu = konum + kare; this.blok++;
            b = b.subarray(n);
          }
        });
        s.on('error', () => {});
      }).listen(`\\\\.\\pipe\\resona-${this.boru}`, c);
    });
  }
  tuket(nesil: number, konum: number, aclik = 0): void {
    const b = Buffer.alloc(32);
    b.writeUInt32LE(0x31424b44, 0); b.writeUInt16LE(2, 4); b.writeUInt32LE(aclik, 8); b.writeUInt32LE(nesil, 12); b.writeBigInt64LE(BigInt(konum), 16);
    this.soket!.write(b);
  }
  kapat(): void { this.soket?.destroy(); this.sunucu.close(); }
}
export const bekle = (ms: number): Promise<void> => new Promise(c => setTimeout(c, ms));
export async function kadar(f: () => boolean, ms = 10000): Promise<void> { const s = Date.now(); while (!f()) { if (Date.now() - s > ms) throw new Error('süre doldu'); await bekle(3); } }
export class Duzenek {
  olaylar: MotorOlay[] = []; g: MiksGoruntusu | null = null; a = new Alici(); m: Motor;
  constructor(e: Efektler | null = null) { this.m = new Motor(o => { this.olaylar.push(o); }, e); }
  async kur(g: MiksGoruntusu): Promise<void> { await this.a.ac(); this.m.komut({ t: 'baglan', boru: this.a.boru, sir: this.a.sir }); this.ver({ t: 'goruntu', goruntu: g }); await kadar(() => this.olaylar.some(o => o.t === 'baglandi')); await bekle(50); }
  ver(k2: MotorKomut): void { if (k2.t === 'goruntu') this.g = k2.goruntu; this.m.komut(k2); }
  async cek(nesil: number, bas: number, son: number): Promise<void> {
    await kadar(() => this.a.sonuncu > bas);
    for (let p = bas; p < son;) { p = Math.min(son, Math.max(p, this.a.sonuncu - 200)); this.a.tuket(nesil, p); if (p < son) await kadar(() => this.a.sonuncu - 200 > p); }
  }
  kapat(): void { this.m.kapat(); this.a.kapat(); }
}

export function ornekProje(): MiksGoruntusu {
  const s = (n: number, f: number): number => 0.3 * Math.sin(n * f) + 0.1 * Math.sin(n * f * 2.7);
  const y = [wavYap('a.wav', 48000, 1, 200000, 's24', n => s(n, 0.02)), wavYap('b.wav', 44100, 2, 180000, 'f32', (n, c) => s(n, 0.013 + c * 0.004)), wavYap('c.wav', 48000, 2, 150000, 's16', (n, c) => s(n, 0.05 + c * 0.01)), wavYap('d.wav', 96000, 1, 150000, 'f32', n => s(n, 0.004))];
  const bic = [[48000, 1, 200000], [44100, 2, 180000], [48000, 2, 150000], [96000, 1, 150000]] as const;
  return {
    surum: 1, oran: 48000, anaZincir: [], anaKazanc: 0.8, uzunluk: 220000,
    kaynaklar: y.map((yol, i) => ({ id: `k${i}`, yol, oran: bic[i]![0], kanal: bic[i]![1], kare: bic[i]![2] })),
    izler: [{ id: 'z0', kazanc: 0.9, pan: 0, mono: 1, sustur: false, solo: false, zincir: [] }, { id: 'z1', kazanc: 0.5, pan: -0.4, mono: 1, sustur: false, solo: false, zincir: [] }, { id: 'z2', kazanc: 1.1, pan: 0.7, mono: 1, sustur: false, solo: false, zincir: [] }],
    klipler: [
      { kaynak: 'k0', iz: 0, bas: 1000, uzunluk: 150000, kaynakBas: 500, kazanc: 1, girisFade: 4000, cikisFade: 3000, kat: 0 },
      { kaynak: 'k1', iz: 1, bas: 0, uzunluk: 195000, kaynakBas: 11 * 44100 / 48000, kazanc: 0.7, girisFade: 0, cikisFade: 100, kat: 0 },
      { kaynak: 'k2', iz: 2, bas: 60000, uzunluk: 149000, kaynakBas: 0, kazanc: 1, girisFade: 10, cikisFade: 10, kat: 0 },
      { kaynak: 'k3', iz: 0, bas: 100000, uzunluk: 60000, kaynakBas: 0, kazanc: 1, girisFade: 2000, cikisFade: 2000, kat: 1 },
    ],
  };
}
export const aktar = async (d: Duzenek, yol: string, bit: 16 | 24 | 32, son: number, bas = 0): Promise<Extract<MotorOlay, { t: 'aktarBitti' }>> => {
  d.ver({ t: 'aktar', is: yol, goruntu: d.g!, yol, bit, bas, son });
  let s: MotorOlay | undefined;
  await kadar(() => !!(s = d.olaylar.find(o => o.t === 'aktarBitti' && o.is === yol)));
  return s as Extract<MotorOlay, { t: 'aktarBitti' }>;
};
