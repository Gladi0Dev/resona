import { expect, test } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { alimKur, alimYerlestir, belgeKur, replikDegistir, replikEkle, uygula, yenidenIste, yenidenVazgec } from '../../src/cekirdek/islemler.ts';
import type { Proje, Replik } from '../../src/ortak/proje.ts';
import { YENIDEN_ISTEGI } from '../../src/ortak/paket.ts';
import { sesMedyasi } from './uretec.ts';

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
test('vazgeçince replik istekten önceki durumuna döner', () => {
  let p = kur('Merhaba'); const id = p.replikler[0]!.id, m = sesMedyasi(48000), b = belgeKur(m);
  p = uygula(p, alimYerlestir(p, { medya: m, belge: b, alim: alimKur(m, b), replik: id, konum: 0 })!, 'ileri');
  for (const durum of ['kaydedildi', 'secildi', 'onaylandi', 'mikste', 'bitti'] satisfies Replik['durum'][]) {
    const d = p.replikler[0]!.durum === durum ? p : uygula(p, replikDegistir(p, id, { durum })!, 'ileri'), i = uygula(d, yenidenIste(d, id, 'x')!, 'ileri'), n = uygula(i, yenidenIste(i, id, 'y')!, 'ileri');
    expect(uygula(n, yenidenVazgec(n, id)!, 'ileri').replikler[0]).toMatchObject({ durum, yenidenNedeni: '' });
  }
});
