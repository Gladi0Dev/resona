import { expect, test } from 'vitest';
import { davetMetni, kimlikListesi, odaAcAyari, odaAdi, odaUyesi, SemaHatasi } from '../../src/ana/sema.ts';
import { yeni } from '../cekirdek/uretec.ts';

test('oda IPC sınırları', () => {
  const l = Array.from({ length: 200 }, yeni), red = (f: () => unknown): void => expect(f).toThrow(SemaHatasi);
  expect(kimlikListesi(l, 'x')).toEqual(l); expect(kimlikListesi([], 'x')).toEqual([]);
  for (const v of [[...l, yeni()], ['x'], null, 'x', { length: 0 }]) red(() => kimlikListesi(v, 'x'));
  expect(odaUyesi('0123456789abcdef'.repeat(2), 'x')).toHaveLength(32);
  for (const v of ['0123456789ABCDEF'.repeat(2), 'a'.repeat(31), `${'a'.repeat(32)}\n`, 5, null]) red(() => odaUyesi(v, 'x'));
  for (const v of ['A', 'x'.repeat(40), '😀'.repeat(40)]) expect(odaAdi(v, 'x')).toBe(v);
  for (const v of ['', '   ', 'x'.repeat(41), '😀'.repeat(41), null]) red(() => odaAdi(v, 'x'));
  expect(davetMetni(null, 'x')).toBeNull(); expect(davetMetni('x'.repeat(4000), 'x')).toHaveLength(4000); red(() => davetMetni('x'.repeat(4001), 'x'));
  expect(odaAcAyari({ ad: 'Ali', video: true, sunucuKodu: null, fazla: 1 }, 'x')).toEqual({ ad: 'Ali', video: true, sunucuKodu: null });
  expect(odaAcAyari({ ad: 'Ali', video: false, sunucuKodu: 'x'.repeat(1000) }, 'x').sunucuKodu).toHaveLength(1000);
  for (const v of [null, [], { ad: '', video: true, sunucuKodu: null }, { ad: 'A', video: 1, sunucuKodu: null }, { ad: 'A', video: true, sunucuKodu: 'x'.repeat(1001) }]) red(() => odaAcAyari(v, 'x'));
});
