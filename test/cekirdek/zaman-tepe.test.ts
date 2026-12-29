import { expect, test } from 'vitest';
import { tepeOku, tepeSorgu, TepeUretici, tepeYaz } from '../../src/cekirdek/tepe.ts';
import { karedenOrnek, kareyeCevir, saatYaz } from '../../src/cekirdek/zamanKodu.ts';
import { rast, sec, tam } from './uretec.ts';

test('kare ↔ örnek: her hızda gidiş dönüş tam, ilk örnek sınırdadır', () => {
  const r = rast(1);
  for (const hiz of [{ pay: 24000, payda: 1001 }, { pay: 24, payda: 1 }, { pay: 25, payda: 1 }, { pay: 30000, payda: 1001 }, { pay: 60000, payda: 1001 }, { pay: 60, payda: 1 }])
    for (const oran of [44100, 48000, 96000, 192000]) for (let i = 0; i < 500; i++) {
      const k = i < 50 ? i - 20 : tam(r, 0, 24 * 3600 * 60), o = karedenOrnek(k, oran, hiz);
      if (kareyeCevir(o, oran, hiz) !== k || kareyeCevir(o - 1, oran, hiz) !== k - 1) throw new Error(`${k} ${oran} ${hiz.pay}`);
    }
  expect(karedenOrnek(5, 48000, { pay: 30000, payda: 1001 })).toBe(8008);
});
test('saat', () => {
  expect(saatYaz(0, 48000)).toBe('00:00:00.000');
  expect(saatYaz(48000 * 3661 + 24000, 48000)).toBe('01:01:01.500');
  expect(saatYaz(47999, 48000)).toBe('00:00:01.000');
  expect(saatYaz(-24000, 48000)).toBe('-00:00:00.500');
});
test('tepe: rastgele 300 görünümde her sütun naif sonuçla aynı; hamsız sonuç asla küçülmez', () => {
  const r = rast(5), kanal = 2, kare = 256 * 256 * 5 + 1234, x = new Float32Array(kare * kanal);
  for (let i = 0; i < x.length; i++) x[i] = (r() * 2 - 1) * (r() < 0.001 ? 1 : 0.1);
  const u = new TepeUretici(kanal);
  for (let a = 0; a < kare;) { const n = Math.min(kare - a, tam(r, 1, 20_000)); u.ekle(x.subarray(a * kanal, (a + n) * kanal)); a += n; }
  const t = u.bitir(), ham = (k: number, a: number, b: number) => Float32Array.from({ length: b - a }, (_, i) => x[(a + i) * kanal + k]!);
  expect(t.kare).toBe(kare);
  for (let n = 0; n < 300; n++) {
    const boy = sec(r, [10, 300, 5000, 60_000, kare, kare * 1.2]), bas = tam(r, -500, kare - 5), son = Math.floor(bas + boy), sutun = tam(r, 1, 400), k = tam(r, 0, 1);
    const y = tepeSorgu(t, k, bas, son, sutun, ham), z = tepeSorgu(t, k, bas, son, sutun), adim = (son - bas) / sutun;
    for (let s = 0; s < sutun; s++) {
      const a = Math.floor(bas + s * adim), b = Math.max(a + 1, Math.floor(bas + (s + 1) * adim));
      let alt = Infinity, ust = -Infinity;
      for (let i = Math.max(0, a); i < Math.min(kare, b); i++) { const v = x[i * kanal + k]!; if (v < alt) alt = v; if (v > ust) ust = v; }
      if (alt === Infinity) alt = ust = 0;
      if (y[s * 2] !== alt || y[s * 2 + 1] !== ust) throw new Error(`${n}/${s}: ${y[s * 2]} ${alt}`);
      if (z[s * 2]! > alt || z[s * 2 + 1]! < ust) throw new Error(`hamsız ${n}/${s}`);
    }
  }
  const o = tepeOku(tepeYaz(t))!;
  expect(o.kaba).toEqual(t.kaba); expect(o.ince).toEqual(t.ince);
  expect(tepeOku(tepeYaz(t).slice(0, -4))).toBeNull();
  expect(tepeOku(new Uint8Array(20))).toBeNull();
});
