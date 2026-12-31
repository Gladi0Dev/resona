import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { alimKur, alimYerlestir, belgeKur, srtEkle, uygula, yenidenIste } from '../../src/cekirdek/islemler.ts';
import { adlariYaz, boyYaz, donusOzeti, gidisOzeti, kesinPaketMi, okunacaklar, oyuncuSuzgeci, paketMetni, paketMi, sayiEkli, yenidenIstenir } from '../../src/arayuz/mantik/paket.ts';
import { paketBagi } from '../../src/cekirdek/paket.ts';
import { siradakiEksik, sirali } from '../../src/arayuz/mantik/replik.ts';
import { PAKET_BAGI, type PaketOnizleme } from '../../src/ortak/paket.ts';
import type { Medya, Proje } from '../../src/ortak/proje.ts';

const S = 48000, BAG = { proje: 'p', ad: 'Bölüm', kisi: 'Eren', paket: 'k' };
const kayit = (): Medya => ({ id: crypto.randomUUID(), ad: 'k', konum: { tur: 'proje', yol: `medya/kayit/${crypto.randomUUID()}.wav` }, boy: 1000, sha256: null, tur: 'kayit', ses: { oran: S, kanal: 1, ornekSayisi: S, depo: 'f32' } });
const kur = (): Proje => { const p = bosProje('a', S); return uygula(p, srtEkle(p, ['Ayşe', 'Can', 'Ayşe'].map((konusan, i) => ({ no: i + 1, basMs: i * 2000, sonMs: i * 2000 + 1000, metin: `m${i + 1}`, konusan })))!, 'ileri'); };
const kaydet = (p: Proje, i: number | null, konum = 0): Proje => { const m = kayit(), b = belgeKur(m); return uygula(p, alimYerlestir(p, { medya: m, belge: b, alim: alimKur(m, b), replik: i === null ? null : p.replikler[i]!.id, konum: i === null ? konum : p.replikler[i]!.giris })!, 'ileri'); };
const bagla = (p: Proje): Proje => ({ ...p, ekler: { [PAKET_BAGI]: BAG } });
const oz = (ek: Partial<PaketOnizleme>): PaketOnizleme => ({ kimlik: 'x', tur: 'gidis', dosyaAdi: 'a.resonapaket', projeAdi: '1. Bölüm', kisi: 'Eren', boy: 1, hedef: 'yeni', hedefAdi: null, engel: null, ...ek });
const G = { replik: 24, onun: 9, karakterler: ['Ayşe', 'Fatma'], video: true, yeni: 0, degisen: 0, yeniden: 0, kalkan: 0 }, D = { kayit: 12, ayni: 0, kullanilacak: 0, tekrara: 0, eskiMetin: 0, sahipsiz: 0, yeniReplik: 0 };
const yazi = (ek: Partial<PaketOnizleme>, acik: string | null = null): string[] => paketMetni(oz(ek), acik).satirlar.map(s => s.yazi);

describe('sayı, boy ve ad yazımı', () => {
  it('sayıların eki okunuşuna uyar', () => expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 112, 1000, 1e6].map(sayiEkli).join(' ')).toBe('0’ı 1’i 2’si 3’ü 4’ü 5’i 6’sı 7’si 8’i 9’u 10’u 20’si 30’u 40’ı 50’si 60’ı 70’i 80’i 90’ı 100’ü 112’si 1000’i 1000000’u'));
  it('boy okunur yazılır', () => expect([0, 1500, 48_300_000, 2_340_000_000].map(boyYaz)).toEqual(['1 KB', '2 KB', '48 MB', '2,3 GB']));
  it('çok karakter kısaltılır, tek kişi için kısaltılmaz', () => { expect(adlariYaz(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c, d, e'); expect(adlariYaz(['a', 'b', 'c', 'd', 'e', 'f'])).toBe('a, b, c, d ve 2 karakter daha'); });
  it('paket adı tanınır', () => expect(['a.resonapaket', 'A.RESONAPAKET.ZIP', 'x.zip', 'a.resona', 'a.mp4', 'resonapaket'].map(paketMi)).toEqual([true, true, true, false, false, false]));
  it('kesin paket ile sıradan zip ayrılır', () => expect(['a.resonapaket', 'a.resonapaket.zip', 'x.zip', 'a.mp4'].map(kesinPaketMi)).toEqual([true, true, false, false]));
});

describe('gelen paketin anlatımı', () => {
  it('yeni proje', () => { const m = paketMetni(oz({ gidis: G })); expect(m).toMatchObject({ baslik: 'Eren için paket', proje: '1. Bölüm', dugme: 'Projeyi kur', not: null }); expect(m.satirlar.map(s => s.yazi)).toEqual(['24 replik, 9’u senin (Ayşe, Fatma).', 'Video içinde.']); });
  it('hepsi onunsa ve tek replikse', () => { expect(yazi({ gidis: { ...G, onun: 24, video: false } })).toEqual(['24 replik, hepsi senin (Ayşe, Fatma).']); expect(yazi({ gidis: { ...G, replik: 1, onun: 1, karakterler: [], video: false } })).toEqual(['1 replik, senin.']); });
  it('açık proje kapanacaksa söylenir', () => { expect(paketMetni(oz({ gidis: G }), 'Eski').not).toBe('Açık projen “Eski” kapanır, yaptıkların kayıtlı.'); expect(paketMetni(oz({ hedef: 'acik', gidis: { ...G, yeni: 1 } }), 'Eski').not).toBe('Kayıtlarına dokunulmaz.'); });
  it('güncellemede yalnız olanlar yazılır', () => { const m = paketMetni(oz({ hedef: 'acik', gidis: { ...G, video: false, degisen: 3, yeniden: 2 } })); expect(m.satirlar.map(s => s.yazi)).toEqual(['3 replik değişti.', '2 replik yeniden isteniyor.']); expect(m).toMatchObject({ dugme: 'Projemi güncelle', not: 'Kayıtlarına dokunulmaz.' }); });
  it('değişen yoksa düğme yok', () => expect(paketMetni(oz({ hedef: 'acik', gidis: { ...G, video: false } }))).toMatchObject({ dugme: null, not: null, satirlar: [{ yazi: 'Repliklerin zaten güncel.' }] }));
  it('dönüş', () => { const m = paketMetni(oz({ tur: 'donus', hedef: 'acik', donus: { ...D, kullanilacak: 9, tekrara: 2, ayni: 1 } })); expect(m).toMatchObject({ baslik: 'Eren 12 kayıt gönderdi', dugme: 'Kayıtları ekle' }); expect(m.satirlar.map(s => s.yazi)).toEqual(['9’u yerine konacak, 2’si tekrarlara eklenecek, 1’i sende zaten var.']); });
  it('dönüşte tek tür kayıt', () => { expect(yazi({ tur: 'donus', hedef: 'acik', donus: { ...D, kullanilacak: 12 } })).toEqual(['Hepsi yerine konacak.']); expect(yazi({ tur: 'donus', hedef: 'acik', donus: { ...D, kayit: 1, tekrara: 1 } })).toEqual(['Tekrarlara eklenecek.']); });
  it('eski metin ve sahipsiz uyarısı', () => expect(yazi({ tur: 'donus', hedef: 'baska', donus: { ...D, kullanilacak: 10, eskiMetin: 2, sahipsiz: 1, tekrara: 1 } }).slice(1)).toEqual(['2 kayıt eski metinle okunmuş. Dinleyip denetle.', '1 kaydın repliği projende yok. “Sahipsiz kayıtlar”da duracak.']));
  it('hepsi varsa eklenecek bir şey yok', () => expect(paketMetni(oz({ tur: 'donus', hedef: 'acik', donus: { ...D, ayni: 12 } }))).toMatchObject({ dugme: null, not: null, satirlar: [{ yazi: 'Hepsi sende zaten var.' }] }));
  it('kayıtlar duruyor ama yerinde değilse yerine koymak önerilir', () => {
    const m = (d: object): unknown[] => { const x = paketMetni(oz({ tur: 'donus', hedef: 'acik', donus: { ...D, ...d } })); return [x.dugme, ...x.satirlar.map(s => s.yazi)]; };
    expect(m({ ayni: 12, yenidenKonacak: 12 })).toEqual(['Yerine koy', '12 kayıt sende zaten var ama yerinde değil.']); expect(m({ kayit: 1, ayni: 1, yenidenKonacak: 1 })).toEqual(['Yerine koy', 'Bu kayıt sende zaten var ama yerinde değil.']);
    expect(m({ ayni: 12, yenidenKonacak: 5 })).toEqual(['Yerine koy', 'Hepsi sende zaten var ama 5’i yerinde değil.']); expect(m({ ayni: 12, yenidenKonacak: 0 })).toEqual([null, 'Hepsi sende zaten var.']);
    expect(m({ kullanilacak: 4, ayni: 8, yenidenKonacak: 3 })).toEqual(['Kayıtları ekle', '4’ü yerine konacak, 8’i sende zaten var.', 'Sende olanların 3’ü yerinde değil, yerine konacak.']);
  });
  it('kopya: ne olduğu anlatılır, ayrı proje kurulabilir, odak Vazgeç’te', () => { const m = paketMetni(oz({ kopya: true, gidis: G }), 'Eski'); expect(m).toMatchObject({ dugme: 'Ayrı proje kur', odakVazgecte: true, proje: '1. Bölüm' }); expect(m.satirlar.map(s => s.yazi).join(' ')).toMatch(/bu bilgisayarda da duruyor.*Yönetmensen açmana gerek yok.*Oyuncuysan sana ayrı bir proje kurulur/); expect(m.not).toMatch(/“Eski” kapanır/); expect(paketMetni(oz({ gidis: G })).odakVazgecte).toBeUndefined(); expect(paketMetni(oz({ kopya: true, engel: 'Olmaz.' })).dugme).toBeNull(); });
  it('kendi hazırladığı dönüş paketinde uyarı en üstte, odak Vazgeç’te, ekleme yine açık; eklenecek yoksa uyarı da yok', () => {
    const m = paketMetni(oz({ tur: 'donus', hedef: 'baska', kopya: true, donus: { ...D, kullanilacak: 12 } }), 'Eski'); expect(m).toMatchObject({ dugme: 'Kayıtları ekle', odakVazgecte: true, satirlar: [{ simge: 'uyar', uyari: true, yazi: 'Bu paketi bu bilgisayarda sen hazırladın. Oyuncuysan yönetmenine gönder; yönetmensen kayıtlar öteki projeye eklenir.' }, { yazi: 'Hepsi yerine konacak.' }] }); expect(m.not).toMatch(/“Eski” kapanır/);
    const bos = paketMetni(oz({ tur: 'donus', hedef: 'baska', kopya: true, donus: { ...D, ayni: 12 } })); expect(bos).toMatchObject({ dugme: null, satirlar: [{ yazi: 'Hepsi sende zaten var.' }] }); expect(bos.odakVazgecte).toBeUndefined(); expect(paketMetni(oz({ tur: 'donus', hedef: 'baska', donus: { ...D, kullanilacak: 12 } })).odakVazgecte).toBeUndefined();
  });
  it('engel varsa yalnız ileti', () => { expect(paketMetni(oz({ engel: 'Olmaz.', gidis: G }))).toMatchObject({ dugme: null, not: null, satirlar: [{ yazi: 'Olmaz.' }] }); expect(paketMetni(oz({ tur: 'donus', hedef: 'yok', donus: D })).dugme).toBeNull(); });
});

describe('gönderilecekler', () => {
  it('okunacak karakterler ve sayılar', () => {
    const p = kur(), ayse = p.karakterler[0]!.id;
    expect(okunacaklar(p).map(x => [x.karakter.ad, x.replik])).toEqual([['Ayşe', 2], ['Can', 1]]);
    expect(gidisOzeti(p, new Set([ayse]))).toEqual({ replik: 3, onun: 2, yeniden: 0 });
    expect(gidisOzeti(uygula(p, yenidenIste(p, p.replikler[0]!.id, 'x')!, 'ileri'), new Set([ayse])).yeniden).toBe(1);
  });
  it('kullanılan ve bütün tekrarlar, serbest kayıt, çöp ve sahipsiz', () => {
    let p = kaydet(kaydet(kaydet(kur(), 0), 0), null, 10 * S);
    expect(donusOzeti(p, false)).toEqual({ kayit: 2, boy: 2000, eksik: 2, yeniden: 0 }); expect(donusOzeti(p, true).kayit).toBe(3);
    p = { ...p, alimlar: p.alimlar.map((a, i) => i ? a : { ...a, copte: true }) }; expect(donusOzeti(p, true).kayit).toBe(2);
    p = { ...p, alimlar: p.alimlar.map(a => ({ ...a, replik: null })) }; expect(donusOzeti(p, true).kayit).toBe(0);
  });
  it('yeniden istenen kaydedilmemiş sayılır, sıradaki eksikte çıkar, gerekmeyen sayılmaz', () => {
    let p = kaydet(kur(), 0); p = uygula(p, yenidenIste(p, p.replikler[0]!.id, 'x')!, 'ileri'); p = { ...p, replikler: p.replikler.map((r, i) => i ? { ...r, durum: 'gereksiz' } : r) };
    expect(donusOzeti(p, false)).toMatchObject({ kayit: 1, eksik: 0, yeniden: 1 }); expect(siradakiEksik(sirali(p), null)?.id).toBe(p.replikler[0]!.id);
  });
});

describe('oyuncunun projesi', () => {
  it('bağ yalnız biçimi tamsa okunur', () => { const p = kur(); expect(paketBagi(p)).toBeNull(); expect(paketBagi(bagla(p))).toEqual(BAG); for (const b of [null, [], 'x', { ...BAG, kisi: 3 }]) expect(paketBagi({ ...p, ekler: { [PAKET_BAGI]: b } })).toBeNull(); });
  it('tek karakteri varsa süzgeç ona ayarlanır', () => {
    const p = kur(), ayse = p.karakterler[0]!.id, tek = { ...p, replikler: p.replikler.map(r => r.karakter === ayse ? r : { ...r, durum: 'gereksiz' as const }) };
    expect(oyuncuSuzgeci(tek)).toBeNull(); expect(oyuncuSuzgeci(bagla(tek))).toBe(ayse); expect(oyuncuSuzgeci(bagla(p))).toBeNull();
  });
  it('yeniden istemek yönetmenin kaydedilmiş repliğinde olur', () => { const p = kaydet(kur(), 0); expect(p.replikler.map(r => yenidenIstenir(p, r))).toEqual([true, false, false]); expect(yenidenIstenir(bagla(p), p.replikler[0]!)).toBe(false); });
});

describe('pencerenin akışı', () => {
  let D_: typeof import('../../src/arayuz/durum.ts'), depo: Record<string, string>, cagri: string[];
  const T = { tamam: true, deger: null }, kopru: Record<string, unknown> = {}, bekle = (): Promise<void> => new Promise(c => setTimeout(c, 10)), dosya = (name: string): File => ({ name }) as File, s = () => D_.useArayuz.getState();
  const ver = (kimlik: string, ek: Partial<PaketOnizleme> = {}): void => D_.olayIsle({ t: 'paket', onizleme: oz({ kimlik, gidis: G, ...ek }) });
  const durum = (proje: Proje | null): void => D_.olayIsle({ t: 'durum', durum: { proje, surum: 1, geriAd: null, yineleAd: null, diskte: true, kurtarilan: 0, salt: false } });
  beforeEach(async () => {
    depo = {}; cagri = [];
    vi.stubGlobal('window', globalThis); vi.stubGlobal('localStorage', { getItem: (a: string) => depo[a] ?? null, setItem: (a: string, v: string) => { depo[a] = v; } }); vi.stubGlobal('requestAnimationFrame', () => 0);
    for (const a of Object.keys(kopru)) delete kopru[a];
    kopru['paketBirak'] = async (k: string) => { cagri.push(`bırak ${k}`); return T; }; kopru['paketAl'] = async (k: string) => { cagri.push(`al ${k}`); return { tamam: true, deger: { ileti: 'Tamam.', notlar: [] } }; };
    vi.stubGlobal('resona', new Proxy(kopru, { get: (o, a: string) => a === 'then' ? undefined : o[a] ?? (async () => ({ tamam: true, deger: a === 'sonProjeler' ? [] : null })) }));
    await (await import('../../src/arayuz/kopru.ts')).kopruKur(); D_ = await import('../../src/arayuz/durum.ts');
    durum(null); D_.useArayuz.setState({ paket: null, paketAliniyor: false, paketHatasi: null, uyarilar: [] });
  });
  it('yeni paket öncekinin yerine geçer, önceki bırakılır', async () => { ver('a'); ver('b'); ver('b'); expect(s().paket?.kimlik).toBe('b'); D_.paketKapat(); await bekle(); expect(cagri).toEqual(['bırak a', 'bırak b']); expect(s().paket).toBeNull(); });
  it('onaylanınca alınır, sonuç söylenir; not varsa uyarı kalır', async () => {
    ver('a'); await D_.paketiAl(); expect(cagri).toEqual(['al a']); expect(s().paket).toBeNull(); expect(s().uyarilar.at(-1)).toMatchObject({ duzey: 'bilgi', ileti: 'Tamam.' });
    kopru['paketAl'] = async () => ({ tamam: true, deger: { ileti: 'Tamam.', notlar: ['Bir kayıt bozuk.'] } }); ver('b'); await D_.paketiAl(); expect(s().uyarilar.at(-1)).toMatchObject({ duzey: 'uyari', ileti: 'Tamam. Bir kayıt bozuk.' });
  });
  it('alınırken gelen paket geri çevrilir, kapatmak işlemez, hata pencerede kalır', async () => {
    let bitir = (_: unknown): void => {}; kopru['paketAl'] = () => new Promise(c => { bitir = c; });
    ver('a'); const is = D_.paketiAl(); await bekle(); ver('b'); D_.paketKapat(); expect(s().paket?.kimlik).toBe('a'); expect(cagri).toEqual(['bırak b']);
    D_.olayIsle({ t: 'aktar', oran: 1, bitti: true }); bitir({ tamam: false, kod: 'yerYok', ileti: 'Diskte yer yok.' }); await is;
    expect(s()).toMatchObject({ paketAliniyor: false, paketHatasi: 'Diskte yer yok.', mesgul: null }); expect(s().uyarilar.some(u => u.duzey === 'hata')).toBe(false);
  });
  it('engelli paket alınmaz', async () => { ver('a', { engel: 'Olmaz.' }); await D_.paketiAl(); expect(cagri).toEqual([]); });
  it('birlikte bırakılan paketler sırayla açılır, paket olmayan sırayı durdurmaz', async () => {
    kopru['birakilanProje'] = async (d: File) => { if (d.name === 'x.zip') return { tamam: false, kod: 'zip', ileti: 'Önce çıkar.' }; ver(d.name); return { tamam: false, kod: 'vazgecildi', ileti: '' }; };
    await D_.paketleriBirak(['1.resonapaket', 'x.zip', '2.resonapaket'].map(dosya)); expect(s()).toMatchObject({ paket: { kimlik: '1.resonapaket' }, paketSirada: 2 });
    D_.paketKapat(); await bekle(); expect(s()).toMatchObject({ paket: { kimlik: '2.resonapaket' }, paketSirada: 0 }); expect(s().uyarilar.map(u => u.ileti)).toEqual(['Önce çıkar.']);
  });
  it('yazılan metin paket açılırken durur, onaylanınca önce o kaydedilir; kaydedilemezse paket alınmaz', async () => {
    const p = kur(); let olsun = true;
    kopru['uygula'] = async () => { cagri.push('yaz'); return olsun ? T : { tamam: false, kod: 'x', ileti: 'Yazılamadı.' }; };
    durum(p); D_.duzenlemeAc(p.replikler[0]!); D_.taslakKoy({ metin: 'Yeni' }); ver('a'); await bekle(); expect(s().duzenlenen?.metin).toBe('Yeni'); expect(cagri).toEqual([]);
    olsun = false; await D_.paketiAl(); expect(cagri).toEqual(['yaz']); expect(s()).toMatchObject({ paketAliniyor: false, duzenlenen: { metin: 'Yeni' } }); expect(s().paketHatasi).toMatch(/kaydedilemedi/);
    olsun = true; await D_.paketiAl(); expect(cagri).toEqual(['yaz', 'yaz', 'al a']);
  });
  it('kayıt sürerken bırakılan dosya ve gelen paket görünür uyarıyla geri çevrilir', async () => {
    durum(kur()); D_.useArayuz.setState({ kayit: { durum: 'kayitta', kalanSn: 0, replik: null, iz: null, izAdi: 'İz', bas: 0 } }); await D_.dosyalariBirak([dosya('a.resonapaket')]); expect(s().uyarilar).toMatchObject([{ duzey: 'uyari', konu: 'dosya', ileti: 'Kayıt sürerken dosya eklenmez. Önce kaydı durdur.' }]);
    ver('a'); await bekle(); expect(s().paket).toBeNull(); expect(cagri).toEqual(['bırak a']); expect(s().uyarilar.at(-1)).toMatchObject({ duzey: 'uyari', konu: 'dosya' }); D_.useArayuz.setState({ kayit: { ...s().kayit, durum: 'yok' } });
  });
  it('açılışta açılamayan klasörün hatası sonraki dosyada kalkar', async () => { kopru['birakilanProje'] = async () => ({ tamam: false, kod: 'yok', ileti: 'Proje değil.' }); await D_.projeBirak(dosya('bos')); expect(s().uyarilar).toHaveLength(1); D_.dosyaUyarisiSil(); expect(s().uyarilar).toEqual([]); });
  it('yazılmış istek notu paket hazırlanmadan önce projeye girer; kaydedilemezse paket hazırlanmaz', async () => {
    const p = kaydet(kur(), 0), r = p.replikler[0]!; let olsun = true;
    kopru['uygula'] = async () => { await bekle(); cagri.push('yaz'); return olsun ? T : { tamam: false, kod: 'x', ileti: 'Yazılamadı.' }; }; kopru['gidisPaketi'] = async () => { cagri.push('paket'); return T; };
    durum(p); D_.istekNotuAc(r); D_.istekNotuKoy('daha hızlı'); D_.aktarAc('gidis'); expect(D_.proje()!.replikler[0]).toMatchObject({ durum: 'yeniden', yenidenNedeni: 'daha hızlı' }); await D_.gidisAl({ kisi: 'E', karakterler: [], video: false }); expect(cagri).toEqual(['yaz', 'paket']);
    olsun = false; durum(null); durum(p); cagri.length = 0; D_.istekNotuAc(r); D_.istekNotuKoy('x'); await D_.gidisAl({ kisi: 'E', karakterler: [], video: false }); expect(cagri).toEqual(['yaz']); expect(s().istekNotu?.not).toBe('x'); expect(s().aktar).toMatchObject({ calisiyor: false, sonuc: { tamam: false } });
  });
  it('istek notu: yer değişince kaydolur, boş ya da dokunulmamış not istek yapmaz, düğme boş notla da ister', async () => {
    const p = kaydet(kur(), 0), r = p.replikler[0]!, durumu = (): string => { const q = D_.proje()!.replikler[0]!; return `${q.durum}:${q.yenidenNedeni ?? ''}`; }, bas = (): void => { durum(null); durum(p); D_.replikSec(r); D_.istekNotuAc(r); };
    kopru['uygula'] = async () => { cagri.push('yaz'); await bekle(); return T; };
    bas(); D_.istekNotuKoy('hızlı'); D_.replikSec(p.replikler[1]!); expect(durumu()).toBe('yeniden:hızlı'); expect(s().istekNotu).toBeNull(); await bekle();
    bas(); D_.istekNotuKoy('  '); D_.replikSec(p.replikler[1]!); expect(durumu()).toBe('kaydedildi:'); bas(); D_.istekNotuKoy('hızlı'); D_.istekNotuBirak(); D_.replikSec(p.replikler[1]!); expect(durumu()).toBe('kaydedildi:');
    bas(); D_.useArayuz.setState({ ekran: 'duzelt', secili: new Set([p.klipler[0]!.id]) }); expect(s().istekNotu).not.toBeNull(); D_.istekNotuKoy('yavaş'); D_.useArayuz.setState({ secili: new Set() }); expect(durumu()).toBe('yeniden:yavaş'); expect(s().istekNotu).toBeNull(); await bekle();
    bas(); await D_.taslagiYaz(true); expect(cagri).toHaveLength(3);
  });
  it('oyuncunun süzgeci açılışta kendine ayarlanır, “hepsi” seçilirse öyle hatırlanır', () => {
    const p = kur(), ayse = p.karakterler[0]!.id, tek = bagla({ ...p, replikler: p.replikler.map(r => r.karakter === ayse ? r : { ...r, durum: 'gereksiz' as const }) });
    durum(tek); expect(s()).toMatchObject({ karakter: ayse, replik: tek.replikler[0]!.id }); D_.karakterSec(null); durum(null); durum(tek); expect(s().karakter).toBeNull();
    const bos = bagla({ ...p, id: crypto.randomUUID(), replikler: [], karakterler: [] }); durum(null); durum(bos); expect(s().karakter).toBeNull(); durum({ ...tek, id: bos.id }); expect(s().karakter).toBe(ayse);
  });
});
