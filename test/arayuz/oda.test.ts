import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { alimKur, alimYerlestir, belgeKur, srtEkle, uygula } from '../../src/cekirdek/islemler.ts';
import { baglantiSozu, davetKirp, gelmeyen, gorulmeYaz, kisiHali, odaBasligi, odaDugmesi, odaIsareti, odaNotlari, odaTazele } from '../../src/arayuz/mantik/oda.ts';
import type { OdaDurumu, OdaKisisi } from '../../src/ortak/oda.ts';
import type { Medya, Proje } from '../../src/ortak/proje.ts';

const S = 48000;
const kisi = (ek: Partial<OdaKisisi> = {}): OdaKisisi => ({ uye: 'a', ad: 'Ayşe', ben: false, yonetmen: false, bagli: true, sonGorulme: null, kayitta: false, karakterler: [], tamam: 0, toplam: 0, yolda: 0, ...ek });
const oda = (ek: Partial<OdaDurumu> = {}): OdaDurumu => ({ proje: 'p', yonetmen: false, sunucu: 'oda.ornek.test', baglanti: 'bagli', neden: null, sorun: null, kisiler: [kisi({ uye: 'y', yonetmen: true }), kisi(), kisi({ uye: 'b', bagli: false })], giden: { sayi: 0, oran: null }, gelen: { sayi: 0, oran: null, bekler: false }, video: null, videoDegisti: false, degisiklik: 0, kendiliginden: true, replikler: {}, ...ek });
const yazi = (ek: Partial<OdaDurumu>): string => odaDugmesi(oda(ek)).yazi;

describe('oda yazıları', () => {
  it('düğmede ilk uyan yazılır', () => {
    const hepsi: Partial<OdaDurumu> = { neden: 'kapandi', baglanti: 'bitti', sorun: 'kota', giden: { sayi: 3, oran: null }, gelen: { sayi: 2, oran: null, bekler: false }, video: { yon: 'gelen', oran: 0.389 }, degisiklik: 14 };
    expect(yazi(hepsi)).toBe('Oda kapandı'); expect(yazi({ ...hepsi, neden: 'atildin' })).toBe('Odadan çıkarıldın'); expect(yazi({ ...hepsi, neden: 'baskaYerde' })).toBe('Oda durdu');
    expect(yazi({ ...hepsi, baglanti: 'koptu' })).toBe('Odada sorun var'); expect(yazi({ ...hepsi, baglanti: 'koptu', sorun: null })).toBe('Bağlantı yok · 3'); expect(yazi({ baglanti: 'koptu' })).toBe('Bağlantı yok'); expect(yazi({ ...hepsi, baglanti: 'baglaniyor', sorun: null })).toBe('Bağlanılıyor…');
    const b: Partial<OdaDurumu> = { ...hepsi, baglanti: 'bagli', sorun: null };
    expect(yazi(b)).toBe('14 değişiklik bekliyor'); expect(yazi({ ...b, degisiklik: 0 })).toBe('3 kayıt gidiyor'); expect(yazi({ ...b, degisiklik: 0, yonetmen: true })).toBe('2 kayıt geliyor'); expect(yazi({ ...b, degisiklik: 0, giden: { sayi: 0, oran: null }, gelen: { sayi: 0, oran: null, bekler: false } })).toBe('Video geliyor, %38');
    expect(yazi({ video: { yon: 'giden', oran: 1 } })).toBe('Video gidiyor, %100'); expect(yazi({})).toBe('Oda: 2 / 3 bağlı'); expect(yazi({ kendiliginden: false, giden: { sayi: 3, oran: null } })).toBe('3 kayıt gönderilmedi'); expect(odaDugmesi(oda({ kendiliginden: false, giden: { sayi: 3, oran: null } })).renk).toBe('is'); expect(yazi({ kendiliginden: false, giden: { sayi: 3, oran: 0 } })).toBe('3 kayıt gidiyor');
  });
  it('seslendirilen söz yalnız bağlantıyla değişir', () => { const bagli = [{}, { degisiklik: 3 }, { giden: { sayi: 2, oran: 0.5 } }, { video: { yon: 'gelen' as const, oran: 0.3 } }, { sorun: 'kota' as const }].map(e => baglantiSozu(oda(e))); expect(new Set(bagli).size).toBe(1); expect(baglantiSozu(oda({ baglanti: 'koptu', giden: { sayi: 4, oran: null } }))).toBe('Bağlantı yok'); });
  it('başlık', () => { expect(odaBasligi(oda())).toBe('Oda · 2 / 3 bağlı'); expect(odaBasligi(oda({ baglanti: 'koptu' }))).toBe('Oda · Bağlantı yok'); });
  it('düğmenin kısa yazısı', () => { const kisa = (e: Partial<OdaDurumu>): string | undefined => odaDugmesi(oda(e)).kisa; expect([kisa({}), kisa({ degisiklik: 14 }), kisa({ kendiliginden: false, giden: { sayi: 3, oran: null } }), kisa({ video: { yon: 'gelen', oran: 0.38 } }), kisa({ baglanti: 'koptu' })]).toEqual(['Oda 2 / 3', '14 gönderilmedi', '3 gönderilmedi', 'Video %38', undefined]); });
  it('görülme saatinin eki okunuşa uyar', () => {
    const an = new Date(2026, 11, 31, 23, 59), g = (s: number, d: number, gun = 31): string | null => gorulmeYaz(new Date(2026, 11, gun, s, d).toISOString(), an);
    expect([g(18, 40), g(18, 41), g(9, 30), g(12, 5), g(12, 50), g(20, 0), g(13, 0), g(18, 26), g(18, 40, 30)]).toEqual(['Bugün 18.40’ta bağlıydı', 'Bugün 18.41’de bağlıydı', 'Bugün 09.30’da bağlıydı', 'Bugün 12.05’te bağlıydı', 'Bugün 12.50’de bağlıydı', 'Bugün 20.00’de bağlıydı', 'Bugün 13.00’te bağlıydı', 'Bugün 18.26’da bağlıydı', '30.12 18.40’ta bağlıydı']); expect(gorulmeYaz('bozuk')).toBeNull();
  });
  it('kişinin hali', () => { expect(kisiHali(kisi({ kayitta: true, yolda: 2 }), true)).toBe('Kayıt yapıyor'); expect(kisiHali(kisi({ yolda: 2 }), true)).toBe('2 kayıt yolda'); expect(kisiHali(kisi(), true)).toBe('Bağlı'); expect(kisiHali(kisi({ bagli: false }), true)).toBe('Daha bağlanmadı'); expect(kisiHali(kisi({ kayitta: true }), false)).toBe(''); });
  it('notlar', () => {
    expect(odaNotlari(oda())).toEqual([]); expect(odaNotlari(oda({ baglanti: 'koptu', giden: { sayi: 3, oran: null } }))).toEqual([{ yazi: 'İnternet gelince kendiliğinden bağlanır. Kaydetmeye devam edebilirsin, 3 kaydın sırada.', uyari: true, isler: ['dene'] }]);
    expect(odaNotlari(oda({ baglanti: 'bitti', neden: 'atildin', giden: { sayi: 1, oran: null } }))[0]!.isler).toEqual(['gonder', 'kaldir']); expect(odaNotlari(oda({ baglanti: 'bitti', neden: 'kapandi' }))[0]!.isler).toEqual(['kaldir']); expect(odaNotlari(oda({ baglanti: 'bitti', neden: 'baskaYerde' }))[0]!.isler).toEqual(['dene']);
    expect(odaNotlari(oda({ yonetmen: true, gelen: { sayi: 2, oran: null, bekler: true } }))[0]!.yazi).toBe('Gelen kayıtlar işin bitince eklenecek.');
  });
  it('anahtar açılamazsa iki rolde de çıkış var, eski sürümde bağ sildirilmez', () => {
    const not = (neden: OdaDurumu['neden'], ek: Partial<OdaDurumu> = {}) => odaNotlari(oda({ baglanti: 'bitti', neden, ...ek }))[0]!, giden = { sayi: 2, oran: null };
    expect(not('anahtarYok', { yonetmen: true })).toEqual({ yazi: 'Bu bilgisayar odanın anahtarını açamadı. Odayı kaldır, sonra yeni oda aç.', uyari: true, isler: ['kaldir'] });
    expect(not('anahtarYok')).toEqual({ yazi: 'Bu bilgisayar odanın anahtarını açamadı. Odayı kaldır, sonra davetle yeniden katıl.', uyari: true, isler: ['kaldir'] });
    expect(not('anahtarYok', { giden }).isler).toEqual(['gonder', 'kaldir']); expect(not('eskiSurum').isler).toEqual([]); expect(not('eskiSurum', { giden }).isler).toEqual(['gonder']);
  });
  it('sorun notu role göre yazılır', () => {
    const not = (sorun: OdaDurumu['sorun'], yonetmen: boolean) => odaNotlari(oda({ sorun, yonetmen }))[0]!;
    expect(not('kota', true).yazi).toBe('Odadaki yer doldu. Gelen kayıtlar alındıkça açılır.'); expect(not('kota', false).yazi).toBe('Odadaki yer doldu. Yönetmen gelen kayıtları alınca açılır.');
    expect(not('gonderilemedi', true)).toEqual({ yazi: 'Bir dosya oyunculara gönderilemedi. “Oyuncuya gönder…” ile paket yap.', uyari: true, isler: [] }); expect(not('gonderilemedi', false).isler).toEqual(['gonder']); expect(not('yer', true)).toEqual(not('yer', false));
  });
  it('seçili karakterlerin repliği kalmadıysa söylenir', () => {
    const ben = (ek: Partial<OdaKisisi>, o: Partial<OdaDurumu> = {}): number => odaNotlari(oda({ kisiler: [kisi({ ben: true, ...ek })], ...o })).length;
    expect(odaNotlari(oda({ kisiler: [kisi({ ben: true, karakterler: ['k'] })] }))).toEqual([{ yazi: 'Seçtiğin karakterlerin repliği kalmadı. “Karakterlerim…”den yeniden seç.', uyari: true, isler: [] }]);
    expect([ben({ karakterler: ['k'], toplam: 1 }), ben({}), ben({ karakterler: ['k'] }, { yonetmen: true }), ben({ karakterler: ['k'] }, { baglanti: 'baglaniyor' })]).toEqual([0, 0, 0, 0]);
  });
  it('uzun sohbetten son davet alınır', () => {
    const sohbet = 'laf '.repeat(1100); expect(davetKirp(`resona1 ESKI ${sohbet} RESONA1 YENI`)).toBe('RESONA1 YENI'); expect(davetKirp(`RESONA1 ESKI ${sohbet} Reso-\nna1 YENI`)).toBe('Reso-\nna1 YENI');
    expect(davetKirp(`${sohbet} RESONA1 YENI ${sohbet}`)).toMatch(/^RESONA1 YENI laf/); expect(davetKirp(`${sohbet} RESONA1 YENI ${sohbet}`)).toHaveLength(4000); expect(davetKirp(sohbet)).toBe(sohbet.slice(0, 4000)); expect(davetKirp('Merhaba RESONA1 KOD')).toBe('Merhaba RESONA1 KOD');
  });
  it('gelmeyen kayıt sayısı', () => { expect(gelmeyen(oda({ yonetmen: true, kisiler: [kisi({ yolda: 2 }), kisi({ yolda: 1 })] }))).toBe(3); expect(gelmeyen(oda({ yonetmen: true }))).toBe(0); });
  it('replik işareti yeniden isteğini ezmez', () => { expect(odaIsareti('gitti', 'tik')).toEqual(['tik', 'Gitti, yönetmen daha almadı']); expect(odaIsareti('yolda', 'bos')).toEqual(['asagi', 'Kaydedildi, yolda']); expect(odaIsareti('gitti', 'yeniden')).toBeNull(); expect(odaIsareti('bekliyor', 'bos')).toBeNull(); expect(odaIsareti(undefined, 'tik')).toBeNull(); });
  it('aynı kalan parçalar aynı nesne kalır', () => { const a = oda({ replikler: { x: 'gitti' } }), b = odaTazele(a, oda({ replikler: { x: 'gitti' }, degisiklik: 2 })), c = odaTazele(b, oda({ replikler: { x: 'yonetmende' } })); expect(b.replikler).toBe(a.replikler); expect(b.kisiler).toBe(a.kisiler); expect(b.degisiklik).toBe(2); expect(c.replikler).not.toBe(b.replikler); });
});

describe('oda olayları', () => {
  let D: typeof import('../../src/arayuz/durum.ts'), p: Proje, surum = 0;
  const cagrilar: string[] = [], T = { tamam: true, deger: null }, al = () => D.useArayuz.getState();
  const bildir = (q: Proje | null): void => D.olayIsle({ t: 'durum', durum: { proje: q, surum: ++surum, geriAd: null, yineleAd: null, diskte: true, kurtarilan: 0, salt: false } });
  const geldi = (i: number): void => { const m: Medya = { id: crypto.randomUUID(), ad: 'k', konum: { tur: 'proje', yol: `medya/kayit/${crypto.randomUUID()}.wav` }, boy: 1000, sha256: null, tur: 'kayit', ses: { oran: S, kanal: 1, ornekSayisi: S, depo: 'f32' } }, b = belgeKur(m), r = p.replikler[i % p.replikler.length]!; p = uygula(p, alimYerlestir(p, { medya: m, belge: b, alim: alimKur(m, b), replik: r.id, konum: r.giris })!, 'ileri'); bildir(p); };
  const metin = (i: number, m: string): void => { p = { ...p, replikler: p.replikler.map((r, n) => n === i ? { ...r, metin: m, surum: r.surum + 1 } : r) }; bildir(p); };
  beforeEach(async () => {
    vi.stubGlobal('window', globalThis); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }); vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('resona', new Proxy({}, { get: (_, a: string) => a === 'then' ? undefined : async () => { cagrilar.push(a); return { ...T, deger: a === 'sonProjeler' ? [] : null }; } }));
    await (await import('../../src/arayuz/kopru.ts')).kopruKur(); D = await import('../../src/arayuz/durum.ts');
    bildir(null); D.useArayuz.setState({ duzenlenen: null, uyarilar: [], odaPencere: null }); cagrilar.length = 0;
    const b = bosProje('a', S); p = uygula(b, srtEkle(b, ['Ayşe', 'Can', 'Ayşe'].map((konusan, i) => ({ no: i + 1, basMs: i * 2000, sonMs: i * 2000 + 1000, metin: `m${i + 1}`, konusan })))!, 'ileri'); bildir(p); D.replikSec(p.replikler[0]!);
  });

  it('OS25: 200 kayıt art arda gelirken uyarı oluşmaz, seçim ve yazılan metin kalır', () => {
    D.olayIsle({ t: 'oda', oda: oda({ yonetmen: true }) }); D.replikSec(p.replikler[1]!); D.duzenlemeAc(p.replikler[1]!); D.taslakKoy({ metin: 'yazmakta olduğum' });
    const once = al(); for (let i = 0; i < 200; i++) { D.olayIsle({ t: 'oda', oda: oda({ yonetmen: true, gelen: { sayi: 200 - i, oran: null, bekler: false } }) }); geldi(i); }
    const s = al(); expect(p.alimlar).toHaveLength(200); expect(s.uyarilar).toEqual(once.uyarilar); expect(s.replik).toBe(once.replik); expect(s.secili).toBe(once.secili); expect(s.imlec).toBe(once.imlec); expect(s.duzenlenen).toEqual(once.duzenlenen); expect(s.duzenlenen?.metin).toBe('yazmakta olduğum'); expect(s.metniDegisen).toBeNull();
  });
  it('oyuncuda okunan repliğin metni dışarıdan değişirse bir kez söylenir', () => {
    metin(0, 'odasız'); expect(al().metniDegisen).toBeNull(); D.olayIsle({ t: 'oda', oda: oda() });
    metin(1, 'başkası'); expect(al().metniDegisen).toBeNull(); metin(0, 'yeni'); expect(al().metniDegisen).toBe(p.replikler[0]!.id); expect(al().uyarilar).toEqual([]);
    D.replikSec(p.replikler[1]!); expect(al().metniDegisen).toBeNull(); D.olayIsle({ t: 'oda', oda: oda({ yonetmen: true }) }); metin(1, 'yine'); expect(al().metniDegisen).toBeNull();
  });
  it('oda açılınca ya da katılınca liste bir kez açılır, sonra kullanıcınındır', async () => {
    for (const [ac, acik] of [[() => D.odayaBasla([]), false], [() => D.odayiAc({ ad: 'S', video: false, sunucuKodu: null }), true]] as const) { D.tercihKoy({ odaAcik: !acik }); await ac(); expect(al().odaAcik).toBe(acik); }
    D.tercihKoy({ odaAcik: false }); D.olayIsle({ t: 'oda', oda: oda() }); D.olayIsle({ t: 'oda', oda: oda({ baglanti: 'koptu' }) }); expect(al().odaAcik).toBe(false);
    D.tercihKoy({ odaAcik: true }); D.odaPenceresiAc({ tur: 'ayril' }); D.olayIsle({ t: 'oda', oda: null }); bildir(null); expect(al().odaAcik).toBe(true);
  });
  it('listenin hâli hatırlanır, eski panel ayarı zarar vermez', async () => {
    const depo: Record<string, string> = { 'resona.gorunum': JSON.stringify({ paneller: { giris: 'ince', oda: 'acik' }, boylar: { sag: 300, oda: 260 } }) }; vi.stubGlobal('localStorage', { getItem: (a: string) => depo[a] ?? null, setItem: (a: string, v: string) => { depo[a] = v; } });
    const yukle = async () => { vi.resetModules(); return import('../../src/arayuz/durum.ts'); }, Y = await yukle(), s = Y.useArayuz.getState();
    expect(s.odaAcik).toBe(false); expect(s.paneller).toEqual({ replikler: 'acik', giris: 'ince', alimlar: 'acik', ozellikler: 'acik' }); expect(s.boylar).toEqual({ sag: 300 });
    Y.tercihKoy({ odaAcik: true }); expect(depo['resona.gorunum']).not.toMatch(/"oda"/); expect((await yukle()).useArayuz.getState().odaAcik).toBe(true); vi.resetModules();
  });
  it('oda bitince liste ve odaya bağlı soru kapanır, katılma penceresi kalır', () => {
    D.olayIsle({ t: 'oda', oda: oda() }); D.odaPenceresiAc({ tur: 'ayril' }); D.olayIsle({ t: 'oda', oda: null }); expect(al()).toMatchObject({ oda: null, odaPencere: null });
    D.odaPenceresiAc({ tur: 'katil' }); D.olayIsle({ t: 'oda', oda: null }); expect(al().odaPencere).toEqual({ tur: 'katil' }); bildir(null); expect(al()).toMatchObject({ oda: null, odaPencere: { tur: 'katil' } });
  });
  it('bağlantı değişmesi uyarı üretmez', () => { for (const baglanti of ['baglaniyor', 'bagli', 'koptu', 'bagli', 'bitti'] as const) D.olayIsle({ t: 'oda', oda: oda({ baglanti }) }); expect(al().uyarilar).toEqual([]); });
  it('karakter değişince liste yeni karakterleri gösterir, paket sonra uyarlansa da', async () => {
    const [ayse, can] = p.karakterler.map(k => k.id) as [string, string]; D.olayIsle({ t: 'oda', oda: oda() }); D.karakterSec(ayse); expect(al()).toMatchObject({ karakter: ayse, replik: p.replikler[0]!.id });
    p = { ...p, replikler: p.replikler.map(r => r.karakter === can ? { ...r, durum: 'gereksiz' as const } : r) }; bildir(p);
    await D.odaKarakterleri([can]); expect(al()).toMatchObject({ karakter: can, replik: p.replikler[1]!.id });
    p = { ...p, replikler: p.replikler.map(r => ({ ...r, durum: r.karakter === can ? 'bos' as const : 'gereksiz' as const })) }; bildir(p); expect(al()).toMatchObject({ karakter: can, replik: p.replikler[1]!.id });
    await D.odaKarakterleri([ayse, can]); expect(al()).toMatchObject({ karakter: null, replik: p.replikler[1]!.id });
    D.karakterSec(ayse); await D.odayaBasla([can]); expect(al().karakter).toBe(can); await D.odayaBasla(['yok']); expect(al().karakter).toBe(can);
  });
  it('OS26: odasız projede oda çağrısı yapılmaz', () => { geldi(0); metin(0, 'x'); expect(al()).toMatchObject({ oda: null, odaPencere: null, metniDegisen: null }); expect(cagrilar.filter(a => a.startsWith('oda'))).toEqual([]); });
});
