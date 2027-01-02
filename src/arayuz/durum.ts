import { create } from 'zustand';
import type { AygitBilgisi, AyirAyari, Dert, Durum, EfektListesi, GuzelAyar, Islem, KopruOlay, ProjeOzeti, SesDurumu, SesKipi, SesOnerisi, Sonuc, ZincirKismasi } from '../ortak/sozlesme.ts';
import type { OdaAcAyari, OdaDurumu } from '../ortak/oda.ts';
import type { DonusAyari, GidisAyari, PaketOnizleme } from '../ortak/paket.ts';
import type { Isaret, Iz, Kimlik, Klip, Proje, Replik } from '../ortak/proje.ts';
import { alimiAyir, alimSec, altindakiEskiler, binenReplikler, isaretEkle, kayitlariTasi, klipSil, klipTasiYeniIze, metinsizMi, ozgunSes, SRT_ISLERI, uygula, yalnizIsaret, yenidenIste, yerindeKalanlar } from '../cekirdek/islemler.ts';
import { projeDosyasiMi } from '../cekirdek/yol.ts';
import { HAZIR_DERTLER } from '../cekirdek/guzelPlan.ts';
import { guzelAyar, hamaDon, islenmisBelge, izGuzelAyari } from '../cekirdek/guzellestir.ts';
import { kopru } from './kopru.ts';
import { goster, kis, sigdir, sinirla, type Gorunum } from './mantik/gorunum.ts';
import { cizilenAralik, donguAraligi, donguBasi, sonrakiHiz, type Aralik } from './mantik/dongu.ts';
import { anlikKonum, type SaatAni } from './mantik/esleme.ts';
import { komsuIsaret } from './mantik/isaret.ts';
import { ayarBos, dinlemeYeri, hepsininAyari, isinHami, izAyari, oyuncuSesleri, seciliSes, sesHali, tamHam } from './mantik/guzel.ts';
import { paketBagi } from '../cekirdek/paket.ts';
import { odaTazele } from './mantik/oda.ts';
import { oyuncuSuzgeci, paketMetni, paketMi, yenidenIstenir } from './mantik/paket.ts';
import { alimlari, hedefBul, imlecSiniri, imlectenHedef, isaretliUzunluk, klipAlimi, kullanilan, projeUzunlugu, karakteri, repligiCalan, replikAdi, replikYaz, siradakiEksik, sirali, suzulen, yerineSec } from './mantik/replik.ts';
import { mikrofonOlu, sessizligiIzle, TAKIP_YOK } from './mantik/seviye.ts';
import { uyariBiriktir } from './mantik/uyari.ts';
import { IZ_BOY } from './mantik/yerlesim.ts';

export type Ekran = 'kayit' | 'duzelt' | 'guzel';
export type PanelAdi = 'replikler' | 'giris' | 'alimlar' | 'ozellikler';
export type PanelHali = 'acik' | 'ince' | 'gizli';
export interface Eylem { ad: string; ipucu?: string; yap: () => void }
export interface Uyari { no: number; duzey: 'bilgi' | 'uyari' | 'hata'; ileti: string; eylemler: Eylem[]; konu?: 'giris' | 'cikis' | 'aygit' | 'alim' | 'kayit' | 'tasima' | 'dosya' | 'altyazi' | undefined; klip?: Kimlik | undefined; altyazi?: Kimlik | undefined }
export type KayitDurumu = 'yok' | 'geriSayim' | 'kayitta' | 'bitiyor';
export interface SurenKayit { durum: KayitDurumu; kalanSn: number; replik: Kimlik | null; iz: Kimlik | null; izAdi: string; bas: number }
const KAYIT_YOK: SurenKayit = { durum: 'yok', kalanSn: 0, replik: null, iz: null, izAdi: '', bas: 0 };
export type BoyAdi = 'sol' | 'sag' | 'giris' | 'metin' | 'serit' | 'sagD' | 'videoD' | 'ozellik' | 'baslik' | 'seritD' | 'sesler' | 'videoG' | 'seritG';
const BOY_ADLARI: readonly BoyAdi[] = ['sol', 'sag', 'giris', 'metin', 'serit', 'sagD', 'videoD', 'ozellik', 'baslik', 'seritD', 'sesler', 'videoG', 'seritG'];

export interface IstekNotu { replik: Kimlik; not: string; ilk: string }
export interface Taslak { replik: Kimlik; metin: string; kisi: string; ilk: { metin: string; kisi: string } }
export type AktarTuru = 'video' | 'wav' | 'izler' | 'sesx' | 'gidis' | 'donus';
interface AktarmaSonucu { tamam: boolean; vazgecildi?: true; ileti: string; notlar: string[]; klasor: boolean; lufs?: number | null; tepeDb?: number | null }
export interface GuzelIsi { no: number; is: Kimlik | null; ad: string; klipler: ReadonlySet<Kimlik>; oran: number; vazgeciliyor: boolean }
export type Taraf = 'once' | 'sonra';
export type OdaPenceresi = { tur: 'ac' | 'katil' | 'karakterler' | 'kapat' | 'ayril' } | { tur: 'cikar'; uye: string; ad: string };
const PAKET_YOK = { paket: null, paketAliniyor: false, paketHatasi: null } as const;
const aktarmaHatasi = (ileti: string): AktarmaSonucu => ({ tamam: false, ileti, notlar: [], klasor: false });
interface ArayuzDurumu {
  durum: Durum | null; onizleme: Proje | null; ses: SesDurumu | null; son: ProjeOzeti[] | null;
  mesgul: string | null;
  ekran: Ekran; aktarAcik: boolean; aktarTuru: AktarTuru | null; noktaAcik: boolean; hakkindaAcik: boolean; aktar: { calisiyor: boolean; oran: number; sira: [number, number] | null; sonuc: AktarmaSonucu | null };
  paket: PaketOnizleme | null; paketAliniyor: boolean; paketHatasi: string | null; paketSirada: number;
  oda: OdaDurumu | null; odaAcik: boolean; odaPencere: OdaPenceresi | null; metniDegisen: Kimlik | null;
  replik: Kimlik | null; duzenlenen: Taslak | null; istekNotu: IstekNotu | null; karakter: Kimlik | null; secili: ReadonlySet<Kimlik>; arac: 'sec' | 'kes';
  imlec: number; caliyor: boolean; dinlenen: Kimlik | null;
  hiz: number; dongu: { acik: boolean; cizilen: Aralik | null }; prova: { kalanSn: number; replik: Kimlik | null; bas: number } | null;
  kayit: SurenKayit;
  kayitIz: Kimlik | null; sonKayit: Kimlik | null;
  seciliIz: Kimlik | null; seciliIsaret: Kimlik | null;
  gorunum: Gorunum; en: number; izBoy: number; dikey: number;
  seritGorunum: Gorunum | null;
  acikAlimlar: Kimlik | null;
  boylar: Partial<Record<BoyAdi, number>>; izBoylari: Record<Kimlik, number>;
  altyazi: boolean; geriSayim: number; bip: boolean; suruklerkenSes: boolean; paneller: Record<PanelAdi, PanelHali>;
  uyarilar: Uyari[];
  girisOlu: boolean; dertler: readonly Dert[]; efektler: EfektListesi | null; guzelIz: Kimlik | null; guzelIsi: GuzelIsi | null; guzelNotlar: { ad: string; l: readonly string[]; klipler: ReadonlySet<Kimlik> } | null; karsi: { iz: Kimlik; taraf: Taraf } | null;
  oneri: { iz: Kimlik; sonuc: SesOnerisi | null } | null; ayrintiAcik: boolean;
}

const VARSAYILAN_PANEL: Record<PanelAdi, PanelHali> = { replikler: 'acik', giris: 'acik', alimlar: 'acik', ozellikler: 'acik' };
const ANAHTAR = 'resona.gorunum', IZ_BOY_VARSAYILAN = 88;
type Tercih = 'altyazi' | 'geriSayim' | 'bip' | 'suruklerkenSes' | 'paneller' | 'izBoy' | 'boylar' | 'izBoylari' | 'odaAcik';
const sayilar = (v: unknown, anahtar: (a: string) => boolean): Record<string, number> => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([a, x]) => anahtar(a) && typeof x === 'number' && x > 0 && x < 10000).slice(-500)) as Record<string, number>;
function tercihOku(): Partial<Pick<ArayuzDurumu, Tercih>> {
  try {
    const v = JSON.parse(localStorage.getItem(ANAHTAR) ?? '{}') as Record<string, unknown>;
    const pn = { ...VARSAYILAN_PANEL };
    if (v.paneller && typeof v.paneller === 'object') for (const a of Object.keys(pn) as PanelAdi[]) {
      const h = (v.paneller as Record<string, unknown>)[a];
      if (h === 'acik' || h === 'ince' || h === 'gizli') pn[a] = h;
    }
    return { paneller: pn, boylar: sayilar(v.boylar, a => BOY_ADLARI.includes(a as BoyAdi)), izBoylari: sayilar(v.izBoylari, a => a.length === 36), ...Object.fromEntries((['altyazi', 'bip', 'suruklerkenSes', 'odaAcik'] as const).filter(a => typeof v[a] === 'boolean').map(a => [a, v[a] as boolean])), ...([0, 3, 5].includes(v.geriSayim as number) ? { geriSayim: v.geriSayim as number } : {}), ...(typeof v.izBoy === 'number' ? { izBoy: kis(v.izBoy, IZ_BOY[0], IZ_BOY[1]) } : {}) };
  } catch { return {}; }
}

export const useArayuz = create<ArayuzDurumu>(() => ({
  durum: null, onizleme: null, ses: null, son: null, mesgul: null, ekran: 'kayit', aktarAcik: false, aktarTuru: null, noktaAcik: false, hakkindaAcik: false, aktar: { calisiyor: false, oran: 0, sira: null, sonuc: null }, ...PAKET_YOK, paketSirada: 0, oda: null, odaAcik: false, odaPencere: null, metniDegisen: null,
  replik: null, duzenlenen: null, istekNotu: null, karakter: null, secili: new Set(), arac: 'sec', imlec: 0, caliyor: false, dinlenen: null,
  hiz: 1, dongu: { acik: false, cizilen: null }, prova: null,
  kayit: KAYIT_YOK, kayitIz: null, sonKayit: null, seciliIz: null, seciliIsaret: null, gorunum: { bas: 0, sik: 480 }, en: 1000, izBoy: IZ_BOY_VARSAYILAN, dikey: 0, seritGorunum: null, acikAlimlar: null, boylar: {}, izBoylari: {},
  altyazi: true, geriSayim: 3, bip: true, suruklerkenSes: true, paneller: VARSAYILAN_PANEL, uyarilar: [],
  girisOlu: false, dertler: HAZIR_DERTLER, efektler: null, guzelIz: null, guzelIsi: null, guzelNotlar: null, karsi: null, oneri: null, ayrintiAcik: false, ...tercihOku(),
}));
const { getState: al, setState: koy } = useArayuz;

export function tercihKoy(t: Partial<Pick<ArayuzDurumu, Tercih>>): void {
  koy(t);
  const { altyazi, geriSayim, bip, suruklerkenSes, paneller, izBoy, boylar, izBoylari, odaAcik } = al();
  try { localStorage.setItem(ANAHTAR, JSON.stringify({ altyazi, geriSayim, bip, suruklerkenSes, paneller, izBoy, boylar, izBoylari, odaAcik })); } catch { }
}
const SUZGEC = 'resona.suzgec', EN_COK_SUZGEC = 200;
function suzgecOku(): Record<Kimlik, Kimlik> {
  try { const v = JSON.parse(localStorage.getItem(SUZGEC) ?? '{}') as unknown; return Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([a, x]) => a.length === 36 && typeof x === 'string')) as Record<Kimlik, Kimlik>; } catch { return {}; }
}
function suzgecYaz(p: Proje, karakter: Kimlik | null): void {
  const { [p.id]: _, ...kalan } = suzgecOku(), k = karakter ?? (paketBagi(p) ? '' : null);
  try { localStorage.setItem(SUZGEC, JSON.stringify(Object.fromEntries([...Object.entries(kalan), ...(k === null ? [] : [[p.id, k]])].slice(-EN_COK_SUZGEC)))); } catch { }
}
function hatirlananSuzgec(p: Proje, l: readonly Replik[]): Kimlik | null {
  const k = p.karakterler.length > 1 ? suzgecOku()[p.id] ?? oyuncuSuzgeci(p) : null;
  return k && l.some(r => r.karakter === k) ? k : null;
}
export const panelKoy = (a: PanelAdi, h: PanelHali): void => tercihKoy({ paneller: { ...al().paneller, [a]: h } });
export function boyKoy(ad: BoyAdi, px: number | null, yaz = true): void {
  const { [ad]: _, ...boylar } = al().boylar;
  (yaz ? tercihKoy : koy)({ boylar: px === null ? boylar : { ...boylar, [ad]: Math.round(px) } });
}
export function izBoyKoy(iz: Kimlik, px: number | null, yaz = true): void {
  const { [iz]: _, ...izBoylari } = al().izBoylari;
  (yaz ? tercihKoy : koy)({ izBoylari: px === null ? izBoylari : { ...izBoylari, [iz]: kis(Math.round(px), IZ_BOY[0], IZ_BOY[1]) } });
}
export const yerlesimiSifirla = (): void => { tercihKoy({ paneller: VARSAYILAN_PANEL, boylar: {}, izBoylari: {}, izBoy: IZ_BOY_VARSAYILAN }); koy({ dikey: 0 }); };

export const canli = {
  saat: { caliyor: false, konum: 0, anMs: 0 } as SaatAni,
  olcer: { tepe: 0, kirpma: false, anMs: 0 }, sessizlik: TAKIP_YOK, kisma: null as ZincirKismasi | null, kismaMs: 0,
  kayitTepeler: [] as number[], kayitKare: 0, kayitBas: null as number | null, kayitBasKesin: false,
};
const surukler = new Set<() => boolean>();
export const suruk = {
  ekle(f: () => boolean): () => void { surukler.add(f); return () => { surukler.delete(f); }; },
  iptal(): boolean { let v = false; for (const f of [...surukler]) v = f() || v; return v; },
};
const surukIptal = suruk.iptal;

export const projesi = (s: ArayuzDurumu): Proje | null => s.onizleme ?? s.durum?.proje ?? null;
export const proje = (): Proje | null => projesi(al());
export const kayitta = (s: ArayuzDurumu = al()): boolean => s.kayit.durum !== 'yok';
export const simdiMs = (): number => performance.timeOrigin + performance.now();
export function konumSimdi(): number {
  const s = al(), p = s.durum?.proje;
  return s.caliyor && p ? anlikKonum(canli.saat, simdiMs(), p.oran) : s.imlec;
}

let uyariNo = 0;
const yerineGecer = (u: Uyari, duzey: Uyari['duzey'], konu: Uyari['konu']): boolean => u.konu === konu && (konu === 'alim' || konu === 'tasima' || ((konu === 'giris' || konu === 'cikis') && duzey === 'hata' && u.duzey === 'hata'));
export function uyar(duzey: Uyari['duzey'], ileti: string, eylem?: Eylem | Eylem[], konu?: Uyari['konu'], klip?: Kimlik): void {
  const no = ++uyariNo, eylemler = eylem === undefined ? [] : Array.isArray(eylem) ? eylem : [eylem];
  koy(s => ({ uyarilar: uyariBiriktir<Uyari>([...s.uyarilar.filter(u => u.ileti !== ileti && !yerineGecer(u, duzey, konu)), { no, duzey, ileti, eylemler, konu: konu ?? s.uyarilar.find(u => u.ileti === ileti)?.konu, klip, altyazi: konu === 'altyazi' ? s.durum?.proje?.altyazilar.at(-1)?.id : undefined }]) }));
  if (duzey === 'bilgi' && konu !== 'alim') setTimeout(() => uyariKapat(no), 7000);
}
export const uyariKapat = (no: number): void => koy(s => ({ uyarilar: s.uyarilar.filter(u => u.no !== no) }));
export const uyariGecerli = (s: Pick<ArayuzDurumu, 'durum'>, u: Uyari): boolean => {
  const p = s.durum?.proje;
  return u.konu === 'tasima' ? !!p && yerindeVar(p) : (u.klip === undefined || !!p?.klipler.some(k => k.id === u.klip)) && (u.altyazi === undefined || !!p?.altyazilar.some(a => a.id === u.altyazi));
};

const VAZGECTI = new Set(['vazgecildi', 'iptal', 'vazgec']);
export async function cagir<T>(is: Promise<Sonuc<T>>, konu?: Uyari['konu']): Promise<T | undefined> {
  try {
    const y = await is;
    if (y.tamam) return y.deger;
    if (!VAZGECTI.has(y.kod)) uyar(y.kod === 'ayni' ? 'bilgi' : 'hata', y.ileti, undefined, konu);
  } catch (h) {
    console.error(h);
    uyar('hata', 'Program bu işi yapamadı. Kayıtların duruyor. Bir daha dene; olmazsa programı kapatıp aç.');
  }
  return undefined;
}
async function basardi(is: Promise<Sonuc>): Promise<boolean> { return (await cagir(is)) !== undefined; }

export async function sonlariOku(): Promise<void> {
  try { koy({ son: await kopru().sonProjeler() }); } catch (h) { console.error(h); koy({ son: [] }); uyar('uyari', 'Son projeler listesi okunamadı. “Proje aç” ile elle açabilirsin.'); }
}
async function mesgulken<T>(ad: string, is: () => Promise<T>): Promise<T> {
  koy({ mesgul: ad });
  try { return await is(); } finally { koy({ mesgul: null }); }
}
export async function yeniDublaj(ad: string, sonra: File | 'sec' | null, kalan: File[] = []): Promise<void> {
  await mesgulken('Dublaj hazırlanıyor', async () => {
    koy({ uyarilar: [] });
    const birak = useArayuz.subscribe(s => { if (sonra && s.durum?.proje && s.mesgul === 'Dublaj hazırlanıyor') koy({ mesgul: 'Video ekleniyor' }); });
    try { await cagir(kopru().yeniProje(ad, sonra)); } finally { birak(); }
  });
  if (proje()) await dosyalariBirak(kalan);
}
export const projeAc = (kimlik: string | null): Promise<void> => mesgulken('Proje açılıyor', async () => { koy({ uyarilar: [] }); await cagir(kopru().projeAc(kimlik), 'dosya'); });
export const projeBirak = (dosya: File): Promise<void> => mesgulken('Proje açılıyor', async () => { koy({ uyarilar: [] }); await cagir(kopru().birakilanProje(dosya), 'dosya'); });
export async function paketAc(): Promise<void> {
  if (kayitta()) return void uyar('bilgi', 'Önce kaydı durdur.');
  if (!(await yaziyiBitir())) return;
  surukIptal(); dur(); dosyaUyarisiSil();
  await mesgulken('Paket açılıyor', () => cagir(kopru().projeAc(null), 'dosya'));
}
let paketSirasi: File[] = [];
const sirayiKoy = (l: File[]): void => { paketSirasi = l; koy({ paketSirada: l.length }); };
const paketiYolla = (d: File): Promise<unknown> => mesgulken('Paket okunuyor', () => cagir(proje() ? kopru().birakilan(d) : kopru().birakilanProje(d), 'dosya'));
async function siradakiPaket(): Promise<void> {
  while (paketSirasi.length && al().paket === null && !kayitta()) { const [d, ...kalan] = paketSirasi; sirayiKoy(kalan); await paketiYolla(d!); }
}
export async function paketleriBirak([ilk, ...kalan]: File[]): Promise<void> {
  if (!ilk) return;
  sirayiKoy([...kalan, ...paketSirasi]);
  await paketiYolla(ilk);
  await siradakiPaket();
}
const paketiBirak = (kimlik: Kimlik): void => void cagir(kopru().paketBirak(kimlik));
function paketGeldi(o: PaketOnizleme): void {
  const s = al();
  if (s.paketAliniyor || kayitta(s)) { paketiBirak(o.kimlik); return s.paketAliniyor ? uyar('bilgi', 'Bir paket ekleniyor. Bitince ötekini yeniden aç.') : uyar('uyari', 'Kayıt sürüyor. Önce kaydı durdur, sonra paketi yeniden aç.', undefined, 'dosya'); }
  if (s.paket && s.paket.kimlik !== o.kimlik) paketiBirak(s.paket.kimlik);
  surukIptal(); dur();
  koy({ ...PAKET_YOK, paket: o, noktaAcik: false, hakkindaAcik: false, odaPencere: null, ...(s.aktar.calisiyor ? {} : { aktarAcik: false }) });
}
export function paketKapat(): void {
  const { paket, paketAliniyor } = al();
  if (!paket || paketAliniyor) return;
  koy(PAKET_YOK); paketiBirak(paket.kimlik);
  void siradakiPaket();
}
export async function paketiAl(): Promise<void> {
  const o = al().paket, m = o && paketMetni(o);
  if (!o || !m?.dugme || al().paketAliniyor) return;
  koy({ paketAliniyor: true, paketHatasi: null });
  if (!(await yaziyiBitir())) return koy({ paketAliniyor: false, paketHatasi: 'Yazdığın metin kaydedilemedi. Vazgeç, metni kaydet, sonra paketi yeniden aç.' });
  surukIptal(); dur(); karsiKapat();
  const y = await mesgulken(m.suruyor, () => kopru().paketAl(o.kimlik)).catch((h: unknown) => { console.error(h); return { tamam: false as const, kod: 'ic', ileti: 'Paket eklenemedi. Projen olduğu gibi duruyor. Bir daha dene.' }; });
  koy({ aktar: { calisiyor: false, oran: 0, sira: null, sonuc: null } });
  if (!y.tamam) return koy({ paketAliniyor: false, paketHatasi: VAZGECTI.has(y.kod) ? null : y.ileti });
  koy(PAKET_YOK);
  uyar(y.deger.notlar.length ? 'uyari' : 'bilgi', [y.deger.ileti, ...y.deger.notlar].join(' '));
  void siradakiPaket();
}
export const odaPenceresiAc = (odaPencere: OdaPenceresi): void => { if (kayitta()) return; void taslagiYaz(); koy({ odaPencere }); };
export const odaPenceresiKapat = (): void => koy({ odaPencere: null });
const YAZILAMADI: Sonuc<never> = { tamam: false, kod: 'yazi', ileti: 'Yazdığın metin kaydedilemedi. Vazgeç, metni kaydet, sonra yeniden dene.' };
export const odaIsi = <T>(is: () => Promise<Sonuc<T>>): Promise<Sonuc<T>> => is().catch((h: unknown) => { console.error(h); return { tamam: false as const, kod: 'ic', ileti: 'Program bu işi yapamadı. Kayıtların duruyor. Bir daha dene; olmazsa programı kapatıp aç.' }; });
export async function odayiAc(ayar: OdaAcAyari): Promise<Sonuc> {
  if (!(await yaziyiBekle())) return YAZILAMADI;
  const y = await odaIsi(() => kopru().odaAc(ayar));
  if (y.tamam) tercihKoy({ odaAcik: true });
  return y;
}
export async function odayaBasla(karakterler: Kimlik[]): Promise<Sonuc> {
  if (!(await yaziyiBekle())) return YAZILAMADI;
  surukIptal(); dur();
  if (!proje()) koy({ uyarilar: [] });
  const y = await mesgulken('Proje açılıyor', () => odaIsi(() => kopru().odaBasla(karakterler)));
  if (y.tamam) { tercihKoy({ odaAcik: false }); okunanlariGoster(karakterler); }
  return y;
}
function okunanlariGoster(karakterler: readonly Kimlik[]): void {
  const p = proje();
  if (!p || kayitta() || !karakterler.every(id => p.karakterler.some(k => k.id === id))) return;
  karakterSec(karakterler.length === 1 ? karakterler[0]! : null);
  const l = sirali(p).filter(r => karakterler.includes(r.karakter)), yeni = l.some(r => r.id === al().replik) ? null : siradakiEksik(l, null) ?? l[0];
  if (yeni) replikSec(yeni);
}
export async function odaKarakterleri(karakterler: Kimlik[]): Promise<Sonuc> {
  const y = await odaIsi(() => kopru().odaKarakterler(karakterler));
  if (y.tamam) okunanlariGoster(karakterler);
  return y;
}
async function istenenProjeyiAc(): Promise<void> {
  const ac = async (): Promise<void> => { await cagir(kopru().istenenProje()); };
  if (kayitta()) return ac();
  if (!(await yaziyiBitir())) return;
  if (al().mesgul) return ac();
  surukIptal(); dur();
  if (!proje()) koy({ uyarilar: [] });
  await mesgulken('Proje açılıyor', ac);
}
export async function projeKapat(): Promise<void> {
  if (kayitta()) return void uyar('bilgi', 'Önce kaydı durdur.');
  if (!(await yaziyiBitir())) return;
  surukIptal(); dur();
  await cagir(kopru().projeKapat());
}
const EKLENIYOR = { video: 'Video ekleniyor', ses: 'Ses ekleniyor', srt: 'Replikler okunuyor' };
export const dosyaUyarisiSil = (): void => { if (al().mesgul === null && al().uyarilar.some(u => u.konu === 'dosya')) koy(s => ({ uyarilar: s.uyarilar.filter(u => u.konu !== 'dosya') })); };
async function ekleyipGoster(is: () => Promise<void>): Promise<void> {
  const ilk = proje()?.id, once = new Set(proje()?.izler.map(z => z.id));
  await is();
  const p = proje();
  if (p?.id !== ilk) return;
  const oz = new Set(p && ozgunSes(p)?.izler.map(z => z.id)), l = p?.izler.filter(z => !once.has(z.id) && !oz.has(z.id) && p.klipler.some(k => k.iz === z.id)) ?? [];
  if (!l.length) return;
  if (al().ekran === 'duzelt') koy({ dikey: Number.MAX_SAFE_INTEGER });
  uyar('bilgi', l.length === 1 ? `“${l[0]!.ad}” eklendi.` : `${l.length} ses eklendi.`);
}
export const dosyaEkle = (tur: 'video' | 'ses' | 'srt'): Promise<void> => { dosyaUyarisiSil(); return ekleyipGoster(() => mesgulken(EKLENIYOR[tur], async () => { await cagir(kopru().dosyaEkle(tur), 'dosya'); })); };
export async function dosyalariBirak(dosyalar: File[], yeniIz = false): Promise<void> {
  if (kayitta()) return void uyar('uyari', 'Kayıt sürerken dosya eklenmez. Önce kaydı durdur.', undefined, 'dosya');
  if (al().paketAliniyor) return void uyar('bilgi', 'Paket ekleniyor. Bitince dosya ekleyebilirsin.');
  dosyaUyarisiSil();
  const projeD = dosyalar.find(d => projeDosyasiMi(d.name)), paketler = dosyalar.filter(d => paketMi(d.name));
  if (projeD) uyar('uyari', `“${projeD.name}” bir proje dosyası. Onu açmak için önce bu projeyi kapat, sonra açılış ekranına bırak.`, undefined, 'dosya');
  await ekleyipGoster(async () => { for (const d of dosyalar) if (!projeDosyasiMi(d.name) && !paketMi(d.name)) await mesgulken(`${d.name} ekleniyor`, () => cagir(kopru().birakilan(d, yeniIz), 'dosya')); });
  await paketleriBirak(paketler);
}
export const noktaKoy = async (): Promise<void> => {
  if (!(await taslagiYaz())) return;
  const yeni = await cagir(kopru().noktaKoy('Elle kaydedildi'));
  if (yeni !== undefined) uyar('bilgi', yeni ? 'Dönüş noktası kondu. Yaptıkların zaten kendiliğinden kaydediliyor.' : 'Projen kaydedildi. Son dönüş noktandan beri bir şey değişmedi.');
};
export async function noktayaDon(kimlik: string, ad: string): Promise<boolean> {
  if (kayitta()) { uyar('bilgi', 'Önce kaydı durdur.'); return false; }
  if (!(await taslagiYaz())) return false;
  surukIptal(); dur();
  if ((await adimla(() => kopru().noktayaDon(kimlik))) === undefined) return false;
  soruKapat();
  uyar('bilgi', `“${ad}” noktasına dönüldü. Geri al ile şimdiki hâle dönebilirsin.`);
  return true;
}

let bekleyen = 0, temizle = false, adimda = 0, sonIslem: Promise<unknown> = Promise.resolve();
export const islemBekliyor = (): boolean => bekleyen > 0 || temizle;
async function adimla<T>(is: () => Promise<Sonuc<T>>): Promise<T | undefined> { adimda++; try { return await cagir(is()); } finally { adimda--; } }
const soruKapat = (): void => { if (al().uyarilar.some(u => u.konu === 'alim')) koy(s => ({ uyarilar: s.uyarilar.filter(u => u.konu !== 'alim') })); };
export async function islemUygula(islem: Islem | null): Promise<boolean> {
  const p = proje();
  if (!islem || !p) { koy({ onizleme: null }); return false; }
  const isaret = yalnizIsaret(islem);
  if (kayitta() && !isaret) { koy({ onizleme: null }); uyar('bilgi', 'Kayıt sürerken değişiklik yapılmaz. Önce kaydı durdur.'); return false; }
  if (al().durum?.salt) { koy({ onizleme: null }); uyar('uyari', 'Bu proje salt okunur açıldı, değişiklik yapılamaz.'); return false; }
  if (!isaret) soruKapat();
  const surum = al().durum?.surum;
  bekleyen++;
  koy({ onizleme: uygula(p, islem, 'ileri') });
  const is = basardi(kopru().uygula(islem));
  sonIslem = Promise.all([sonIslem, is]);
  const oldu = await is;
  if (--bekleyen === 0) { if (!oldu || al().durum?.surum !== surum) koy({ onizleme: null }); else temizle = true; }
  return oldu;
}
export function isaretKoy(): void {
  const konum = konumSimdi();
  if (al().onizleme && !islemBekliyor()) surukIptal();
  const p = proje(), i = p && isaretEkle(p, konum);
  if (i) void islemUygula(i); else if (p) uyar('bilgi', 'Burada zaten bir işaret var.');
}
export function isaretAtla(yon: 1 | -1): void {
  const p = proje(), i = p && !kayitta() ? komsuIsaret(p.isaretler, konumSimdi(), yon, al().caliyor ? p.oran / 2 : 0) : null;
  if (i) isareteGit(i.konum);
}
export const isareteGit = (konum: number): void => { if (al().ekran !== 'kayit') repligiBirak(); imlecKoy(konum); imleciGoster(); };
export function isaretSec(i: Isaret): void { koy({ seciliIsaret: i.id, secili: new Set(), seciliIz: null }); }
export function repligiBirak(): void { if (kayitta()) return; void taslagiYaz(); koy({ replik: null }); }
export const yaziKutusunuBirak = (): void => { const e = document.activeElement; if (e instanceof HTMLInputElement && e.type === 'text') e.blur(); };
const taslakKur = (p: Proje, r: Replik): Taslak => { const ilk = { metin: r.metin, kisi: karakteri(p, r)?.ad ?? '' }; return { replik: r.id, ...ilk, ilk }; };
const dokunulmadi = (t: Taslak): boolean => t.metin === t.ilk.metin && t.kisi === t.ilk.kisi;
export function duzenlemeAc(r: Replik): void {
  const p = proje();
  if (p && !kayitta() && !al().durum?.salt) koy({ duzenlenen: taslakKur(p, r) });
}
export const taslakKoy = (t: Partial<Taslak>): void => koy(s => s.duzenlenen ? { duzenlenen: { ...s.duzenlenen, ...t } } : {});
export const duzenlemeBirak = (): void => koy({ duzenlenen: null });
let yazilan: Promise<unknown> = Promise.resolve();
export const istekNotuAc = (r: Replik): void => { const not = r.durum === 'yeniden' ? r.yenidenNedeni ?? '' : ''; koy({ istekNotu: { replik: r.id, not, ilk: not } }); };
export const istekNotuKoy = (not: string): void => koy(s => s.istekNotu ? { istekNotu: { ...s.istekNotu, not } } : {});
export const istekNotuBirak = (): void => koy({ istekNotu: null });
export const taslagiYaz = (istekKesin = false): Promise<boolean> => { const is = Promise.all([istegiGonder(istekKesin), taslagiGonder()]).then(l => l.every(Boolean)); yazilan = Promise.all([yazilan, is]); return is; };
const yazilanaDon = (r: Replik | undefined, ek: Partial<ArayuzDurumu>): void => { if (r && proje()?.replikler.some(x => x.id === r.id) && !kayitta()) koy(s => ({ ekran: 'kayit', replik: r.id, ...ek, ...(s.karakter && r.karakter !== s.karakter ? { karakter: null } : {}) })); };
async function istegiGonder(kesin: boolean): Promise<boolean> {
  const n = al().istekNotu, p = proje(), r = n && p?.replikler.find(x => x.id === n.replik), not = n?.not.trim() ?? '';
  if (!n) return true;
  koy({ istekNotu: null });
  const i = r && yenidenIstenir(p!, r) && (kesin || (not && not !== n.ilk.trim())) && !(r.durum === 'yeniden' && not === r.yenidenNedeni) ? yenidenIste(p!, r.id, not) : null;
  if (!i || await islemUygula(i)) return true;
  if (al().istekNotu === null) yazilanaDon(r!, { istekNotu: n });
  return false;
}
useArayuz.subscribe((s, once) => {
  if (!s.istekNotu || s.ekran !== 'duzelt' || (s.secili === once.secili && s.seciliIsaret === once.seciliIsaret)) return;
  const p = projesi(s), k = s.secili.size === 1 && s.seciliIsaret === null ? p?.klipler.find(x => s.secili.has(x.id)) : undefined;
  if (!k || klipAlimi(p!, k).replik?.id !== s.istekNotu.replik) void taslagiYaz();
});
useArayuz.subscribe((s, once) => { if (s.metniDegisen !== null && (s.replik !== once.replik || s.kayit.durum !== once.kayit.durum)) koy({ metniDegisen: null }); });
async function taslagiGonder(): Promise<boolean> {
  const t = al().duzenlenen, p = proje(), r = t && p?.replikler.find(x => x.id === t.replik);
  if (!t) return true;
  koy({ duzenlenen: null });
  const simdi = r && taslakKur(p!, r), i = r && !dokunulmadi(t) ? replikYaz(p!, r.id, t.metin === t.ilk.metin ? simdi!.metin : t.metin, t.kisi === t.ilk.kisi ? simdi!.kisi : t.kisi) : null;
  if (!i || await islemUygula(i)) return true;
  if (al().duzenlenen === null) yazilanaDon(r!, { duzenlenen: t });
  return false;
}
async function yaziyiBekle(): Promise<boolean> {
  const oldu = await taslagiYaz();
  await Promise.all([sonIslem, yazilan]);
  return oldu && al().duzenlenen === null && al().istekNotu === null;
}
function yaziyiBitir(): Promise<boolean> {
  (globalThis.document?.activeElement as HTMLElement | null | undefined)?.blur();
  return yaziyiBekle();
}
export const geriAl = async (): Promise<void> => { surukIptal(); if (!kayitta() && al().durum?.geriAd) await adimla(() => kopru().geriAl()); };
export const yinele = async (): Promise<void> => { surukIptal(); if (!kayitta() && al().durum?.yineleAd) await adimla(() => kopru().yinele()); };

export const dosyaEkleniyor = (s: ArayuzDurumu): boolean => / (ekleniyor|okunuyor)$/.test(s.mesgul ?? '');
export const videoEkleniyor = (s: ArayuzDurumu): boolean => s.mesgul === EKLENIYOR.video || /\.(mp4|m4v|mov|webm) ekleniyor$/i.test(s.mesgul ?? '');

let calBekliyor = false, calNo = 0, durduMs = 0, dinleSon: number | null = null, dinleOncesi = 0;
function calmaBitti(ek: Partial<ArayuzDurumu> = {}): void {
  const s = al(), imlec = s.dinlenen !== null ? dinleOncesi : s.prova ? s.prova.bas : Math.max(0, Math.round(canli.saat.konum));
  calBekliyor = false; dinleSon = null;
  canli.saat = { caliyor: false, konum: imlec, anMs: simdiMs() };
  koy({ caliyor: false, dinlenen: null, prova: null, hiz: 1, imlec, ...ek });
  karsiKapat();
}
const sesGelmezseBitir = (no: number): void => void setTimeout(() => { if (no === calNo && calBekliyor && !canli.saat.caliyor) calmaBitti(); }, 1500);
export async function cal(konum = al().imlec): Promise<void> {
  const p = proje();
  if (!p || kayitta()) return;
  const d = donguSimdi(), k = Math.max(0, Math.round(d ? donguBasi(d, konum) : konum)), no = ++calNo;
  if (k >= projeUzunlugu(p) && !d) { if (al().caliyor) dur(); canli.saat = { caliyor: false, konum: k, anMs: simdiMs() }; koy({ imlec: k }); return; }
  canli.saat = { caliyor: false, konum: k, anMs: simdiMs() };
  calinanDongu = d; calBekliyor = true; dinleSon = null;
  koy({ caliyor: true, imlec: k, dinlenen: null, prova: null, hiz: 1 });
  if (await basardi(d ? kopru().cal(k, d) : kopru().cal(k))) return sesGelmezseBitir(no);
  if (no === calNo) calmaBitti();
}
let calinanDongu: Aralik | null = null;
export function donguSimdi(s: ArayuzDurumu = al()): Aralik | null { const p = projesi(s); return s.dongu.acik && p ? donguAraligi(p, { ...s, cizilen: s.dongu.cizilen }) : null; }
const yenidenCal = (): void => { if (al().caliyor && al().hiz === 1 && !al().prova && al().dinlenen === null) void cal(konumSimdi()); };
export function donguDugmesi(): void {
  if (kayitta()) return;
  const acik = !al().dongu.acik;
  koy({ dongu: { acik, cizilen: null } });
  if (acik && !donguSimdi()) uyar('bilgi', 'Döngü için bir replik ya da klip seç. Shift’e basıp şeritte sürükleyerek de bölüm çizebilirsin.');
  yenidenCal();
}
export function donguCiz(a: number, b: number, bitti: boolean): void {
  const p = proje();
  if (!p || kayitta()) return;
  const cizilen = cizilenAralik(a, b, p.oran);
  if (cizilen) koy({ dongu: { acik: true, cizilen } });
  if (bitti && cizilen) yenidenCal();
}
export async function sarCal(yon: 1 | -1): Promise<void> {
  const p = proje();
  if (!p || kayitta()) return;
  if (al().prova || al().dinlenen !== null) dur();
  const hiz = sonrakiHiz(al().caliyor ? al().hiz : null, yon), k = Math.round(konumSimdi());
  if (al().caliyor && hiz === al().hiz) return;
  if (hiz === 1) return cal(k);
  if (yon > 0 ? k >= projeUzunlugu(p) : k <= 0) return dur();
  const no = ++calNo;
  canli.saat = { caliyor: false, konum: k, anMs: simdiMs() };
  calinanDongu = null; calBekliyor = true; dinleSon = null;
  koy({ caliyor: true, imlec: k, hiz });
  if (await basardi(kopru().sar(k, hiz))) return sesGelmezseBitir(no);
  if (no === calNo) calmaBitti();
}
export async function provaDugmesi(): Promise<void> {
  surukIptal();
  void taslagiYaz();
  const p = proje();
  if (!p || kayitta()) return;
  if (al().prova) return dur();
  dur();
  const s = al(), h = hedefBul(p, s.replik, s.kayitIz), bas = h.replik?.giris ?? s.imlec, konum = Math.max(0, bas - Math.max(0.5, s.geriSayim) * p.oran), no = ++calNo;
  canli.saat = { caliyor: false, konum, anMs: simdiMs() };
  calinanDongu = null; calBekliyor = true; dinleSon = null;
  koy({ caliyor: true, dinlenen: null, hiz: 1, imlec: konum, prova: { kalanSn: s.geriSayim, replik: h.replik?.id ?? null, bas } });
  if (await basardi(kopru().provaBasla(h.replik?.id ?? null, bas, s.geriSayim, s.kayitIz, s.bip, s.dongu.acik))) return sesGelmezseBitir(no);
  if (no === calNo) calmaBitti();
}
export function dur(): void {
  if (!al().caliyor || kayitta()) return;
  canli.saat = { caliyor: false, konum: Math.round(konumSimdi()), anMs: simdiMs() };
  durduMs = simdiMs(); calNo++;
  calmaBitti();
  void cagir(kopru().dur());
}
export function calDur(): void {
  const s = al(), p = proje();
  if (!p) return;
  if (kayitta(s)) return kaydiDurdur();
  if (s.caliyor) return dur();
  const son = projeUzunlugu(p);
  if (!son) return uyar('bilgi', 'Çalacak ses ya da video daha yok.');
  if (s.imlec < son) return void cal();
  const r = p.replikler.find(x => x.id === s.sonKayit);
  void cal(r && r.cikis === s.imlec ? r.giris : 0);
}
export function imlecKoy(ornek: number): void {
  const p = proje();
  if (!p || kayitta()) return;
  const k = kis(Math.round(ornek), 0, imlecSiniri(p));
  if (al().caliyor) void cal(k);
  else { canli.saat = { caliyor: false, konum: k, anMs: simdiMs() }; koy({ imlec: k }); }
}
export function imleceGit(ornek: number): void {
  if (kayitta()) return;
  void taslagiYaz();
  if (al().replik !== null) koy({ replik: null });
  imlecSuruk(ornek);
}
export function imlecSuruk(ornek: number): void {
  const once = al().imlec, p = proje();
  imlecKoy(ornek);
  if (p && !al().caliyor && !kayitta()) sesiniTara(Math.abs(al().imlec - once) < p.oran / 10 || simdiMs() - taraMs < 1000 ? once : al().imlec);
}
let taraMs = 0, taraBekleyen: number | null = null;
export function sesiniTara(once: number): void {
  if (!al().suruklerkenSes) return;
  taraMs = simdiMs();
  if (taraBekleyen !== null) return;
  taraBekleyen = once;
  requestAnimationFrame(() => {
    const o = taraBekleyen;
    taraBekleyen = null;
    if (o !== null && !al().caliyor && !kayitta()) void kopru().tara(al().imlec, o).catch(h => console.error(h));
  });
}
export const gorunenUzunluk = (): number => { const p = proje(); return p ? Math.max(isaretliUzunluk(p), konumSimdi()) : 0; };
export function imleciGoster(): void {
  const s = al(), p = proje(), g = goster(s.gorunum, konumSimdi(), s.en, s.caliyor);
  if (p && g !== s.gorunum) koy({ gorunum: sinirla(g, gorunenUzunluk(), s.en, p.oran) });
}

export function replikSec(r: Replik, imlecle = true): void {
  if (kayitta()) return;
  if (al().replik !== r.id) { void taslagiYaz(); soruKapat(); if (al().dongu.cizilen) koy({ dongu: { acik: al().dongu.acik, cizilen: null } }); }
  koy(s => ({ replik: r.id, ...(s.karakter && s.karakter !== r.karakter ? { karakter: null } : {}) }));
  if (imlecle) { if (al().caliyor) dur(); imlecKoy(r.giris); imleciGoster(); }
}
export const secimiKaldir = (): void => { if (kayitta()) return; void taslagiYaz(); koy({ replik: null, secili: new Set(), seciliIz: null, seciliIsaret: null }); };
export function karakterSec(karakter: Kimlik | null): void {
  const p = proje();
  if (!p || kayitta()) return;
  koy({ karakter });
  suzgecYaz(p, karakter);
  const l = suzulen(sirali(p), karakter), r = p.replikler.find(x => x.id === al().replik);
  if (!karakter || (r && r.karakter === karakter)) return;
  const yeni = siradakiEksik(l, null) ?? l[0];
  if (yeni) replikSec(yeni);
}
export async function alimDinle(alim: Kimlik): Promise<void> {
  if (!proje() || kayitta()) return;
  if (al().caliyor) { const ayni = al().dinlenen === alim; dur(); if (ayni) return; }
  const no = ++calNo;
  calBekliyor = true; dinleSon = null; dinleOncesi = al().imlec;
  calinanDongu = null;
  koy({ caliyor: true, dinlenen: alim, hiz: 1 });
  const y = await cagir(kopru().alimDinle(alim));
  if (no !== calNo) return;
  if (!y) return calmaBitti();
  dinleSon = y.son;
  if (!canli.saat.caliyor) canli.saat = { caliyor: false, konum: y.bas, anMs: simdiMs() };
  sesGelmezseBitir(no);
}

let oncekiAlimlar: ReadonlySet<Kimlik> = new Set(), oncekiAlim: Kimlik | null = null, durdurmaMs = 0;
const imlectenIzi = (p: Proje, s: ArayuzDurumu): Kimlik | null => imlectenHedef(p, s.replik, s.kayitIz).iz?.id ?? null;
export const izinKaydi = (iz: Kimlik): void => { if (!kayitta()) koy(s => ({ kayitIz: s.kayitIz === iz ? null : iz })); };
export async function kayitDugmesi({ imlecten = false, replik }: { imlecten?: boolean; replik?: Kimlik } = {}): Promise<void> {
  surukIptal();
  if (kayitta()) return kaydiDurdur();
  const secili = al().replik;
  if ((al().duzenlenen || al().istekNotu) && !(await taslagiYaz())) return;
  const p = proje();
  if (!p || kayitta()) return;
  if (al().durum?.salt) return uyar('uyari', 'Bu proje salt okunur açıldı, kayıt yapılamaz.');
  if (al().mesgul) return uyar('bilgi', 'Dosya ekleniyor. Bitince kaydedebilirsin.');
  const ses = al().ses;
  if (!ses?.hazir) {
    if (sesAciliyor(ses)) return uyar('bilgi', 'Mikrofon açılıyor. Birazdan yeniden bas.');
    return uyar('hata', ses?.hata ?? (ses?.girisler.length ? 'Mikrofon hazır değil.' : 'Mikrofon bulunamadı. Mikrofonu tak.'), { ad: 'Yeniden bağlan', yap: () => void aygitYenile() }, 'giris');
  }
  dur(); karsiKapat();
  const s = al(), iz = imlecten ? imlectenIzi(p, { ...s, replik: secili }) : s.kayitIz, h = hedefBul(p, imlecten ? null : replik ?? secili, iz), bas = h.replik?.giris ?? s.imlec;
  const konum = Math.max(0, bas - Math.max(0.5, s.geriSayim) * p.oran);
  canli.kayitTepeler = []; canli.kayitKare = 0; canli.kayitBas = null; canli.kayitBasKesin = false;
  oncekiAlimlar = new Set(p.alimlar.map(a => a.id));
  oncekiAlim = h.replik ? kullanilan(p, h.replik) ?? alimlari(p, h.replik).at(-1)?.id ?? null : null;
  calNo++; calBekliyor = false; dinleSon = null;
  canli.saat = { caliyor: false, konum, anMs: simdiMs() };
  koy({ aktarAcik: false, prova: null, hiz: 1, uyarilar: s.uyarilar.filter(u => u.konu !== 'alim' && u.konu !== 'kayit'), imlec: konum, caliyor: false, dinlenen: null, ...(imlecten ? { replik: null } : {}), kayit: { durum: 'geriSayim', kalanSn: s.geriSayim, replik: h.replik?.id ?? null, iz: h.iz?.id ?? null, izAdi: h.izAdi, bas } });
  if (!(await basardi(kopru().kayitBasla(h.replik?.id ?? null, bas, s.geriSayim, iz, s.bip))) && kayitta()) kayitKapandi(bas);
}
function kayitKapandi(imlec: number): void {
  const k = Math.max(0, Math.round(imlec));
  canli.saat = { caliyor: false, konum: k, anMs: simdiMs() }; durduMs = simdiMs();
  koy({ kayit: KAYIT_YOK, caliyor: false, dinlenen: null, prova: null, hiz: 1, imlec: k });
}
export function kaydiDurdur(): void {
  const k = al().kayit;
  if (k.durum === 'yok' || k.durum === 'bitiyor') return;
  koy({ kayit: { ...k, durum: 'bitiyor' } });
  durdurmaMs = simdiMs();
  void basardi(kopru().kayitDur()).then(oldu => { if (!oldu && al().kayit.durum === 'bitiyor') koy({ kayit: k }); });
}

export const aygitAnahtari = (a: Pick<AygitBilgisi, 'id' | 'kip'>): string => `${a.kip}|${a.id}`;
export const mikrofonSec = (id: string | null, kip: SesKipi): Promise<unknown> => cagir(kopru().girisSec(id, kip), 'giris');
export const kulaklikSec = (id: string | null): Promise<unknown> => cagir(kopru().cikisSec(id), 'cikis');
export const girisKanalSec = (kanallar: number[]): Promise<unknown> => cagir(kopru().girisKanal(kanallar), 'giris');
export const surucuPaneli = (): Promise<unknown> => cagir(kopru().surucuPaneli());
let duzeySon: number | null = null, duzeyIsi: Promise<void> | null = null;
export function girisDuzeyKoy(db: number): Promise<void> {
  duzeySon = db;
  return duzeyIsi ??= (async () => { try { while (duzeySon !== null) { const x = duzeySon; duzeySon = null; await cagir(kopru().girisDuzeyKoy(x), 'giris'); } } finally { duzeyIsi = null; } })();
}
export const aygitYenile = (): Promise<unknown> => cagir(kopru().aygitYenile(), 'aygit');
export const sesAciliyor = (s: SesDurumu | null): boolean => !s || s.girisAciliyor || s.cikisAciliyor;

async function aktarmayaBasla(is: () => Promise<Sonuc>): Promise<void> {
  if (al().caliyor) dur();
  karsiKapat();
  koy({ aktar: { calisiyor: true, oran: 0, sira: null, sonuc: null } });
  const y = await yaziyiBekle().then((oldu): Promise<Sonuc> | Sonuc => oldu ? is() : { tamam: false, kod: 'yazi', ileti: 'Yazdığın metin kaydedilemedi, dosya hazırlanmadı. Bu pencereyi kapat, metni kaydet, sonra yeniden dene.' }).catch((h: unknown): Sonuc => { console.error(h); return { tamam: false, kod: 'ic', ileti: 'Dosya hazırlanamadı. Bir daha dene.' }; });
  if (!y.tamam) koy({ aktar: { calisiyor: false, oran: 0, sira: null, sonuc: VAZGECTI.has(y.kod) ? null : aktarmaHatasi(y.ileti) } });
}
export const wavAl = (bit: 16 | 24 | 32, youtube = false): Promise<void> => aktarmayaBasla(() => kopru().wavAktar(bit, youtube));
export const videoAl = (youtube = false): Promise<void> => aktarmayaBasla(() => kopru().videoAktar(youtube));
export const izleriAl = (ayar: AyirAyari): Promise<void> => aktarmayaBasla(() => kopru().izleriAyir(ayar));
export const sesxAl = (): Promise<void> => aktarmayaBasla(() => kopru().sesxAktar());
export const gidisAl = (ayar: GidisAyari): Promise<void> => aktarmayaBasla(() => kopru().gidisPaketi(ayar));
export const donusAl = (ayar: DonusAyari): Promise<void> => aktarmayaBasla(() => kopru().donusPaketi(ayar));
export const aktarVazgec = (): void => { void cagir(kopru().aktarVazgec()); };

export const aktarAc = (tur: AktarTuru | null = null): void => { void taslagiYaz(); koy({ aktarAcik: true, aktarTuru: tur }); };
export const aktarSonucuSil = (): void => koy(s => ({ aktar: { ...s.aktar, sonuc: null } }));
function aktarmaSonucu(o: Extract<KopruOlay, { t: 'aktar' }>): AktarmaSonucu | null {
  if (!o.bitti) return null;
  if (o.vazgecildi) return { ...aktarmaHatasi('Vazgeçildi, dosya oluşmadı.'), vazgecildi: true };
  if (o.klasorAdi === undefined && o.dosyaAdi === undefined) return aktarmaHatasi(o.ileti ?? 'Dosya yazılamadı.');
  return { tamam: true, ileti: o.klasorAdi !== undefined ? `${o.toplam} dosya hazır: ${o.klasorAdi}` : `${o.dosyaAdi} hazır.`, notlar: o.notlar ?? [], klasor: o.klasorAdi !== undefined || o.klasorVar === true, lufs: o.lufs ?? null, tepeDb: o.tepeDb ?? null };
}

export function olayIsle(o: KopruOlay): void {
  switch (o.t) {
    case 'durum': return durumIsle(o.durum);
    case 'ses': {
      const { hazir, hata, girisAciliyor, cikisAciliyor, girisKoptu, cikisKoptu } = o.ses, giris = hazir && !girisAciliyor && !girisKoptu, cikis = giris && !hata && !cikisAciliyor && !cikisKoptu;
      const kalkar = (u: Uyari): boolean => u.konu === 'giris' ? giris : (u.konu === 'cikis' || u.konu === 'aygit') && cikis;
      return koy(s => ({ ses: o.ses, ...(giris ? {} : { girisOlu: false }), ...(s.uyarilar.some(kalkar) ? { uyarilar: s.uyarilar.filter(u => !kalkar(u)) } : {}) }));
    }
    case 'olcer': {
      const s = al(), simdi = performance.now(), tepe = Math.max(0, ...o.tepe);
      canli.olcer = { tepe, kirpma: o.kirpma, anMs: simdi };
      canli.sessizlik = sessizligiIzle(canli.sessizlik, `${s.ses?.girisKip}|${s.ses?.giris}|${s.ses?.girisKanallar.join()}`, tepe, simdi);
      const girisOlu = mikrofonOlu(canli.sessizlik);
      if (girisOlu !== s.girisOlu) koy({ girisOlu });
      return;
    }
    case 'miksOlcer': if (o.kisma) { canli.kisma = o.kisma; canli.kismaMs = performance.now(); } return;
    case 'efektler': return koy({ efektler: { liste: o.liste, hata: o.hata } });
    case 'guzel': return guzelIsle(o);
    case 'saat': return saatIsle(o);
    case 'kayit': return kayitIsle(o);
    case 'aktar': {
      if (al().paketAliniyor) return koy({ aktar: { calisiyor: !o.bitti, oran: o.oran, sira: null, sonuc: null } });
      const sonuc = aktarmaSonucu(o), acik = al().aktarAcik;
      koy({ aktar: { calisiyor: !o.bitti, oran: o.oran, sira: o.dosya !== undefined && o.toplam !== undefined ? [o.dosya, o.toplam] : null, sonuc: acik ? sonuc : null } });
      if (sonuc && !acik) uyar(sonuc.tamam || sonuc.vazgecildi ? 'bilgi' : 'hata', [sonuc.ileti, ...sonuc.notlar].join(' '));
      return;
    }
    case 'paket': return paketGeldi(o.onizleme);
    case 'oda': return koy(s => o.oda ? { oda: odaTazele(s.oda, o.oda) } : { oda: null, ...(s.odaPencere && s.odaPencere.tur !== 'ac' && s.odaPencere.tur !== 'katil' ? { odaPencere: null } : {}) });
    case 'projeIstendi': return void istenenProjeyiAc();
    case 'kapaniyor': return void yaziyiBitir().then(() => kopru().kapanisHazir()).catch(h => console.error(h));
    case 'uyari':
      if (kayitta() && o.ileti.startsWith('Mikrofon bağlantısı koptu')) return;
      return o.oneri === 'kayitlariTasi' ? tasimaOner(o.duzey, o.ileti) : uyar(o.duzey, o.ileti, undefined, o.konu);
  }
}
const tasimaOner = (duzey: Uyari['duzey'], ileti: string): void => uyar(duzey, ileti, { ad: 'Kayıtları da taşı', ipucu: 'Kayıtlar repliklerin yeni yerine taşınır; geri alınabilir', yap: () => {
  const p = proje(), i = p && kayitlariTasi(p);
  if (i) void islemUygula(i); else uyar('bilgi', p && yerindeVar(p) ? 'Bu kayıt videonun başına sığmıyor. “Düzelt”te elle taşı.' : 'Taşınacak kayıt yok.');
} }, 'tasima');
const projeBasi = (f: (p: Proje) => boolean): ((p: Proje) => boolean) => { const m = new WeakMap<Proje, boolean>(); return p => { let v = m.get(p); if (v === undefined) m.set(p, v = f(p)); return v; }; };
const kayikMi = projeBasi(p => kayitlariTasi(p)?.ileri.some(d => d.tablo === 'klipler') ?? false), yerindeVar = projeBasi(p => kayikMi(p) || yerindeKalanlar(p).size > 0);
function isinAyariDegisti(once: Proje, yeni: Proje, g: GuzelIsi): boolean {
  const eski = new Map(once.izler.map(z => [z.id, z])), izler = new Set(yeni.klipler.filter(k => g.klipler.has(k.id)).map(k => k.iz));
  return yeni.izler.some(z => { const e = eski.get(z.id); return !!e && izler.has(z.id) && JSON.stringify(guzelAyar(e)) !== JSON.stringify(guzelAyar(z)); });
}
const IZSIZ = { duzenlenen: null, istekNotu: null, kayitIz: null, sonKayit: null, seciliIz: null, seciliIsaret: null, seritGorunum: null, acikAlimlar: null, guzelIz: null, guzelIsi: null, guzelNotlar: null, karsi: null, oneri: null } as const;
const degisenMetin = (s: ArayuzDurumu, yeni: Proje): boolean => { const metni = (p: Proje | null | undefined): string | undefined => p?.replikler.find(r => r.id === s.replik)?.metin, m = metni(yeni); return !!s.oda && !s.oda.yonetmen && s.kayit.durum === 'yok' && s.mesgul === null && bekleyen === 0 && !temizle && !adimda && m !== undefined && m !== (metni(s.durum?.proje) ?? m); };
const metinliVar = (l: readonly Replik[]): boolean => l.some(r => !metinsizMi(r));
function durumIsle(d: Durum): void {
  const s = al(), yeni = d.proje, ayni = s.durum?.proje?.id === yeni?.id;
  const ek: Partial<ArayuzDurumu> = { durum: d };
  if (!ayni) Object.assign(ek, { metniDegisen: null, odaPencere: s.odaPencere?.tur === 'katil' ? s.odaPencere : null, ...(yeni ? {} : { oda: null }) }); else if (yeni && degisenMetin(s, yeni)) ek.metniDegisen = s.replik;
  if (bekleyen === 0 || temizle || !ayni) { ek.onizleme = null; temizle = false; }
  if (!yeni) {
    Object.assign(ek, { replik: null, secili: new Set(), imlec: 0, caliyor: false, dinlenen: null, prova: null, hiz: 1, dongu: { acik: false, cizilen: null }, aktarAcik: false, noktaAcik: false, ekran: 'kayit', karakter: null, kayit: KAYIT_YOK, ...IZSIZ, uyarilar: [] });
    calNo++; calBekliyor = false; dinleSon = null; canli.saat = { caliyor: false, konum: 0, anMs: 0 };
    koy(ek);
    if (s.durum?.proje) void sonlariOku();
    return;
  }
  const l = sirali(yeni);
  if (!ayni) {
    const kurtarilan = d.kurtarilan > 0 ? yeni.alimlar.at(-1)?.replik : null;
    const kurtulan = l.find(r => r.id === kurtarilan), hatirlanan = hatirlananSuzgec(yeni, l), karakter = kurtulan && kurtulan.karakter !== hatirlanan ? null : hatirlanan, ls = suzulen(l, karakter);
    const ilk = kurtulan ?? (metinliVar(ls) ? siradakiEksik(ls, null) ?? ls[0] : null) ?? null;
    Object.assign(ek, IZSIZ, { replik: ilk?.id ?? null, secili: new Set(), imlec: ilk?.giris ?? 0, ekran: 'kayit', karakter, dongu: { acik: false, cizilen: null }, dikey: 0, gorunum: sigdir(projeUzunlugu(yeni), s.en, yeni.oran), aktar: { calisiyor: false, oran: 0, sira: null, sonuc: null } });
    canli.saat = { caliyor: false, konum: ilk?.giris ?? 0, anMs: 0 };
    if (d.kurtarilan > 0) uyar('bilgi', d.kurtarilan === 1 ? 'Yarım kalan bir kayıt kurtarıldı. Tekrarların arasında duruyor.' : `Yarım kalan ${d.kurtarilan} kayıt kurtarıldı. Tekrarların arasında duruyorlar.`);
    if (d.salt) uyar('uyari', d.saltNedeni ?? 'Bu proje salt okunur açıldı. Dinleyebilirsin, değiştiremezsin.');
  } else {
    const eski = s.durum?.proje, idler = new Set(l.map(r => r.id)), karakter = s.karakter ? (l.some(r => r.karakter === s.karakter) ? s.karakter : null) : metinliVar(l) && !(eski && metinliVar(eski.replikler)) ? hatirlananSuzgec(yeni, l) : null, secilir = s.ekran === 'kayit' && s.kayit.durum === 'yok' ? suzulen(l, karakter) : l;
    ek.karakter = karakter;
    if (s.replik !== null && !secilir.some(r => r.id === s.replik)) {
      ek.replik = metinliVar(l) ? yerineSec(eski ? sirali(eski) : [], s.replik, secilir)?.id ?? null : null;
    } else if (s.replik === null && s.kayit.durum === 'yok' && metinliVar(l) && !(eski && metinliVar(eski.replikler))) {
      const ls = suzulen(l, karakter), ilk = siradakiEksik(ls, null) ?? ls[0] ?? null;
      ek.replik = ilk?.id ?? null;
      if (ilk && !s.caliyor && s.imlec === 0) { ek.imlec = ilk.giris; canli.saat = { caliyor: false, konum: ilk.giris, anMs: 0 }; }
    }
    if (s.duzenlenen !== null) {
      const t = s.duzenlenen, r = l.find(x => x.id === t.replik), taze = r && taslakKur(yeni, r);
      if (!taze) ek.duzenlenen = null; else if (dokunulmadi(t) && (taze.metin !== t.metin || taze.kisi !== t.kisi)) ek.duzenlenen = taze;
    }
    if (s.istekNotu !== null) {
      const n = s.istekNotu, r = l.find(x => x.id === n.replik), ilk = r?.durum === 'yeniden' ? r.yenidenNedeni ?? '' : '';
      if (!r) ek.istekNotu = null; else if (n.not === n.ilk && ilk !== n.ilk) ek.istekNotu = { ...n, not: ilk, ilk };
    }
    if (s.sonKayit !== null && !idler.has(s.sonKayit)) ek.sonKayit = null;
    if (s.acikAlimlar !== null && !idler.has(s.acikAlimlar)) ek.acikAlimlar = null;
    const izVar = (id: Kimlik | null): Kimlik | null => (yeni.izler.some(z => z.id === id) ? id : null);
    ek.kayitIz = izVar(s.kayitIz); ek.seciliIz = izVar(s.seciliIz);
    if (s.seciliIsaret !== null && !yeni.isaretler.some(x => x.id === s.seciliIsaret)) ek.seciliIsaret = null;
    if (eski && !eski.videolar.length && !eski.klipler.length && (yeni.videolar.length || yeni.klipler.length || projeUzunlugu(yeni) !== projeUzunlugu(eski))) ek.gorunum = sigdir(projeUzunlugu(yeni), s.en, yeni.oran);
    const var_ = new Set(yeni.klipler.map(k => k.id));
    if ([...s.secili].some(i => !var_.has(i))) ek.secili = new Set([...s.secili].filter(i => var_.has(i)));
  }
  const once = ayni && adimda ? s.durum?.proje : null, altyaziGeri = !!once && (SRT_ISLERI as readonly (string | null)[]).includes(d.yineleAd), oneriVar = s.uyarilar.some(u => u.konu === 'tasima');
  if (altyaziGeri || (oneriVar && !kayitlariTasi(yeni) && !yerindeVar(yeni))) ek.uyarilar = al().uyarilar.filter(u => u.konu !== 'tasima');
  koy(ek);
  if (once && ((altyaziGeri && oneriVar) || !kayikMi(once)) && kayikMi(yeni)) tasimaOner('uyari', 'Bazı kayıtların sesi repliklerin eski yerinde kaldı.');
  if (once && s.guzelIsi && !s.guzelIsi.vazgeciliyor && isinAyariDegisti(once, yeni, s.guzelIsi)) { guzelVazgec(); uyar('bilgi', 'Ayar değişti, güzelleştirme durduruldu.'); }
}
function saatIsle(o: Extract<KopruOlay, { t: 'saat' }>): void {
  const s = al();
  if (o.caliyor) {
    if (!s.caliyor && simdiMs() - durduMs < 500) return;
    calBekliyor = false;
    canli.saat = { caliyor: true, konum: o.konum, anMs: o.anMs, hiz: o.hiz ?? 1, dongu: calinanDongu };
    if (!s.caliyor) koy({ caliyor: true });
    if (dinleSon !== null && !kayitta(s) && o.konum >= dinleSon) dur();
  } else {
    if (calBekliyor) return;
    if (!s.caliyor) return;
    canli.saat = { caliyor: false, konum: o.konum, anMs: o.anMs };
    calmaBitti();
  }
}
function kayitIsle(o: Extract<KopruOlay, { t: 'kayit' }>): void {
  const s = al(), bitiyor = s.kayit.durum === 'bitiyor';
  if (o.prova) { if (s.prova) koy({ prova: { ...s.prova, kalanSn: o.kalanSn ?? 0 } }); return; }
  switch (o.durum) {
    case 'geriSayim': if (!bitiyor) koy({ kayit: { ...s.kayit, durum: 'geriSayim', kalanSn: o.kalanSn ?? 0 } }); return;
    case 'kayitta': {
      canli.kayitKare = o.kare;
      if (o.tepeler) canli.kayitTepeler.push(...o.tepeler);
      const p = proje(), n = canli.kayitTepeler.length >> 1;
      if (o.bas !== undefined) { canli.kayitBas = o.bas; canli.kayitBasKesin = true; }
      else if (p && n && canli.kayitBas === null) canli.kayitBas = konumSimdi() - n * tepeAdimi(p.oran);
      if (bitiyor) { if (simdiMs() - durdurmaMs > 2500) { durdurmaMs = simdiMs(); void cagir(kopru().kayitDur()); } }
      else if (s.kayit.durum !== 'kayitta') koy({ kayit: { ...s.kayit, durum: 'kayitta', kalanSn: 0 } });
      return;
    }
    case 'bitti': case 'hata': {
      const p = s.durum?.proje ?? null, alim = p?.alimlar.findLast(a => !oncekiAlimlar.has(a.id)), r = p?.replikler.find(x => x.id === (alim?.replik ?? s.kayit.replik)) ?? null, serbest = s.kayit.replik === null;
      kayitKapandi(serbest && alim ? r?.cikis ?? konumSimdi() : s.kayit.bas);
      const klip = p && alim ? p.klipler.find(k => k.kaynak.tur === 'belge' && k.kaynak.belge === alim.belge) : undefined, iz = p?.izler.find(z => z.id === klip?.iz);
      if (alim) koy({ sonKayit: r?.id ?? null });
      if (o.durum === 'hata') uyar('hata', o.ileti ?? 'Kayıt yarıda kaldı. O ana kadarki ses saklandı.', undefined, alim ? 'kayit' : undefined);
      else if (o.ileti) uyar('uyari', o.ileti, undefined, 'kayit');
      if (r && p && alim) kaydedildi(p, r, alim.id, klip, iz?.ad);
    }
  }
}
function kaydedildi(p: Proje, r: Replik, alim: Kimlik, klip: Klip | undefined, izAdi: string | undefined): void {
  const eski = oncekiAlim, sayi = alimlari(p, r).length, alttakiler = klip ? altindakiEskiler(p, klip).map(k => k.id) : [], binen = klip ? binenReplikler(p, klip).map(q => `${q.no}.`) : [], iz = p.izler.find(z => z.id === klip?.iz);
  const dene = (kur: (q: Proje) => Islem | null) => (): void => { const q = proje(), i = q && kur(q); if (i) void islemUygula(i); else uyar('bilgi', 'Bu kayıt artık çizelgede öyle durmuyor. Tekrarlar panelinden seçebilirsin.'); };
  if (eski !== null && eski !== alim) {
    if (al().paneller.alimlar !== 'acik') panelKoy('alimlar', 'acik');
    return uyar('bilgi', `${sayi}. tekrar kaydedildi. ${iz && !ayarBos(izAyari(p, iz)) ? 'Yenisi daha ham.' : 'Eskisi duruyor.'}`, [
      { ad: 'Eskisine dön', ipucu: 'Çizelgede önceki tekrarı kullanır. Yenisi de listede kalır.', yap: dene(q => alimSec(q, r.id, eski)) },
      ...(alimiAyir(p, eski) ? [{ ad: 'İkisini de tut', ipucu: 'Önceki tekrarı aynı yerde, yeni bir ize koyar.', yap: dene(q => alimiAyir(q, eski)) }] : [])], 'alim', klip?.id);
  }
  if (klip && binen.length) return uyar('bilgi', `Kaydedildi. ${new Intl.ListFormat('tr').format(binen)} ${binen.length > 1 ? 'repliklerle' : 'replikle'} üst üste biniyor.`, { ad: 'Ayrı ize koy', ipucu: 'Bu kaydı aynı yerde, yeni bir ize taşır. İkisi de duyulur.', yap: dene(q => klipTasiYeniIze(q, [klip.id], 0)) }, 'alim', klip.id);
  if (klip && alttakiler.length) return uyar('bilgi', 'Kaydedildi. Altındaki eski kayıt duruyor.', [
    { ad: 'Eskisine dön', ipucu: 'Yeni klibi çizelgeden kaldırır. Kaydı tekrarlarda durur.', yap: dene(q => klipSil(q, [klip.id])) },
    { ad: 'İkisini de tut', ipucu: 'Altta kalanı aynı yerde, yeni bir ize taşır.', yap: dene(q => klipTasiYeniIze(q, alttakiler, 0)) }], 'alim', klip.id);
  uyar('bilgi', `Kaydedildi: ${replikAdi(p, r)}${izAdi ? `. İz: ${izAdi}` : ''}.`);
}
export const tepeAdimi = (oran: number): number => (256 * oran) / (al().ses?.girisOran ?? oran);

export function gorunumKoy(g: Gorunum): void {
  const s = al(), p = proje();
  if (p) koy({ gorunum: sinirla(g, gorunenUzunluk(), s.en, p.oran) });
}

export const odak: { klip: Kimlik | null } = { klip: null };
const NOT_BURADA = ' Notlar yukarıda.', NOT_ORADA = ' Notlar “Sesi güzelleştir”de.';
const notYeri = (l: Uyari[], ekran: Ekran): Uyari[] => { const [eski, yeni] = ekran === 'guzel' ? [NOT_ORADA, NOT_BURADA] : [NOT_BURADA, NOT_ORADA]; return l.some(u => u.ileti.endsWith(eski)) ? l.map(u => (u.ileti.endsWith(eski) ? { ...u, ileti: u.ileti.slice(0, -eski.length) + yeni } : u)) : l; };
export function ekranKoy(ekran: Ekran): void {
  const s = al(), p = proje();
  if (kayitta(s)) return;
  void taslagiYaz();
  if (s.ekran === 'kayit' && ekran !== 'kayit' && p) { const r = p.replikler.find(x => x.id === (s.replik ?? s.sonKayit)); odak.klip = r ? repligiCalan(p, r)?.id ?? null : null; }
  if (ekran === 'guzel' && s.ekran !== 'guzel' && p) {
    const klip = s.ekran === 'duzelt' ? p.klipler.find(k => s.secili.has(k.id))?.iz ?? s.seciliIz : null, r = p.replikler.find(x => x.id === (s.replik ?? s.sonKayit)), iz = klip ?? (r ? repligiCalan(p, r)?.iz : null);
    if (iz) koy({ guzelIz: iz });
  }
  if (ekran !== 'guzel') karsiKapat();
  if (ekran === 'kayit' && s.ekran !== 'kayit' && p && s.karakter && s.replik !== null) {
    const l = suzulen(sirali(p), s.karakter);
    if (l.length && !l.some(r => r.id === s.replik)) koy({ replik: yerineSec(sirali(p), s.replik, l)?.id ?? null });
  }
  koy({ ekran, aktarAcik: false, uyarilar: notYeri(al().uyarilar, ekran) });
}
export function klibeOdaklan(id: Kimlik): void {
  const s = al(), k = proje()?.klipler.find(x => x.id === id);
  if (!k) return;
  const genis = k.uzunluk / s.gorunum.sik >= 90, sik = genis ? s.gorunum.sik : k.uzunluk / Math.min(180, s.en * 0.3), a = (k.bas - s.gorunum.bas) / sik;
  if (!genis || a < 0 || a > s.en - 40) gorunumKoy({ sik, bas: k.bas + k.uzunluk / 2 - (s.en / 2) * sik });
}

const YOK: readonly Kimlik[] = [];
export const kayipSesler = (s: ArayuzDurumu = al()): readonly Kimlik[] => s.durum?.kayipSes ?? YOK;
export function guzeleGit(iz: Kimlik): void { ekranKoy('guzel'); sesSec(iz); }
export const notlariKapat = (): void => koy({ guzelNotlar: null });
export const guzelIzi = (s: ArayuzDurumu = al()): Iz | null => { const p = projesi(s); return p && seciliSes(p, s.guzelIz); };
export function karsiKapat(): void {
  if (al().karsi === null) return;
  koy({ karsi: null });
  void cagir(kopru().karsilastir(null));
}
export function sesSec(iz: Kimlik): void {
  if (kayitta() || guzelIzi()?.id === iz) return;
  if (al().karsi) { dur(); karsiKapat(); }
  koy({ guzelIz: iz });
}
export function guzelAyarla(yeni: Partial<GuzelAyar>): void {
  const p = proje(), z = guzelIzi();
  if (p && z) void islemUygula(izGuzelAyari(p, z.id, { ...izAyari(p, z), ...yeni }));
}
let guzelNo = 0;
async function guzelBasla(klipler: readonly Kimlik[], ayar: GuzelAyar, ad: string): Promise<void> {
  if (!klipler.length) return;
  dur(); karsiKapat();
  const no = ++guzelNo;
  koy({ guzelIsi: { no, is: null, ad, klipler: new Set(klipler), oran: 0, vazgeciliyor: false }, guzelNotlar: null });
  const is = await cagir(kopru().guzellestir([...klipler], ayar)), g = al().guzelIsi;
  if (g?.no !== no) return;
  if (is === undefined) return koy({ guzelIsi: null });
  koy({ guzelIsi: { ...g, is } });
  if (g.vazgeciliyor) void cagir(kopru().guzelVazgec(is));
}
const isYok = (): boolean => !kayitta() && al().guzelIsi === null;
export async function guzelUygula(): Promise<void> {
  const p = proje(), z = guzelIzi();
  if (!p || !z || !isYok()) return;
  const ayar = izAyari(p, z), h = sesHali(p, z, kayipSesler());
  if (ayarBos(ayar)) { dur(); return void await islemUygula(hamaDon(p, h.bekleyen)); }
  await guzelBasla(h.bekleyen, ayar, z.ad);
}
export async function hepsineUygula(): Promise<void> {
  const p = proje(), z = guzelIzi();
  if (!p || !z || !isYok()) return;
  const ayar = izAyari(p, z), i = hepsininAyari(p, z);
  if (i && !(await islemUygula(i))) return;
  const adlar: string[] = [], q = proje(), l = q ? [...new Map([...oyuncuSesleri(q), ...q.izler.filter(x => x.id === z.id)].map(x => [x.id, x])).values()].flatMap(x => { const b = sesHali(q, x, kayipSesler()).bekleyen; if (b.length) adlar.push(x.ad); return b; }) : [];
  if (l.length && ayarBos(ayar)) return void await islemUygula(hamaDon(q!, l));
  if (l.length) await guzelBasla(l, ayar, adlar.length === 1 ? adlar[0]! : 'Bütün sesler'); else uyar('bilgi', 'Bütün sesler zaten bu ayarda.');
}
export function guzelVazgec(): void {
  const g = al().guzelIsi;
  if (!g || g.vazgeciliyor) return;
  koy({ guzelIsi: { ...g, vazgeciliyor: true } });
  if (g.is) void cagir(kopru().guzelVazgec(g.is));
}
function guzelSonucu(p: Proje | null, g: GuzelIsi): string {
  const b = new Map(p?.belgeler.map(x => [x.id, x]));
  const ham = p ? isinHami(p, g.klipler, kayipSesler()) : 0;
  return p?.klipler.some(k => g.klipler.has(k.id) && islenmisBelge(k, b) !== null) ? `${g.ad} hazır${ham ? `, ${ham} parça ham kaldı` : ''}.` : `${g.ad}: yapılacak bir şey yok, ses ham kaldı.`;
}
function guzelIsle(o: Extract<KopruOlay, { t: 'guzel' }>): void {
  const g = al().guzelIsi;
  if (!g || (g.is !== null && g.is !== o.is)) return;
  if (!o.bitti) return koy({ guzelIsi: { ...g, is: o.is, oran: kis(o.oran, 0, 1) } });
  koy({ guzelIsi: null });
  if (o.vazgecildi) return;
  if (o.ileti !== undefined) return uyar('hata', o.ileti);
  const l = o.notlar ?? [];
  if (l.length) koy({ guzelNotlar: { ad: g.ad, l, klipler: g.klipler } });
  uyar('bilgi', `${guzelSonucu(proje(), g)}${!l.length ? '' : al().ekran === 'guzel' ? NOT_BURADA : NOT_ORADA}`);
}
export async function hamaCevir(): Promise<void> {
  const p = proje(), z = guzelIzi();
  if (!p || !z || !isYok()) return;
  dur(); karsiKapat();
  await islemUygula(tamHam(p, z));
}
export async function karsilastirDinle(taraf: Taraf): Promise<void> {
  const p = proje(), z = guzelIzi();
  if (!p || !z || kayitta()) return;
  if (z.sustur) return uyar('bilgi', 'Bu ses susturulmuş, duyulmaz. “Düzelt”te sesini aç.');
  const h = sesHali(p, z, kayipSesler()), islenmis = new Set(h.islenmis);
  if (!islenmis.size) return;
  const simdiki = konumSimdi(), konum = dinlemeYeri(h.klipler.filter(k => islenmis.has(k.id)), simdiki, p.oran / 5);
  if (al().prova || al().dinlenen !== null || al().hiz !== 1) dur();
  koy({ karsi: { iz: z.id, taraf } });
  if ((await cagir(kopru().karsilastir({ klipler: h.islenmis, taraf }))) === undefined) return void koy({ karsi: null });
  if (al().karsi?.iz !== z.id || al().karsi?.taraf !== taraf) return;
  if (konum !== null && (!al().caliyor || konum !== simdiki)) void cal(konum);
}
export const tarafCevir = (): void => void karsilastirDinle(al().karsi?.taraf === 'sonra' ? 'once' : al().karsi ? 'sonra' : 'once');
export async function sesimiDinle(): Promise<void> {
  const p = proje(), z = guzelIzi(), sor = kopru().sesimiDinle;
  if (!p || !z || !sor || kayitta() || al().oneri?.sonuc === null) return;
  koy({ oneri: { iz: z.id, sonuc: null } });
  const sonuc = await cagir(sor(sesHali(p, z).klipler.map(k => k.id)));
  if (al().oneri?.iz === z.id && al().oneri?.sonuc === null) koy({ oneri: sonuc ? { iz: z.id, sonuc } : null });
}
export const oneriKapat = (): void => koy({ oneri: null });
