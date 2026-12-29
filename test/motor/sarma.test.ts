import { describe, expect, test } from 'vitest';
import type { MiksGoruntusu } from '../../src/ortak/sozlesme.ts';
import { sarmaKat, Tarama, taramaKat } from '../../src/motor/sarma.ts';

const N = 200000, g: MiksGoruntusu = { surum: 1, oran: 48000, anaZincir: [], anaKazanc: 1, uzunluk: N, kaynaklar: [{ id: 'k', yol: 'k', oran: 48000, kanal: 1, kare: N }], izler: [{ id: 'z0', kazanc: 1, pan: 0, mono: 1, sustur: false, solo: false, zincir: [] }],
  klipler: [{ kaynak: 'k', iz: 0, bas: 0, uzunluk: N, kaynakBas: 0, kazanc: 1, girisFade: 0, cikisFade: 0, kat: 0 }] };
const deger = (n: number): number => n < 0 || n >= N ? 0 : Math.sin(n * 0.01) * 0.5, oku = (_: number, bas: number, n: number): Float32Array => Float32Array.from({ length: n }, (_x, i) => deger(bas + i));

describe('sarma', () => {
  test('geri 1x örnekleri tersten, 4x dörtlü ortalamalarla verir; bloklar arasında kopukluk yok', () => {
    for (const hiz of [-1, 2, 4, -8]) {
      const c = new Float32Array(3000 * 2), h = Math.abs(hiz), konum = 100000;
      for (let b = 0; b < 3000; b += 500) sarmaKat(g, konum + b * hiz, hiz, 500, oku, c.subarray(b * 2, (b + 500) * 2));
      for (let i = 0; i < 3000; i++) { let t = 0; for (let j = 0; j < h; j++) t += Math.fround(deger(hiz > 0 ? konum + i * h + j : konum - 1 - i * h - j)); if (Math.abs(c[2 * i]! - t / h) > 1e-6) throw new Error(`${hiz}x örnek ${i}: ${c[2 * i]} / ${t / h}`); }
    }
  });
  test('tarama: hedefe varır, durunca susar, sıçrama ve tıkırtı yapmaz', () => {
    const t = new Tarama(24000, 24000, 48000), c = new Float32Array(1024);
    const cal = (n: number): Float32Array => { const o = new Float32Array(n * 512); for (let i = 0; i < n; i++) { const a = t.adim(512); c.fill(0); if (a) taramaKat(g, a, 512, oku, c); for (let x = 0; x < 512; x++) o[i * 512 + x] = c[2 * x]!; } return o; };
    expect(cal(10).every(x => x === 0)).toBe(true);
    for (const [hedef, enAz] of [[24000 + 1920, 1500], [24000, 1000], [60000, 4000], [150000, 1000], [100, 1000]] as const) {
      t.git(hedef);
      const o = cal(120), dolu = o.filter(x => x !== 0).length;
      expect(t.bas).toBe(hedef); expect(dolu).toBeGreaterThan(enAz); expect(o.slice(-5120).every(x => x === 0)).toBe(true);
      let en = 0; for (let i = 1; i < o.length; i++) en = Math.max(en, Math.abs(o[i]! - o[i - 1]!));
      expect(en).toBeLessThan(0.06);
    }
  });
  test('tarama: ilk konum yakınsa oradan, uzaksa sessizce hedeften başlar', () => {
    expect(new Tarama(5000, 3000, 48000).bas).toBe(3000); expect(new Tarama(500000, 3000, 48000).bas).toBe(500000);
    const t = new Tarama(3100, 3000, 48000); let ses = 0; for (let i = 0; i < 20; i++) if (t.adim(512)) ses++;
    expect(ses).toBeGreaterThan(0); expect(t.bas).toBe(3100);
  });
});
