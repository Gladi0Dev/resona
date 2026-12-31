import { createCipheriv } from 'node:crypto';
import { expect, test } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import * as D from '../../src/cekirdek/oda.ts';
import { donusHazirla, donusIslemi, gidisIslemi, gidisManifesti, paketOku } from '../../src/cekirdek/paket.ts';
import { islemOku, SemaHatasi, semaOku } from '../../src/cekirdek/sema.ts';
import { ODA_SINIR, type DosyaUstverisi, type OdaDosyaTuru, type OdaGorunumu, type SunucuDosyasi, type SunucuUyesi, type UyeDurumu } from '../../src/ortak/oda.ts';
import type { DonusManifesti, GidisManifesti } from '../../src/ortak/paket.ts';
import type { Kimlik, Medya, Proje, Replik } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { ozet, rast, sesMedyasi, tam, yeni } from './uretec.ts';

const dizi = (bas: number, boy: number): Buffer => Buffer.from(Array.from({ length: boy }, (_, i) => bas + i));
const SIR = dizi(0, 16), KATILMA = dizi(0x10, 16), KURMA = dizi(0x20, 32), UYE = dizi(0x40, 16).toString('hex'), DOSYA = dizi(0x50, 16).toString('hex'), SUNUCU = 'oda.ornek.test';
const DAVET = 'RESONA1 040020G30G2GC1R81450P30D1R7H048J2CA1A5GQ30CHM6RW3MF1Y3KFCHGJWVVJDSJPPBKMCNSQ8K7Z2AJ0', KOD = 'RESONAS1 04G228H34GJJC9S854N2PB1D5RQK0C9J6CT3ADHQ70WKMESW7MZ3Y3KFCHGJWVVJDSJPPBKMCNSQ87R5H2GG';
const A = D.anahtarlariTuret(SIR), BASKA = D.anahtarlariTuret(KATILMA), UYE2 = D.yeniOdaKimligi(), json = (x: unknown): Buffer => Buffer.from(JSON.stringify(x));
const hatasi = (f: () => unknown): string => { try { f(); return 'yok'; } catch (h) { return h instanceof D.OdaMetniHatasi ? h.kod : String(h); } };

test('OS10 sınama değerleri birebir tutar', () => {
  expect(A.oda).toBe('783b524e9a58a865d1e445af9c36053f');
  expect(A.ileti.toString('hex')).toBe('e9e6a2744cf21ba33bbe3dfb63ea7fbd158758bb60f608bae9c150beb5ba2712');
  expect(A.dosya.toString('hex')).toBe('b24d1ad32b90829c54460efd1c8d76b8818451301816509eb92e32f2d29cdcd1');
  expect(D.parcaAnahtari(A, DOSYA).toString('hex')).toBe('d1b169817c0855277bbc40f4d030adedbb2f8809b350ec6eeca541e13fda6158');
  expect(D.ozetHex(KATILMA)).toBe('fc2e2c73072bfa2bda03ff9307472debd3cc8105028a8a9e235e35ba8d2e37f4');
  expect(D.davetYaz({ odaSirri: SIR, katilma: KATILMA, sunucu: SUNUCU })).toBe(DAVET);
  expect(D.sunucuKoduYaz({ kurma: KURMA, sunucu: SUNUCU })).toBe(KOD);
  const duz = Buffer.from('merhaba');
  expect(D.parcaSifrele(A, { dosya: DOSYA, gonderen: UYE, tur: 'donus', boy: 7 }, 1, duz, D.ozetHex(duz))!.toString('hex')).toBe('e7d696c7b947454fae8fa0512c25cacc48b96daff11f46');
  const k = 'YGFiY2RlZmdoaWprnE4rkk2Y1NFCTyHWZwRg9p9DXy/oq2CfH+cSNdjb';
  expect(D.kunyeKutula(A, UYE, 'Ayşe', dizi(0x60, 12))).toBe(k);
  expect(D.kunyeAc(A, UYE, k)).toEqual({ ad: 'Ayşe' });
});
test('OS10 davet ve sunucu kodu bölünmüş, küçük harfli, yazıyla sarılı okunur', () => {
  const beklenen = { odaSirri: SIR, katilma: KATILMA, sunucu: SUNUCU }, [bas, kod] = DAVET.split(' ') as [string, string];
  const bicimler = [DAVET, DAVET.toLowerCase(), `selam\n${DAVET}`, `${DAVET} görüşürüz`, `${DAVET}\nRESONA1 bozuk`, `RESONA1 bozuk\n${DAVET}`, `${bas}\n${kod.match(/.{1,10}/g)!.join('\r\n')}`, `${bas} ${kod.match(/.{1,4}/g)!.join('-')}`, `${bas}\u200b${[...kod].join('\u2060 ')}`,
    `${bas} ${kod.replaceAll('1', 'l').replaceAll('0', 'o')}`, `${bas} ${kod.replaceAll('1', 'I').replaceAll('0', 'O')}`, `${kod.length}${bas}${kod}son`, D.davetMetni('RESONA1', beklenen), D.davetMetni('Bölüm\n3\u202e', beklenen)];
  for (const m of bicimler) expect(D.davetOku(m), m).toEqual(beklenen);
  for (const m of [KOD, KOD.toLowerCase(), `kurdum:\n${KOD.replace(/(.{20})/g, '$1\n')}\nbitti`]) expect(D.sunucuKoduOku(m)).toEqual({ kurma: KURMA, sunucu: SUNUCU });
  expect(D.davetMetni('Bölüm 3', beklenen)).toBe(`“Bölüm 3” dublajına davetlisin.\n1. Resona’yı aç, “Odaya katıl”a bas.\n2. Bu iletinin tamamını yapıştır.\n${DAVET}`);
  expect(D.davetMetni('x'.repeat(1024), beklenen).length).toBeLessThan(ODA_SINIR.davet);
});
test('OS10 birden çok davet varsa en sondaki geçerli davet okunur, uzun sohbetin içindeki bulunur', () => {
  const eski = D.davetYaz({ odaSirri: SIR, katilma: dizi(0x70, 16), sunucu: SUNUCU }), sohbet = '[12:01] Ali: selam\n'.repeat(400), ileti = (d: string): string => `[31.12.2026 12:00] Yönetmen: katıl\n${d}\n`;
  for (const m of [ileti(eski) + ileti(DAVET), `${ileti(eski)}${ileti(DAVET)}RESONA1 bozuk`, sohbet + ileti(DAVET), ileti(eski) + sohbet + ileti(DAVET) + sohbet]) expect(D.davetOku(m).katilma).toEqual(KATILMA);
  const t = performance.now();
  expect(hatasi(() => D.davetOku('RESONA1 '.repeat(200_000)))).toBe('davetBozuk'); expect(hatasi(() => D.davetOku(`RESONA1${' '.repeat(2_000_000)}`))).toBe('davetBozuk');
  expect(performance.now() - t).toBeLessThan(3000);
});
test('OS10 tek harfi bozulan, kısalan ya da olmayan davet okunmaz', () => {
  const [bas, kod] = DAVET.split(' ') as [string, string], harfler = '0123456789ABCDEFGHJKMNPQRSTVWXYZU*';
  let n = 0;
  for (let i = 0; i < kod.length; i++) for (const h of harfler) if (h !== kod[i]) { n++; expect(hatasi(() => D.davetOku(`${bas} ${kod.slice(0, i)}${h}${kod.slice(i + 1)}`)), `${i} ${h}`).toBe('davetBozuk'); }
  expect(n).toBe(kod.length * 33);
  for (let i = 0; i < kod.length; i++) expect(hatasi(() => D.davetOku(`${bas} ${kod.slice(0, i)}`))).toBe('davetBozuk');
  for (const m of ['', 'merhaba', 'Resona’yı aç', KOD]) expect(hatasi(() => D.davetOku(m))).toBe('davetYok');
  for (const m of ['', DAVET, KOD.slice(0, -1), KOD.replace('4G2', '4G3')]) expect(hatasi(() => D.sunucuKoduOku(m))).toBe('kodBozuk');
});
test('sunucu adı düz alan adıdır, yerel adres yalnız izin verilince geçer', () => {
  for (const s of ['oda.ornek.test', 'a-b.workers.dev', 'x.xn--p1ai']) expect(D.sunucuGecerli(s), s).toBe(true);
  for (const s of ['', 'localhost', 'Oda.ornek.test', 'oda.ornek.test:443', 'oda.ornek.test/', 'a@b.test', '10.0.0.1', '1.2.3.4', '[::1]', 'a..b.test', '-a.test', 'oda.ornek.test.', 'ö.test', `${'a.'.repeat(50)}test`, 'localhost:0', 'localhost:65536', 'localhost:080', '127.0.0.2:80']) expect(D.sunucuGecerli(s, true), s).toBe(false);
  for (const s of ['localhost:8787', '127.0.0.1:1']) { expect(D.sunucuGecerli(s)).toBe(false); expect(D.sunucuGecerli(s, true)).toBe(true); }
  const yerel = D.davetYaz({ odaSirri: SIR, katilma: KATILMA, sunucu: '127.0.0.1:8787' });
  expect(hatasi(() => D.davetOku(yerel))).toBe('davetBozuk');
  expect(D.davetOku(yerel, true).sunucu).toBe('127.0.0.1:8787');
  expect(D.sunucuAdresi('127.0.0.1:8787')).toEqual({ http: 'http://127.0.0.1:8787', ws: 'ws://127.0.0.1:8787' });
  expect(D.sunucuAdresi(SUNUCU)).toEqual({ http: 'https://oda.ornek.test', ws: 'wss://oda.ornek.test' });
});

test('OS11 bir bit, parça yeri, dosya, üye, tür ya da oda değişince parça açılmaz', () => {
  const boy = ODA_SINIR.parcaDuz + 5, duz = Buffer.alloc(boy, 7), d: D.DosyaTanimi = { dosya: DOSYA, gonderen: UYE, tur: 'donus', boy };
  const parca = (no: number): Buffer => { const a = D.parcaAraligi(boy, no); return duz.subarray(a.bas, a.bas + a.boy); }, sif = (no: number): Buffer => D.parcaSifrele(A, d, no, parca(no), D.ozetHex(parca(no)))!;
  expect(D.parcaSayisi(boy)).toBe(2);
  expect(sif(1).length).toBe(ODA_SINIR.parca); expect(sif(2).length).toBe(21);
  expect(D.parcaAc(A, d, 1, sif(1))!.equals(parca(1))).toBe(true); expect(D.parcaAc(A, d, 2, sif(2))!.equals(parca(2))).toBe(true);
  const k: D.DosyaTanimi = { ...d, boy: 40 }, veri = Buffer.alloc(40, 3), s = D.parcaSifrele(A, k, 1, veri, D.ozetHex(veri))!;
  for (let i = 0; i < s.length * 8; i++) { const b = Buffer.from(s); b[i >> 3]! ^= 1 << (i & 7); expect(D.parcaAc(A, k, 1, b)).toBeNull(); }
  expect(D.parcaAc(A, k, 1, s)!.equals(veri)).toBe(true);
  expect(D.parcaAc(A, k, 1, s.subarray(1))).toBeNull();
  for (const y of [{ dosya: UYE }, { gonderen: DOSYA }, { tur: 'gidis' as const }, { tur: 'video' as const }]) expect(D.parcaAc(A, { ...k, ...y }, 1, s)).toBeNull();
  expect(D.parcaAc(BASKA, k, 1, s)).toBeNull();
  const iki: D.DosyaTanimi = { ...d, boy: 2 * ODA_SINIR.parcaDuz }, tamParca = Buffer.alloc(ODA_SINIR.parcaDuz, 1), bir = D.parcaSifrele(A, iki, 1, tamParca, D.ozetHex(tamParca))!;
  expect(D.parcaAc(A, iki, 2, bir)).toBeNull();
  expect(D.parcaAc(A, { ...iki, boy: 3 * ODA_SINIR.parcaDuz }, 1, bir)).toBeNull();
  expect(D.parcaAc(A, iki, 1, bir)!.equals(tamParca)).toBe(true);
});
test('OS11 içeriği değişen dosya aynı kimlikle şifrelenmez', () => {
  const duz = Buffer.from('ilk hali'), o = D.ozetHex(duz), d: D.DosyaTanimi = { dosya: DOSYA, gonderen: UYE, tur: 'gidis', boy: duz.length };
  expect(D.parcaSifrele(A, d, 1, duz, o)!.equals(D.parcaSifrele(A, d, 1, duz, o)!)).toBe(true);
  duz[0]! ^= 1;
  expect(D.parcaSifrele(A, d, 1, duz, o)).toBeNull();
  expect(D.parcaSifrele(A, d, 1, duz.subarray(1), D.ozetHex(duz.subarray(1)))).toBeNull();
  for (const no of [0, 2, 1.5]) expect(() => D.parcaSifrele(A, d, no, duz, o)).toThrow(RangeError);
});
test('OS11 kutu yalnız kendi odasında, üyesinde, türünde ve dosyasında açılır', () => {
  const id = yeni(), d: UyeDurumu = { karakterler: [id], kayitta: true, tamam: 1, toplam: 3, yolda: 1, yoldakiler: [id] }, k = D.durumKutula(A, UYE, d);
  expect(D.durumAc(A, UYE, k)).toEqual(d);
  expect(D.durumKutula(A, UYE, d)).not.toBe(k);
  expect([D.durumAc(BASKA, UYE, k), D.durumAc(A, DOSYA, k), D.kunyeAc(A, UYE, k), D.durumAc(A, UYE, k.slice(4)), D.durumAc(A, UYE, 'bozuk!'), D.durumAc(A, UYE, '')]).toEqual([null, null, null, null, null, null]);
  const b = Buffer.from(k, 'base64');
  for (let i = 0; i < b.length; i++) { const c = Buffer.from(b); c[i]! ^= 1; expect(D.durumAc(A, UYE, c.toString('base64'))).toBeNull(); }
  const ustveriler: DosyaUstverisi[] = [{ tur: 'gidis', sha256: ozet('a') }, { tur: 'donus', sha256: ozet('b'), replik: id }, { tur: 'video', sha256: ozet('c'), ad: 'v', uzanti: 'mov', bas: -5, ilkKare: 2 }];
  for (const u of ustveriler) {
    const kutu = D.ustveriKutula(A, UYE, DOSYA, u), al = (tur: OdaDosyaTuru, dosya = DOSYA, gonderen = UYE): unknown => D.ustveriAc(A, { tur, dosya, gonderen, ustveri: kutu });
    expect(al(u.tur)).toEqual(u);
    expect(al(u.tur, UYE)).toBeNull(); expect(al(u.tur, DOSYA, DOSYA)).toBeNull();
    for (const t of ['gidis', 'donus', 'video'] as const) if (t !== u.tur) expect(al(t)).toBeNull();
  }
});
test('en büyük durum, künye ve üstveri kutuya sığar; tutarsız durum okunmaz', () => {
  const l = Array.from({ length: ODA_SINIR.yoldaki }, yeni), d: UyeDurumu = { karakterler: l.slice(0, 200), kayitta: false, tamam: 10_000, toplam: 10_000, yolda: 100_000, yoldakiler: l };
  expect(D.durumAc(A, UYE, D.durumKutula(A, UYE, d))).toEqual(d);
  for (const y of [{ tamam: 5, toplam: 4 }, { yolda: -1 }, { karakterler: [l[0]!, l[0]!] }, { karakterler: ['x'] }, { kayitta: 1 as unknown as boolean }]) expect(D.durumAc(A, UYE, D.durumKutula(A, UYE, { ...d, tamam: 0, ...y }))).toBeNull();
  expect(() => D.durumKutula(A, UYE, { ...d, yoldakiler: [...l, ...l] })).toThrow(RangeError);
  expect(D.kunyeAc(A, UYE, D.kunyeKutula(A, UYE, '𝔸'.repeat(100)))!.ad).toBe('𝔸'.repeat(40));
  const u = D.ustveriAc(A, { tur: 'video', dosya: DOSYA, gonderen: UYE, ustveri: D.ustveriKutula(A, UYE, DOSYA, { tur: 'video', sha256: ozet(''), ad: '𝔸'.repeat(512), uzanti: 'mp4', bas: 0, ilkKare: 0 }) })!;
  expect([...u.ad].length).toBe(200);
});

test('ad temizlenir, aynı adlar katılma sırasına göre numara alır', () => {
  for (const [a, b] of [['  Ayşe \t\n Yılmaz ', 'Ayşe Yılmaz'], ['Ays\u0327e', 'Ayşe'], ['\u202eAyşe\u2066\u200f\u0000\u0007', 'Ayşe'], ['', 'Oyuncu'], [' \u200b\u2060\u200d ', 'Oyuncu'], ['x'.repeat(39) + ' y', 'x'.repeat(39)], ['😀'.repeat(50), '😀'.repeat(40)], ['a\ud800', 'a\ufffd']] as const) { expect(D.odaAdi(a), JSON.stringify(a)).toBe(b); expect(D.odaAdi(b)).toBe(b); }
  const l = [['c', 'ayşe', 3], ['a', 'Ayşe', 1], ['b', 'Ayşe (2)', 2], ['d', 'Mehmet', 4], ['e', 'AYŞE', 5]].map(([uye, ad, sira]) => ({ uye: uye as string, ad: ad as string, sira: sira as number }));
  expect([...D.adlariDagit(l)]).toEqual([['a', 'Ayşe'], ['b', 'Ayşe (2)'], ['c', 'ayşe (3)'], ['d', 'Mehmet'], ['e', 'AYŞE (4)']]);
});

const kutu = D.kunyeKutula(A, UYE, 'Ayşe'), uye = (y: Partial<SunucuUyesi> = {}): SunucuUyesi => ({ uye: UYE, rol: 'yonetmen', sira: 1, kunye: kutu, durum: null, bagli: true, sonGorulme: 5, ...y });
const dosya = (y: Partial<SunucuDosyasi> = {}): SunucuDosyasi => ({ dosya: DOSYA, gonderen: UYE, tur: 'gidis', boy: 10, ustveri: kutu, sira: 1, degisim: 1, hal: 'duruyor', ...y });
const gorunum = (y: Partial<OdaGorunumu> = {}): OdaGorunumu => ({ saat: 1, bitis: 2, davetBitis: null, degisim: 1, bayt: 0, uyeler: [uye()], dosyalar: [dosya()], ...y });
test('sunucu yanıtı sıkı denetlenir, bilinmeyen alan yok sayılır', () => {
  const oku = (x: unknown, durum = 200, p: string | null = '1'): unknown => D.yanitCoz(durum, p, json(x), D.YANIT.gorunum), RED = { tamam: false, hata: null };
  expect(oku({ ...gorunum(), fazla: 1, uyeler: [{ ...uye(), fazla: {} }] })).toEqual({ tamam: true, deger: gorunum() });
  expect(oku(gorunum(), 200, null)).toEqual(RED); expect(oku(gorunum(), 201)).toEqual(RED);
  const bozuk: unknown[] = [null, [], 'x', {}, { ...gorunum(), saat: '1' }, { ...gorunum(), saat: 9e15 }, gorunum({ bitis: NaN }), gorunum({ uyeler: [] }), gorunum({ uyeler: [uye(), uye()] }), gorunum({ uyeler: [uye(), uye({ uye: UYE2 })] }),
    gorunum({ uyeler: Array.from({ length: 17 }, (_, i) => uye({ uye: D.yeniOdaKimligi(), rol: i ? 'oyuncu' : 'yonetmen' })) }), gorunum({ uyeler: [uye({ uye: UYE.toUpperCase().replace('4', 'A') })] }), gorunum({ uyeler: [uye({ kunye: 'a'.repeat(1028) })] }), gorunum({ uyeler: [uye({ kunye: 'a b=' })] }), gorunum({ uyeler: [uye({ rol: 'x' as 'oyuncu' })] }),
    gorunum({ dosyalar: [dosya(), dosya()] }), gorunum({ dosyalar: [dosya({ boy: 0 })] }), gorunum({ dosyalar: [dosya({ boy: ODA_SINIR.gidisBayt + 1 })] }), gorunum({ dosyalar: [dosya({ boy: 1.5 })] }), gorunum({ dosyalar: [dosya({ dosya: '../../x' })] }), gorunum({ dosyalar: [dosya({ hal: 'yeni' as 'alindi' })] })];
  for (const x of bozuk) expect(oku(x), JSON.stringify(x)?.slice(0, 200)).toEqual(RED);
  expect(D.yanitCoz(200, '1', Buffer.from('<html>'), D.YANIT.bos)).toEqual(RED);
  expect(D.yanitCoz(200, '1', Buffer.from([0x22, 0xff, 0x22]), D.YANIT.bos)).toEqual(RED);
  expect(D.yanitCoz(200, '1', json({}), D.YANIT.bos)).toEqual({ tamam: true, deger: null });
  const baslat = (x: unknown): boolean => D.yanitCoz(200, '1', json(x), D.YANIT.baslat(ODA_SINIR.parcaDuz * 2)).tamam;
  expect([{ bitti: false, sira: null, var: [2, 1] }, { bitti: true, sira: 3, var: [] }].map(baslat)).toEqual([true, true]);
  expect([{ bitti: true, sira: null, var: [] }, { bitti: false, sira: 1, var: [] }, { bitti: false, sira: null, var: [3] }, { bitti: false, sira: null, var: [1, 1] }, { bitti: false, sira: null, var: [0] }].map(baslat)).toEqual([false, false, false, false, false]);
});
test('OS23 hata ancak başlık, geçerli gövde ve doğru durumla tanınır', () => {
  const yok = json({ kod: 'yok', tekrar: false });
  expect(D.hataOku(404, '1', yok)).toEqual({ kod: 'yok', tekrar: false });
  for (const [d, p, g] of [[404, null, yok], [404, '', yok], [404, '1', Buffer.from('<html>404</html>')], [404, '1', Buffer.alloc(0)], [500, '1', yok], [404, '1', json({ kod: 'baska' })], [404, '1', json({ kod: 'toString' })], [404, '1', json(null)], [404, '1', json({ kod: 'yok', dolgu: 'x'.repeat(17_000) })]] as const) expect(D.hataOku(d, p, g)).toBeNull();
  expect(D.hataOku(429, '1', json({ kod: 'yavas', tekrar: false, bekleSn: 7 }))).toEqual({ kod: 'yavas', tekrar: true, bekleSn: 7 });
  for (const bekleSn of [-1, 0, 1e9, '5', null]) expect(D.hataOku(429, '1', json({ kod: 'yavas', tekrar: true, bekleSn }))).toEqual({ kod: 'yavas', tekrar: true });
});
test('çok derin iç içe kutu, ileti, hata ve yanıt okuyucuyu çökertmez', () => {
  const ic = (n: number): string => '['.repeat(n) + ']'.repeat(n), derin = ic(8000), nonce = dizi(0x60, 12), oda = (s: string): Buffer => Buffer.from(s, 'hex');
  const kutula = (s: string): string => { const c = createCipheriv('aes-256-gcm', A.ileti, nonce).setAAD(Buffer.concat([Buffer.from('resona-oda-1/kutu\0'), Buffer.of(2), oda(A.oda), oda(UYE), Buffer.alloc(16)])); return Buffer.concat([nonce, c.update(s), c.final(), c.getAuthTag()]).toString('base64'); };
  const d: UyeDurumu = { karakterler: [], kayitta: false, tamam: 0, toplam: 0, yolda: 0, yoldakiler: [] }, durumu = (n: number): string => kutula(JSON.stringify(d).replace('{', `{"x":${ic(n)},`));
  expect(durumu(8000).length).toBeLessThan(ODA_SINIR.durum);
  expect(D.durumAc(A, UYE, durumu(5))).toEqual(d); expect(D.durumAc(A, UYE, durumu(8000))).toBeNull(); expect(D.uyeCoz(A, uye({ durum: durumu(8000) }))).toMatchObject({ uye: UYE, ad: 'Ayşe', durum: null });
  expect(() => D.iletiOku(`{"t":"uyeGitti","uye":"${UYE}","x":${ic(20_000)}}`)).toThrow(SemaHatasi);
  expect(D.hataOku(404, '1', Buffer.from(`{"kod":"yok","x":${derin.slice(100, -100)}}`))).toBeNull();
  expect(D.yanitCoz(200, '1', Buffer.from(`{"sira":4,"x":${derin}}`), D.YANIT.bitir)).toEqual({ tamam: false, hata: null });
});
test('sunucu iletisi okunur, bilinmeyen tür atlanır, bozuk olan reddedilir', () => {
  for (const x of [{ t: 'uye', uye: uye() }, { t: 'uyeGitti', uye: UYE }, { t: 'dosya', dosya: dosya() }]) expect(D.iletiOku(JSON.stringify(x))).toEqual(x);
  for (const t of ['konus', 'toString', '__proto__']) expect(D.iletiOku(JSON.stringify({ t, x: 1 }))).toBeNull();
  for (const m of ['', 'x', 'null', '1', '[]', '{}', '{"t":1}', '{"t":"uye"}', JSON.stringify({ t: 'uyeGitti', uye: 'x' }), JSON.stringify({ t: 'dosya', dosya: dosya({ sira: -1 }) }), `"${'x'.repeat(70_000)}"`]) expect(() => D.iletiOku(m), m.slice(0, 40)).toThrow(SemaHatasi);
  expect(semaOku(D.YANIT.bitir, { sira: 4 })).toEqual({ sira: 4 });
});

const yap = (p: Proje, i: Islem | null): Proje => { expect(i).not.toBeNull(); return I.uygula(p, islemOku(JSON.parse(JSON.stringify(i))), 'ileri'); };
const gecir = <T>(m: T): T => paketOku(JSON.parse(JSON.stringify(m))) as T;
let saat = Date.UTC(2026, 9, 1);
const simdi = (): string => new Date(saat += 1000).toISOString(), KISILER = ['Ayşe', 'Mehmet', 'Zeynep'];
function yonetmen(n = 12): Proje {
  let p = bosProje('Bölüm 1', 48000);
  for (let i = 0; i < n; i++) p = yap(p, I.replikEkle(p, { giris: 48_000 + i * 96_000, cikis: 108_000 + i * 96_000, metin: `söz ${i + 1}` }));
  for (const [i, q] of p.replikler.entries()) p = yap(p, I.replikKisi(p, q.id, KISILER[i % 3]!));
  return p;
}
const kisi = (p: Proje, ad: string): Kimlik => p.karakterler.find(k => k.ad === ad)!.id, onun = (p: Proje, ad: string): Replik[] => p.replikler.filter(r => r.karakter === kisi(p, ad)), bul = (p: Proje, id: Kimlik): Replik => p.replikler.find(r => r.id === id)!;
const gidis = (p: Proje): GidisManifesti => gecir(gidisManifesti(p, { kisi: p.ad, karakterler: [], video: false }, yeni(), simdi(), null));
const ac = (m: GidisManifesti, adlar: string[], o: Proje = bosProje(m.proje.ad, m.proje.oran)): Proje => { const { islem } = gidisIslemi(o, gecir(D.gidisUyarla(m, m.karakterler.filter(k => adlar.includes(k.ad)).map(k => k.id))!)); return islem ? yap(o, islem) : o; };
function kaydet(p: Proje, replik: Kimlik | null, kay = 0): Proje {
  const s = sesMedyasi(70_000), m: Medya = { ...s, sha256: ozet(s.id), kayit: { zaman: simdi(), olculenOran: null, bosluklar: [], yarim: false } }, b = I.belgeKur(m);
  return yap(p, I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b), replik, konum: (p.replikler.find(x => x.id === replik)?.giris ?? 10_000) + kay }));
}
const sonAlim = (p: Proje): Kimlik => p.alimlar.at(-1)!.id;

test('OS13 biten tekrar bir kez çıkar; yenisi gelince eskisi, metinsiz, duyulmayan ve sahipsiz çıkmaz', () => {
  let o = ac(gidis(yonetmen()), ['Ayşe']);
  const [a, b, c, d] = onun(o, 'Ayşe') as [Replik, Replik, Replik, Replik], gonderilen = new Set<Kimlik>();
  expect(D.yeniBitenler(o, gonderilen)).toEqual([]);
  o = kaydet(o, a.id); const ilk = sonAlim(o);
  expect(D.yeniBitenler(o, gonderilen)).toEqual([{ replik: a.id, alim: ilk }]);
  o = kaydet(o, a.id, 50); const ikinci = sonAlim(o);
  expect(D.yeniBitenler(o, gonderilen)).toEqual([{ replik: a.id, alim: ikinci }]);
  gonderilen.add(ikinci);
  expect(D.yeniBitenler(o, gonderilen)).toEqual([]);
  o = kaydet(o, null, 5_000_000);
  expect(D.yeniBitenler(o, gonderilen)).toEqual([]);
  o = kaydet(o, b.id); const bAlim = sonAlim(o);
  const klip = o.klipler.find(k => k.kaynak.tur === 'belge' && k.kaynak.belge === o.alimlar.at(-1)!.belge)!;
  const sesli = { ...o, klipler: o.klipler.map(k => k === klip ? { ...k, sustur: true } : k) };
  expect(D.yeniBitenler(sesli, gonderilen)).toEqual([]);
  expect(D.yeniBitenler(yap(o, I.klipSil(o, [klip.id])), gonderilen)).toEqual([]);
  expect(D.yeniBitenler({ ...o, alimlar: o.alimlar.map(x => x.id === bAlim ? { ...x, copte: true } : x) }, gonderilen)).toEqual([]);
  expect(D.yeniBitenler({ ...o, replikler: o.replikler.map(r => r.id === b.id ? { ...r, metin: '  ' } : r) }, gonderilen)).toEqual([]);
  expect(D.yeniBitenler({ ...o, replikler: o.replikler.map(r => r.id === b.id ? { ...r, ekler: {} } : r) }, gonderilen)).toEqual([]);
  expect(D.yeniBitenler({ ...o, replikler: o.replikler.filter(r => r.id !== b.id) }, gonderilen)).toEqual([]);
  expect(D.yeniBitenler({ ...o, medya: [] }, gonderilen)).toEqual([]);
  const bolunmus = yap(o, I.klipBol(o, [klip.id], klip.bas + 20_000));
  expect(D.yeniBitenler(bolunmus, gonderilen)).toEqual([{ replik: b.id, alim: bAlim }]);
  o = kaydet(kaydet(o, d.id), c.id);
  const l = D.yeniBitenler(o, gonderilen);
  expect(new Set(l.map(x => x.replik))).toEqual(new Set([b.id, c.id, d.id]));
  for (const x of l) expect(donusHazirla(o, { kisi: 'Ayşe', hepsi: false, yalniz: new Set([x.alim]) }, yeni(), simdi()).manifest.alimlar.map(y => [y.replik, y.id, y.kullanilan])).toEqual([[x.replik, x.alim, true]]);
});

test('OS14 uyarlanan pakette başkasının repliği yeniden olmaz, bilinmeyen kimlik atılır, boş seçim uygulanmaz', () => {
  let y = yonetmen();
  const a = onun(y, 'Ayşe')[0]!, b = onun(y, 'Mehmet')[0]!;
  for (const r of [a, b]) { y = kaydet(y, r.id); y = yap(y, I.yenidenIste(y, r.id, 'daha yavaş')); }
  const m = gidis(y), once = structuredClone(m), u = D.gidisUyarla(m, [yeni(), kisi(y, 'Ayşe'), kisi(y, 'Ayşe')])!;
  expect(m).toEqual(once);
  expect(u.secilen).toEqual([kisi(y, 'Ayşe')]);
  expect(u.replikler.filter(r => r.yeniden).map(r => r.id)).toEqual([a.id]);
  expect(m.replikler.filter(r => r.yeniden).length).toBe(2);
  expect(D.gidisUyarla(m, [])).toBeNull(); expect(D.gidisUyarla(m, [yeni()])).toBeNull();
  const o = ac(m, ['Ayşe']);
  expect(o.replikler.filter(r => r.durum === 'yeniden').map(r => r.id)).toEqual([a.id]);
  expect(o.replikler.filter(r => r.durum === 'gereksiz').length).toBe(8);
});
test('OS14 karakter değişince gereksizler doğru açılır ve kapanır, kayıt korunur', () => {
  let y = yonetmen();
  const m1 = onun(y, 'Mehmet')[1]!; y = yap(y, I.yenidenIste(kaydet(y, m1.id), m1.id, 'gürültü') ?? I.yenidenIste(y, m1.id, 'gürültü'));
  const m = gidis(y), a = onun(y, 'Ayşe'), durumlar = (p: Proje, ad: string): string[] => onun(p, ad).map(r => r.durum);
  let o = kaydet(ac(m, ['Ayşe']), a[0]!.id);
  expect(durumlar(o, 'Mehmet')).toEqual(Array(4).fill('gereksiz'));
  o = ac(m, ['Ayşe', 'Mehmet'], o);
  expect(durumlar(o, 'Mehmet')).toEqual(['bos', 'yeniden', 'bos', 'bos']);
  expect(durumlar(o, 'Ayşe')).toEqual(['kaydedildi', 'bos', 'bos', 'bos']);
  o = kaydet(o, m1.id);
  o = ac(m, ['Mehmet'], o);
  expect(durumlar(o, 'Ayşe')).toEqual(['kaydedildi', 'gereksiz', 'gereksiz', 'gereksiz']);
  expect(durumlar(o, 'Mehmet')).toEqual(['bos', 'kaydedildi', 'bos', 'bos']);
  o = ac(m, ['Zeynep'], o);
  expect(durumlar(o, 'Mehmet')).toEqual(['gereksiz', 'kaydedildi', 'gereksiz', 'gereksiz']);
  o = ac(m, ['Ayşe'], o);
  expect(durumlar(o, 'Ayşe')).toEqual(['kaydedildi', 'bos', 'bos', 'bos']);
  expect(durumlar(o, 'Zeynep')).toEqual(Array(4).fill('gereksiz'));
  expect(o.alimlar.length).toBe(2);
});

test('OS20 değişen replikler sayılır; kalkan yeniden, not ve paket kimliği sayılmaz', () => {
  let y = yonetmen(14);
  const ilk = D.gidisIzi(gidis(y)), say = (p: Proje, e = ilk): number => D.degisenReplikler(e, JSON.parse(JSON.stringify(D.gidisIzi(gidis(p)))) as D.GidisIzi), [r0, r1, r2, r3] = y.replikler as [Replik, Replik, Replik, Replik];
  expect(D.gidisIzi(gidis(y))).toEqual(ilk);
  expect(D.gidisIzi({ ...gidis(y), kisi: 'x', ham: simdi() }).ozet).toBe(ilk.ozet);
  expect(D.gidisIzi(gidisManifesti(y, { kisi: 'z', karakterler: [], video: false }, yeni(), simdi(), null))).toEqual(ilk);
  const not = yap(y, I.replikDegistir(y, r0.id, { not: 'yavaş' }));
  expect(D.gidisIzi(gidis(not)).ozet).not.toBe(ilk.ozet); expect(say(not)).toBe(0);
  for (const d of [{ metin: 'yeni' }, { giris: r1.giris + 1 }, { cikis: r1.cikis + 1 }, { durum: 'gereksiz' as const }]) expect(say(yap(y, I.replikDegistir(y, r1.id, d))), JSON.stringify(d)).toBe(1);
  expect(say(yap(y, I.replikKisi(y, r2.id, 'Yeni Kişi')))).toBe(1);
  expect(say(yap(y, I.replikSil(y, [r3.id])))).toBe(1);
  expect(say(yap(y, I.replikEkle(y, { giris: 9e6, cikis: 91e5, metin: 'ek' })))).toBe(1);
  y = kaydet(y, r0.id); expect(say(y)).toBe(0);
  const istenen = yap(y, I.yenidenIste(y, r0.id, 'bir')), iz = D.gidisIzi(gidis(istenen));
  expect(say(istenen)).toBe(1); expect(say(kaydet(istenen, r0.id), iz)).toBe(0);
  const yine = yap(kaydet(istenen, r0.id), I.yenidenIste(kaydet(istenen, r0.id), r0.id, 'iki')); expect(say(yine, iz)).toBe(1);
  let p = yonetmen(14); const e = D.gidisIzi(gidis(p));
  for (const [i, r] of p.replikler.slice(0, 11).entries()) { p = yap(p, I.replikDegistir(p, r.id, { metin: `değişti ${i}` })); expect(say(p, e)).toBe(i + 1); }
  expect(D.sonrakiZaman('2026-10-01T00:00:00.000Z', 0)).toBe('2026-10-01T00:00:00.001Z');
  expect(D.sonrakiZaman(null, 5)).toBe('1970-01-01T00:00:00.005Z'); expect(D.sonrakiZaman('2026-10-01T00:00:00.000Z', Date.UTC(2027, 0))).toBe('2027-01-01T00:00:00.000Z');
});

test('OS19 gelen dönüş paketi: yanlış tür, proje, replik, iki tekrar reddedilir', () => {
  const y = yonetmen();
  let o = ac(gidis(y), ['Ayşe']);
  const [a, b] = onun(o, 'Ayşe') as [Replik, Replik]; o = kaydet(kaydet(o, a.id), b.id);
  const al = (l: Kimlik[]): DonusManifesti => gecir(donusHazirla(o, { kisi: 'Uydurma', hepsi: false, yalniz: new Set(l) }, yeni(), simdi()).manifest), [x, z] = o.alimlar.map(e => e.id) as [Kimlik, Kimlik], m = al([x]);
  const bek: D.DonusBeklentisi = { proje: y.id, replik: a.id, uye: UYE, ad: 'Ayşe (2)', baglar: {}, uyeler: new Set([UYE, UYE2]) }, s = D.donusDenetle(m, bek)!;
  expect(s.manifest).toEqual({ ...m, kisi: 'Ayşe (2)' }); expect(s.baglar).toEqual({ [o.id]: UYE });
  expect(D.donusDenetle(m, { ...bek, baglar: s.baglar })!.baglar).toBe(s.baglar);
  expect(D.donusDenetle(al([z]), bek)).toBeNull(); expect(D.donusDenetle(al([x, z]), bek)).toBeNull(); expect(D.donusDenetle(al([]), bek)).toBeNull();
  expect(D.donusDenetle(gidis(y), bek)).toBeNull(); expect(D.donusDenetle(m, { ...bek, proje: yeni() })).toBeNull();
  expect(D.donusDenetle(m, { ...bek, uye: UYE2, baglar: s.baglar, uyeler: new Set([UYE2]) })!.baglar).toEqual({ [o.id]: UYE2 });
});

test('OS19 aynı projeden yeni üyelikle gelen kayıt kararlı ayrı gönderenle kabul edilir, eski üyenin klibini değiştirmez', () => {
  let y = yonetmen(), o = ac(gidis(y), ['Ayşe']), baglar: D.GonderenBaglari = {};
  const [a, b] = onun(o, 'Ayşe') as [Replik, Replik], hepsi = new Set([UYE, UYE2]), gonderenler: Kimlik[] = [];
  const gelsin = (r: Kimlik, uye: string, uyeler: ReadonlySet<string> = hepsi): Kimlik => {
    o = kaydet(o, r);
    const m = gecir(donusHazirla(o, { kisi: 'x', hepsi: false, yalniz: new Set([sonAlim(o)]) }, yeni(), simdi()).manifest), s = D.donusDenetle(m, { proje: y.id, replik: r, uye, ad: 'Ayşe', baglar, uyeler })!;
    expect(s).not.toBeNull(); baglar = s.baglar; gonderenler.push(gecir(s.manifest).gonderen);
    y = yap(y, donusIslemi(y, s.manifest, new Map(s.manifest.alimlar.map(e => [e.id, { ...sesMedyasi(e.dosyaBas + e.dosyaBoy), sha256: e.dosya.sha256 }]))).islem);
    return sonAlim(o);
  }, calan = (r: Kimlik): Kimlik[] => { const l = I.replikKlipleri(y, r).map(k => k.kaynak.tur === 'belge' ? k.kaynak.belge : ''); return y.alimlar.filter(e => l.includes(e.belge)).map(e => e.id); };
  const ilk = gelsin(a.id, UYE); gelsin(b.id, UYE2); const yenisi = gelsin(b.id, UYE2);
  expect(calan(b.id)).toEqual([yenisi]);
  const oteki = gelsin(a.id, UYE2); expect(calan(a.id)).toEqual([ilk]); expect(y.alimlar.find(e => e.id === oteki)!.replik).toBe(a.id);
  const [ham, turev] = gonderenler as [Kimlik, Kimlik];
  expect(ham).toBe(o.id); expect(turev).not.toBe(ham); expect(gonderenler).toEqual([ham, turev, turev, turev]); expect(baglar).toEqual({ [ham]: UYE, [turev]: UYE2 });
  const sonra = gelsin(b.id, UYE2, new Set([UYE2])); expect(gonderenler.at(-1)).toBe(turev); expect(calan(b.id)).toEqual([sonra]); expect(baglar[ham]).toBe(UYE);
  baglar = { [ham]: UYE, [turev]: DOSYA }; gelsin(b.id, UYE2, new Set([...hepsi, DOSYA])); expect([ham, turev]).not.toContain(gonderenler.at(-1)); expect(baglar[turev]).toBe(DOSYA); expect(calan(b.id)).toEqual([sonra]);
});
test('gönderilmiş kayıt başka repliğe bağlanınca yeni replikte gitti ya da yönetmende görünmez', () => {
  let o = ac(gidis(yonetmen()), ['Ayşe']);
  const [a, b, c] = onun(o, 'Ayşe') as [Replik, Replik, Replik]; o = kaydet(o, a.id); const ilk = sonAlim(o); o = kaydet(o, b.id); const alim = sonAlim(o);
  o = yap(yap(o, I.replikSil(o, [b.id])), I.alimBagla(yap(o, I.replikSil(o, [b.id])), alim, c.id));
  for (const hal of ['yuklendi', 'alindi'] as const) expect(D.oyuncuHalleri(o, new Map([[ilk, { replik: a.id, hal }], [alim, { replik: b.id, hal }]]))).toEqual({ [a.id]: hal === 'alindi' ? 'yonetmende' : 'gitti' });
});

test('durum ve replik işaretleri kuyruğa göre hesaplanır', () => {
  const y = yonetmen();
  let o = ac(gidis(y), ['Ayşe']);
  const l = onun(o, 'Ayşe'), kr = kisi(o, 'Ayşe'), alimlar: Kimlik[] = [];
  for (const r of l) { o = kaydet(o, r.id); alimlar.push(sonAlim(o)); }
  const g = (...h: D.GidenHali[]): D.Gidenler => new Map(h.map((hal, i) => [alimlar[i]!, { replik: l[i]!.id, hal }]));
  const d = D.uyeDurumu(o, { karakterler: [kr], kayitta: true, gidenler: g('yukleniyor', 'yuklendi', 'alindi') });
  expect(d).toEqual({ karakterler: [kr], kayitta: true, tamam: 4, toplam: 4, yolda: 2, yoldakiler: [l[3]!.id, l[0]!.id] });
  expect(D.uyeDurumu(yap(o, I.yenidenIste(o, l[0]!.id, 'x')), { karakterler: [kr], kayitta: false, gidenler: new Map() })).toMatchObject({ tamam: 3, toplam: 4 });
  expect(D.uyeDurumu(o, { karakterler: [], kayitta: false, gidenler: g('gonderilemedi', 'alindi', 'alindi', 'alindi') })).toEqual({ karakterler: [], kayitta: false, tamam: 0, toplam: 0, yolda: 0, yoldakiler: [] });
  expect(D.uyeDurumu(o, { karakterler: [kr, kisi(o, 'Mehmet')], kayitta: false, gidenler: new Map() }).toplam).toBe(4);
  expect(D.oyuncuHalleri(o, g('hazir', 'yuklendi', 'alindi'))).toEqual({ [l[0]!.id]: 'bekliyor', [l[1]!.id]: 'gitti', [l[2]!.id]: 'yonetmende', [l[3]!.id]: 'bekliyor' });
  expect(D.oyuncuHalleri(o, g('gonderilemedi'))[l[0]!.id]).toBeUndefined();
  const eskili = kaydet(o, l[2]!.id);
  expect(D.oyuncuHalleri(eskili, g('alindi', 'alindi', 'alindi', 'alindi'))[l[2]!.id]).toBe('bekliyor');
  expect(D.yonetmenHalleri(y, [d, null], [l[1]!.id, yeni()])).toEqual({ [l[0]!.id]: 'yolda', [l[1]!.id]: 'yolda', [l[3]!.id]: 'yolda' });

  const cozuk = [uye({ uye: UYE2, rol: 'oyuncu', sira: 2, kunye: D.kunyeKutula(A, UYE2, 'Ayşe'), durum: D.durumKutula(A, UYE2, d), sonGorulme: 1_000 }), uye({ sonGorulme: 0 }), uye({ uye: DOSYA, rol: 'oyuncu', sira: 3, bagli: false, durum: D.durumKutula(A, UYE2, d) })].map(u => D.uyeCoz(A, u));
  expect(D.odaKisileri(cozuk, UYE2)).toEqual([
    { uye: UYE, ad: 'Ayşe', ben: false, yonetmen: true, bagli: true, sonGorulme: null, kayitta: false, karakterler: [], tamam: 0, toplam: 0, yolda: 0 },
    { uye: UYE2, ad: 'Ayşe (2)', ben: true, yonetmen: false, bagli: true, sonGorulme: '1970-01-01T00:00:01.000Z', kayitta: true, karakterler: [kr], tamam: 4, toplam: 4, yolda: 2 },
    { uye: DOSYA, ad: 'Oyuncu', ben: false, yonetmen: false, bagli: false, sonGorulme: '1970-01-01T00:00:00.005Z', kayitta: false, karakterler: [], tamam: 0, toplam: 0, yolda: 0 }]);
  const hal: D.OdaHali = { p: o, ben: UYE2, yonetmen: false, sunucu: SUNUCU, baglanti: 'bagli', neden: null, sorun: null, uyeler: cozuk, gidenler: g('gonderilemedi', 'yukleniyor', 'alindi'), gidisBekler: true, gidenOran: 0.5, gelenler: [l[1]!.id], gelenOran: 0.2, gelenBekler: true, video: null, videoDegisti: true, degisiklik: 14, kendiliginden: true };
  expect(D.odaDurumu(hal)).toMatchObject({ proje: o.id, yonetmen: false, giden: { sayi: 3, oran: 0.5 }, gelen: { sayi: 0, oran: null, bekler: false }, videoDegisti: false, degisiklik: 0, replikler: { [l[1]!.id]: 'bekliyor', [l[2]!.id]: 'yonetmende', [l[3]!.id]: 'bekliyor' } });
  expect(D.odaDurumu({ ...hal, p: y, yonetmen: true, ben: UYE })).toMatchObject({ proje: y.id, giden: { sayi: 1, oran: 0.5 }, gelen: { sayi: 1, oran: 0.2, bekler: true }, videoDegisti: true, degisiklik: 14, replikler: { [l[1]!.id]: 'yolda' } });
  const biten = (neden: D.OdaHali['neden']) => { const { giden, replikler } = D.odaDurumu({ ...hal, gidenler: g('hazir', 'yuklendi', 'alindi', 'gonderilemedi'), gidenOran: null, baglanti: 'bitti', neden }); return [giden.sayi, replikler]; };
  expect(biten('kapandi')).toEqual([3, { [l[2]!.id]: 'yonetmende' }]); expect(biten('atildin')).toEqual([2, { [l[1]!.id]: 'gitti', [l[2]!.id]: 'yonetmende' }]);
  expect(biten('baskaYerde')).toEqual([2, { [l[0]!.id]: 'bekliyor', [l[1]!.id]: 'gitti', [l[2]!.id]: 'yonetmende' }]);
  expect(JSON.stringify(D.odaDurumu(hal))).not.toContain(SIR.toString('hex'));
});
test('rastgele baytlar ve kesik metinler okuyucuyu çökertmez', () => {
  const r = rast(9);
  for (let i = 0; i < 3000; i++) {
    const b = Buffer.from(Array.from({ length: tam(r, 0, 80) }, () => tam(r, 0, 255))), s = b.toString('latin1');
    expect(D.durumAc(A, UYE, b.toString('base64'))).toBeNull();
    expect(D.hataOku(404, '1', b)).toBeNull();
    expect(['davetYok', 'davetBozuk']).toContain(hatasi(() => D.davetOku(i % 2 ? `RESONA1 ${s}` : s)));
    expect(D.odaAdi(s).length).toBeGreaterThan(0);
  }
});
