import { ODA_SINIR, type OdaDurumu, type OdaKatilimi, type OdaKisisi, type OdaKurulumu, type OdaReplikHali } from '../ortak/oda.ts';
import type { Kimlik, Proje } from '../ortak/proje.ts';
import type { KopruApi, KopruOlay, Sonuc } from '../ortak/sozlesme.ts';
import { paketBagi } from '../cekirdek/paket.ts';
import { okunacaklar } from './mantik/paket.ts';
import { sirali, tamamMi } from './mantik/replik.ts';

const SUNUCU = 'oda.ornek.test';
export const ODA_HATALARI = {
  davetYok: '', davetBozuk: 'Davet eksik kopyalanmış. İletinin tamamını kopyalayıp yeniden yapıştır.', kodBozuk: 'Sunucu kodu eksik ya da yanlış. Tamamını kopyalayıp yeniden yapıştır.', katilimKapali: 'Bu davetin süresi dolmuş. Yönetmenden yenisini iste.', yok: 'Bu oda kapatılmış.', dolu: 'Oda dolu. Yönetmene haber ver.',
  ulasilamadi: 'Sunucuya ulaşılamadı. İnternetini denetle, yeniden dene.', yetki: 'Sunucu bu kodu kabul etmedi. Kodu yeniden yapıştır.', benim: 'Bu odayı sen açtın.', surum: 'Bu oda daha yeni bir Resona istiyor. Önce Resona’yı güncelle.', replikYok: 'Projede henüz replik yok. Önce altyazıyı ekle.',
  paketYok: 'Yönetmen daha replikleri göndermedi. Biraz sonra yeniden dene.', baskaOda: 'Bu proje zaten bir odada.', buyuk: 'Video 6 GB’tan büyük. Daha küçük bir kopya ekle ya da videosuz aç.', rol: 'Bunu yalnız yönetmen yapabilir.',
};
type HataKodu = keyof typeof ODA_HATALARI;
type OdaCagrisi = Extract<keyof KopruApi, `oda${string}`>;
type Ek = Partial<Omit<OdaDurumu, 'proje'>>;
const tamam: Sonuc = { tamam: true, deger: null };
const bekle = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms));
const uye = (n: number): string => n.toString(16).padStart(32, '0');
const once = (saat: number): string => new Date(Date.now() - saat * 3600000).toISOString();
const bugun = (): string => { const t = new Date(); t.setHours(0, 1, 0, 0); return t.toISOString(); };
const kisi = (n: number, ad: string, ek: Partial<OdaKisisi> = {}): OdaKisisi => ({ uye: uye(n), ad, ben: false, yonetmen: false, bagli: true, sonGorulme: once(0), kayitta: false, karakterler: [], tamam: 0, toplam: 0, yolda: 0, ...ek });
const OYUNCULAR = (): OdaKisisi[] => [kisi(2, 'Ayşe', { kayitta: true, tamam: 12, toplam: 40 }), kisi(3, 'Can', { tamam: 7, toplam: 18, yolda: 2 }), kisi(4, 'Eren', { tamam: 3, toplam: 9 }), kisi(5, 'Ayşe (2)', { tamam: 11, toplam: 11 }), kisi(6, 'Mert', { bagli: false, sonGorulme: bugun(), tamam: 4, toplam: 22 }), kisi(7, 'Zeynep', { bagli: false, sonGorulme: null })];
const KALABALIK = (): OdaKisisi[] => Array.from({ length: 15 }, (_, i) => kisi(i + 2, i === 3 ? 'Şükriye Hanımefendi’nin Büyük Oğlu Çağrı' : `Oyuncu ${i + 1}`, { bagli: i % 3 !== 2, sonGorulme: once(26 * (i + 1)), kayitta: i === 0, yolda: i === 1 ? 128 : 0, tamam: i * 71, toplam: 1240 }));
const SENARYOLAR: Record<string, Ek> = {
  bagli: {}, baglaniyor: { baglanti: 'baglaniyor' }, koptu: { baglanti: 'koptu' }, koptuKayitli: { baglanti: 'koptu', giden: { sayi: 3, oran: null } },
  degisiklik: { degisiklik: 14 }, videoDegisti: { videoDegisti: true }, ikisi: { degisiklik: 14, videoDegisti: true }, gidiyor: { giden: { sayi: 2, oran: 0.4 } }, elle: { kendiliginden: false, giden: { sayi: 3, oran: null } }, elleBos: { kendiliginden: false },
  geliyor: { gelen: { sayi: 3, oran: 0.2, bekler: false } }, bekler: { gelen: { sayi: 2, oran: null, bekler: true } }, videoGeliyor: { video: { yon: 'gelen', oran: 0.38 } }, videoGidiyor: { video: { yon: 'giden', oran: 0.38 } },
  kota: { sorun: 'kota' }, yer: { sorun: 'yer' }, gonderilemedi: { sorun: 'gonderilemedi' }, sorunKoptu: { sorun: 'gonderilemedi', baglanti: 'koptu', giden: { sayi: 3, oran: null } },
  kapandi: { baglanti: 'bitti', neden: 'kapandi' }, kapandiKayitli: { baglanti: 'bitti', neden: 'kapandi', giden: { sayi: 3, oran: null } }, atildin: { baglanti: 'bitti', neden: 'atildin' }, atildinKayitli: { baglanti: 'bitti', neden: 'atildin', giden: { sayi: 3, oran: null } },
  eskiSurum: { baglanti: 'bitti', neden: 'eskiSurum' }, anahtarYok: { baglanti: 'bitti', neden: 'anahtarYok' }, baskaYerde: { baglanti: 'bitti', neden: 'baskaYerde' },
};

export interface OdaCevresi { yay(o: KopruOlay): void; proje(): Proje | null; projeKoy(p: Proje): void; oyuncuKur(kisi: string, karakterler: readonly string[]): void; videoKoy(): void; kayitKoy(replik: Kimlik): void }
export interface SahteOda {
  kurulum: OdaKurulumu; pano: 'var' | 'yok' | 'bozuk'; katilim: OdaKatilimi; sureMs: number; adimMs: number; videoMs: number; kopya: number; cagrilar: string[]; hatalar: Partial<Record<OdaCagrisi, HataKodu>>; durum(): OdaDurumu | null;
  ver(ad: string, yonetmen?: boolean): void; kalabalik(): void; koy(ek: Ek | null): void; metinDegistir(no: number, metin: string): void; kayitGeldi(n: number): Promise<void>;
}
export function sahteOda(c: OdaCevresi) {
  let oda: OdaDurumu | null = null, bitis = 0;
  const yay = (): void => c.yay({ t: 'oda', oda: structuredClone(oda) });
  const koy = (ek: Ek | null): void => { oda = ek && oda ? { ...oda, ...ek } : null; yay(); };
  const kur = (yonetmen: boolean, ad: string, digerleri: OdaKisisi[], karakterler: Kimlik[] = []): OdaDurumu => {
    const p = c.proje()!, benimki = p.replikler.filter(r => karakterler.includes(r.karakter)), ben = kisi(yonetmen ? 1 : 9, ad, { ben: true, yonetmen, karakterler, tamam: benimki.filter(tamamMi).length, toplam: benimki.length });
    return { proje: p.id, yonetmen, sunucu: SUNUCU, baglanti: 'bagli', neden: null, sorun: null, kisiler: yonetmen ? [ben, ...digerleri] : [kisi(1, 'Yönetmen Selin', { yonetmen: true }), ...digerleri.slice(0, 2), ben], giden: { sayi: 0, oran: null }, gelen: { sayi: 0, oran: null, bekler: false }, video: null, videoDegisti: false, degisiklik: 0, kendiliginden: true, replikler: {} };
  };
  const isaretler = (yonetmen: boolean): Record<Kimlik, OdaReplikHali> => { const p = c.proje()!, l = sirali(p).filter(r => r.durum !== 'gereksiz'); return Object.fromEntries(yonetmen ? l.filter((_, i) => i % 4 === 1).map(r => [r.id, 'yolda' as const]) : l.filter(tamamMi).map((r, i) => [r.id, (['bekliyor', 'gitti', 'yonetmende'] as const)[i % 3]!])); };
  const benim = (): Kimlik[] => { const p = c.proje()!; return [...new Set(p.replikler.filter(r => r.durum !== 'gereksiz').map(r => r.karakter))]; };
  const isaretle = (id: Kimlik, hal: OdaReplikHali, giden: number): void => { if (oda) koy({ replikler: { ...oda.replikler, [id]: hal }, giden: { sayi: Math.max(0, oda.giden.sayi + giden), oran: null } }); };
  const videoYolla = async (yon: 'gelen' | 'giden'): Promise<void> => {
    const no = ++bitis;
    for (let i = 0; i <= 100; i++) { if (no !== bitis || !oda) return; koy({ video: { yon, oran: i / 100 } }); await bekle(sahte.videoMs / 100); }
    if (yon === 'gelen') c.videoKoy();
    koy({ video: null });
  };
  const hali = (id: Kimlik): OdaReplikHali | undefined => oda?.replikler[id];
  const gonder = async (id: Kimlik): Promise<void> => { await bekle(sahte.adimMs); if (hali(id) !== 'bekliyor') return; isaretle(id, 'gitti', -1); await bekle(sahte.adimMs); if (hali(id) === 'gitti') isaretle(id, 'yonetmende', 0); };
  const sahte: SahteOda = {
    kurulum: { sunucu: null, ad: '', video: false, videoUyarisi: false }, pano: 'yok', katilim: { proje: 'Tuz Rotası, bölüm 3', karakterler: [], secili: [] }, sureMs: 400, adimMs: 600, videoMs: 4000, kopya: 0, cagrilar: [], hatalar: {}, durum: () => oda, koy,
    ver: (ad, yonetmen = c.proje() !== null && paketBagi(c.proje()!) === null) => { const ek = SENARYOLAR[ad]; if (!ek || !c.proje()) throw new Error(`Senaryo yok: ${ad}`); bitis++; oda = { ...kur(yonetmen, yonetmen ? 'Yönetmen Selin' : 'Eren', yonetmen ? OYUNCULAR() : OYUNCULAR().slice(0, 2), yonetmen ? [] : benim()), replikler: isaretler(yonetmen), ...ek }; yay(); },
    kalabalik: () => { oda = kur(true, 'Yönetmen Selin', KALABALIK()); yay(); },
    metinDegistir: (no, metin) => { const p = c.proje(); if (p) c.projeKoy({ ...p, replikler: p.replikler.map(r => r.no === no ? { ...r, metin, surum: r.surum + 1 } : r) }); },
    kayitGeldi: async n => { for (let i = 0; i < n; i++) { const p = c.proje(); if (!p || !oda) return; koy({ gelen: { sayi: n - i, oran: null, bekler: false } }); c.kayitKoy(sirali(p)[i % p.replikler.length]!.id); if (i % 20 === 19) await bekle(0); } koy({ gelen: { sayi: 0, oran: null, bekler: false } }); },
  };
  const cagri = <A extends unknown[], T>(ad: OdaCagrisi, is: (...a: A) => Promise<Sonuc<T>> | Sonuc<T>) => async (...a: A): Promise<Sonuc<T>> => { sahte.cagrilar.push(ad); await bekle(ad === 'odaDavetOku' || ad === 'odaKurulumu' || ad === 'odaKendiliginden' ? 5 : sahte.sureMs); const kod = sahte.hatalar[ad]; return kod ? { tamam: false, kod, ileti: ODA_HATALARI[kod] } : is(...a); };
  const hata = (kod: HataKodu): Sonuc<never> => ({ tamam: false, kod, ileti: ODA_HATALARI[kod] });
  const api: Pick<KopruApi, OdaCagrisi> = {
    odaKurulumu: cagri('odaKurulumu', () => ({ tamam: true, deger: { ...sahte.kurulum, video: sahte.kurulum.video || !!c.proje()?.videolar.length } })),
    odaAc: cagri('odaAc', ayar => {
      const p = c.proje();
      if (!p?.replikler.length) return hata('replikYok');
      if (!sahte.kurulum.sunucu && !/^\s*RESONAS1\s+\S{8}/i.test(ayar.sunucuKodu ?? '')) return hata('kodBozuk');
      sahte.kurulum = { ...sahte.kurulum, sunucu: SUNUCU, ad: ayar.ad };
      oda = kur(true, ayar.ad, []); yay();
      if (ayar.video) void videoYolla('giden');
      return tamam;
    }),
    odaDavetKopyala: cagri('odaDavetKopyala', () => { sahte.kopya++; return tamam; }),
    odaDavetOku: cagri('odaDavetOku', metin => { const hal = metin === null ? sahte.pano : !/RESONA1\s/i.test(metin) ? 'yok' : /RESONA1\s+[0-9A-Z][0-9A-Z\s-]{19}/i.test(metin) && metin.length <= ODA_SINIR.davet ? 'var' : 'bozuk'; return hal === 'var' ? { tamam: true, deger: { davet: crypto.randomUUID(), sunucu: SUNUCU } } : hata(hal === 'yok' ? 'davetYok' : 'davetBozuk'); }),
    odaKatil: cagri('odaKatil', (_, ad) => { sahte.kurulum = { ...sahte.kurulum, ad }; return { tamam: true, deger: sahte.katilim.karakterler.length ? sahte.katilim : { ...sahte.katilim, karakterler: ([['Nehir', 3], ['Rıza Kaptan', 2], ['Sarp', 3], ['Telsiz', 2], ['Mualla', 1]] as const).map(([a, replik], i) => ({ id: uye(i + 1), ad: a, replik })) } }; }),
    odaBasla: cagri('odaBasla', async karakterler => {
      const l = sahte.katilim.karakterler.length ? sahte.katilim.karakterler : ['Nehir', 'Rıza Kaptan', 'Sarp', 'Telsiz', 'Mualla'].map((ad, i) => ({ id: uye(i + 1), ad }));
      oda = null; yay();
      c.oyuncuKur(sahte.kurulum.ad || 'Eren', l.filter(k => karakterler.includes(k.id)).map(k => k.ad));
      oda = kur(false, sahte.kurulum.ad || 'Eren', OYUNCULAR().slice(0, 2), benim()); yay();
      void videoYolla('gelen');
      return tamam;
    }),
    odaKarakterler: cagri('odaKarakterler', karakterler => {
      const p = c.proje();
      if (!p || !oda) return hata('yok');
      const kayitli = new Set(p.alimlar.map(a => a.replik));
      c.projeKoy({ ...p, replikler: p.replikler.map(r => karakterler.includes(r.karakter) ? (r.durum === 'gereksiz' ? { ...r, durum: kayitli.has(r.id) ? 'kaydedildi' : 'bos' } : r) : { ...r, durum: 'gereksiz' }) });
      koy({ kisiler: oda.kisiler.map(k => k.ben ? { ...k, karakterler, toplam: okunacaklar(p).filter(x => karakterler.includes(x.karakter.id)).reduce((t, x) => t + x.replik, 0) } : k) });
      return tamam;
    }),
    odaKendiliginden: cagri('odaKendiliginden', kendiliginden => { koy({ kendiliginden }); return tamam; }),
    odaSimdi: cagri('odaSimdi', () => {
      if (!oda) return tamam;
      const giden = Object.entries(oda.replikler).filter(([, h]) => h === 'bekliyor').map(([id]) => id);
      koy({ baglanti: 'bagli', neden: null, degisiklik: 0, giden: { sayi: oda.yonetmen ? 0 : giden.length, oran: giden.length ? 0 : null } });
      if (!oda.yonetmen) for (const id of giden) void gonder(id);
      return tamam;
    }),
    odaVideoGonder: cagri('odaVideoGonder', () => { koy({ videoDegisti: false }); void videoYolla('giden'); return tamam; }),
    odaCikar: cagri('odaCikar', u => { if (oda) koy({ kisiler: oda.kisiler.filter(k => k.uye !== u) }); return tamam; }),
    odaKapat: cagri('odaKapat', () => { bitis++; koy({ baglanti: 'bitti', neden: 'kapandi' }); return tamam; }),
    odaAyril: cagri('odaAyril', () => { bitis++; koy(null); return tamam; }),
  };
  return {
    api, sahte, kapandi: (): void => { bitis++; if (oda) koy(null); },
    kaydedildi: (id: Kimlik | null): void => { if (!oda || oda.yonetmen || id === null) return; isaretle(id, 'bekliyor', 1); if (oda.kendiliginden && oda.baglanti === 'bagli') void gonder(id); },
  };
}
