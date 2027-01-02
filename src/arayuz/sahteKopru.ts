import { DERTLER, type AktarSonu, type AygitBilgisi, type DonusNoktasi, type Durum, type EfektBilgisi, type EfektParametresi, type Islem, type KopruApi, type KopruOlay, type ProjeOzeti, type SesDurumu, type Sonuc } from '../ortak/sozlesme.ts';
import { PAKET_BAGI, YENIDEN_ISTEGI, type PaketOnizleme, type PaketSonucu } from '../ortak/paket.ts';
import type { Medya, Proje, Replik } from '../ortak/proje.ts';
import { bosProje } from '../cekirdek/bosProje.ts';
import { guzelAyar, islenmisBelgeKur, islenmisKoy, type IslenmisSes } from '../cekirdek/guzellestir.ts';
import { alimDinleme, alimKur, alimYerlestir, belgeKur, farkIslemi, sesEkle, srtEkle, uygula, videoEkle } from '../cekirdek/islemler.ts';
import { srtOku } from '../cekirdek/srt.ts';
import * as durumParcasi from './durum.ts';
import { paketMi } from './mantik/paket.ts';
import { projeUzunlugu } from './mantik/replik.ts';
import { sahteOda } from './sahteOda.ts';

const ORAN = 48000, VIDEO_SN = 40;
const REPLIKLER: [number, number, string, string][] = [
  [2.1, 4.6, 'Nehir', 'Fenerin ışığı neden yanmıyor?'], [5, 8.4, 'Rıza Kaptan', 'Yirmi yıldır ilk kez karanlık. Hız kes, kızım.'], [9, 11.2, 'Sarp', 'Motor ısınıyor, fazla zorlamayalım!'],
  [12.4, 16.6, 'Telsiz', 'Martı Yedi, burası liman. Konumunuzu bildirin.'], [17, 20.3, 'Nehir', 'Liman, Martı Yedi. Kayalıkların iki mil batısındayız.'], [20.9, 24.2, 'Telsiz', 'Anlaşıldı. Fırtına size doğru dönüyor, acele edin.'],
  [25.4, 28.6, 'Mualla', 'Ben size bu gece denize çıkmayın demiştim.'], [29, 31.4, 'Rıza Kaptan', 'Dedin, Mualla. Her gece diyorsun.'], [32.2, 33.6, 'Sarp', 'Kapak sıkışmış!'], [33.9, 35.6, 'Nehir', 'Levyeyi ver, çabuk!'],
  [36.4, 39, 'Sarp', 'Al. Parmaklarına dikkat et. Bu kapak otuz yıldır açılmadı, içeride ne olduğunu da kimse bilmiyor.'],
];
const srtZaman = (sn: number): string => { const m = Math.round(sn * 1000), i = (n: number): string => String(n).padStart(2, '0'); return `${i(Math.floor(m / 3600000))}:${i(Math.floor(m / 60000) % 60)}:${i(Math.floor(m / 1000) % 60)},${String(m % 1000).padStart(3, '0')}`; };
const ORNEK_SRT = REPLIKLER.map(([a, b, k, m], i) => `${i + 1}\n${srtZaman(a)} --> ${srtZaman(b)}\n${k}: ${m}\n`).join('\n');

const tamam: Sonuc = { tamam: true, deger: null };
const hata = (kod: string, ileti: string): Sonuc<never> => ({ tamam: false, kod, ileti });
const bekle = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));
const simdi = (): number => performance.timeOrigin + performance.now();
const medya = (ad: string, tur: Medya['tur'], kare: number, kanal: number, ek: Partial<Medya> = {}): Medya => ({ id: crypto.randomUUID(), ad, konum: { tur: 'proje', yol: `medya/${tur}/${crypto.randomUUID()}.wav` }, boy: kare * kanal * 4 + 80, sha256: null, tur, ses: { oran: ORAN, kanal, ornekSayisi: kare, depo: 'f32' }, ...ek });

const param = (kimlik: string, ad: string, birim: string, enaz: number, encok: number, varsayilan: number, secenekler: string[] = [], tur: EfektParametresi['tur'] = secenekler.length ? 'secim' : 'sayi'): EfektParametresi => ({ kimlik, ad, birim, enaz, encok, varsayilan, tur, duzeltme: false, secenekler });
const efekt = (kimlik: string, ad: string, grup: string, ...parametreler: EfektParametresi[]): EfektBilgisi => ({ kimlik, ad, grup, yetenek: ['canli', 'parca'], parametreler });
const EFEKTLER: EfektBilgisi[] = [
  efekt('bas-tiz', 'Bas ve tiz', 'Renk ver', param('bas', 'Bas', 'dB', -30, 30, 0), param('tiz', 'Tiz', 'dB', -30, 30, 0), param('kazanc', 'Kazanç', 'dB', -30, 30, 0)),
  efekt('gurultu-kapisi', 'Gürültü kapısı', 'Dengele', param('bag', 'Kanal bağı', '', 0, 1, 0, ['Kanallar birlikte', 'Her kanal ayrı']), param('esik', 'Eşik', 'dB', -96, -6, -40), param('azaltma', 'Kapalıyken azaltma', 'dB', -100, 0, -24), param('birakma', 'Bırakma', 'ms', 10, 4000, 100)),
  efekt('klasik-suzgec', 'Alçak ve yüksek geçiren', 'Renk ver', param('tur', 'Süzgeç türü', '', 0, 2, 0, ['Butterworth', 'Chebyshev I', 'Chebyshev II']), param('yon', 'Yön', '', 0, 1, 0, ['Alçak geçiren', 'Yüksek geçiren']), param('derece', 'Derece', '', 1, 10, 1, [], 'tam'), param('frekans', 'Kesim frekansı', 'Hz', 10, 20000, 1000)),
  efekt('kompresor', 'Kompresör', 'Dengele', param('esik', 'Eşik', 'dB', -60, 0, -12), param('makyaj', 'Çıkış kazancı', 'dB', -30, 30, 9), param('oran', 'Oran', ':1', 1, 100, 4)),
  efekt('limiter', 'Sınırlayıcı', 'Dengele', param('esik', 'Eşik', 'dB', -30, 0, -6), param('tavan', 'Tavan', 'dB', -30, 0, -1)),
];

type Senaryo = Partial<Omit<PaketOnizleme, 'kimlik'>>;
const GIDIS = { replik: 11, onun: 3, karakterler: ['Nehir'], video: true, yeni: 0, degisen: 0, yeniden: 0, kalkan: 0 }, DONUS = { kayit: 0, ayni: 0, kullanilacak: 0, tekrara: 0, eskiMetin: 0, sahipsiz: 0, yeniReplik: 0 };
const PAKETLER: Record<string, Senaryo> = {
  gidis: { gidis: GIDIS },
  guncel: { hedef: 'acik', hedefAdi: 'Tuz Rotası, bölüm 3', gidis: { ...GIDIS, video: false, yeni: 1, degisen: 3, yeniden: 2, kalkan: 1 } },
  guncelAyni: { hedef: 'acik', hedefAdi: 'Tuz Rotası, bölüm 3', gidis: { ...GIDIS, video: false } },
  donus: { tur: 'donus', hedef: 'acik', hedefAdi: 'Tuz Rotası, bölüm 3', donus: { ...DONUS, kayit: 12, kullanilacak: 9, tekrara: 2, ayni: 1 } },
  donusUyarili: { tur: 'donus', hedef: 'baska', hedefAdi: 'Tuz Rotası, bölüm 2', donus: { ...DONUS, kayit: 27, kullanilacak: 15, tekrara: 4, ayni: 5, eskiMetin: 2, sahipsiz: 3, yeniReplik: 1 } },
  donusAyni: { tur: 'donus', hedef: 'acik', hedefAdi: 'Tuz Rotası, bölüm 3', donus: { ...DONUS, kayit: 12, ayni: 12 } },
  donusYerinde: { tur: 'donus', hedef: 'acik', hedefAdi: 'Tuz Rotası, bölüm 3', donus: { ...DONUS, kayit: 12, ayni: 12, yenidenKonacak: 12 } },
  donusKarisik: { tur: 'donus', hedef: 'acik', hedefAdi: 'Tuz Rotası, bölüm 3', donus: { ...DONUS, kayit: 12, kullanilacak: 4, ayni: 8, yenidenKonacak: 3 } },
  kopya: { kopya: true, gidis: GIDIS },
  donusKopya: { tur: 'donus', kopya: true, hedef: 'baska', hedefAdi: 'Tuz Rotası, bölüm 3', donus: { ...DONUS, kayit: 3, kullanilacak: 3 } },
  engel: { tur: 'donus', hedef: 'yok', engel: 'Bu kayıtların projesi bu bilgisayarda bulunamadı. Paketi projeyi hazırlayan kişi açmalı.' },
  uzun: { projeAdi: 'Karşılaştırabileceklerinizdenmişçesine uzun adlı bir belgesel dizisinin on ikinci bölümü', kisi: 'Şükriye Hanımefendi’nin Büyük Oğlu Çağrı', dosyaAdi: 'Karşılaştırabileceklerinizdenmişçesine uzun adlı bir belgesel dizisinin on ikinci bölümü - Şükriye için.resonapaket', gidis: { ...GIDIS, replik: 1240, onun: 312, karakterler: ['Nehir', 'Rıza Kaptan', 'Sarp', 'Telsiz', 'Mualla', 'Liman Görevlisi', 'Kalabalık'] } },
};
export function sahteKopru(): KopruApi {
  const paketler: { birakilan: string[]; alinan: string[]; ayar: unknown; secilen: string | null; hata: string | null; notlar: string[]; sureMs: number; ver(ad: string): string } = { birakilan: [], alinan: [], ayar: null, secilen: null, hata: null, notlar: [], sureMs: 700, ver: ad => { const kimlik = crypto.randomUUID(), dosyaAdi = 'Tuz Rotası, bölüm 3 - Eren.resonapaket'; acikPaketler.set(kimlik, ad); yay({ t: 'paket', onizleme: { kimlik, tur: 'gidis', dosyaAdi, projeAdi: 'Tuz Rotası, bölüm 3', kisi: 'Eren', boy: 48_300_000, hedef: 'yeni', hedefAdi: null, engel: null, ...PAKETLER[ad] } }); return kimlik; } }, acikPaketler = new Map<string, string>();
  const sahte = { paketler, guzelHata: false, guzelNotlar: [] as string[], lufs: -14.3, tepeDb: -1, karsi: null as unknown, vazgec: false, ses: (ek: Partial<SesDurumu>): void => { ses = { ...ses, ...ek }; yay({ t: 'ses', ses }); }, proje: () => proje };
  const dinleyenler = new Set<(o: KopruOlay) => void>(), yay = (o: KopruOlay): void => { for (const f of dinleyenler) f(o); };
  let proje: Proje | null = null, surum = 0, geri: Islem[] = [], ileri: Islem[] = [], anahtar = 0, konum = 0;
  let calan: ReturnType<typeof setInterval> | null = null, kayit: { replik: string | null; iz: string | null; bas: number; konum: number; on: number; sayac: ReturnType<typeof setInterval> } | null = null;
  const son: ProjeOzeti[] = [['Tuz Rotası, bölüm 3', 0, 24, 21, 0], ['Tuz Rotası, bölüm 2', 1, 31, 31, 0], ['Kısa film: Merdiven', 5, 45, 12, 2], ['Kitap tanıtımı', 11, 3, 3, 0]].map(([ad, gun, replik, t, kurtarilan], i) => ({ kimlik: `sahte-${i}`, ad: ad as string, yol: `C:\\Belgeler\\Resona\\${ad}`, degisti: new Date(Date.now() - (gun as number) * 86400000).toISOString(), replik: replik as number, tamam: t as number, kurtarilan: kurtarilan as number }));
  const aygit = (id: string, ad: string, yon: 'giris' | 'cikis', ek: Partial<AygitBilgisi> = {}): AygitBilgisi => ({ id, ad, yon, varsayilan: false, kip: 'paylasimli', oran: 48000, kanal: 1, bluetooth: false, ...ek });
  let ses: SesDurumu = {
    hazir: true, hata: null, girisAciliyor: false, cikisAciliyor: false, girisKoptu: false, cikisKoptu: false, giris: 'g1', cikis: 'c1', girisKip: 'paylasimli', girisOran: 48000, aygitOrani: 48000, projeOrani: 48000, girisKanallar: [0], girisKanalSayisi: 1, asio: null, windowsOner: false, girisDuzeyi: { db: 34, enAz: 0, enCok: 60, adim: 1 },
    girisler: [aygit('g1', 'Mikrofon (NT1 5th Gen)', 'giris', { varsayilan: true }), aygit('g2', 'Kulaklık mikrofonu (WH-1000XM4)', 'giris', { bluetooth: true, oran: 16000 }), aygit('NT1 5th Gen ASIO Driver', 'NT1 5th Gen ASIO Driver', 'giris', { kip: 'asio', oran: 0, kanal: 0 }), aygit('NT1 5th Gen (Float) ASIO Driver', 'NT1 5th Gen (Float) ASIO Driver', 'giris', { kip: 'asio', oran: 0, kanal: 0 })],
    cikislar: [aygit('c1', 'Kulaklık (Realtek)', 'cikis', { varsayilan: true, kanal: 2 }), aygit('c2', 'Hoparlör (Realtek)', 'cikis', { kanal: 2 })],
  };
  const noktalar: (DonusNoktasi & { proje: Proje })[] = [];
  const durum = (): Durum => ({ proje, surum, geriAd: geri.at(-1)?.ad ?? null, yineleAd: ileri.at(-1)?.ad ?? null, diskte: true, kurtarilan: anahtar, salt: false });
  let sus = false;
  const bildir = (): void => { if (sus) return; surum++; yay({ t: 'durum', durum: durum() }); };
  const isle = (i: Islem | null): Sonuc => {
    if (!proje || !i) return hata('gecersiz', 'Bu değişiklik yapılamadı.');
    proje = uygula(proje, i, 'ileri'); geri.push(i); ileri = []; bildir();
    return tamam;
  };
  const videoKoy = (ad: string): void => {
    const v = medya(ad, 'video', 1, 2, { boy: 214_000_000, video: { en: 1920, boy: 1080, hiz: { pay: 24000, payda: 1001 }, kareSayisi: null } }), s = medya(ad, 'acilmis', VIDEO_SN * ORAN, 2, { uretim: { islem: 'sesAc', kaynaklar: [v.id], param: {} } });
    delete v.ses;
    isle(videoEkle(proje!, v, VIDEO_SN * ORAN)); isle(sesEkle(proje!, s, belgeKur(s), 'Özgün ses', 'kilavuz', 0));
  };
  const alimKoy = (replik: string | null, kare: number, yer: number, iz: string | null = null, dosyaBas = 0): void => {
    const m = medya('kayıt', 'kayit', kare, 1, { kayit: { zaman: new Date().toISOString(), olculenOran: ORAN, bosluklar: [], yarim: false } }), b = belgeKur(m);
    isle(alimYerlestir(proje!, { medya: m, belge: b, alim: alimKur(m, b, { dosyaBas, dosyaBoy: kare - dosyaBas }), replik, konum: yer + dosyaBas, iz }));
  };
  const srtKoy = (b: Uint8Array): Sonuc => { const { satirlar, uyarilar } = srtOku(b); for (const u of uyarilar.slice(0, 2)) yay({ t: 'uyari', duzey: 'uyari', ileti: u }); return satirlar.length ? isle(srtEkle(proje!, satirlar)) : hata('bos', 'Bu dosyada altyazı satırı bulunamadı.'); };
  const paketVer = (dosya: string): Sonuc => {
    if (/\.zip$/i.test(dosya) && !/\.resonapaket\.zip$/i.test(dosya)) return hata('zip', `“${dosya}” sıkıştırılmış bir dosya. Önce zip’i klasöre çıkar.`);
    paketler.ver(Object.keys(PAKETLER).find(a => dosya.toLowerCase().startsWith(`${a.toLowerCase()}.`)) ?? (proje ? 'donus' : 'gidis'));
    return hata('vazgecildi', '');
  };
  const oyuncuProjesi = (kisi: string, onunkiler: readonly string[] = ['Nehir'], odadan = false): void => {
    const kaynak = crypto.randomUUID();
    proje = { ...bosProje('Tuz Rotası, bölüm 3', ORAN), ekler: { [PAKET_BAGI]: { proje: kaynak, ad: 'Tuz Rotası, bölüm 3', kisi, paket: crypto.randomUUID() } } };
    geri = []; ileri = []; anahtar = 0; sus = true;
    if (!odadan) videoKoy('sahne.mp4');
    srtKoy(new TextEncoder().encode(ORNEK_SRT));
    const onun = new Set(proje.karakterler.filter(k => onunkiler.includes(k.ad)).map(k => k.id));
    if (!odadan) alimKoy(proje.replikler[0]!.id, 3 * ORAN, 2 * ORAN);
    proje = { ...proje, replikler: proje.replikler.map((r, i): Replik => !onun.has(r.karakter) ? { ...r, durum: 'gereksiz' } : i || odadan ? r : { ...r, durum: 'yeniden', yenidenNedeni: 'daha kızgın oku', ekler: { ...r.ekler, [YENIDEN_ISTEGI]: crypto.randomUUID() } }) };
    sus = false; geri = []; bildir();
  };
  const oda = sahteOda({
    yay, proje: () => proje, projeKoy: p => { proje = p; bildir(); }, oyuncuKur: (kisi, l) => { durdur(); proje = null; bildir(); oyuncuProjesi(kisi, l, true); },
    videoKoy: () => { if (!proje) return; const n = geri.length; sus = true; videoKoy('sahne.mp4'); geri.length = n; sus = false; bildir(); }, kayitKoy: id => { const r = proje?.replikler.find(x => x.id === id), n = geri.length; if (!r) return; sus = true; alimKoy(id, r.cikis - r.giris, r.giris); geri.length = n; sus = false; bildir(); },
  });
  Object.assign(window, { __durum: durumParcasi, __sahte: Object.assign(sahte, { oda: oda.sahte, son }) });
  const durdur = (): void => { if (calan) clearInterval(calan); calan = null; };
  const calis = (k: number, son?: number): void => {
    durdur(); konum = k;
    const bas = simdi() + 200;
    calan = setInterval(() => { const t = simdi(); if (t < bas || !proje) return; konum = Math.round(k + ((t - bas) * ORAN) / 1000); if (!kayit && konum > (son ?? projeUzunlugu(proje))) { durdur(); yay({ t: 'saat', caliyor: false, konum: projeUzunlugu(proje), anMs: t }); return; } yay({ t: 'saat', caliyor: true, konum, anMs: t }); }, 33);
  };
  const zarf = (t: number, tohum: number): number => { const s = Math.sin(t * 2.1 + tohum) * Math.sin(t * 5.3 + tohum * 1.7), h = Math.abs(Math.sin(t * 11 + tohum * 3)); return Math.max(0.02, s > -0.25 ? 0.15 + h * 0.55 : 0.02); };
  const tohum = (s: string): number => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) / 40;
  durumParcasi.useArayuz.setState({ dertler: DERTLER.map(d => d.kimlik) });
  setInterval(() => {
    if (!calan || !proje) return;
    const t = konum / ORAN, izler = proje.izler.map((_, i) => zarf(t, i + 1) * 0.6);
    yay({ t: 'miksOlcer', izler, ana: [Math.max(...izler), Math.max(...izler)], kisma: Object.fromEntries(proje.izler.map((z, i) => [z.id, z.efektler.map(e => !e.acik ? 0 : e.tur === 'kompresor' ? -Math.max(0, izler[i]! * 22 - 3) : e.tur === 'gurultu-kapisi' ? (izler[i]! < 0.05 ? -24 : 0) : null)])) });
  }, 50);
  let guzelIs: { id: string; dur: boolean } | null = null;
  const guzelYap = async (is: { id: string; dur: boolean }, klipler: string[], ayar: Parameters<KopruApi['guzellestir']>[1]): Promise<void> => {
    const bitti = (ek: { vazgecildi?: true; ileti?: string }): void => { guzelIs = null; yay({ t: 'guzel', is: is.id, klipler, oran: ek.ileti || ek.vazgecildi ? 0 : 1, bitti: true, ...ek, ...(sahte.guzelNotlar.length && !ek.ileti && !ek.vazgecildi ? { notlar: sahte.guzelNotlar } : {}) }); };
    for (let i = 1; i <= 24; i++) { await bekle(90); if (is.dur || !proje) return bitti({ vazgecildi: true }); if (sahte.guzelHata && i === 12) return bitti({ ileti: 'Ses işlenemedi. Kaydın duruyor.' }); yay({ t: 'guzel', is: is.id, klipler, oran: i / 24, bitti: false }); }
    const p = proje!, istenen = new Set(klipler), hamlar = new Set(p.klipler.flatMap(k => istenen.has(k.id) && k.kaynak.tur === 'belge' ? [k.kaynak.belge] : []));
    const l = p.belgeler.filter(b => hamlar.has(b.id)).flatMap((b): IslenmisSes[] => {
      const ham = p.medya.find(m => m.id === b.kanallar[0]?.[0]?.medya);
      if (!ham?.ses) return [];
      const m = medya('işlenmiş', 'islenmis', ham.ses.ornekSayisi, ham.ses.kanal, { uretim: { islem: 'guzellestir', kaynaklar: [ham.id], param: { lufsHam: -26, lufs: -19 } } });
      return [{ hamBelge: b.id, medya: m, belge: islenmisBelgeKur(b, m) }];
    });
    const y = isle(islenmisKoy(p, klipler, l, ayar));
    bitti(y.tamam ? {} : { ileti: y.ileti });
  };
  setInterval(() => { const t = performance.now() / 1000, z = zarf(t, 1) * 0.6; yay({ t: 'olcer', tepe: [z], rms: [z / 3], kirpma: false }); }, 33);

  let aktarDur = false;
  const yazar = (son: AktarSonu): Sonuc => {
    aktarDur = false;
    void (async () => {
      for (let i = 0; i <= 20; i++) {
        if (aktarDur) return yay({ t: 'aktar', oran: 0, bitti: true, vazgecildi: true });
        yay({ t: 'aktar', oran: i / 20, bitti: false, ...(son.toplam ? { toplam: son.toplam, dosya: Math.min(son.toplam, Math.floor(i / 20 * son.toplam) + 1) } : {}) });
        await bekle(80);
      }
      yay({ t: 'aktar', oran: 1, bitti: true, ...son });
    })();
    return tamam;
  };
  return {
    sonProjeler: async () => [...son],
    yeniProje: async (ad, video = null) => { await bekle(150); if (video === 'sec' && sahte.vazgec) return hata('vazgecildi', ''); oda.kapandi(); proje = bosProje(ad, ORAN); geri = []; ileri = []; anahtar = 0; bildir(); if (video) { await bekle(300); videoKoy(video === 'sec' ? 'sahne.mp4' : video.name); } return tamam; },
    projeAc: async k => {
      if (k === null && paketler.secilen !== null) { await bekle(100); return paketVer(`${paketler.secilen}.resonapaket`); }
      const o = son.find(p => p.kimlik === k) ?? son[0]!;
      oda.kapandi(); proje = bosProje(o.ad, ORAN); geri = []; ileri = []; anahtar = o.kurtarilan;
      proje = { ...proje, id: `00000000-0000-4000-8000-00000000000${o.kimlik.at(-1)}` };
      sus = true; videoKoy('sahne.mp4'); srtKoy(new TextEncoder().encode(ORNEK_SRT));
      proje.replikler.forEach((r, i) => { if (i === 8) return; for (let n = 0; n < (i % 3) + 1; n++) alimKoy(r.id, r.cikis - r.giris + ORAN * (0.6 + n * 0.1), Math.max(0, r.giris - ORAN * 0.2)); });
      sus = false; geri = []; bildir();
      return tamam;
    },
    istenenProje: async () => tamam, birakilanProje: async d => paketMi(d.name) ? (await bekle(100), paketVer(d.name)) : tamam, surum: async () => '0.0.0', kaynakAc: async () => tamam,
    projeKapat: async () => { durdur(); oda.kapandi(); proje = null; geri = []; ileri = []; bildir(); return tamam; },
    kapanisHazir: async () => tamam,
    uygula: async i => { await bekle(15); return isle(i); },
    geriAl: async () => { const i = geri.pop(); if (i && proje) { proje = uygula(proje, i, 'geri'); ileri.push(i); bildir(); } return tamam; },
    yinele: async () => { const i = ileri.pop(); if (i && proje) { proje = uygula(proje, i, 'ileri'); geri.push(i); bildir(); } return tamam; },
    noktaKoy: async ad => { if (proje) noktalar.unshift({ ad, zaman: new Date().toISOString(), kimlik: crypto.randomUUID(), oto: false, proje }); return { tamam: true, deger: true }; },
    noktalar: async () => noktalar.map(({ ad, zaman, kimlik, oto }) => ({ ad, zaman, kimlik, oto })),
    noktayaDon: async k => { const n = noktalar.find(x => x.kimlik === k); if (!n || !proje) return hata('yok', 'Bu dönüş noktası bulunamadı.'); const i = farkIslemi(proje, n.proje, `“${n.ad}” noktasına dön`); return i ? isle(i) : tamam; },
    dosyaEkle: async tur => { await bekle(400); if (sahte.vazgec) return hata('vazgecildi', ''); if (tur === 'srt') return srtKoy(new TextEncoder().encode(ORNEK_SRT)); if (tur === 'video') videoKoy('sahne.mp4'); else { const m = medya('muzik.wav', 'iceAlinan', 30 * ORAN, 2); isle(sesEkle(proje!, m, belgeKur(m), 'Müzik', 'muzik', konum)); } return tamam; },
    birakilan: async (d, yeniIz = false) => { await bekle(200); if (paketMi(d.name)) return paketVer(d.name); if (/\.srt$/i.test(d.name)) return srtKoy(new Uint8Array(await d.arrayBuffer())); if (/\.mp4$/i.test(d.name)) { videoKoy(d.name); return tamam; } if (/\.wav$/i.test(d.name)) { const m = medya(d.name, 'iceAlinan', 5 * ORAN, 1); return isle(sesEkle(proje!, m, belgeKur(m), d.name.replace(/\.wav$/i, ''), 'diger', 0, yeniIz)); } return hata('tur', `${d.name} eklenemedi. MP4, SRT ya da WAV dosyası bırak.`); },
    videoAdresi: async () => ({ tamam: true, deger: { adres: '/__deneme.mp4', en: 1920, boy: 1080, hiz: { pay: 24000, payda: 1001 }, sureSn: VIDEO_SN, basSn: 0, durgunSn: null } }),
    tepeler: async (belge, _k, bas, sonu, sutun) => { await bekle(20); const f = new Float32Array(sutun * 2), t0 = tohum(belge), a = (sonu - bas) / sutun; for (let i = 0; i < sutun; i++) { const z = zarf((bas + i * a) / ORAN, t0) * (0.75 + 0.25 * Math.sin(i * 1.7)); f[i * 2] = -z * 0.9; f[i * 2 + 1] = z; } return { tamam: true, deger: f }; },
    sesDurumu: async () => ses,
    girisSec: async (id, kip) => { const a = ses.girisler.find(g => g.id === id) ?? ses.girisler[0]!; ses = { ...ses, giris: a.id, girisKip: kip, aygitOrani: a.oran || 48000, girisOran: 48000, girisKanallar: [0], girisKanalSayisi: kip === 'asio' ? 2 : a.kanal, asio: kip === 'asio' ? { aygitOrani: 48000, arabellek: 256, oneri: 144, gecikmeKare: 340, bicim: 'Float32LSB', kanalSayisi: 2, kanalAdlari: ['Input 1', 'Input 2'] } : null, windowsOner: false }; yay({ t: 'ses', ses }); return tamam; },
    cikisSec: async id => { ses = { ...ses, cikis: id }; yay({ t: 'ses', ses }); return tamam; },
    girisKanal: async girisKanallar => { ses = { ...ses, girisKanallar }; yay({ t: 'ses', ses }); return tamam; },
    surucuPaneli: async () => tamam,
    girisDuzeyKoy: async db => { ses = { ...ses, girisDuzeyi: ses.girisDuzeyi && { ...ses.girisDuzeyi, db } }; yay({ t: 'ses', ses }); return tamam; },
    aygitYenile: async () => { await bekle(300); ses = { ...ses, hazir: true, hata: null, girisKoptu: false, cikisKoptu: false }; yay({ t: 'ses', ses }); return tamam; },
    alimDinle: async a => { const d = proje && alimDinleme(proje, a); if (!d) return hata('yok', 'Bu kayıt çalınamadı.'); calis(d.bas, d.son); return { tamam: true, deger: { bas: d.bas, son: d.son } }; },
    cal: async k => { calis(k); return tamam; },
    sar: async (k, hiz) => { if (hiz > 0) { calis(k); return tamam; } durdur(); konum = 0; yay({ t: 'saat', caliyor: false, konum, anMs: simdi() }); return tamam; },
    tara: async () => tamam,
    provaBasla: async (replik, k, sn, iz) => { calis(k - Math.max(0.5, sn) * ORAN); for (let n = sn; n >= 0; n--) setTimeout(() => { if (calan) yay({ t: 'kayit', durum: n ? 'geriSayim' : 'kayitta', prova: true, replik, iz, kare: 0, kalanSn: n }); }, 200 + (sn - n) * 1000); return tamam; },
    wavAktar: async (_bit, youtube) => yazar({ dosyaAdi: `${proje?.ad}.wav`, lufs: youtube ? -14 : sahte.lufs, tepeDb: sahte.tepeDb }), videoAktar: async youtube => yazar({ dosyaAdi: `${proje?.ad}.mp4`, lufs: youtube ? -14 : sahte.lufs, tepeDb: sahte.tepeDb }),
    sesxAktar: async () => yazar({ dosyaAdi: `${proje?.ad}.sesx`, klasorVar: true }),
    gidisPaketi: async a => { paketler.ayar = a; return yazar({ dosyaAdi: `${proje?.ad} - ${a.kisi} için.resonapaket`, klasorVar: true }); }, donusPaketi: async a => { paketler.ayar = a; return yazar({ dosyaAdi: `${proje?.ad} - ${a.kisi} kayıtları.resonapaket`, klasorVar: true }); },
    paketAl: async (kimlik): Promise<Sonuc<PaketSonucu>> => {
      const ad = acikPaketler.get(kimlik);
      await bekle(paketler.sureMs);
      if (ad === undefined) return hata('yok', 'Paketi yeniden aç.');
      if (paketler.hata) return hata('paket', paketler.hata);
      acikPaketler.delete(kimlik); paketler.alinan.push(ad);
      if (PAKETLER[ad]?.hedef === undefined) { oda.kapandi(); oyuncuProjesi('Eren'); }
      return { tamam: true, deger: { ileti: PAKETLER[ad]?.tur === 'donus' ? `${PAKETLER[ad].donus?.yenidenKonacak ?? 9} kayıt yerine kondu.` : 'Proje hazır. Repliklerini kaydetmeye başlayabilirsin.', notlar: paketler.notlar } };
    },
    paketBirak: async kimlik => { const ad = acikPaketler.get(kimlik); if (ad) paketler.birakilan.push(ad); acikPaketler.delete(kimlik); return tamam; },
    ...oda.api,
    izleriAyir: async a => yazar({ klasorAdi: `${proje?.ad} - izler`, toplam: a.izler.length }), aktarVazgec: async () => { aktarDur = true; return tamam; },
    efektler: async () => ({ liste: EFEKTLER, hata: null }), karsilastir: async k => { sahte.karsi = k; return tamam; }, guzelVazgec: async is => { if (guzelIs?.id === is) guzelIs.dur = true; return tamam; },
    guzellestir: async (klipler, ayar) => {
      if (guzelIs) return hata('mesgul', 'Zaten bir ses işleniyor.');
      const is = guzelIs = { id: crypto.randomUUID(), dur: false };
      void guzelYap(is, klipler, ayar);
      return { tamam: true, deger: is.id };
    },
    sesimiDinle: async klipler => {
      await bekle(900);
      const iz = proje?.klipler.find(k => k.id === klipler[0])?.iz, i = proje?.izler.findIndex(z => z.id === iz) ?? 0, z = proje?.izler[i];
      return { tamam: true, deger: i % 3 === 0 && !(z && guzelAyar(z)) ? { dertler: [], emin: true, ileti: 'Belirgin bir sorun bulamadım.' } : { dertler: i % 3 === 1 ? ['idare', 'banyo', 'vizilti'] : ['roket'], emin: i % 3 === 1, ileti: '' } };
    },
    ayirYeri: async sec => ({ tamam: true, deger: sec ? 'Masaüstü' : 'Projenin klasörü' }), ayirAc: async () => tamam,
    dur: async () => { durdur(); yay({ t: 'saat', caliyor: false, konum, anMs: simdi() }); return tamam; },
    kayitBasla: async (replik, k, sn, iz = null) => {
      kayit = { replik, iz, bas: 0, konum: k, on: 0, sayac: 0 as never };
      const benim = kayit;
      void (async () => {
        const on = Math.max(0.5, sn); benim.on = Math.round((replik ? on - 0.5 : on) * ORAN);
        calis(k - on * ORAN); benim.konum = k - on * ORAN; benim.bas = simdi() + 200;
        for (let n = sn; n > 0; n--) { yay({ t: 'kayit', durum: 'geriSayim', replik, iz, kare: 0, kalanSn: n }); await bekle(1000); if (kayit !== benim) return; }
        let onceki = 0;
        benim.sayac = setInterval(() => { const kare = Math.max(0, Math.round(((simdi() - benim.bas) * ORAN) / 1000)), t: number[] = []; for (; onceki + 256 <= kare; onceki += 256) { const z = zarf(onceki / ORAN, 3); t.push(-z, z); } yay({ t: 'kayit', durum: 'kayitta', replik, iz, bas: benim.konum, kare, tepeler: t }); }, 100);
      })();
      return tamam;
    },
    kayitDur: async () => {
      const k = kayit; kayit = null;
      if (!k) return tamam;
      clearInterval(k.sayac);
      const kare = k.bas ? Math.round(((simdi() - k.bas) * ORAN) / 1000) : 0;
      durdur(); yay({ t: 'saat', caliyor: false, konum, anMs: simdi() });
      await bekle(150);
      const gecerli = k.sayac !== (0 as never) && kare > 0;
      if (gecerli) { alimKoy(k.replik, kare, k.konum, k.iz, Math.min(kare - 1, k.on)); oda.kaydedildi(k.replik); }
      yay({ t: 'kayit', durum: 'bitti', replik: k.replik, kare: gecerli ? kare : 0 });
      return tamam;
    },
    dinle: f => { dinleyenler.add(f); return () => dinleyenler.delete(f); },
  };
}
