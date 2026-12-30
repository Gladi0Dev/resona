import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { Sirali } from '../../src/cekirdek/sirali.ts';
import { Okuyucu, PARCA } from '../../src/motor/okuyucu.ts';
import type { MiksKaynagi } from '../../src/ortak/sozlesme.ts';
import { bekle, k, wavYap } from './duzenek.ts';

const kaynak = (ad: string, kare: number, f: (n: number) => number): MiksKaynagi => ({ id: ad, yol: wavYap(`${ad}.wav`, 48000, 1, kare, 'f32', f), oran: 48000, kanal: 1, kare });
test('açık dosya sayısı sınırlı kalır, kapanan dosya gerekince yeniden açılır, içerik karışmaz', async () => {
  const o = new Okuyucu(PARCA * 4 * 2, 3), l = Array.from({ length: 12 }, (_, i) => kaynak(`s${i}`, PARCA + 100, n => (i + 1) / 16 + (n >= PARCA ? 1 / 64 : 0)));
  expect(await Promise.all(l.map(s => o.ac(s)))).toEqual(l.map(() => null)); expect(o.acikSayisi).toBe(3);
  for (let tur = 0; tur < 3; tur++) for (const [i, s] of l.entries()) { const v = o.al(s.yol, PARCA - 2, 4, true)!; expect([...v]).toEqual([(i + 1) / 16, (i + 1) / 16, (i + 1) / 16 + 1 / 64, (i + 1) / 16 + 1 / 64]); expect(o.acikSayisi).toBeLessThanOrEqual(3); }
  await Promise.all(l.map(s => o.onOku(s.yol, 0, PARCA + 100))); o.al(l[0]!.yol, 0, 1, true); o.birak(new Set([l[1]!.yol])); expect(o.acikSayisi).toBeLessThanOrEqual(1); expect(o.al(l[1]!.yol, 0, 1, true)![0]).toBe(2 / 16);
  o.kapat(); expect(o.acikSayisi).toBe(0); for (const s of l) fs.rmSync(s.yol);
});
test('kapandıktan sonra yok olan dosya uydurma ses vermez', async () => {
  const o = new Okuyucu(PARCA * 4 * 2, 1), a = kaynak('yok-a', 100, () => 0.5), b = kaynak('yok-b', 100, () => 0.25);
  await o.ac(a); await o.ac(b); fs.rmSync(a.yol);
  expect(() => o.al(a.yol, 0, 10, true)).toThrow(); expect(o.onOku(a.yol, 0, 10)).toBeNull(); expect(o.al(a.yol, 0, 10, true)).toBeNull(); expect(o.al(b.yol, 0, 1, true)![0]).toBe(0.25); o.kapat();
  expect(await new Okuyucu().ac({ ...a, yol: path.join(k, 'hic.wav') })).toBeTruthy();
});
test('sıralı: aynı anda en çok sınır kadar iş yürür, hata sırayı tıkamaz', async () => {
  const s = new Sirali(4); let suren = 0, enCok = 0, biten = 0;
  await Promise.all(Array.from({ length: 50 }, (_, i) => s.calistir(async () => { enCok = Math.max(enCok, ++suren); await bekle(1); suren--; biten++; if (i % 7 === 0) throw new Error('x'); }).catch(() => {})));
  expect([enCok, biten, suren]).toEqual([4, 50, 0]);
});
