import { ODA_SINIR, type OdaDurumu, type OdaKisisi, type OdaReplikHali } from '../../ortak/oda.ts';
import { saatYaz } from './yazim.ts';

const iki = (n: number): string => String(n).padStart(2, '0');
const BIRLER = ['da', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'], ONLAR = ['', 'da', 'de', 'da', 'ta', 'de'];
const bulunma = (n: number): string => (n && n % 10 === 0 ? ONLAR[n / 10]! : BIRLER[n % 10]!);
export function gorulmeYaz(iso: string, simdi = new Date()): string | null {
  const t = new Date(iso), saat = saatYaz(iso);
  if (!saat) return null;
  return `${t.toDateString() === simdi.toDateString() ? 'Bugün' : `${iki(t.getDate())}.${iki(t.getMonth() + 1)}`} ${saat}’${bulunma(t.getMinutes() || t.getHours())} bağlıydı`;
}
export const yuzdeYaz = (oran: number): string => `%${Math.floor(Math.min(1, Math.max(0, oran)) * 100)}`;
export const videoYaz = (v: NonNullable<OdaDurumu['video']>): string => `Video ${v.yon === 'gelen' ? 'geliyor' : 'gidiyor'}, ${yuzdeYaz(v.oran)}`;
const sayisi = (o: OdaDurumu): string => `${o.kisiler.filter(k => k.bagli).length} / ${o.kisiler.length} bağlı`;
export const gitmeyen = (o: OdaDurumu): number => (o.yonetmen ? 0 : o.giden.sayi);

export type OdaRengi = 'iyi' | 'is' | 'uyari' | 'yok';
export function odaDugmesi(o: OdaDurumu): { yazi: string; kisa?: string; renk: OdaRengi } {
  const kalan = gitmeyen(o);
  if (o.baglanti === 'bitti') return { yazi: o.neden === 'kapandi' ? 'Oda kapandı' : o.neden === 'atildin' ? 'Odadan çıkarıldın' : 'Oda durdu', renk: 'uyari' };
  if (o.sorun) return { yazi: 'Odada sorun var', renk: 'uyari' };
  if (o.baglanti === 'koptu') return { yazi: `Bağlantı yok${kalan ? ` · ${kalan}` : ''}`, renk: 'uyari' };
  if (o.baglanti === 'baglaniyor') return { yazi: 'Bağlanılıyor…', renk: 'yok' };
  if (o.degisiklik > 0) return { yazi: `${o.degisiklik} değişiklik bekliyor`, kisa: `${o.degisiklik} gönderilmedi`, renk: 'is' };
  if (kalan) return o.kendiliginden || o.giden.oran !== null ? { yazi: `${kalan} kayıt gidiyor`, renk: 'iyi' } : { yazi: `${kalan} kayıt gönderilmedi`, kisa: `${kalan} gönderilmedi`, renk: 'is' };
  if (o.gelen.sayi > 0) return { yazi: `${o.gelen.sayi} kayıt geliyor`, renk: 'iyi' };
  if (o.video) return { yazi: videoYaz(o.video), kisa: `Video ${yuzdeYaz(o.video.oran)}`, renk: 'iyi' };
  return { yazi: `Oda: ${sayisi(o)}`, kisa: `Oda ${sayisi(o).replace(' bağlı', '')}`, renk: 'iyi' };
}
export const odaBasligi = (o: OdaDurumu): string => o.baglanti === 'bagli' ? `Oda · ${sayisi(o)}` : o.baglanti === 'bitti' ? odaDugmesi(o).yazi : `Oda · ${o.baglanti === 'koptu' ? 'Bağlantı yok' : 'Bağlanılıyor…'}`;
export const baglantiSozu = (o: OdaDurumu): string => o.baglanti === 'bagli' ? 'Bağlı' : o.baglanti === 'koptu' ? 'Bağlantı yok' : odaDugmesi({ ...o, sorun: null }).yazi;

export function kisiHali(k: OdaKisisi, bagliyim: boolean, simdi = new Date()): string {
  if (bagliyim && k.bagli && k.kayitta) return 'Kayıt yapıyor';
  if (k.yolda > 0) return `${k.yolda} kayıt yolda`;
  if (bagliyim && k.bagli) return 'Bağlı';
  return (k.sonGorulme && gorulmeYaz(k.sonGorulme, simdi)) || (k.bagli ? '' : 'Daha bağlanmadı');
}

export type OdaIsi = 'dene' | 'gonder' | 'kaldir';
export interface OdaNotu { yazi: string; uyari: boolean; isler: OdaIsi[] }
const YER = 'Diskte yer kalmadı. Yer açınca kendiliğinden sürer.', SORUN = {
  oyuncu: { kota: 'Odadaki yer doldu. Yönetmen gelen kayıtları alınca açılır.', yer: YER, gonderilemedi: 'Bir kayıt gönderilemedi. “Kayıtlarımı gönder…” ile paket yap.' },
  yonetmen: { kota: 'Odadaki yer doldu. Gelen kayıtlar alındıkça açılır.', yer: YER, gonderilemedi: 'Bir dosya oyunculara gönderilemedi. “Oyuncuya gönder…” ile paket yap.' },
};
function bitisNotu(o: OdaDurumu): OdaNotu {
  const gonder: OdaIsi[] = gitmeyen(o) ? ['gonder'] : [], son: OdaIsi[] = [...gonder, 'kaldir'];
  switch (o.neden) {
    case 'atildin': return { yazi: 'Yönetmen seni odadan çıkardı. Kayıtların bu bilgisayarda duruyor.', uyari: true, isler: son };
    case 'eskiSurum': return { yazi: 'Bu oda daha yeni bir Resona istiyor. Önce Resona’yı güncelle.', uyari: true, isler: gonder };
    case 'anahtarYok': return { yazi: `Bu bilgisayar odanın anahtarını açamadı. Odayı kaldır, sonra ${o.yonetmen ? 'yeni oda aç' : 'davetle yeniden katıl'}.`, uyari: true, isler: son };
    case 'baskaYerde': return { yazi: 'Bu oda şu anda başka bir yerde açık.', uyari: true, isler: ['dene'] };
    default: return { yazi: 'Oda kapandı. Projen ve kayıtların duruyor.', uyari: false, isler: son };
  }
}
export function odaNotlari(o: OdaDurumu): OdaNotu[] {
  if (o.baglanti === 'bitti') return [bitisNotu(o)];
  const kalan = gitmeyen(o), ben = o.kisiler.find(k => k.ben);
  return [
    ...(o.sorun ? [{ yazi: SORUN[o.yonetmen ? 'yonetmen' : 'oyuncu'][o.sorun], uyari: true, isler: !o.yonetmen && o.sorun === 'gonderilemedi' ? ['gonder' as const] : [] }] : []),
    ...(o.baglanti === 'koptu' ? [{ yazi: `İnternet gelince kendiliğinden bağlanır. Kaydetmeye devam edebilirsin${kalan ? `, ${kalan} kaydın sırada` : ''}.`, uyari: true, isler: ['dene' as const] }] : []),
    ...(o.yonetmen && o.gelen.bekler ? [{ yazi: 'Gelen kayıtlar işin bitince eklenecek.', uyari: false, isler: [] }] : []),
    ...(!o.yonetmen && o.baglanti === 'bagli' && ben?.karakterler.length && !ben.toplam ? [{ yazi: 'Seçtiğin karakterlerin repliği kalmadı. “Karakterlerim…”den yeniden seç.', uyari: true, isler: [] }] : []),
  ];
}
const DAVET_BASI = new RegExp([...'RESONA1'].join('[\\s\\p{Cf}\\p{Pd}]*'), 'giu');
export function davetKirp(metin: string): string {
  const bas = metin.length > ODA_SINIR.davet ? [...metin.matchAll(DAVET_BASI)].at(-1)?.index ?? 0 : 0;
  return metin.slice(bas, bas + ODA_SINIR.davet);
}
export const gelmeyen = (o: OdaDurumu): number => Math.max(o.gelen.sayi, o.kisiler.reduce((t, k) => t + (k.ben ? 0 : k.yolda), 0));

const ISARET: Record<OdaReplikHali, [simge: string, yazi: string]> = {
  bekliyor: ['disa', 'Kaydedildi, gönderilecek'], gitti: ['tik', 'Gitti, yönetmen daha almadı'], yonetmende: ['tik', 'Yönetmende'], yolda: ['asagi', 'Kaydedildi, yolda'],
};
export const odaIsareti = (hal: OdaReplikHali | undefined, simge: string): [simge: string, yazi: string] | null => !hal || simge === 'yeniden' || (simge === 'bos' && hal !== 'yolda') ? null : ISARET[hal];

const ayniMi = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
export const odaTazele = (eski: OdaDurumu | null, yeni: OdaDurumu): OdaDurumu => eski ? { ...yeni, replikler: ayniMi(eski.replikler, yeni.replikler) ? eski.replikler : yeni.replikler, kisiler: ayniMi(eski.kisiler, yeni.kisiler) ? eski.kisiler : yeni.kisiler } : yeni;
