import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { bekle, kimlik, Kisi, kutu, odaKur, ozet, PARCA_DUZ, sifreliParcalar, Sunucu } from './duzenek.ts';

let s: Sunucu;
beforeAll(async () => { s = await new Sunucu().ac(); });
afterAll(async () => { await s.kapat(); });

describe('OS1 hesapsız yerel sunucu', () => {
  test('kur, katıl, GET, bağ', async () => {
    const { yonetmen, oyuncular: [ayse] } = await odaKur(s);
    const bag = await yonetmen.bag();
    const oyuncuBagi = await ayse!.bag();
    expect(await bag.gelen(i => i.t === 'uye' && i.uye.uye === ayse!.uye && i.uye.bagli)).toMatchObject({ uye: { rol: 'oyuncu', sira: 2, kunye: ayse!.kunye, durum: null } });
    const durum = kutu(300);
    oyuncuBagi.durum(durum);
    await bag.gelen(i => i.t === 'uye' && i.uye.durum === durum);
    bag.soket.send('p');
    await bekle(300);
    expect(bag.iletiler).toContain('o');
    const g = await ayse!.gor();
    expect(g.durum).toBe(200);
    expect(g.basliklar.get('Resona-Protokol')).toBe('1');
    expect(g.basliklar.get('Cache-Control')).toBe('no-store');
    expect(g.basliklar.get('Access-Control-Allow-Origin')).toBeNull();
    expect(g.veri.uyeler.map(u => [u.uye, u.rol, u.bagli])).toEqual([[yonetmen.uye, 'yonetmen', true], [ayse!.uye, 'oyuncu', true]]);
    expect(g.veri.bitis - g.veri.saat).toBeGreaterThan(29 * 86_400_000);
    await oyuncuBagi.kapat();
    const koptu = await bag.gelen(i => i.t === 'uye' && i.uye.uye === ayse!.uye && i.uye.durum === durum && !i.uye.bagli);
    expect(koptu.t === 'uye' && koptu.uye.sonGorulme).toBeGreaterThan(0);
    await bag.kapat();
  });
  test('yeni soket eskisini 4000 ile kapatır, üye bağlı kalır', async () => {
    const { yonetmen, oyuncular: [ayse] } = await odaKur(s), izleyen = await yonetmen.bag(), bir = await ayse!.bag(), iki = await ayse!.bag();
    expect(await bir.kapandi).toBe(4000);
    await bekle(300);
    expect((await yonetmen.gor()).veri.uyeler[1]!.bagli).toBe(true);
    expect(izleyen.iletiler.some(i => typeof i !== 'string' && i.t === 'uye' && i.uye.uye === ayse!.uye && !i.uye.bagli)).toBe(false);
    await iki.kapat();
    await izleyen.kapat();
  });
  test('uyuyan nesne uyanınca soketler ve sınırlar sürer', async () => {
    const { yonetmen, oyuncular: [ayse] } = await odaKur(s), bir = await yonetmen.bag(), iki = await ayse!.bag(), durum = kutu();
    await bekle(15_000);
    iki.soket.send('p');
    iki.durum(durum);
    await bir.gelen(i => i.t === 'uye' && i.uye.durum === durum && i.uye.bagli);
    expect((await yonetmen.gor()).veri.uyeler.map(u => u.bagli)).toEqual([true, true]);
    await iki.kapat();
    await bir.gelen(i => i.t === 'uye' && i.uye.durum === durum && !i.uye.bagli);
    await bir.kapat();
  });
  test('kurulmamış oda, sürüm, yetki ve yol hataları', async () => {
    const yok = new Kisi(s, kimlik());
    for (const y of [await yok.gor(), await yok.katil(kimlik()), await yok.baslat(kimlik(), 'donus', 1, kutu()), await yok.iste('DELETE', ''), await yok.bitir(kimlik())]) {
      expect([y.durum, y.veri, y.basliklar.get('Resona-Protokol')]).toEqual([404, { kod: 'yok', tekrar: false }, '1']);
    }
    await expect(yok.bag()).rejects.toThrow('1006');
    const { yonetmen, oyuncular: [ayse] } = await odaKur(s);
    for (const surum of ['2', '', '01']) expect([(await yonetmen.iste('GET', '', undefined, { 'Resona-Protokol': surum })).durum]).toEqual([426]);
    for (const yetki of ['', 'Resona', `Resona ${yonetmen.uye}.${ayse!.anahtar}`, `Resona ${kimlik()}.${ayse!.anahtar}`, `ResonaKur ${s.kurma}`]) {
      expect(await yonetmen.iste('GET', '', undefined, { Authorization: yetki })).toMatchObject({ durum: 401, veri: { kod: 'yetki', tekrar: false } });
    }
    const kotu = new Kisi(s, kimlik());
    expect(await kotu.iste('POST', '', { uye: kotu.uye, anahtarOzeti: ozet(kotu.anahtar), katilmaOzeti: ozet(kimlik()), kunye: kotu.kunye }, { Authorization: `ResonaKur ${kimlik()}${kimlik()}` })).toMatchObject({ durum: 401 });
    expect((await kotu.gor()).durum).toBe(404);
    for (const [y, yol] of [['GET', '/olmayan'], ['PUT', ''], ['GET', '/uye'], ['GET', '?sonra=x'], ['GET', '/bag'], ['POST', '/dosya'], ['PUT', '/dosya/X'], ['GET', `/dosya/${kimlik()}/parca/0`], ['DELETE', `/uye/${kimlik()}/x`]] as const) {
      expect([yol, (await yonetmen.iste(y, yol)).durum]).toEqual([yol, 400]);
    }
    for (const g of ['{', '[]', 'null', { tur: 'baska', boy: 1, ustveri: kutu() }, { tur: 'gidis', boy: 0, ustveri: kutu() }, { tur: 'gidis', boy: 1.5, ustveri: kutu() }, { tur: 'gidis', boy: 1, ustveri: 'a*b=' }]) {
      expect((await yonetmen.iste('PUT', `/dosya/${kimlik()}`, g)).durum).toBe(400);
    }
  });
});

describe('OS2 yineleme', () => {
  test('her iş ikişer kez: aynı sonuç, tek satır; farklı alanla farkli', async () => {
    const oda = kimlik(), katilma = kimlik(), y = new Kisi(s, oda), a = new Kisi(s, oda);
    for (const _ of [1, 2]) expect(await y.kur(katilma)).toMatchObject({ durum: 200, veri: { uyeler: [{ uye: y.uye }] } });
    expect(await y.kur(katilma, { kunye: kutu() })).toMatchObject({ durum: 409, veri: { kod: 'farkli' } });
    expect(await a.kur(katilma)).toMatchObject({ durum: 409, veri: { kod: 'farkli' } });
    for (const _ of [1, 2]) expect((await a.katil(katilma, { bilinmeyen: 1 })).veri.uyeler.map(u => u.uye)).toEqual([y.uye, a.uye]);
    expect(await a.katil(katilma, { anahtarOzeti: ozet(kimlik()) })).toMatchObject({ durum: 409, veri: { kod: 'farkli' } });
    const dosya = kimlik(), ustveri = kutu(), [p] = sifreliParcalar(100);
    for (const _ of [1, 2]) expect((await a.baslat(dosya, 'donus', 100, ustveri)).veri).toEqual({ bitti: false, sira: null, var: [] });
    for (const [tur, boy, u] of [['donus', 101, ustveri], ['donus', 100, kutu()]] as const) expect(await a.baslat(dosya, tur, boy, u)).toMatchObject({ durum: 409, veri: { kod: 'farkli' } });
    expect(await a.bitir(dosya)).toMatchObject({ durum: 400, veri: { kod: 'gecersiz' } });
    for (const _ of [1, 2]) expect(await a.parca(dosya, 1, p!)).toMatchObject({ durum: 200, veri: {} });
    expect((await a.baslat(dosya, 'donus', 100, ustveri)).veri.var).toEqual([1]);
    expect((await y.gor()).veri.dosyalar).toEqual([]);
    for (const _ of [1, 2]) expect((await a.bitir(dosya)).veri).toEqual({ sira: 1 });
    expect((await a.parca(dosya, 1, p!)).durum).toBe(200);
    expect((await a.baslat(dosya, 'donus', 100, ustveri)).veri).toEqual({ bitti: true, sira: 1, var: [1] });
    for (const sonuc of ['tamam', 'tamam', 'bozuk']) expect((await y.alindi(dosya, sonuc)).durum).toBe(200);
    const g = (await y.gor()).veri;
    expect(g.dosyalar).toEqual([{ dosya, gonderen: a.uye, tur: 'donus', boy: 100, ustveri, sira: 1, degisim: 2, hal: 'alindi' }]);
    expect([g.degisim, g.bayt]).toEqual([2, 116]);
    expect((await y.gor(2)).veri.dosyalar).toEqual([]);
    expect((await y.gor(1)).veri.dosyalar).toHaveLength(1);
    const yeni = kimlik(), [d1, d2] = [await y.iste<{ davetBitis: number }>('POST', '/davet', { katilmaOzeti: ozet(yeni) }), await y.iste<{ davetBitis: number }>('POST', '/davet', { katilmaOzeti: ozet(yeni) })];
    expect(d1.veri).toEqual(d2.veri);
    expect((await new Kisi(s, oda).katil(katilma)).durum).toBe(403);
    expect((await new Kisi(s, oda).katil(yeni)).durum).toBe(200);
    expect((await y.kur(katilma)).durum).toBe(200);
  });
});

describe('OS3 dosya boyları', () => {
  test.each([1, PARCA_DUZ, PARCA_DUZ + 1, 40 * 2 ** 20])('%i bayt gidip aynı döner', async boy => {
    const { yonetmen, oyuncular: [ayse] } = await odaKur(s), { dosya, parcalar } = await yonetmen.gonder('video', boy);
    for (const [i, p] of parcalar.entries()) {
      const g = await ayse!.al(dosya, i + 1);
      expect([g.durum, g.basliklar.get('Content-Length'), g.veri.equals(p)]).toEqual([200, String(p.length), true]);
    }
    expect((await ayse!.al(dosya, parcalar.length + 1)).durum).toBe(400);
    expect((await ayse!.gor()).veri.bayt).toBe(boy + parcalar.length * 16);
  });
  test('yanlış boylu parça 400 alır, doğrusu sonra gider', async () => {
    const { oyuncular: [a], yonetmen } = await odaKur(s), boy = PARCA_DUZ + 10, dosya = kimlik(), p = sifreliParcalar(boy);
    await a!.baslat(dosya, 'donus', boy, kutu());
    for (const [no, v] of [[1, p[0]!.subarray(1)], [1, p[1]!], [2, p[0]!], [2, randomBytes(27)], [2, new Uint8Array(0)], [3, p[1]!]] as const) expect([no, v.length, (await a!.parca(dosya, no, v)).durum]).toEqual([no, v.length, 400]);
    const akan = await fetch(`http://${s.adres}/v1/oda/${a!.oda}/dosya/${dosya}/parca/2`, {
      method: 'PUT', headers: { 'Resona-Protokol': '1', Authorization: a!.yetki }, body: new Blob([new Uint8Array(p[1]!)]).stream(), duplex: 'half',
    } as RequestInit);
    expect(akan.status).toBe(400);
    await akan.text();
    expect((await a!.baslat(dosya, 'donus', boy, kutu())).durum).toBe(409);
    expect((await a!.parca(dosya, 2, p[1]!)).durum).toBe(200);
    expect((await a!.parca(dosya, 1, p[0]!)).durum).toBe(200);
    expect((await a!.bitir(dosya)).veri).toEqual({ sira: 1 });
    expect((await yonetmen.al(dosya, 1)).veri.equals(p[0]!)).toBe(true);
  });
});

test('OS4 yükleme ortasında ölen sunucu', async () => {
  const t = await new Sunucu().ac();
  try {
    const { yonetmen, oyuncular: [a] } = await odaKur(t), boy = 3 * PARCA_DUZ + 5, dosya = kimlik(), ustveri = kutu(), p = sifreliParcalar(boy);
    await a!.baslat(dosya, 'donus', boy, ustveri);
    for (const no of [1, 3]) expect((await a!.parca(dosya, no, p[no - 1]!)).durum).toBe(200);
    const yarim = a!.parca(dosya, 2, p[1]!).catch(() => null), bag = await a!.bag();
    await t.oldur();
    await yarim;
    expect(await bag.kapandi).toBe(1006);
    await t.ac();
    expect((await yonetmen.gor()).veri.uyeler.map(u => u.bagli)).toEqual([false, false]);
    const { var: olan } = (await a!.baslat(dosya, 'donus', boy, ustveri)).veri;
    expect(olan).toEqual(expect.arrayContaining([1, 3]));
    for (const no of [1, 2, 3, 4].filter(n => !olan.includes(n))) expect((await a!.parca(dosya, no, p[no - 1]!)).durum).toBe(200);
    expect((await a!.bitir(dosya)).veri).toEqual({ sira: 1 });
    for (const no of [1, 2, 3, 4]) expect((await yonetmen.al(dosya, no)).veri.equals(p[no - 1]!)).toBe(true);
  } finally { await t.kapat(); }
});

describe('OS6 roller', () => {
  test('oyuncu yalnız kendi işini yapar', async () => {
    const { yonetmen, oyuncular: [a, b] } = await odaKur(s, 2), bBagi = await b!.bag(), aBagi = await a!.bag(), yBagi = await yonetmen.bag();
    const rol = { durum: 403, veri: { kod: 'rol', tekrar: false } };
    expect(await a!.baslat(kimlik(), 'gidis', 1, kutu())).toMatchObject(rol);
    expect(await a!.baslat(kimlik(), 'video', 1, kutu())).toMatchObject(rol);
    expect(await yonetmen.baslat(kimlik(), 'donus', 1, kutu())).toMatchObject(rol);
    const donus = await a!.gonder('donus'), gidis = await yonetmen.gonder('gidis'), yarim = kimlik();
    await a!.baslat(yarim, 'donus', 1, kutu());
    for (const y of [await b!.parca(yarim, 1, randomBytes(17)), await b!.bitir(yarim), await b!.iste('POST', '/davet', { katilmaOzeti: ozet(kimlik()) }), await b!.iste('DELETE', ''), await b!.iste('DELETE', `/uye/${a!.uye}`),
      await b!.iste('DELETE', `/uye/${yonetmen.uye}`), await yonetmen.iste('DELETE', `/uye/${yonetmen.uye}`), await b!.alindi(donus.dosya), await a!.alindi(donus.dosya)]) expect(y).toMatchObject(rol);
    expect((await b!.al(donus.dosya, 1)).durum).toBe(403);
    expect((await yonetmen.al(yarim, 1)).durum).toBe(400);
    expect((await a!.al(donus.dosya, 1)).veri.equals(donus.parcalar[0]!)).toBe(true);
    expect((await b!.al(gidis.dosya, 1)).veri.equals(gidis.parcalar[0]!)).toBe(true);
    expect((await b!.gor()).veri.dosyalar.map(d => d.dosya)).toEqual([gidis.dosya]);
    expect((await a!.gor()).veri.dosyalar.map(d => d.dosya)).toEqual([donus.dosya, gidis.dosya]);
    expect((await yonetmen.gor()).veri.dosyalar.map(d => d.dosya)).toEqual([donus.dosya, gidis.dosya]);
    expect((await yonetmen.alindi(gidis.dosya)).durum).toBe(400);
    for (const x of [aBagi, bBagi, yBagi]) await x.gelen(i => i.t === 'dosya' && i.dosya.dosya === gidis.dosya);
    const gordu = (x: typeof aBagi): boolean => x.iletiler.some(i => typeof i !== 'string' && i.t === 'dosya' && i.dosya.dosya === donus.dosya);
    expect([gordu(aBagi), gordu(bBagi), gordu(yBagi)]).toEqual([true, false, true]);
    for (const x of [aBagi, bBagi, yBagi]) await x.kapat();
  });
});

describe('OS7 çıkarma', () => {
  test('çıkarılan 4001 ve atildin alır, davet biter', async () => {
    const { yonetmen, oyuncular: [a, b], katilma, oda } = await odaKur(s, 2), aBagi = await a!.bag(), yBagi = await yonetmen.bag(), gonderilen = await a!.gonder('donus');
    for (const _ of [1, 2]) expect(await yonetmen.iste('DELETE', `/uye/${a!.uye}`)).toMatchObject({ durum: 200, veri: {} });
    expect(await aBagi.kapandi).toBe(4001);
    await yBagi.gelen(i => i.t === 'uyeGitti' && i.uye === a!.uye);
    for (const y of [await a!.gor(), await a!.baslat(kimlik(), 'donus', 1, kutu()), await a!.katil(katilma)]) expect(y).toMatchObject({ durum: 403, veri: { kod: 'atildin' } });
    await expect(a!.bag()).rejects.toThrow('1006');
    expect(await new Kisi(s, oda).katil(katilma)).toMatchObject({ durum: 403, veri: { kod: 'katilimKapali' } });
    expect((await b!.katil(katilma)).durum).toBe(200);
    const g = (await yonetmen.gor()).veri;
    expect([g.davetBitis, g.uyeler.map(u => u.uye), g.dosyalar.map(d => d.dosya)]).toEqual([null, [yonetmen.uye, b!.uye], [gonderilen.dosya]]);
    expect((await yonetmen.al(gonderilen.dosya, 1)).veri.equals(gonderilen.parcalar[0]!)).toBe(true);
    expect((await yonetmen.iste('DELETE', `/uye/${kimlik()}`)).durum).toBe(400);
    await yBagi.kapat();
  });
  test('kendi ayrılınca davet sürer, ayrılma yinelenebilir', async () => {
    const { yonetmen, oyuncular: [a], katilma, oda } = await odaKur(s);
    for (const _ of [1, 2]) expect((await a!.iste('DELETE', `/uye/${a!.uye}`)).durum).toBe(200);
    expect((await a!.gor()).veri).toMatchObject({ kod: 'atildin' });
    expect((await new Kisi(s, oda).katil(katilma)).veri.uyeler.map(u => u.sira)).toEqual([1, 3]);
    expect((await yonetmen.gor()).veri.davetBitis).not.toBeNull();
  });
});
