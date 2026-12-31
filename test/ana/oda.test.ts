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
import { donusYazisi, paketYaz } from '../../src/ana/paket.ts';
import { gecici, temizle } from '../cekirdek/uretec.ts';
import { bekle, duyulan, kadar, Kisi, KURMA, sunucuKodu } from './odaOrtak.ts';
import { odaSahteAc, type Ariza, type OdaSahte } from './odaSahte.ts';

vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => '' }, ipcMain: { handle: () => {} }, BrowserWindow: class {}, session: {}, protocol: {}, net: {}, utilityProcess: {}, MessageChannelMain: class {} }));
let k = '', s: OdaSahte;
const kisiler: Kisi[] = [], kisi = (ad: string, a?: ConstructorParameters<typeof Kisi>[1]): Kisi => { const x = new Kisi(path.join(k, ad), a); kisiler.push(x); return x; };
beforeEach(async () => { k = gecici('oda'); s = await odaSahteAc(KURMA); });
afterEach(async () => { for (const x of kisiler.splice(0)) await x.kapat(); await s.dur(); temizle(k); });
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
  const sahibi = Object.keys(canli(y).defter.ek.baglar)[0]!, a = await o.kaydet(o.replik(0).id, 1), b = await o.kaydet(o.replik(1).id, 2), r = o.replik(0).id, once = y.p;
  const l = [
    await kotuPaket(o, [a], m => { m.proje.id = randomUUID(); }, r),
    await kotuPaket(o, [a, b], () => {}, r),
    await kotuPaket(o, [a], m => { (m as { gonderen: string }).gonderen = sahibi; }, r),
    await kotuPaket(o, [a], () => {}, o.replik(1).id),
  ];
  await kadar('hepsi bozuk', () => l.every(id => oda().dosyalar.get(id)?.hal === 'bozuk'));
  expect(y.p).toBe(once);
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

test('geri almada düşen adım oyuncuda son paketten yerine gelir, yönetmende gelmez', async () => {
  const [y, o] = await kur();
  await y.metin(0, 'Yeni'); await kadar('metin', () => o.replik(0).metin === 'Yeni');
  await o.metin(0, 'Elle');
  expect(y.oda.geriAlindi(1)).toBe(false); expect(o.oda.geriAlindi(0)).toBe(false); expect(o.oda.geriAlindi(1)).toBe(true);
  await kadar('yerine geldi', () => canli(o)['siradakiIs']() === null && canli(o)['isleme'] === null);
  expect(['Yeni', 'Elle']).toContain(o.replik(0).metin);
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
