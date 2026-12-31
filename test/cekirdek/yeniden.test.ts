import { expect, test } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { replikEkle, uygula, yenidenIste, yenidenVazgec } from '../../src/cekirdek/islemler.ts';
import type { Proje } from '../../src/ortak/proje.ts';
import { YENIDEN_ISTEGI } from '../../src/ortak/paket.ts';

const kur = (metin: string): Proje => { const p = bosProje('d', 48000); return uygula(p, replikEkle(p, { giris: 0, cikis: 48000, metin })!, 'ileri'); };

test('yeniden istemek notuyla konur, not düzeltilince istek aynı kalır, vazgeçilince kalkar, hepsi geri alınır', () => {
  const p = kur('Merhaba'), id = p.replikler[0]!.id, i = yenidenIste(p, id, '  daha kızgın ')!, y = uygula(p, i, 'ileri');
  expect(y.replikler[0]).toMatchObject({ durum: 'yeniden', yenidenNedeni: 'daha kızgın' });
  const istek = y.replikler[0]!.ekler![YENIDEN_ISTEGI];
  const z = uygula(y, yenidenIste(y, id, 'daha alçak')!, 'ileri');
  expect(z.replikler[0]).toMatchObject({ yenidenNedeni: 'daha alçak', ekler: { [YENIDEN_ISTEGI]: istek } });
  const v = uygula(z, yenidenVazgec(z, id)!, 'ileri');
  expect(v.replikler[0]).toMatchObject({ durum: 'bos', yenidenNedeni: '' });
  const son = uygula(v, yenidenIste(v, id, '')!, 'ileri');
  expect(son.replikler[0]!.ekler![YENIDEN_ISTEGI]).not.toBe(istek);
  expect(uygula(y, i, 'geri')).toEqual(p);
});
test('metinsiz kayıt yeniden istenmez, istenmemişten vazgeçilmez', () => {
  const p = kur(''), id = p.replikler[0]!.id;
  expect(yenidenIste(p, id, 'x')).toBeNull();
  expect(yenidenVazgec(p, id)).toBeNull();
});
