import { describe, expect, it } from 'vitest';
import { haritaBoyu, haritaSeritleri, haritaUzunlugu } from '../../src/arayuz/mantik/harita.ts';
import { sigdir } from '../../src/arayuz/mantik/gorunum.ts';
import { tumBoy } from '../../src/arayuz/mantik/serit.ts';

const izler = (n: number): { id: string }[] => Array.from({ length: n }, (_, i) => ({ id: `z${i}` }));
describe('proje haritası', () => {
  it('izler eşit boyda, sırayla ve taşmadan dizilir', () => {
    for (const n of [1, 2, 7, 25, 60]) for (const boy of [13, 60, 85, 130]) {
      const l = haritaSeritleri(izler(n), boy);
      expect(new Set(l.map(s => s.boy)).size).toBe(1);
      expect(l.every((s, i) => i === 0 || s.ust >= l[i - 1]!.ust)).toBe(true);
      if ((boy - 6) / n >= 1) expect(l.at(-1)!.ust + l.at(-1)!.boy).toBeLessThanOrEqual(boy);
    }
    expect(haritaSeritleri([], 80)).toEqual([]);
  });
  it('bütünü, çizelgenin sığdırılmış hâliyle aynı süreyi kaplar', () => {
    for (const sn of [0, 3, 60, 361, 3600]) { const u = sn * 48000; expect(tumBoy({ uzunluk: haritaUzunlugu(u, 0, 48000), oran: 48000 })).toBeCloseTo(sigdir(u, 1000, 48000).sik * 1000, 3); }
  });
  it('kayıt sonu geçince harita onar saniye uzar, imleç dışarı çıkmaz', () => {
    for (let t = 0; t < 200; t += 3.7) expect(tumBoy({ uzunluk: haritaUzunlugu(60 * 48000, t * 48000, 48000), oran: 48000 })).toBeGreaterThanOrEqual(t * 48000);
  });
  it('boyu ekrana göre seçilir', () => { expect([720, 1080, 1440, 2160].map(haritaBoyu)).toEqual([104, 119, 150, 150]); });
});
