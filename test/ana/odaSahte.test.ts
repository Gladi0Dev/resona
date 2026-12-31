import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, expect, test } from 'vitest';
import * as D from '../../src/cekirdek/oda.ts';
import type { Oku } from '../../src/cekirdek/sema.ts';
import { ODA_SINIR, type DosyaUstverisi, type OdaDosyaTuru, type OdaGorunumu, type SunucuIletisi } from '../../src/ortak/oda.ts';
import { yeni } from '../cekirdek/uretec.ts';
import { odaSahteAc, type OdaSahte } from './odaSahte.ts';

const KURMA = randomBytes(32).toString('hex');
let s: OdaSahte, soketler: WebSocket[] = [];
beforeEach(async () => { s = await odaSahteAc(KURMA); });
afterEach(async () => { for (const w of soketler) w.close(); soketler = []; await s.dur(); });

interface Kisi { uye: string; anahtar: string; a: D.OdaAnahtarlari; katilma: string }
const kisi = (a: D.OdaAnahtarlari, katilma: string): Kisi => ({ uye: D.yeniOdaKimligi(), anahtar: randomBytes(32).toString('hex'), a, katilma });
const oz = (hex: string): string => D.ozetHex(Buffer.from(hex, 'hex')), yetki = (k: Kisi): string => `Resona ${k.uye}.${k.anahtar}`;
async function iste<T>(yontem: string, yol: string, yetkisi: string | null, govde: unknown, oku: Oku<T>): Promise<D.OdaYaniti<T>> {
  const ikili = govde instanceof Uint8Array, y = await fetch(`http://${s.sunucu}/v1/oda/${yol}`, { method: yontem, headers: { 'Resona-Protokol': '1', ...(yetkisi ? { Authorization: yetkisi } : {}) }, ...(govde === undefined ? {} : { body: ikili ? new Uint8Array(govde) : JSON.stringify(govde) }) });
  return D.yanitCoz(y.status, y.headers.get('resona-protokol'), new Uint8Array(await y.arrayBuffer()), oku);
}
const kod = (y: D.OdaYaniti<unknown>): string => y.tamam ? 'tamam' : y.hata?.kod ?? 'taninmadi', deger = <T>(y: D.OdaYaniti<T>): T => { if (!y.tamam) throw new Error(kod(y)); return y.deger; };
const kur = (k: Kisi, kunye = D.kunyeKutula(k.a, k.uye, 'Yönetmen')): Promise<D.OdaYaniti<OdaGorunumu>> => iste('POST', k.a.oda, `ResonaKur ${KURMA}`, { uye: k.uye, anahtarOzeti: oz(k.anahtar), katilmaOzeti: oz(k.katilma), kunye }, D.YANIT.gorunum);
const katil = (k: Kisi, ad = 'Ayşe'): Promise<D.OdaYaniti<OdaGorunumu>> => iste('POST', `${k.a.oda}/uye`, null, { uye: k.uye, anahtarOzeti: oz(k.anahtar), katilma: k.katilma, kunye: D.kunyeKutula(k.a, k.uye, ad) }, D.YANIT.gorunum);
const bak = (k: Kisi, sonra = 0): Promise<D.OdaYaniti<OdaGorunumu>> => iste('GET', `${k.a.oda}?sonra=${sonra}`, yetki(k), undefined, D.YANIT.gorunum);
interface Yuk { d: D.DosyaTanimi; veri: Buffer; ustveri: string; yol: string }
function yuk(k: Kisi, tur: OdaDosyaTuru, veri: Buffer): Yuk {
  const dosya = D.yeniOdaKimligi(), sha256 = D.ozetHex(veri), u: DosyaUstverisi = tur === 'gidis' ? { tur, sha256 } : tur === 'donus' ? { tur, sha256, replik: yeni() } : { tur, sha256, ad: 'v', uzanti: 'mp4', bas: 0, ilkKare: 0 };
  return { veri, d: { dosya, gonderen: k.uye, tur, boy: veri.length }, ustveri: D.ustveriKutula(k.a, k.uye, dosya, u), yol: `${k.a.oda}/dosya/${dosya}` };
}
const baslat = (k: Kisi, y: Yuk): ReturnType<typeof iste<{ bitti: boolean; sira: number | null; var: number[] }>> => iste('PUT', y.yol, yetki(k), { tur: y.d.tur, boy: y.d.boy, ustveri: y.ustveri }, D.YANIT.baslat(y.d.boy));
const parca = (k: Kisi, y: Yuk, no: number): Promise<D.OdaYaniti<null>> => { const a = D.parcaAraligi(y.d.boy, no), b = y.veri.subarray(a.bas, a.bas + a.boy); return iste('PUT', `${y.yol}/parca/${no}`, yetki(k), D.parcaSifrele(k.a, y.d, no, b, D.ozetHex(b))!, D.YANIT.bos); };
const bitir = (k: Kisi, y: Yuk): Promise<D.OdaYaniti<{ sira: number }>> => iste('POST', `${y.yol}/bitir`, yetki(k), undefined, D.YANIT.bitir);
async function yukle(k: Kisi, y: Yuk): Promise<number> { deger(await baslat(k, y)); for (let i = 1; i <= D.parcaSayisi(y.d.boy); i++) deger(await parca(k, y, i)); return deger(await bitir(k, y)).sira; }
const indir = (k: Kisi, y: Yuk, no = 1): Promise<Response> => fetch(`http://${s.sunucu}/v1/oda/${y.yol}/parca/${no}`, { headers: { 'Resona-Protokol': '1', Authorization: yetki(k) } });
async function ikili(): Promise<{ y: Kisi; o: Kisi }> { const sir = randomBytes(16), a = D.anahtarlariTuret(sir), katilma = randomBytes(16).toString('hex'), y = kisi(a, katilma), o = kisi(a, katilma); deger(await kur(y)); deger(await katil(o)); return { y, o }; }
interface Bag { w: WebSocket; gelen: string[]; kapandi: Promise<number>; bekle(f: (i: SunucuIletisi) => boolean): Promise<SunucuIletisi> }
async function bagla(k: Kisi): Promise<Bag> {
  const w = new WebSocket(`ws://${s.sunucu}/v1/oda/${k.a.oda}/bag`, { headers: { 'Resona-Protokol': '1', Authorization: yetki(k) } } as unknown as string[]), gelen: string[] = [], uyan = new Set<() => void>();
  soketler.push(w);
  w.addEventListener('message', e => { gelen.push(String(e.data)); for (const f of uyan) f(); });
  const kapandi = new Promise<number>(c => w.addEventListener('close', e => c(e.code)));
  await new Promise<void>((c, r) => { w.addEventListener('open', () => c()); w.addEventListener('error', () => r(new Error('bağlanamadı'))); });
  return { w, gelen, kapandi, bekle: f => new Promise(c => { const bak_ = (): void => { const i = gelen.filter(x => x !== 'o').map(D.iletiOku).find(x => x && f(x)); if (i) { uyan.delete(bak_); c(i); } }; uyan.add(bak_); bak_(); }) };
}

test('kur, katıl, yükle, indir, alındı uçtan uca çalışır ve yinelenince aynı sonucu verir', async () => {
  const sir = randomBytes(16), a = D.anahtarlariTuret(sir), katilma = randomBytes(16).toString('hex'), y = kisi(a, katilma), o = kisi(a, katilma), kunye = D.kunyeKutula(a, y.uye, 'Yönetmen');
  expect(kod(await bak(y))).toBe('yok');
  const g = deger(await kur(y, kunye)); expect(deger(await kur(y, kunye))).toMatchObject({ uyeler: g.uyeler }); expect(kod(await kur(y))).toBe('farkli');
  expect(deger(await katil(o)).uyeler.length).toBe(2); expect(deger(await katil(o)).uyeler.length).toBe(2);
  const k = yuk(o, 'donus', randomBytes(ODA_SINIR.parcaDuz + 1000));
  expect(deger(await baslat(o, k))).toEqual({ bitti: false, sira: null, var: [] });
  deger(await parca(o, k, 2)); expect(deger(await baslat(o, k)).var).toEqual([2]); expect(kod(await bitir(o, k))).toBe('gecersiz');
  expect(deger(await bak(y)).dosyalar).toEqual([]);
  deger(await parca(o, k, 1)); expect(deger(await bitir(o, k))).toEqual({ sira: 1 }); expect(deger(await bitir(o, k))).toEqual({ sira: 1 }); expect(deger(await baslat(o, k))).toMatchObject({ bitti: true, sira: 1 });
  const [satir] = deger(await bak(y)).dosyalar;
  expect(D.ustveriAc(a, satir!)).toMatchObject({ tur: 'donus', sha256: D.ozetHex(k.veri) });
  const l = await Promise.all([1, 2].map(async no => D.parcaAc(a, satir!, no, new Uint8Array(await (await indir(y, k, no)).arrayBuffer()))!));
  expect(Buffer.concat(l).equals(k.veri)).toBe(true);
  const alindi = (sonuc: string): Promise<D.OdaYaniti<null>> => iste('POST', `${k.yol}/alindi`, yetki(y), { sonuc }, D.YANIT.bos);
  deger(await alindi('tamam')); deger(await alindi('bozuk'));
  const son = deger(await bak(o, satir!.degisim)); expect(son.dosyalar.map(d => d.hal)).toEqual(['alindi']);
  expect(deger(await bak(o, son.degisim)).dosyalar).toEqual([]);
  s.ilerlet(601_000); expect((await indir(y, k)).status).toBe(410); expect(deger(await bak(y)).dosyalar[0]!.hal).toBe('alindi');
}, 60_000);
test('roller, sınırlar ve hata kodları bölüm 6 gibidir', async () => {
  const { y, o } = await ikili(), z = kisi(o.a, o.katilma), kucuk = Buffer.from('merhaba');
  expect(kod(await iste('GET', y.a.oda, `Resona ${y.uye}.${o.anahtar}`, undefined, D.YANIT.gorunum))).toBe('yetki');
  expect((await fetch(`http://${s.sunucu}/v1/oda/${y.a.oda}`, { headers: { Authorization: yetki(y) } })).status).toBe(426);
  expect(kod(await baslat(o, yuk(o, 'gidis', kucuk)))).toBe('rol'); expect(kod(await baslat(y, yuk(y, 'donus', kucuk)))).toBe('rol');
  const buyuk = yuk(y, 'gidis', kucuk); buyuk.d.boy = ODA_SINIR.gidisBayt + 1; expect(kod(await baslat(y, buyuk))).toBe('buyuk');
  deger(await katil(z, 'Mehmet'));
  const k = yuk(o, 'donus', kucuk); await yukle(o, k);
  expect(deger(await bak(z)).dosyalar).toEqual([]); expect((await indir(z, k)).status).toBe(404); expect(deger(await bak(o)).dosyalar.length).toBe(1);
  expect(kod(await iste('PUT', k.yol, yetki(o), { tur: 'donus', boy: 8, ustveri: k.ustveri }, D.YANIT.bos))).toBe('farkli');
  const y1 = yuk(o, 'donus', kucuk); deger(await baslat(o, y1)); expect(kod(await iste('PUT', `${y1.yol}/parca/1`, yetki(o), Buffer.alloc(5), D.YANIT.bos))).toBe('gecersiz');
  for (let i = 0; i < 7; i++) deger(await baslat(o, yuk(o, 'donus', kucuk)));
  expect(kod(await baslat(o, yuk(o, 'donus', kucuk)))).toBe('yavas');
  for (const yol of ['', '/davet']) expect(kod(await iste(yol ? 'POST' : 'DELETE', `${y.a.oda}${yol}`, yetki(o), { katilmaOzeti: oz(o.katilma) }, D.YANIT.bos))).toBe('rol');
  expect(kod(await iste('DELETE', `${y.a.oda}/uye/${y.uye}`, yetki(y), undefined, D.YANIT.bos))).toBe('rol');
  deger(await iste('DELETE', `${y.a.oda}/uye/${o.uye}`, yetki(o), undefined, D.YANIT.bos)); deger(await iste('DELETE', `${y.a.oda}/uye/${o.uye}`, yetki(o), undefined, D.YANIT.bos)); expect(kod(await bak(o))).toBe('atildin');
  for (let i = 0; i < 14; i++) deger(await katil(kisi(o.a, o.katilma))); expect(kod(await katil(kisi(o.a, o.katilma)))).toBe('dolu');
  deger(await iste('DELETE', `${y.a.oda}/uye/${z.uye}`, yetki(y), undefined, D.YANIT.bos)); expect(kod(await katil(kisi(o.a, o.katilma)))).toBe('katilimKapali');
  const { davetBitis } = deger(await iste('POST', `${y.a.oda}/davet`, yetki(y), { katilmaOzeti: oz(o.katilma) }, D.YANIT.davet)); expect(davetBitis).toBeGreaterThan(Date.now());
  s.ilerlet(ODA_SINIR.davetMs); expect(kod(await katil(kisi(o.a, o.katilma)))).toBe('katilimKapali');
  s.ilerlet(ODA_SINIR.sessizMs); expect(kod(await bak(y))).toBe('yok');
});
test('yeni gidiş eskisini bir saat sonra siler', async () => {
  const { y, o } = await ikili(), a = yuk(y, 'gidis', Buffer.from('bir')), b = yuk(y, 'gidis', Buffer.from('iki'));
  await yukle(y, a); await yukle(y, b);
  expect((await indir(o, a)).status).toBe(200); s.ilerlet(3_600_001); expect((await indir(o, a)).status).toBe(410); expect((await indir(o, b)).status).toBe(200);
  expect(deger(await bak(o)).dosyalar.map(d => [d.dosya, d.hal]).sort()).toEqual([[a.d.dosya, 'silindi'], [b.d.dosya, 'duruyor']].sort());
});
test('soket haberleri, durum, yoklama ve kapanış kodları', async () => {
  const { y, o } = await ikili(), by = await bagla(y), bo = await bagla(o);
  await by.bekle(i => i.t === 'uye' && i.uye.uye === o.uye && i.uye.bagli);
  const durum = D.durumKutula(o.a, o.uye, { karakterler: [], kayitta: true, tamam: 1, toplam: 2, yolda: 0, yoldakiler: Array.from({ length: 400 }, yeni) });
  bo.w.send(JSON.stringify({ t: 'baska' })); bo.w.send(JSON.stringify({ t: 'durum', durum })); bo.w.send('p');
  const i = await by.bekle(x => x.t === 'uye' && x.uye.durum !== null);
  expect(i.t === 'uye' && D.durumAc(y.a, o.uye, i.uye.durum!)?.kayitta).toBe(true);
  await expect.poll(() => bo.gelen.includes('o')).toBe(true);
  const k = yuk(o, 'donus', Buffer.from('ses')); await yukle(o, k); expect(await by.bekle(x => x.t === 'dosya')).toMatchObject({ dosya: { dosya: k.d.dosya, hal: 'duruyor' } });
  const bo2 = await bagla(o); expect(await bo.kapandi).toBe(4000); expect(s.bagliMi(o.uye)).toBe(true);
  bo2.w.send('x'.repeat(70_000)); expect(await bo2.kapandi).toBe(4004);
  const bo3 = await bagla(o); for (let n = 0; n < 31; n++) bo3.w.send(JSON.stringify({ t: 'x' })); expect(await bo3.kapandi).toBe(4004);
  const bo4 = await bagla(o); bo4.w.send(new Uint8Array(3)); expect(await bo4.kapandi).toBe(4004);
  const bo5 = await bagla(o); s.sustur(o.uye); bo5.w.send('p'); await new Promise(c => setTimeout(c, 100)); expect(bo5.gelen).not.toContain('o');
  s.soketleriKopar(o.uye); expect(await bo5.kapandi).toBe(1006); await expect.poll(() => s.bagliMi(o.uye)).toBe(false);
  const bo6 = await bagla(o); deger(await iste('DELETE', `${y.a.oda}/uye/${o.uye}`, yetki(y), undefined, D.YANIT.bos)); expect(await bo6.kapandi).toBe(4001); await expect(bagla(o)).rejects.toThrow();
  await by.bekle(x => x.t === 'uyeGitti'); await new Promise(c => setTimeout(c, 300)); expect(by.gelen.map(D.iletiOku).at(-1)).toEqual({ t: 'uyeGitti', uye: o.uye });
  deger(await iste('DELETE', y.a.oda, yetki(y), undefined, D.YANIT.bos)); expect(await by.kapandi).toBe(4002); expect(kod(await bak(y))).toBe('yok');
});
test('arızalar: kopma, yanıt kaybı, gecikme, başlıksız 404, HTML, 429, 507, bastan, yarım ve bozuk veri', async () => {
  const { y, o } = await ikili(), k = yuk(o, 'donus', randomBytes(5000)), bakan = (): Promise<string> => bak(y).then(kod, () => 'koptu');
  s.boz({ ne: 'kopar' }, { kac: 2 }); expect([await bakan(), await bakan(), await bakan()]).toEqual(['koptu', 'koptu', 'tamam']);
  s.boz({ ne: 'basliksiz404' }); s.boz({ ne: 'html' }); s.boz({ ne: 'html', durum: 502 }); expect([await bakan(), await bakan(), await bakan(), await bakan()]).toEqual(['taninmadi', 'taninmadi', 'taninmadi', 'tamam']);
  s.boz({ ne: 'gecik', ms: 150 }); const t = performance.now(); expect(await bakan()).toBe('tamam'); expect(performance.now() - t).toBeGreaterThan(140);
  s.boz({ ne: 'hata', kod: 'yavas', bekleSn: 3 }, { yontem: 'PUT' }); expect(await baslat(o, k)).toEqual({ tamam: false, hata: { kod: 'yavas', tekrar: true, bekleSn: 3 } });
  s.boz({ ne: 'hata', kod: 'kota' }); expect(kod(await baslat(o, k))).toBe('kota');
  deger(await baslat(o, k)); deger(await parca(o, k, 1));
  s.boz({ ne: 'hata', kod: 'bastan' }, { yol: /\/bitir$/ }); expect(kod(await bitir(o, k))).toBe('bastan'); expect(deger(await baslat(o, k)).var).toEqual([]);
  deger(await parca(o, k, 1));
  s.boz({ ne: 'yanitKayip' }, { yol: /\/bitir$/ }); await expect(bitir(o, k)).rejects.toThrow(); expect(deger(await bitir(o, k))).toEqual({ sira: 1 });
  const al = async (): Promise<Buffer | null> => D.parcaAc(y.a, k.d, 1, new Uint8Array(await (await indir(y, k)).arrayBuffer()));
  s.boz({ ne: 'bitBoz' }, { yol: /\/parca\// }); expect(await al()).toBeNull();
  s.boz({ ne: 'yarim' }, { yol: /\/parca\// }); await expect(al()).rejects.toThrow(); expect((await al())!.equals(k.veri)).toBe(true);
  s.boz({ ne: 'html' }, { yol: /\/bag$/ }); await expect(bagla(y)).rejects.toThrow(); await bagla(y);
  s.boz({ ne: 'kopar' }, { atla: 1 }); expect([await bakan(), await bakan(), await bakan()]).toEqual(['tamam', 'koptu', 'tamam']);
  const { kapi } = s; await s.dur(); expect(await bakan()).toBe('koptu'); await s.basla(); expect(s.kapi).toBe(kapi); expect(deger(await bak(y)).dosyalar.length).toBe(1);
  expect(s.istekler.some(i => i.ariza === 'yanitKayip' && i.durum === null)).toBe(true);
});
