import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { bekle, kimlik, Kisi, kutu, odaKur, olana, PARCA_DUZ, sifreliParcalar, Sunucu } from './duzenek.ts';

const DK = 60_000, SAAT = 60 * DK, GUN = 24 * SAAT;
type Icerik = { kurulu: boolean; tablo: number; alarm: number | null; yuklemeler: string[] };
let s: Sunucu;
beforeAll(async () => { s = await new Sunucu('test/giris.ts').ac(); });
afterAll(async () => { await s.kapat(); });
const depo = async (oda: string): Promise<string[]> => (await s.sinama<{ ad: string }[]>(oda, 'depo')).map(n => n.ad).sort();
const icerik = (oda: string): Promise<Icerik> => s.sinama<Icerik>(oda, 'icerik');
const bosaldi = (oda: string): Promise<boolean> => olana(async () => !(await icerik(oda)).kurulu && !(await depo(oda)).length);

describe('OS5 bitirme', () => {
  test('yanıtı kaybolan complete: iki koşut bitir tek sıra verir', async () => {
    const { yonetmen, oyuncular: [a], oda } = await odaKur(s), boy = PARCA_DUZ + 3, dosya = kimlik(), p = sifreliParcalar(boy);
    await a!.baslat(dosya, 'donus', boy, kutu());
    for (const [i, v] of p.entries()) await a!.parca(dosya, i + 1, v);
    await s.sinama(oda, 'arizala', 'bitirSonra');
    const y = await Promise.all([a!.bitir(dosya), a!.bitir(dosya), a!.bitir(dosya)]);
    expect(y.map(x => [x.durum, x.veri])).toEqual(Array(3).fill([200, { sira: 1 }]));
    expect((await yonetmen.gor()).veri).toMatchObject({ degisim: 1, dosyalar: [{ dosya, sira: 1 }] });
    expect((await yonetmen.al(dosya, 2)).veri.equals(p[1]!)).toBe(true);
  });
  test('nesne yoksa bastan, sonra baştan gider', async () => {
    const { yonetmen, oyuncular: [a], oda } = await odaKur(s), dosya = kimlik(), ustveri = kutu(), [p] = sifreliParcalar(500);
    await a!.baslat(dosya, 'donus', 500, ustveri);
    await a!.parca(dosya, 1, p!);
    const [ilk] = (await icerik(oda)).yuklemeler;
    await s.sinama(oda, 'arizala', 'bitir');
    expect(await a!.bitir(dosya)).toMatchObject({ durum: 409, veri: { kod: 'bastan', tekrar: false } });
    await s.sinama(oda, 'arizala');
    const [yeni] = (await icerik(oda)).yuklemeler;
    expect(yeni).not.toBe(ilk);
    expect(await s.sinama(oda, 'yukleme', `${dosya}?kimlik=${encodeURIComponent(ilk!)}`)).not.toBe('var');
    expect((await a!.baslat(dosya, 'donus', 500, ustveri)).veri).toEqual({ bitti: false, sira: null, var: [] });
    await a!.parca(dosya, 1, p!);
    expect((await a!.bitir(dosya)).veri).toEqual({ sira: 1 });
    expect((await yonetmen.al(dosya, 1)).veri.equals(p!)).toBe(true);
  });
});

describe('OS8 temizlik', () => {
  test('alınan ve bozuk kayıt 10 dakika sonra silinir, hali kalır', async () => {
    const { yonetmen, oyuncular: [a], oda } = await odaKur(s), bir = await a!.gonder('donus'), iki = await a!.gonder('donus'), uc = await a!.gonder('donus');
    await yonetmen.alindi(bir.dosya);
    await yonetmen.alindi(iki.dosya, 'bozuk');
    await s.sinama(oda, 'ilerlet', 9 * DK);
    await bekle(500);
    expect(await depo(oda)).toHaveLength(3);
    await s.sinama(oda, 'ilerlet', 2 * DK);
    await olana(async () => (await depo(oda)).length === 1);
    expect(await depo(oda)).toEqual([uc.dosya]);
    const g = (await yonetmen.gor()).veri;
    expect(g.dosyalar.map(d => [d.sira, d.hal]).sort()).toEqual([[1, 'alindi'], [2, 'bozuk'], [3, 'duruyor']]);
    expect(g.bayt).toBe(36);
    expect((await yonetmen.al(bir.dosya, 1)).durum).toBe(410);
    expect((await yonetmen.alindi(bir.dosya)).durum).toBe(200);
    expect((await a!.gonder('donus')).sira).toBe(4);
  });
  test('eski gidiş ve video 1 saat sonra silinir', async () => {
    const { yonetmen, oyuncular: [a], oda } = await odaKur(s), g1 = await yonetmen.gonder('gidis'), v1 = await yonetmen.gonder('video'), g2 = await yonetmen.gonder('gidis'), v2 = await yonetmen.gonder('video');
    expect((await a!.al(g1.dosya, 1)).durum).toBe(200);
    await s.sinama(oda, 'ilerlet', 59 * DK);
    await bekle(500);
    expect(await depo(oda)).toHaveLength(4);
    const bag = await a!.bag(false);
    await s.sinama(oda, 'ilerlet', 1.5 * DK);
    await bag.gelen(i => i.t === 'dosya' && i.dosya.dosya === g1.dosya && i.dosya.hal === 'silindi');
    await bag.gelen(i => i.t === 'dosya' && i.dosya.dosya === v1.dosya && i.dosya.hal === 'silindi');
    expect(await depo(oda)).toEqual([g2.dosya, v2.dosya].sort());
    expect((await a!.gor(4)).veri.dosyalar.map(d => [d.dosya, d.hal]).sort()).toEqual([[g1.dosya, 'silindi'], [v1.dosya, 'silindi']].sort());
    await bag.kapat();
  });
  test('24 saat ilerlemeyen yükleme iptal edilir', async () => {
    const { oyuncular: [a], oda } = await odaKur(s), dosya = kimlik(), ustveri = kutu(), boy = PARCA_DUZ + 1, p = sifreliParcalar(boy);
    await a!.baslat(dosya, 'donus', boy, ustveri);
    await s.sinama(oda, 'ilerlet', 23 * SAAT);
    await a!.parca(dosya, 1, p[0]!);
    await s.sinama(oda, 'ilerlet', 23 * SAAT);
    await bekle(500);
    expect((await a!.baslat(dosya, 'donus', boy, ustveri)).veri.var).toEqual([1]);
    const [kim] = (await icerik(oda)).yuklemeler;
    await s.sinama(oda, 'ilerlet', 2 * SAAT);
    await olana(async () => !(await icerik(oda)).yuklemeler.length);
    expect(await s.sinama(oda, 'yukleme', `${dosya}?kimlik=${encodeURIComponent(kim!)}`)).not.toBe('var');
    expect(await a!.parca(dosya, 2, p[1]!)).toMatchObject({ durum: 409, veri: { kod: 'bastan' } });
    expect(await a!.bitir(dosya)).toMatchObject({ durum: 409, veri: { kod: 'bastan' } });
    expect((await a!.gor()).veri.bayt).toBe(0);
    expect((await a!.gonder('donus', boy, dosya)).sira).toBe(1);
  });
  test('yeni gidiş ve video aynı türden yarım kalanı bırakır', async () => {
    const { yonetmen, oyuncular: [a], oda } = await odaKur(s), eski = kimlik(), ustveri = kutu(), [p] = sifreliParcalar(100), GB = 2 ** 30;
    await a!.baslat(kimlik(), 'donus', 1, kutu());
    await yonetmen.baslat(eski, 'gidis', 100, ustveri);
    expect((await yonetmen.parca(eski, 1, p!)).durum).toBe(200);
    await s.sinama(oda, 'arizala', 'sil');
    await yonetmen.baslat(kimlik(), 'video', 6 * GB, kutu());
    expect((await yonetmen.baslat(eski, 'gidis', 100, ustveri)).veri.var).toEqual([1]);
    for (let i = 0; i < 9; i++) expect((await yonetmen.baslat(kimlik(), 'gidis', 100, kutu())).durum).toBe(200);
    for (const y of [await yonetmen.parca(eski, 1, p!), await yonetmen.bitir(eski), await yonetmen.baslat(eski, 'gidis', 100, ustveri)]) expect(y).toMatchObject({ durum: 409, veri: { kod: 'bastan' } });
    for (let i = 0; i < 3; i++) expect((await yonetmen.baslat(kimlik(), 'video', 6 * GB, kutu())).durum).toBe(200);
    expect((await yonetmen.gor()).veri.bayt).toBe(17 + 116 + 6 * GB + Math.ceil(6 * GB / PARCA_DUZ) * 16);
    await s.sinama(oda, 'arizala');
    await s.sinama(oda, 'ilerlet', 61_000);
    await olana(async () => (await icerik(oda)).yuklemeler.length === 3);
    expect((await yonetmen.gonder('gidis', 100, eski)).sira).toBe(1);
  });
  test('bitirilirken yerine yenisi geçen gidiş dirilmez', async () => {
    const { yonetmen, oda } = await odaKur(s, 0), eski = kimlik(), [p] = sifreliParcalar(100);
    await yonetmen.baslat(eski, 'gidis', 100, kutu());
    await yonetmen.parca(eski, 1, p!);
    await s.sinama(oda, 'arizala', 'bitirGec');
    const biten = yonetmen.bitir(eski);
    await bekle(700);
    expect((await yonetmen.baslat(kimlik(), 'gidis', 100, kutu())).durum).toBe(200);
    expect(await biten).toMatchObject({ durum: 409, veri: { kod: 'bastan' } });
    await s.sinama(oda, 'arizala');
    await olana(async () => (await icerik(oda)).yuklemeler.length === 1);
    expect((await yonetmen.gor()).veri.bayt).toBe(116);
  });
  test('kotaya sığmayan yeni video eskisini bırakmaz', async () => {
    const { yonetmen, oyuncular: [a, b], oda } = await odaKur(s, 2), GB = 2 ** 30, eski = kimlik(), ustveri = kutu();
    for (const k of [a!, b!]) for (let i = 0; i < 8; i++) await k.baslat(kimlik(), 'donus', GB, kutu());
    expect((await yonetmen.baslat(eski, 'video', 3 * GB, ustveri)).durum).toBe(200);
    expect((await yonetmen.baslat(kimlik(), 'video', 5 * GB, kutu())).durum).toBe(507);
    expect((await yonetmen.baslat(eski, 'video', 3 * GB, ustveri)).veri).toEqual({ bitti: false, sira: null, var: [] });
    expect((await icerik(oda)).yuklemeler).toHaveLength(17);
  });
  test.each(['çıkarılan', 'ayrılan'])('%s üyenin yarım yüklemeleri yer tutmaz', async nasil => {
    const { yonetmen, oyuncular, oda } = await odaKur(s, 3), GB = 2 ** 30;
    await s.sinama(oda, 'ilerlet', 25 * SAAT);
    for (const [i, n] of [8, 8, 3].entries()) for (let j = 0; j < n; j++) expect((await oyuncular[i]!.baslat(kimlik(), 'donus', GB, kutu())).durum).toBe(200);
    expect((await yonetmen.baslat(kimlik(), 'video', 2 * GB, kutu())).durum).toBe(507);
    for (const o of oyuncular) expect((await (nasil === 'ayrılan' ? o : yonetmen).iste('DELETE', `/uye/${o.uye}`)).durum).toBe(200);
    expect((await yonetmen.gor()).veri.bayt).toBe(0);
    await olana(async () => !(await icerik(oda)).yuklemeler.length);
    expect((await yonetmen.baslat(kimlik(), 'video', 2 * GB, kutu())).durum).toBe(200);
  });
  test('ses vermeyen soket kapanır, bağlı görünmez', async () => {
    const { yonetmen, oyuncular: [a], oda } = await odaKur(s), bag = await a!.bag();
    bag.soket.send('p');
    await olana(() => bag.iletiler.includes('o'));
    await s.sinama(oda, 'ilerlet', 3 * DK);
    expect(await bag.kapandi).toBe(1000);
    expect((await yonetmen.gor()).veri.uyeler[1]!.bagli).toBe(false);
  });
  test('davet 7 gün, sessiz oda 30 gün sonra biter', async () => {
    const { yonetmen, katilma, oda } = await odaKur(s);
    await yonetmen.gonder('gidis');
    await s.sinama(oda, 'ilerlet', 8 * GUN);
    expect((await new Kisi(s, oda).katil(katilma)).veri).toMatchObject({ kod: 'katilimKapali' });
    await s.sinama(oda, 'ilerlet', 21 * GUN);
    await bekle(500);
    expect((await yonetmen.gor()).durum).toBe(200);
    await s.sinama(oda, 'ilerlet', 2 * GUN);
    await bosaldi(oda);
    expect(await icerik(oda)).toEqual({ kurulu: false, tablo: 0, alarm: null, yuklemeler: [] });
    expect((await yonetmen.gor()).veri).toEqual({ kod: 'yok', tekrar: false });
  });
  test('sürekli kullanılan oda 90. günde biter', async () => {
    const { yonetmen, oda } = await odaKur(s);
    for (let i = 0; i < 4; i++) { await s.sinama(oda, 'ilerlet', 22 * GUN); await yonetmen.gonder('gidis'); }
    const g = (await yonetmen.gor()).veri;
    expect(g.bitis - g.saat).toBeLessThan(2 * GUN + 1);
    await s.sinama(oda, 'ilerlet', 2 * GUN + DK);
    await bosaldi(oda);
  });
  test('oda kapanınca her şey silinir, kimlik yeniden kurulabilir', async () => {
    const { yonetmen, oyuncular: [a], katilma, oda } = await odaKur(s), bag = await a!.bag(), yarim = kimlik();
    await a!.gonder('donus');
    await yonetmen.gonder('gidis');
    await a!.baslat(yarim, 'donus', 1, kutu());
    const [kim] = (await icerik(oda)).yuklemeler;
    expect(await yonetmen.iste('DELETE', '')).toMatchObject({ durum: 200, veri: {} });
    expect(await bag.kapandi).toBe(4002);
    expect((await a!.gor()).veri).toEqual({ kod: 'yok', tekrar: false });
    await bosaldi(oda);
    expect(await icerik(oda)).toEqual({ kurulu: false, tablo: 0, alarm: null, yuklemeler: [] });
    expect(await s.sinama(oda, 'yukleme', `${yarim}?kimlik=${encodeURIComponent(kim!)}`)).not.toBe('var');
    expect((await yonetmen.kur(katilma)).veri.dosyalar).toEqual([]);
  });
  test('R2 silme hatasında iş kaybolmaz', async () => {
    const { yonetmen, oyuncular: [a], oda } = await odaKur(s), d = await a!.gonder('donus');
    await yonetmen.alindi(d.dosya);
    await s.sinama(oda, 'arizala', 'sil');
    await s.sinama(oda, 'ilerlet', 11 * DK);
    await olana(() => s.gunluk.includes('{"uc":"alarm","kod":"ic"}'));
    expect((await yonetmen.gor()).veri.dosyalar[0]!.hal).toBe('alindi');
    expect(await depo(oda)).toEqual([d.dosya]);
    const { alarm } = await icerik(oda);
    expect(Math.abs(alarm! - Date.now() - 60_000)).toBeLessThan(5000);
    await s.sinama(oda, 'arizala');
    await s.sinama(oda, 'ilerlet', 61_000);
    await olana(async () => !(await depo(oda)).length);
    await yonetmen.gonder('gidis');
    await s.sinama(oda, 'arizala', 'sil');
    expect((await yonetmen.iste('DELETE', '')).durum).toBe(200);
    await olana(async () => { const x = await icerik(oda); return x.alarm !== null && x.alarm > Date.now() + 50_000; });
    expect((await yonetmen.gor()).durum).toBe(404);
    expect((await yonetmen.kur(kimlik())).durum).toBe(404);
    expect(await depo(oda)).toHaveLength(1);
    await s.sinama(oda, 'arizala');
    await s.sinama(oda, 'ilerlet', 61_000);
    await bosaldi(oda);
  });
  test('sunucu kapalıyken zamanı gelen iş açılınca istek beklemeden yapılır', async () => {
    const { yonetmen, oyuncular: [a], oda } = await odaKur(s), d = await a!.gonder('donus');
    await yonetmen.alindi(d.dosya);
    await s.sinama(oda, 'ilerlet', 10 * DK - 3000);
    expect(await depo(oda)).toEqual([d.dosya]);
    await s.oldur();
    await bekle(3000);
    await s.ac();
    await olana(async () => !(await depo(oda)).length);
    expect((await yonetmen.gor()).veri.dosyalar[0]!.hal).toBe('alindi');
  });
  test('5000 dosya satırı dolunca kota, silinmiş gidiş ve video sayılmaz', async () => {
    const { oyuncular: [a], oda } = await odaKur(s);
    await s.sinama(oda, 'doldur', '100?hal=silindi');
    await s.sinama(oda, 'doldur', 4999);
    const dosya = kimlik(), ustveri = kutu();
    expect((await a!.baslat(dosya, 'donus', 1, ustveri)).durum).toBe(200);
    expect(await a!.baslat(kimlik(), 'donus', 1, kutu())).toMatchObject({ durum: 507, veri: { kod: 'kota' } });
    expect((await a!.baslat(dosya, 'donus', 1, ustveri)).durum).toBe(200);
  });
});
