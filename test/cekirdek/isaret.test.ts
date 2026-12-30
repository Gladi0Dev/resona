import { expect, test } from 'vitest';
import type { Proje } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { bosProje, RENKLER } from '../../src/cekirdek/bosProje.ts';
import { ISARET_RENGI, isaretDegistir, isaretEkle, isaretSil, izEkle, uygula, yalnizIsaret } from '../../src/cekirdek/islemler.ts';
import { sesxYaz } from '../../src/cekirdek/sesx.ts';
import { imlecSiniri, isaretliUzunluk, projeUzunlugu } from '../../src/arayuz/mantik/replik.ts';
import { isaretBul, isaretYakin, isaretYerleri, komsuIsaret } from '../../src/arayuz/mantik/isaret.ts';

const O = 48000, yap = (p: Proje, i: Islem | null): Proje => { if (!i) throw new Error('işlem yok'); const s = uygula(p, i, 'ileri'); expect(uygula(s, i, 'geri')).toEqual(p); return s; };
const kur = (...sn: number[]): Proje => sn.reduce((p, t) => yap(p, isaretEkle(p, t * O)), bosProje('Deneme', O));

test('işaret sırayla adlanır, silinen numara yeniden kullanılmaz, aynı yere ikincisi konmaz', () => {
  let p = kur(1, 5, 3);
  expect(p.isaretler.map(x => [x.ad, x.konum, x.renk])).toEqual([['İşaret 1', O, ISARET_RENGI], ['İşaret 2', 5 * O, ISARET_RENGI], ['İşaret 3', 3 * O, ISARET_RENGI]]);
  p = yap(p, isaretSil(p, [p.isaretler[0]!.id])); p = yap(p, isaretEkle(p, 0)); expect(p.isaretler.at(-1)!.ad).toBe('İşaret 4');
  expect(isaretEkle(p, 5 * O + 100)).toBeNull(); expect(isaretEkle(p, 5 * O + 1000)).not.toBeNull(); expect(isaretEkle(p, -50.4)).toBeNull();
  expect(yap(bosProje('x', O), isaretEkle(bosProje('x', O), 10.6)).isaretler[0]!.konum).toBe(11);
});
test('ad, renk ve yer değişir; değişmeyen işlem kurulmaz; toplu silme geri alınır', () => {
  let p = kur(1, 2, 3); const id = p.isaretler[1]!.id;
  p = yap(p, isaretDegistir(p, id, { ad: 'Nefes al', renk: RENKLER[3] }, 'x')); p = yap(p, isaretDegistir(p, id, { konum: -5 }, 'x'));
  expect(p.isaretler[1]).toMatchObject({ ad: 'Nefes al', renk: RENKLER[3], konum: 0 }); expect(isaretDegistir(p, id, { ad: 'Nefes al' }, 'x')).toBeNull(); expect(isaretDegistir(p, 'yok', { ad: 'a' }, 'x')).toBeNull();
  const i = isaretSil(p, p.isaretler.map(x => x.id))!; expect(i.ad).toBe('3 işareti sil'); expect(yap(p, i).isaretler).toEqual([]); expect(isaretSil(p, [])).toBeNull();
});
test('yalnız işaret değiştiren işlem ayırt edilir', () => {
  const p = kur(1), i = isaretEkle(p, 2 * O)!, z = izEkle(p, 'İz')!;
  expect(yalnizIsaret(i)).toBe(true); expect(yalnizIsaret(z)).toBe(false); expect(yalnizIsaret({ ...i, ileri: [...i.ileri, ...z.ileri] })).toBe(false); expect(yalnizIsaret({ ...i, geri: z.geri })).toBe(false); expect(yalnizIsaret({ ...i, kalici: z.ileri })).toBe(false); expect(yalnizIsaret({ ad: '', ileri: [], geri: [] })).toBe(false);
});
test('.sesx içine adıyla ve yeriyle yazılır', () => {
  let p = kur(1.5); p = yap(p, isaretDegistir(p, p.isaretler[0]!.id, { ad: 'Kapı <çarpar>' }, 'x'));
  expect(sesxYaz(p, 'a', () => null).metin).toContain('<xmpDM:startTime>72000</xmpDM:startTime><xmpDM:duration>0</xmpDM:duration><xmpDM:name>Kapı &lt;çarpar&gt;</xmpDM:name>');
});
test('bayraklar birbirinin üstüne taşmaz, tıklanan bulunur', () => {
  const p = kur(3, 1, 1.1, 50), g = { bas: 0, sik: 480 }, y = isaretYerleri(p.isaretler, g, 1000, () => 60);
  expect(y.map(a => [a.i.ad, a.x, a.w])).toEqual([['İşaret 2', 100, 10], ['İşaret 3', 110, 74], ['İşaret 1', 300, 74]]);
  expect([95, 97, 105, 111, 184, 190, 340].map(x => isaretBul(y, x)?.ad ?? null)).toEqual([null, 'İşaret 2', 'İşaret 2', 'İşaret 3', 'İşaret 3', null, 'İşaret 1']);
  expect(isaretYerleri(p.isaretler, { bas: 3.5 * O, sik: 480 }, 1000, () => 60).map(a => a.i.ad)).toEqual(['İşaret 1']);
  expect([92, 95, 104, 106, 200].map(x => isaretYakin(p.isaretler, g, x)?.ad ?? null)).toEqual([null, 'İşaret 2', 'İşaret 2', 'İşaret 3', null]);
});
test('önceki ve sonraki işaret; çalarken geri basınca az önce geçilene takılmaz', () => {
  const p = kur(3, 1, 5), k = (sn: number, yon: 1 | -1, pay = 0) => komsuIsaret(p.isaretler, sn * O, yon, pay * O)?.konum ?? null;
  expect([k(0, 1), k(1, 1), k(3, -1), k(5, 1), k(1, -1), k(3.2, -1), k(3.2, -1, 0.5)]).toEqual([O, 3 * O, O, null, null, 3 * O, O]);
});
test('son işaret kaydın sonunu geçse de görünür uzunluğa girer, projenin süresini değiştirmez', () => {
  const p = kur(58, 5000 * 4), v = { ...p, videolar: [{ goster: true, bas: 0, uzunluk: 30 * O } as never] };
  expect(projeUzunlugu(v)).toBe(30 * O); expect(isaretliUzunluk(v)).toBe(20000 * O); expect(imlecSiniri(v)).toBe(20000 * O); expect(isaretliUzunluk(kur())).toBe(0);
});
test('sık işaretlerde ad ölçülmez', () => {
  let p = bosProje('x', O), n = 0; p = { ...p, isaretler: Array.from({ length: 5000 }, (_, i) => ({ id: `${i}`, konum: i * 480, uzunluk: 0, ad: `${i}`, not: '', renk: '#ffffff', tur: 'isaret' as const })) };
  expect(isaretYerleri(p.isaretler, { bas: 0, sik: 2400 }, 1000, () => { n++; return 60; })).toHaveLength(5000); expect(n).toBe(1);
});
