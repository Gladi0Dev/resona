import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DonusManifesti } from '../../src/ortak/paket.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { sunucuKoduYaz, ustveriKutula, yeniOdaKimligi } from '../../src/cekirdek/oda.ts';
import { KullaniciHatasi } from '../../src/ana/ipc.ts';
import { dosyaOzetle, yukle } from '../../src/ana/oda-aktarim.ts';
import type { Canli } from '../../src/ana/oda-canli.ts';
import { Defter, sonGidisOku } from '../../src/ana/oda-dosya.ts';
import { donusYazisi, paketAc, paketiIsle, paketYaz } from '../../src/ana/paket.ts';
import { gecici, temizle } from '../cekirdek/uretec.ts';
import { bekle, duyulan, kadar, Kisi, KURMA, sunucuKodu } from './odaOrtak.ts';
import { odaSahteAc, type Ariza, type OdaSahte } from './odaSahte.ts';

vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => '' }, ipcMain: { handle: () => {} }, BrowserWindow: class {}, session: {}, protocol: {}, net: {}, utilityProcess: {}, MessageChannelMain: class {} }));
let k = '', s: OdaSahte;
const kisiler: Kisi[] = [], kisi = (ad: string, a?: ConstructorParameters<typeof Kisi>[1]): Kisi => { const x = new Kisi(path.join(k, ad), a); kisiler.push(x); return x; };
beforeEach(async () => { k = gecici('oda'); s = await odaSahteAc(KURMA); });
afterEach(async () => { vi.restoreAllMocks(); for (const x of kisiler.splice(0)) await x.kapat(); await s.dur(); temizle(k); });
async function kur(replik: [string, string][] = [['Bir', 'Ayşe'], ['İki', 'Ayşe'], ['Üç', 'Mehmet']]): Promise<[Kisi, Kisi]> {
  const y = kisi('yonetmen'), o = kisi('oyuncu');
  await y.yeniProje('Bölüm 1'); await y.replikler(replik);
  await y.oda.ac({ ad: 'Yönetmen', video: false, sunucuKodu: sunucuKodu(s.sunucu) });
  await y.oda.davetKopyala();
  await o.katil(y.pano, 'Ayşe', ['Ayşe']);
  await kadar('iki bağ', () => y.durum?.kisiler.filter(x => x.bagli).length === 2 && o.durum?.kisiler.filter(x => x.bagli).length === 2);
  return [y, o];
}

test('oda açılır, oyuncu katılır, kaydı yönetmene bir kez ve bit bit aynı gelir', async () => {
  const [y, o] = await kur();
  expect(o.p.replikler.map(r => [r.metin, r.durum])).toEqual([['Bir', 'bos'], ['İki', 'bos'], ['Üç', 'gereksiz']]);
  await o.kaydet(o.replik(0).id);
  await kadar('gelen kayıt', () => duyulan(y.p, y.replik(0).id).length === 1);
  expect(y.ses(y.p.alimlar[0]!)).toEqual(o.ses(o.p.alimlar[0]!)); expect(y.p.alimlar[0]!.etiket).toBe('Ayşe');
  await kadar('yönetmende', () => o.durum?.replikler[o.replik(0).id] === 'yonetmende');
  expect(y.o!.depo.geriAd).not.toBe('Paket'); expect(y.p.alimlar.length).toBe(1);
  await y.metin(1, 'İki değişti'); await kadar('metin', () => o.replik(1).metin === 'İki değişti');
});

const canli = (x: Kisi): Canli => x.oda['c']!;
const kod = async (p: Promise<unknown>): Promise<string> => { try { await p; return 'tamam'; } catch (e) { return (e as { kod?: string }).kod ?? String(e); } };
const oda = (): NonNullable<ReturnType<typeof s.odalar.get>> => [...s.odalar.values()][0]!;
const donusler = (): string[] => [...oda().dosyalar.values()].filter(d => d.tur === 'donus').map(d => d.hal);
const bildirim = (): number => s.istekler.filter(x => x.yol.endsWith('/alindi')).length;
const gelen = (y: Kisi, r: number): number => duyulan(y.p, y.replik(r).id).length;

async function kotuPaket(o: Kisi, alimlar: string[], degis: (m: DonusManifesti) => void, replik: string): Promise<string> {
  const c = canli(o), yol = path.join(k, `${randomUUID()}.resonapaket`), y = donusYazisi(o.o!, { kisi: 'Kötü', hepsi: false, yalniz: new Set(alimlar) });
  degis(y.manifest as DonusManifesti);
  await paketYaz(yol, y, new AbortController().signal, () => {});
  const { boy, sha256, parcalar } = await dosyaOzetle(yol, new AbortController().signal), dosya = yeniOdaKimligi();
  expect((await yukle(c.ag!, c.a!, c.k.uye, { dosya, tur: 'donus', hal: 'hazir', boy, parcalar, ustveri: ustveriKutula(c.a!, c.k.uye, dosya, { tur: 'donus', replik, sha256 }), replik, alim: null, medya: null, yenilendi: false }, yol, { iptal: new AbortController().signal, ilerle: () => {}, araMi: () => false })).ne).toBe('tamam');
  return dosya;
}

test('OS16 proje diske yazılamazken alındı gitmez, düzelince bir kez gider', async () => {
  const [y, o] = await kur();
  const g = vi.spyOn(y.o!.depo, 'diskte', 'get').mockReturnValue(true);
  let kapali = false;
  g.mockImplementation(() => !kapali);
  const once = y.o!.islemUygula.bind(y.o!);
  vi.spyOn(y.o!, 'islemUygula').mockImplementation(async (...a) => { await once(...a); kapali = true; });
  await o.kaydet(o.replik(0).id);
  await kadar('uygulandı', () => gelen(y, 0) === 1);
  await bekle(1000);
  expect(bildirim()).toBe(0); expect(donusler()).toEqual(['duruyor']);
  kapali = false;
  await kadar('alındı', () => donusler()[0] === 'alindi');
  await kadar('yönetmende', () => o.durum?.replikler[o.replik(0).id] === 'yonetmende');
  expect(y.p.alimlar.length).toBe(1); expect(bildirim()).toBe(1);
  g.mockRestore();
});

test('OS17 kapı kapalıyken gelen uygulanmaz, açılınca uygulanır; oyuncuda çalarken de', async () => {
  const [y, o] = await kur();
  y.mesgul = true; o.caliyor = true;
  await o.kaydet(o.replik(0).id); await y.metin(1, 'Yeni söz');
  await kadar('bekliyor', () => y.durum?.gelen.bekler && canli(o)['bekler']);
  await bekle(600);
  expect(gelen(y, 0)).toBe(0); expect(o.replik(1).metin).toBe('İki');
  y.mesgul = false; o.caliyor = false;
  await kadar('uygulandı', () => gelen(y, 0) === 1 && o.replik(1).metin === 'Yeni söz');
});

test('OS19 yanlış paketler projeyi değiştirmez, bozuk bildirilir', async () => {
  const [y, o] = await kur(), e = kisi('ikinci');
  o.oda['c']!.k = { ...canli(o).k, kendiliginden: false };
  await e.katil(y.pano, 'Mehmet', ['Mehmet']);
  await e.kaydet(e.replik(2).id, 3);
  await kadar('ikincinin kaydı', () => gelen(y, 2) === 1);
  const sahibi = await kadar('bağ yazıldı', () => Object.keys(canli(y).defter.ek.baglar)[0]), a = await o.kaydet(o.replik(0).id, 1), b = await o.kaydet(o.replik(1).id, 2), r = o.replik(0).id, once = y.p;
  const l = [
    await kotuPaket(o, [a], m => { m.proje.id = randomUUID(); }, r),
    await kotuPaket(o, [a, b], () => {}, r),
    await kotuPaket(o, [a], () => {}, o.replik(1).id),
  ];
  await kadar('hepsi bozuk', () => l.every(id => oda().dosyalar.get(id)?.hal === 'bozuk'));
  expect(y.p).toBe(once);
  const onun = duyulan(y.p, y.replik(2).id), x = await kotuPaket(o, [a], m => { (m as { gonderen: string }).gonderen = sahibi; }, r);
  await kadar('alındı', () => oda().dosyalar.get(x)?.hal === 'alindi');
  expect(gelen(y, 0)).toBe(1); expect(duyulan(y.p, y.replik(2).id)).toEqual(onun); expect(duyulan(y.p, r)[0]!.oyuncu).not.toBe(sahibi); expect(duyulan(y.p, r)[0]!.etiket).toBe('Ayşe');
});

test('OS19 bozuk bildirilen kaydı oyuncu bir kez yeniler, ikincide gönderilemedi der', async () => {
  const [y, o] = await kur(), e = vi.spyOn(canli(y) as unknown as { uygula(): Promise<number> }, 'uygula').mockRejectedValue(new KullaniciHatasi('paketBozuk', 'Paket bozuk.'));
  await o.kaydet(o.replik(0).id);
  await kadar('gönderilemedi', () => o.durum?.sorun === 'gonderilemedi');
  await bekle(800);
  expect(donusler()).toEqual(['bozuk', 'bozuk']); expect(y.p.alimlar.length).toBe(0);
  e.mockRestore();
  await o.oda.simdi();
  await kadar('elle yenilendi', () => gelen(y, 0) === 1);
  expect(o.durum?.sorun ?? null).toBe(null);
});

test('OS20 on değişiklik kendiliğinden, on bir düğmeyle gider; saat geri alınsa da alınır', async () => {
  const [y, o] = await kur(Array.from({ length: 12 }, (_, i): [string, string] => [`Söz ${i}`, 'Ayşe']));
  for (let i = 0; i < 10; i++) await y.metin(i, `On ${i}`);
  await kadar('on', () => o.replik(9).metin === 'On 9');
  for (let i = 0; i < 11; i++) await y.metin(i, `On bir ${i}`);
  await kadar('düğme', () => y.durum?.degisiklik === 11);
  await bekle(800);
  expect(o.replik(0).metin).toBe('On 0');
  const saat = Date.now(), t = vi.spyOn(Date, 'now').mockReturnValue(saat - 3 * 86_400_000);
  await y.oda.simdi();
  await kadar('on bir', () => o.replik(10).metin === 'On bir 10');
  t.mockRestore();
  expect(y.durum?.degisiklik).toBe(0);
  for (let i = 0; i < 12; i++) await y.o!.islemUygula(I.yenidenIste(y.p, y.replik(i).id, 'Bir daha')!);
  await y.oda.simdi();
  await kadar('yeniden', () => o.p.replikler.every(r => r.durum === 'yeniden'));
  let enCok = 0;
  const z = setInterval(() => { enCok = Math.max(enCok, y.durum?.degisiklik ?? 0); }, 5);
  for (let i = 0; i < 12; i++) await o.kaydet(o.replik(i).id, i + 1);
  await kadar('hepsi geldi', () => y.p.replikler.every((_, i) => gelen(y, i) === 1), 40_000);
  await bekle(1000); clearInterval(z);
  expect(enCok).toBe(0);
});

test('OS23 başlıksız 404 ve HTML odayı bitirmez, kuyruk sonra gider', async () => {
  const [y, o] = await kur();
  s.boz({ ne: 'basliksiz404' }, { kac: 6 }); s.boz({ ne: 'html' }, { kac: 6 });
  s.soketleriKopar();
  await o.kaydet(o.replik(0).id);
  await kadar('koptu', () => o.durum?.baglanti !== 'bagli');
  await kadar('geldi', () => gelen(y, 0) === 1, 40_000);
  expect([o.durum?.neden, y.durum?.neden]).toEqual([null, null]);
  expect(y.p.alimlar.length).toBe(1);
});

test('her ağ arızasında kayıt bir kez ve bit bit gelir', async () => {
  const [y, o] = await kur(), l: Ariza[] = [{ ne: 'kopar' }, { ne: 'yanitKayip' }, { ne: 'yarim' }, { ne: 'hata', kod: 'ic' }, { ne: 'hata', kod: 'yavas', bekleSn: 0 }, { ne: 'hata', kod: 'bastan' }, { ne: 'bitBoz' }], yollar: [string, RegExp][] = [['PUT', /\/dosya\/[0-9a-f]+$/], ['PUT', /parca/], ['POST', /bitir/], ['GET', /parca/], ['POST', /alindi/]];
  let n = 0;
  for (const ariza of l) for (const [yontem, yol] of yollar) {
    if ((ariza.ne === 'bitBoz' && yontem !== 'GET') || (ariza.ne === 'hata' && ariza.kod === 'bastan' && yontem !== 'PUT' && !yol.test('/bitir'))) continue;
    s.boz(ariza, { yontem, yol });
    const r = o.replik(n % 2), id = await o.kaydet(r.id, ++n);
    await kadar(`${ariza.ne} ${yontem} ${yol}`, () => y.p.alimlar.length === n, 20_000);
    await kadar('alındı', () => donusler().every(h => h === 'alindi'), 20_000);
    expect(y.ses(y.p.alimlar.at(-1)!)).toEqual(o.ses(o.p.alimlar.find(a => a.id === id)!));
    s.duzelt();
  }
  expect(n).toBe(29);
}, 180_000);

test('bağlantısızken beş kayıt, kapat, aç, bağlan: beşi de bir kez gelir', async () => {
  const [y, o] = await kur(Array.from({ length: 5 }, (_, i): [string, string] => [`Söz ${i}`, 'Ayşe']));
  await s.dur();
  for (let i = 0; i < 5; i++) await o.kaydet(o.replik(i).id, i + 1);
  await bekle(300);
  await o.kapat();
  expect(o.oda.gitmeyenler().map(x => x.sayi)).toEqual([5]);
  await s.basla(); await o.projeAc();
  await kadar('beşi', () => y.p.replikler.every((_, i) => gelen(y, i) === 1), 40_000);
  await kadar('hepsi yönetmende', () => o.p.replikler.every(r => o.durum?.replikler[r.id] === 'yonetmende'));
  expect(y.p.alimlar.length).toBe(5); expect(o.oda.gitmeyenler()).toEqual([]);
});

test('kapanış: sorar, geri dön kapatmaz, gönder bekler', async () => {
  const [y, o] = await kur(), sor = (n: number) => async (ileti: string, ayrinti: string, dugmeler: string[]): Promise<number> => { o.sorular.push(ileti, ayrinti, ...dugmeler); return n; };
  expect(await o.oda.kapanis(sor(2))).toBe(false); expect(o.sorular).toEqual([]);
  await o.kaydet(o.replik(0).id);
  expect(await kod(o.oda.kapanis(sor(2)))).toBe('vazgecildi');
  expect(o.sorular).toEqual(['1 kaydın daha gitmedi.', 'Şimdi kapatırsan projeyi bir sonraki açışında gider. Hiçbir şey kaybolmaz.', 'Gönder, sonra kapat', 'Şimdi kapat', 'Geri dön']);
  expect(await o.oda.kapanis(sor(0))).toBe(true); await o.oda.gonderipBekle(); await o.kapat();
  await kadar('geldi', () => gelen(y, 0) === 1);
});

test('çıkarılan oyuncu durur, eski davet geçmez, yeni davetle döner', async () => {
  const [y, o] = await kur(), eski = y.pano, uye = canli(o).k.uye;
  await y.oda.cikar(uye);
  await kadar('atıldı', () => o.durum?.neden === 'atildin');
  await o.kaydet(o.replik(0).id); await bekle(800); expect(donusler()).toEqual([]);
  expect(await kod(o.katil(eski, 'Ayşe', ['Ayşe']))).toBe('katilimKapali');
  await y.oda.davetKopyala(); expect(y.pano).not.toBe(eski);
  await o.katil(y.pano, 'Ayşe', ['Ayşe']);
  expect(canli(o).k.uye).not.toBe(uye);
  await kadar('kaydı geldi', () => gelen(y, 0) === 1);
  expect(y.durum?.kisiler.length).toBe(2);
});

test('oda kapanınca iki tarafta proje ve kayıt durur, bağ kaldırılır', async () => {
  const [y, o] = await kur();
  await o.kaydet(o.replik(0).id); await kadar('geldi', () => gelen(y, 0) === 1);
  await y.oda.kapat();
  await kadar('kapandı', () => o.durum?.neden === 'kapandi' && y.durum?.neden === 'kapandi');
  expect(s.odalar.size).toBe(0);
  await o.kapat(); await o.projeAc(); await kadar('hâlâ kapalı', () => o.durum?.neden === 'kapandi');
  await o.oda.ayril(); await y.oda.ayril();
  expect([o.durum, y.durum, o.oda.odada, y.oda.odada]).toEqual([null, null, false, false]);
  expect([o.p.alimlar.length, y.p.alimlar.length]).toEqual([1, 1]);
});

test('roller, hatalı davet ve kod, kendi odası, odadaki proje', async () => {
  const [y, o] = await kur();
  expect([await kod(o.oda.kapat()), await kod(o.oda.cikar(canli(y).k.uye)), await kod(o.oda.videoGonder()), await kod(o.oda.davetKopyala())]).toEqual(['rol', 'rol', 'rol', 'rol']);
  expect([await kod(y.oda.davetOku('merhaba')), await kod(y.oda.davetOku(y.pano.slice(0, -4)))]).toEqual(['davetYok', 'davetBozuk']);
  expect(await kod(y.oda.davetOku(null).then(d => y.oda.katil(d.davet, 'Ben')))).toBe('benim');
  expect(await kod(o.oda.ac({ ad: 'A', video: false, sunucuKodu: null }))).toBe('baskaOda');
  expect(await kod(o.oda.basla([]))).toBe('karakterYok');
  const b = kisi('baska'); await b.yeniProje('Boş');
  expect(await kod(b.oda.ac({ ad: 'A', video: false, sunucuKodu: sunucuKodu(s.sunucu) }))).toBe('replikYok');
  await b.replikler([['Bir', 'A']]);
  expect(await kod(b.oda.ac({ ad: 'A', video: false, sunucuKodu: 'RESONAKUR1 bozuk' }))).toBe('kodBozuk');
  expect(await kod(b.oda.ac({ ad: 'A', video: false, sunucuKodu: sunucuKoduYaz({ kurma: Buffer.alloc(32, 9), sunucu: s.sunucu }) }))).toBe('yetki');
  expect(s.odalar.size).toBe(1); expect(b.oda.odada).toBe(false);
});

test('oda kurma yanıtı kaybolunca yeniden basmak aynı odayı sürdürür', async () => {
  const y = kisi('yonetmen'); await y.yeniProje('Bölüm 2'); await y.replikler([['Bir', 'Ayşe']]);
  s.boz({ ne: 'yanitKayip' }, { yontem: 'POST' });
  expect(await kod(y.oda.ac({ ad: 'Y', video: false, sunucuKodu: sunucuKodu(s.sunucu) }))).toBe('ulasilamadi');
  expect(y.oda.odada).toBe(false);
  await y.oda.ac({ ad: 'Y', video: false, sunucuKodu: sunucuKodu(s.sunucu) });
  expect(s.odalar.size).toBe(1); expect([...oda().dosyalar.values()].map(d => d.tur)).toEqual(['gidis']);
});

test('karakter değişince gereksizler yeniden uyarlanır', async () => {
  const [, o] = await kur(), id = (ad: string): string => o.p.karakterler.find(x => x.ad === ad)!.id;
  await o.oda.karakterler([id('Mehmet')]);
  await kadar('uyarlandı', () => o.p.replikler.map(r => r.durum).join() === 'gereksiz,gereksiz,bos');
});

test('OS22 sırlar diskte düz yazılmaz, kopyalanan proje bağlanmaz, kasa yoksa sır bellekte kalır', async () => {
  const log: string[] = [], c1 = vi.spyOn(console, 'error').mockImplementation((...a) => { log.push(a.map(String).join(' ')); });
  const [y, o] = await kur();
  await o.kaydet(o.replik(0).id); await kadar('geldi', () => gelen(y, 0) === 1);
  s.boz({ ne: 'hata', kod: 'ic' }, { kac: 2 }); await y.metin(0, 'Değişti'); await kadar('metin', () => o.replik(0).metin === 'Değişti');
  const sirlar = [y, o].flatMap(x => { const z = [...x.oda['sirlar'].values()][0]!; return [z.odaSirri, z.anahtar, ...(z.katilma ? [z.katilma] : [])]; }).concat(Buffer.from(KURMA, 'hex')), davet = y.pano.split('RESONA1 ')[1]!.trim();
  const ara = (b: Buffer, ne: string): void => { for (const x of sirlar) for (const n of [x, Buffer.from(x.toString('hex')), Buffer.from(x.toString('base64').replace(/=+$/, ''))]) expect(b.includes(n), ne).toBe(false); expect(b.includes(davet.slice(0, 40)), ne).toBe(false); };
  let n = 0;
  const gez = (d: string): void => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) gez(f); else if (e.name !== 'resona.kilit') { n++; ara(fs.readFileSync(f), f); } } };
  gez(k); expect(n).toBeGreaterThan(8);
  for (const x of [y, o]) ara(Buffer.from(JSON.stringify(x.olaylar)), 'olaylar');
  ara(Buffer.from(log.join('\n')), 'günlük'); expect(log.join('\n')).not.toMatch(/127\.0\.0\.1|Ayşe/);
  const kopya = path.join(k, 'kopya'), asil = o.o!.klasor; fs.cpSync(asil, kopya, { recursive: true, filter: f => !f.endsWith('.kilit') });
  await o.projeAc(kopya); await bekle(100); expect(o.oda.odada).toBe(false);
  await o.kapat(); fs.renameSync(asil, `${asil}-eski`); await o.projeAc(kopya); await kadar('taşındı', () => o.durum?.baglanti === 'bagli');
  c1.mockRestore();
  const b = kisi('kasasiz'); b.kasa = false; await y.oda.davetKopyala(); await b.katil(y.pano, 'Zeynep', ['Mehmet']);
  expect(canli(b).k.sifreli).toBe(null); await b.kapat(); await b.projeAc(); await kadar('bellekten', () => b.durum?.baglanti === 'bagli'); await b.kapat();
  const b2 = kisi('kasasiz'); await b2.projeAc(); await kadar('anahtar yok', () => b2.durum?.neden === 'anahtarYok');
});

test('başka yerde açılınca durur, elle sürer; susan bağ yeniden kurulur; dolan yer söylenir', async () => {
  const [y, o] = await kur(), uye = canli(o).k.uye;
  s.soketKapat(uye, 4000);
  await kadar('başka yerde', () => o.durum?.neden === 'baskaYerde'); await bekle(300); expect(s.bagliMi(uye)).toBe(false);
  await o.oda.simdi(); await kadar('sürdü', () => o.durum?.baglanti === 'bagli');
  const n = s.istekler.filter(x => x.yol.endsWith('/bag')).length;
  s.sustur(uye); await kadar('yeniden bağlandı', () => s.istekler.filter(x => x.yol.endsWith('/bag')).length > n && o.durum?.baglanti === 'bagli');
  s.boz({ ne: 'hata', kod: 'kota' }, { yontem: 'PUT', yol: /dosya/ });
  await o.kaydet(o.replik(0).id);
  await kadar('kota', () => o.durum?.sorun === 'kota'); expect(o.durum?.replikler[o.replik(0).id]).toBe('bekliyor');
  await kadar('geldi', () => gelen(y, 0) === 1); await kadar('sorun kalmadı', () => o.durum?.sorun === null);
});

const uyarilar = (x: Kisi): string[] => x.olaylar.flatMap(e => e.t === 'uyari' ? [e.ileti] : []);
const adla = (y: Kisi, ad: string): Promise<void> => { const c = y.p.karakterler.find(x => x.id === y.replik(0).karakter)!; return y.o!.islemUygula(I.islemOlustur(y.p, 'Ad', I.alanlar('karakterler', c, { ad }))!); };
test('güncellemeden sonra oyuncunun Ctrl+Z ve Ctrl+Y’si yeni metinleri korur; kopukken ve yeniden açılınca da', async () => {
  const [y, o] = await kur(), yeniMi = (): void => { expect(o.p.replikler.map(r => r.metin)).toEqual(['Yeni 1', 'Yeni 2', 'Yeni 3']); expect(o.p.karakterler.some(x => x.ad === 'Ayşegül')).toBe(true); };
  await o.kaydet(o.replik(0).id); await kadar('geldi', () => gelen(y, 0) === 1);
  for (let i = 0; i < 3; i++) await y.metin(i, `Yeni ${i + 1}`);
  await adla(y, 'Ayşegül'); await y.oda.simdi();
  await kadar('güncellendi', () => o.replik(2).metin === 'Yeni 3' && o.p.karakterler.some(x => x.ad === 'Ayşegül') && canli(o)['sonGidis']()?.hal === 'islendi');
  await kadar('yerel paket silindi', () => !fs.readdirSync(path.join(canli(o).klasor, 'gelen')).length);
  const dene = async (): Promise<void> => {
    o.oda.geriSar(o.o!, 'geriAl'); expect(o.o!.depo.dusen).toBe(1); yeniMi(); expect(duyulan(o.p, o.replik(0).id)).toEqual([]);
    expect(o.o!.depo.yineleAd).not.toBeNull(); o.oda.geriSar(o.o!, 'yinele'); yeniMi(); expect(duyulan(o.p, o.replik(0).id).length).toBe(1);
  };
  await o.kapat(); fs.cpSync(o.kok, path.join(k, 'yedek'), { recursive: true });
  await o.projeAc(); await dene(); expect(uyarilar(o)).toEqual([]);
  await o.kapat(); await s.dur(); fs.rmSync(o.kok, { recursive: true }); fs.cpSync(path.join(k, 'yedek'), o.kok, { recursive: true });
  await o.projeAc(); await kadar('koptu', () => o.durum?.baglanti === 'koptu'); await dene();
});

test('saklanan son paket bozuksa sessizce geçilir, geleceğe ait zaman saklanır', async () => {
  const [y, o] = await kur(), t = Date.now(), z = vi.spyOn(Date, 'now').mockReturnValue(t + 86_400_000);
  await y.metin(0, 'Yarın'); await y.oda.simdi(); await kadar('paketlendi', () => (canli(y).defter.ek.yazildi ?? '') > new Date(t + 80_000_000).toISOString()); z.mockRestore();
  await kadar('metin', () => o.replik(0).metin === 'Yarın' && canli(o)['sonGidis']()?.hal === 'islendi');
  const { klasor } = canli(o), son = canli(o)['son']!; expect(Date.parse(son.manifest.ham!)).toBeGreaterThan(t + 80_000_000);
  expect(await sonGidisOku(klasor)).toEqual(son);
  const g = canli(o)['sonGidis']()!; await Promise.all(Array.from({ length: 5 }, () => canli(o)['gidisBitti'](g, son.manifest, canli(o).k.karakterler))); expect(await sonGidisOku(klasor)).toEqual(son);
  await o.kapat(); fs.writeFileSync(path.join(klasor, 'songidis.json'), '{"dosya":"x"'); await o.projeAc();
  expect(canli(o)['son']).toBeNull(); canli(o).sonGidisiKoy(); expect(o.replik(0).metin).toBe('Yarın');
  const mehmet = o.p.karakterler.find(x => x.ad === 'Mehmet')!.id; await kadar('bağlı', () => o.durum?.baglanti === 'bagli');
  await o.oda.karakterler([mehmet]); await kadar('yeniden inip uyarlandı', () => o.p.replikler.map(r => r.durum).join() === 'gereksiz,gereksiz,bos');
});

test('yönetmende düşen kayıt ve silinen repliğe gelen kayıt söylenir', async () => {
  const [y, o] = await kur(), r = y.replik(0).id;
  await y.o!.islemUygula(I.replikSil(y.p, [r])!); await o.kaydet(o.replik(0).id);
  await kadar('sahipsiz geldi', () => y.p.alimlar.length === 1);
  y.oda.geriSar(y.o!, 'geriAl');
  expect(uyarilar(y)).toEqual(['Geri gelen repliğin 1 kaydı Sahipsiz kayıtlar’da. “Bağla” ile yerine koyabilirsin.']); expect(y.p.alimlar[0]!.replik).toBeNull();
  const d = y.o!.depo; vi.spyOn(d, 'geriAl').mockImplementation(() => { d.dusen = 2; return true; });
  y.oda.geriSar(y.o!, 'geriAl'); expect(uyarilar(y).at(-1)).toBe('2 kayıt çizelgeye konamadı. Tekrarlar’da duruyor.');
});

test('ayrılıp aynı projeye yeni davetle dönen oyuncunun kaydı da gelir', async () => {
  const [y, o] = await kur(), uye = canli(o).k.uye;
  await o.kaydet(o.replik(0).id); await kadar('ilk', () => gelen(y, 0) === 1 && donusler().join() === 'alindi');
  await o.oda.ayril(); await y.oda.cikar(uye).catch(() => {}); await y.oda.davetKopyala(); await o.katil(y.pano, 'Ayşe', ['Ayşe']);
  expect(canli(o).k.uye).not.toBe(uye); await o.kaydet(o.replik(1).id, 2);
  await kadar('ikinci', () => gelen(y, 1) === 1 && donusler().every(h => h === 'alindi')); expect(gelen(y, 0)).toBe(1); expect(new Set(y.p.alimlar.map(x => x.oyuncu)).size).toBe(1);
});

test('odaAc ve odaKatil yanıtsız sunucuda süresi dolunca döner', async () => {
  const [y] = await kur(), b = kisi('baska'), o = kisi('yeni'), sure = async (p: Promise<unknown>): Promise<string> => { const t = performance.now(), c = await kod(p); expect(performance.now() - t).toBeLessThan(3500); return c; };
  await b.yeniProje('Başka'); await b.replikler([['Bir', 'A']]); b.oda['isMs'] = o.oda['isMs'] = 500;
  const ayar = { ad: 'B', video: false, sunucuKodu: sunucuKodu(s.sunucu) };
  s.boz({ ne: 'gecik', ms: 8000 }, { yontem: 'POST' }); expect(await sure(b.oda.ac(ayar))).toBe('ulasilamadi');
  s.duzelt(); s.boz({ ne: 'hata', kod: 'ic' }, { yontem: 'PUT', kac: 1e9 }); expect(await sure(b.oda.ac(ayar))).toBe('ulasilamadi');
  s.duzelt(); await b.oda.ac(ayar);
  const d = (await o.oda.davetOku(y.pano)).davet;
  s.boz({ ne: 'gecik', ms: 8000 }, { yontem: 'POST' }); expect(await sure(o.oda.katil(d, 'O'))).toBe('ulasilamadi');
  s.duzelt(); s.boz({ ne: 'gecik', ms: 8000 }, { yontem: 'GET', yol: /sonra/ }); expect(await sure(o.oda.katil(d, 'O'))).toBe('ulasilamadi');
  s.duzelt(); s.boz({ ne: 'gecik', ms: 8000 }, { yontem: 'GET', yol: /parca/ }); expect(await sure(o.oda.katil(d, 'O'))).toBe('ulasilamadi');
  s.duzelt(); s.boz({ ne: 'kopar' }, { yontem: 'GET', yol: /parca/, kac: 1e9 }); o.oda['isMs'] = 60_000; expect(await sure(o.oda.katil(d, 'O'))).toBe('ulasilamadi');
  s.duzelt(); await o.katil(y.pano, 'O', ['Ayşe']); expect(o.durum?.neden ?? null).toBeNull();
});

test('anahtarı açılamayan oda iki rolde de sunucusuz kaldırılır; gitmeyen sayısı durur, sonra yeni oda açılır ve katılınır', async () => {
  const [y, o] = await kur(); canli(o).k = { ...canli(o).k, kendiliginden: false }; await o.oda.kendiliginden(false); await o.kaydet(o.replik(0).id);
  for (const x of [y, o]) { x.kasa = false; x.oda['sirlar'].clear(); x.oda['kurma'] = null; const { coz } = x.oda['d'].kasa; x.oda['d'].kasa.coz = async () => null; await x.kapat(); await x.projeAc(); x.kasa = true; x.oda['d'].kasa.coz = coz; await kadar('anahtar yok', () => x.durum?.neden === 'anahtarYok'); }
  expect(o.durum?.giden).toEqual({ sayi: 1, oran: null }); expect(o.durum?.kisiler.find(x => x.ben)).toMatchObject({ toplam: 2, tamam: 1 });
  const n = s.istekler.length;
  for (const x of [y, o]) { await x.oda.ayril(); expect([x.durum, x.olaylar.at(-1), x.oda.odada]).toEqual([null, { t: 'oda', oda: null }, false]); }
  expect(s.istekler.length).toBe(n);
  await y.oda.ac({ ad: 'Y', video: false, sunucuKodu: sunucuKodu(s.sunucu) }); await y.oda.davetKopyala(); await o.katil(y.pano, 'Ayşe', ['Ayşe']);
  await kadar('kayıt geldi', () => gelen(y, 0) === 1);
});

test('uzun panoda sondaki davet okunur', async () => {
  const [y, o] = await kur(), davet = y.pano, dolgu = 'uzun yazı '.repeat(2000);
  for (const pano of [dolgu + davet, davet + dolgu, `${dolgu}${davet.replace('RESONA1', 'reso\u00adna-\r\n1')}${dolgu}`, 'x'.repeat(9_000_000) + davet]) { o.pano = pano; expect((await o.oda.davetOku(null)).sunucu).toBe(s.sunucu); }
  o.pano = davet + 'x'.repeat(4_100_000); expect(await kod(o.oda.davetOku(null))).toBe('davetYok');
});

test('derin ya da bozuk ileti ve açılamayan üye durumu bağı ve süreci düşürmez', async () => {
  const hatalar: unknown[] = [], f = (e: unknown): void => { hatalar.push(e); }; process.on('uncaughtException', f);
  const [y, o] = await kur(), uye = canli(y).k.uye, { uye: ben, rol, sira, kunye, sonGorulme } = [...oda().uyeler.values()].find(u => u.uye === canli(o).k.uye)!, n = s.istekler.filter(x => x.yol.endsWith('/bag')).length;
  for (const m of [`{"t":"uye","uye":${'['.repeat(20_000)}${']'.repeat(20_000)}}`, '{"t":', '5', '{"t":"uye","uye":{}}', '[]', JSON.stringify({ t: 'uye', uye: { uye: ben, rol, sira, kunye, durum: 'AAAA', bagli: true, sonGorulme } })]) s.soketGonder(uye, m);
  await kadar('durum açılamadı', () => canli(y)['uyeler'].some(u => u.uye === ben && u.durum === null)); await bekle(200); process.off('uncaughtException', f);
  expect(hatalar).toEqual([]); expect(y.durum?.kisiler.length).toBe(2); expect(y.durum?.baglanti).toBe('bagli'); expect(s.istekler.filter(x => x.yol.endsWith('/bag')).length).toBe(n);
  await o.kaydet(o.replik(0).id); await kadar('geldi', () => gelen(y, 0) === 1);
});

test('kendi satırı projeden dolar, karakter değişirken toplam sıfır görünmez, başlayınca proje hazırdır', async () => {
  const [, o] = await kur(), mehmet = o.p.karakterler.find(x => x.ad === 'Mehmet')!.id, benim = (x: typeof o.durum) => x?.kisiler.find(z => z.ben), gorulen: (number | undefined)[] = [];
  canli(o)['uyeler'] = canli(o)['uyeler'].map(u => ({ ...u, durum: null })); expect(benim(canli(o).durum())).toMatchObject({ toplam: 2, tamam: 0 });
  o.caliyor = true; const z = setInterval(() => gorulen.push(benim(canli(o).durum())?.toplam), 1);
  await o.oda.karakterler([mehmet]); await bekle(600);
  expect(benim(o.durum)).toMatchObject({ karakterler: [mehmet], toplam: 1 }); expect(o.replik(2).durum).toBe('gereksiz');
  o.caliyor = false; await kadar('uyarlandı', () => o.replik(2).durum === 'bos'); await bekle(100); clearInterval(z);
  expect(gorulen).toContain(1); expect(gorulen).not.toContain(0);
});

test('giden oranı yalnız yüklerken dolu; kapalıyken bekleyen sayılır; bitince de sayı durur', async () => {
  const [y, o] = await kur(), sayi = (): unknown => canli(o).durum()!.giden;
  await o.kaydet(o.replik(0).id); await kadar('gitti', () => gelen(y, 0) === 1 && donusler().join() === 'alindi' && canli(o)['siradakiGiden']() === null);
  await o.oda.kendiliginden(false); await o.kaydet(o.replik(1).id, 2); await bekle(900);
  expect(sayi()).toEqual({ sayi: 1, oran: null });
  s.boz({ ne: 'gecik', ms: 600 }, { yontem: 'PUT', yol: /parca/ }); s.boz({ ne: 'hata', kod: 'kota' }, { yontem: 'POST', yol: /bitir/ });
  await o.oda.simdi(); await kadar('yüklüyor', () => canli(o).durum()!.giden.oran !== null);
  await kadar('kota', () => o.durum?.sorun === 'kota'); expect(sayi()).toEqual({ sayi: 1, oran: null });
  await canli(o).bitir('eskiSurum'); expect(sayi()).toEqual({ sayi: 1, oran: null });
});

test('gelen video satırı bağlantı kopukken de görünür, bitince kalkar', async () => {
  const [, o] = await kur(), c = canli(o), g = [...c.defter.gelen.values()][0]!;
  await s.dur(); await kadar('koptu', () => o.durum?.baglanti === 'koptu');
  for (const hal of ['duyuldu', 'iniyor', 'indi'] as const) { await c.defter.yaz({ gelen: [{ ...g, dosya: 'ab'.repeat(16), tur: 'video', hal, sira: 99 }] }); expect(c.durum()!.video).toEqual({ yon: 'gelen', oran: 0 }); }
  await c.defter.yaz({ gelen: [{ ...g, dosya: 'ab'.repeat(16), tur: 'video', hal: 'islendi', sira: 99 }] }); expect(c.durum()!.video).toBeNull();
  await c.defter.yaz({ gelen: [{ ...g, dosya: 'ab'.repeat(16), tur: 'video', hal: 'indi', sira: 99 }] }); await c.bitir('kapandi'); expect(c.durum()!.video).toBeNull();
});

test('büyük projede oda durumu hızlı hesaplanır', async () => {
  const [y] = await kur(), p = y.p, r = p.replikler[0]!;
  const buyuk = { ...p, replikler: Array.from({ length: 5000 }, (_, i) => ({ ...r, id: randomUUID(), no: i + 1 })) };
  const g = vi.spyOn(y.o!, 'proje', 'get').mockReturnValue(buyuk), t = performance.now();
  for (let i = 0; i < 20; i++) canli(y).durum();
  const ms = (performance.now() - t) / 20; g.mockRestore();
  expect(ms).toBeLessThan(40);
});

test('defteri silinen yönetmen aynı odaya döner, bekleyen kayıt gelir', async () => {
  const [y, o] = await kur(), { klasor } = canli(y);
  await y.kapat(); await o.kaydet(o.replik(0).id);
  await kadar('sunucuda', () => donusler().length === 1);
  fs.rmSync(path.join(klasor, 'defter.jsonl')); await y.projeAc(); expect(y.oda.odada).toBe(false);
  await y.oda.ac({ ad: 'Yönetmen', video: false, sunucuKodu: null });
  await kadar('geldi', () => gelen(y, 0) === 1); expect(s.odalar.size).toBe(1);
});

const yolda = (y: Kisi): number | undefined => y.durum?.kisiler.find(x => x.ad === 'Ayşe')?.yolda;
const dolu = (): NodeJS.ErrnoException => Object.assign(new Error('ENOSPC'), { code: 'ENOSPC', kod: 'ENOSPC' });

test('kaydın geldiği haberi yükleme yanıtından önce gelse de yönetmende “yolda” kalmaz', async () => {
  const [y, o] = await kur();
  s.boz({ ne: 'gecik', ms: 700 }, { yontem: 'POST', yol: /bitir/ });
  await o.kaydet(o.replik(0).id);
  await kadar('yolda', () => yolda(y) === 1); await kadar('geldi', () => gelen(y, 0) === 1);
  await kadar('yolda kalmadı', () => yolda(y) === 0 && !Object.keys(y.durum!.replikler).length, 5000);
});

test('gönder, sonra kapat: yönetmende “yolda” kalmaz', async () => {
  const [y, o] = await kur();
  await o.kaydet(o.replik(0).id); await kadar('yolda', () => yolda(y) === 1 || gelen(y, 0) === 1);
  await kadar('gitti', () => gelen(y, 0) === 1 && yolda(y) === 0);
  const sure = o.oda['t'].sure as { durumArasi: number }; sure.durumArasi = 400; await o.kaydet(o.replik(1).id, 2); await kadar('yeniden yolda', () => yolda(y) === 1); sure.durumArasi = 60_000;
  await o.oda.gonderipBekle(); await o.kapat();
  await kadar('geldi', () => gelen(y, 1) === 1); await kadar('yolda kalmadı', () => yolda(y) === 0, 3000);
});

test('oda kapanınca yönetmenin almadığı kayıt gitmemiş sayılır, gidecek ya da gitti işareti kalmaz', async () => {
  const [y, o] = await kur();
  s.boz({ ne: 'hata', kod: 'ic' }, { yontem: 'GET', yol: /parca/, kac: 1e9 });
  await o.kaydet(o.replik(0).id); await kadar('sunucuda', () => o.durum?.replikler[o.replik(0).id] === 'gitti'); expect(o.durum?.giden.sayi).toBe(0);
  await y.oda.kapat(); await kadar('kapandı', () => o.durum?.neden === 'kapandi');
  await o.kaydet(o.replik(1).id, 2); await bekle(300);
  expect(o.durum?.giden).toEqual({ sayi: 2, oran: null }); expect(o.durum?.replikler).toEqual({});
});

test('dönüş noktasına dönen oyuncuda yönetmenin son metni kalır', async () => {
  const [y, o] = await kur(); o.o!.nokta('Önce');
  await y.metin(0, 'Bir yeni'); await kadar('metin', () => o.replik(0).metin === 'Bir yeni' && canli(o)['sonGidis']()?.hal === 'islendi');
  await o.kaydet(o.replik(1).id); await kadar('geldi', () => gelen(y, 1) === 1);
  o.oda.noktayaDon(o.o!, o.o!.noktalar().find(x => x.ad === 'Önce')!.kimlik);
  expect(duyulan(o.p, o.replik(1).id)).toEqual([]); expect(o.replik(0).metin).toBe('Bir yeni');
});

test('oda defteri yazılamazsa bir kez söylenir, yeniden denenir ve kayıt gider', async () => {
  const [y, o] = await kur(); await o.kapat();
  const e = vi.spyOn(Defter, 'ac').mockRejectedValueOnce(dolu()).mockRejectedValueOnce(dolu());
  expect(await kod(o.projeAc())).toBe('ENOSPC'); expect(o.oda.odada).toBe(false);
  await o.kaydet(o.replik(0).id);
  await kadar('geldi', () => gelen(y, 0) === 1); e.mockRestore();
  expect(uyarilar(o)).toEqual(['Diskte yer kalmadı, odaya bağlanılamadı. Yer açınca kendiliğinden bağlanır.']);
});

test('eski yerde başka klasör varken taşınan proje odasında kalır', async () => {
  const [y, o] = await kur(), eski = o.o!.klasor, yeniYer = path.join(k, 'tasindi'); await o.kapat();
  fs.renameSync(eski, yeniYer); fs.mkdirSync(eski); await o.projeAc(yeniYer); expect(o.oda.odada).toBe(true);
  await o.kapat(); fs.rmdirSync(eski); const b = kisi('baska'); await b.yeniProje('Başka'); const baska = b.o!.klasor; await b.kapat(); const uc = path.join(k, 'uc'); fs.renameSync(yeniYer, uc); fs.renameSync(baska, yeniYer);
  await o.projeAc(uc); await o.kaydet(o.replik(0).id); await kadar('geldi', () => gelen(y, 0) === 1);
});

test('Başla hata verince aynı pencereden yeniden başlanır, açık projenin odasına karışmaz', async () => {
  const [, o] = await kur(), z = kisi('ikinci'), ilk = canli(o).k.oda, d = o.oda['d'], { hedefAc } = d;
  await z.yeniProje('Bölüm 2'); await z.replikler([['Bir', 'Zeynep']]); await z.oda.ac({ ad: 'Z', video: false, sunucuKodu: sunucuKodu(s.sunucu) }); await z.oda.davetKopyala();
  const kt = await o.oda.katil((await o.oda.davetOku(z.pano)).davet, 'Ayşe'), l = kt.karakterler.map(x => x.id);
  for (const acik of [true, false]) { if (!acik) await o.kapat(); d.hedefAc = async () => { throw new KullaniciHatasi('vazgecildi', 'Vazgeçildi.'); }; expect(await kod(o.oda.basla(l))).toBe('vazgecildi'); }
  d.hedefAc = hedefAc; await o.oda.basla(l);
  expect(o.p.ad).toBe('Bölüm 2'); expect(canli(o).k.oda).not.toBe(ilk); await kadar('bağlı', () => o.durum?.baglanti === 'bagli');
});

test('başlarken inen daha yeni oyuncu paketi atlanmaz', async () => {
  const [y, o] = await kur(), d = o.oda['d'], { hedefAc } = d, once = canli(o)['sonGidis']()!.dosya;
  o.mesgul = true; const kt = await o.oda.katil((await o.oda.davetOku(y.pano)).davet, 'Ayşe');
  d.hedefAc = async m => { await y.metin(0, 'Daha yeni'); await y.oda.simdi(); await kadar('yenisi indi', () => { const g = canli(o)['sonGidis'](); return g?.dosya !== once && g?.hal === 'indi'; }); return hedefAc(m); };
  await o.oda.basla(kt.secili); expect(o.replik(0).metin).toBe('Bir'); o.mesgul = false;
  await kadar('uygulandı', () => o.replik(0).metin === 'Daha yeni');
});

test('gelip eklenmemiş kayıt varken oda kaldırılmaz', async () => {
  const [y, o] = await kur(); y.mesgul = true;
  await o.kaydet(o.replik(0).id); await kadar('indi', () => [...canli(y).defter.gelen.values()].some(g => g.hal === 'indi'));
  await y.oda.kapat(); expect(await kod(y.oda.ayril())).toBe('eklenmedi'); y.mesgul = false;
  await kadar('eklendi', () => gelen(y, 0) === 1 && [...canli(y).defter.gelen.values()].every(g => g.hal !== 'indi')); await y.oda.ayril(); expect(y.oda.odada).toBe(false);
});

test('açık kalan defter büyüyünce sıkışır, içeriği korunur', async () => {
  const klasor = path.join(k, 'defter'); fs.mkdirSync(klasor); const d = await Defter.ac(klasor), dosya = path.join(klasor, 'defter.jsonl'); let enCok = 0;
  for (let i = 0; i < 40; i++) { await d.yaz({ ek: { iz: { ozet: String(i), replikler: { a: ['x'.repeat(1e6), null] } } } }); enCok = Math.max(enCok, fs.statSync(dosya).size); }
  await d.kapat(); expect(enCok).toBeLessThan(20e6); const e = await Defter.ac(klasor); expect(e.ek.iz?.ozet).toBe('39'); await e.kapat();
});

test('sunucu yok olunca oyuncu ve yönetmen ikinci basışta odadan yalnız bu bilgisayarda çıkar', async () => {
  const [y, o] = await kur(); await s.dur(); await kadar('koptu', () => o.durum?.baglanti === 'koptu' && y.durum?.baglanti === 'koptu');
  expect(await kod(o.oda.ayril())).toBe('ulasilamadi'); expect(o.oda.odada).toBe(true); await o.oda.ayril(); expect([o.oda.odada, o.durum]).toEqual([false, null]);
  expect(await kod(y.oda.kapat())).toBe('ulasilamadi'); expect(y.durum?.neden).toBeNull(); await y.oda.kapat(); await kadar('kapandı', () => y.durum?.neden === 'kapandi'); await y.oda.ayril(); expect(y.oda.odada).toBe(false);
  await s.basla();
});

test('ikinci basış geç kalırsa ya da sunucu dönerse oda yalnız yerelde bırakılmaz', async () => {
  const [, o] = await kur(); s.boz({ ne: 'kopar' }, { yontem: 'DELETE', kac: 2 }); for (let i = 0; i < 2; i++) { expect(await kod(o.oda.ayril())).toBe('ulasilamadi'); expect(o.oda.odada).toBe(true); }
  await s.dur(); await kadar('koptu', () => o.durum?.baglanti === 'koptu');
  expect(await kod(o.oda.ayril())).toBe('ulasilamadi'); const t = performance.now(), z = vi.spyOn(performance, 'now').mockImplementation(() => t + 120_000);
  expect(await kod(o.oda.ayril())).toBe('ulasilamadi'); z.mockRestore(); expect(o.oda.odada).toBe(true);
  await s.basla(); await o.oda.ayril(); expect(o.oda.odada).toBe(false); expect([...oda().uyeler.values()].map(u => u.cikti)).toEqual([null, 'ayrildi']);
});

test('sunucu yoğunsa bir kez beklenip yinelenir, sürerse internet suçlanmaz', async () => {
  const [y, o] = await kur(), uye = canli(o).k.uye; s.boz({ ne: 'hata', kod: 'yavas', bekleSn: 1 }, { yontem: 'POST', yol: /davet/ }); s.boz({ ne: 'hata', kod: 'yavas', bekleSn: 1 }, { yontem: 'DELETE', kac: 2 });
  canli(y).davetBitis = 1; await y.oda.davetKopyala();
  expect(await kod(y.oda.cikar(uye))).toBe('yogun'); s.boz({ ne: 'hata', kod: 'yavas', bekleSn: 60 }, { yontem: 'DELETE' }); const t = performance.now(); expect(await kod(y.oda.kapat())).toBe('yogun'); expect(performance.now() - t).toBeLessThan(1000);
  s.boz({ ne: 'hata', kod: 'yavas', bekleSn: 1 }, { yontem: 'DELETE' }); await y.oda.cikar(uye); expect(y.durum?.neden).toBeNull();
});

test('oda açılırken disk dolarsa beklemeden söylenir, yer açılınca sürer', async () => {
  const y = kisi('yonetmen'); await y.yeniProje('Bölüm 1'); await y.replikler([['Bir', 'Ayşe']]);
  const { open } = fs.promises, e = vi.spyOn(fs.promises, 'open').mockImplementation((...a) => /[\\/]giden[\\/]/.test(String(a[0])) ? Promise.reject(dolu()) : open(...a)), t = performance.now(), ayar = { ad: 'Y', video: false, sunucuKodu: sunucuKodu(s.sunucu) };
  y.oda['isMs'] = 6000; expect(await kod(y.oda.ac(ayar))).toBe('yer'); expect(performance.now() - t).toBeLessThan(3000); e.mockRestore();
  await y.oda.ac(ayar); expect([...oda().dosyalar.values()].map(d => d.tur)).toEqual(['gidis']);
});

test('büyük kayıt çıkarılırken diske parça parça boşaltılır', async () => {
  const [y, o] = await kur(); canli(o).k = { ...canli(o).k, kendiliginden: false };
  const a = await o.kaydet(o.replik(0).id, 1, 10_500_000), yol = path.join(k, 'buyuk.resonapaket'); await paketYaz(yol, donusYazisi(o.o!, { kisi: 'Ayşe', hepsi: false, yalniz: new Set([a]) }), new AbortController().signal, () => {});
  let bekleyen = 0, enCok = 0; const { open } = fs.promises;
  const e = vi.spyOn(fs.promises, 'open').mockImplementation(async (...x) => {
    const d = await open(...x); if (!/[\\/]\.paket-.*\.wav$/.test(String(x[0])) || x[1] !== 'wx') return d;
    const { write, sync, datasync } = d; d.write = (async (...v: Parameters<typeof write>) => { const r = await write.apply(d, v); enCok = Math.max(enCok, bekleyen += r.bytesWritten); return r; }) as typeof d.write;
    d.sync = async () => { await sync.call(d); bekleyen = 0; }; d.datasync = async () => { await datasync.call(d); bekleyen = 0; }; return d;
  });
  await paketiIsle(y.o!, await paketAc(yol)); e.mockRestore();
  expect(gelen(y, 0)).toBe(1); expect(y.ses(y.p.alimlar[0]!).equals(o.ses(o.p.alimlar[0]!))).toBe(true); expect(enCok).toBeGreaterThan(1e6); expect(enCok).toBeLessThan(35e6);
}, 60_000);
