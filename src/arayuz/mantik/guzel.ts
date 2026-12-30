import type { Efekt, Iz, Kimlik, Klip, Proje } from '../../ortak/proje.ts';
import { DERTLER, type Dert, type EfektBilgisi, type EfektParametresi, type GuzelAyar, type Islem } from '../../ortak/sozlesme.ts';
import { GUZEL_VARSAYILAN, guzelAyar, hamaDon, islenmisBelge, izGuzelAyari, klipGuzeli } from '../../cekirdek/guzellestir.ts';
import { islemKur, izDegistir, ozgunSes } from '../../cekirdek/islemler.ts';
import { sayiYaz } from './yazim.ts';

export const DERT_CUMLESI: Record<Dert, string> = {
  teneke: 'Boğuk ya da cızırtılı, telefondan alınmış gibi.',
  idare: 'Kulaklık ya da ucuz masa mikrofonu.',
  iyi: 'Ses zaten temiz, neredeyse dokunulmaz.',
  banyo: 'Kelimelerin arkasında yankı var. Azalır, tümüyle gitmez.',
  ufleme: 'P ve B harflerinde gümleyen ses.',
  roket: 'Arkada fan sesi var. Sözün altında biraz kalabilir.',
  vizilti: 'Arkada hep aynı tonda öten bir ses.',
  yilan: 'S, ş ve ç harfleri kulağı tırmalıyor.',
  fisilti: 'Bir yeri çok alçak, bir yeri çok yüksek.',
  kirmizi: 'Ses patlamış. Yumuşar; çok patlaksa yeniden kaydet.',
};
export const dertAdi = (d: string): string => DERTLER.find(x => x.kimlik === d)?.ad ?? d;

export function izAyari(p: Proje, z: Iz): GuzelAyar {
  const a = guzelAyar(z) ?? p.klipler.reduce<GuzelAyar | null>((v, k) => v ?? (k.iz === z.id ? klipGuzeli(k) : null), null);
  return a ? { dertler: a.dertler, guc: a.guc, duzey: a.duzey } : GUZEL_VARSAYILAN;
}
export function dertCevir(a: GuzelAyar, dert: Dert): GuzelAyar {
  if (a.dertler.includes(dert)) return { ...a, dertler: a.dertler.filter(d => d !== dert) };
  const mikrofon = DERTLER.find(d => d.kimlik === dert)?.mikrofon ?? false, dusen = new Set<string>(mikrofon ? DERTLER.filter(d => d.mikrofon).map(d => d.kimlik) : []);
  return { ...a, dertler: DERTLER.map(d => d.kimlik as string).filter(d => d === dert || (a.dertler.includes(d) && !dusen.has(d))) };
}
export const ayarBos = (a: GuzelAyar): boolean => !a.duzey && (a.dertler.length === 0 || a.guc === 0);
const ayniAyar = (a: GuzelAyar, b: GuzelAyar): boolean => a.guc === b.guc && a.duzey === b.duzey && a.dertler.length === b.dertler.length && a.dertler.every(d => b.dertler.includes(d));

const sesKlipleri = (p: Proje, iz: Kimlik): Klip[] => p.klipler.filter(k => k.iz === iz && k.kaynak.tur === 'belge');
export function sesler(p: Proje): Iz[] {
  const oz = new Set(ozgunSes(p)?.izler.map(z => z.id)), dolu = new Set(p.klipler.filter(k => k.kaynak.tur === 'belge').map(k => k.iz));
  return p.izler.filter(z => z.rol !== 'kilavuz' && !oz.has(z.id) && dolu.has(z.id));
}
export const oyuncuSesleri = (p: Proje): Iz[] => sesler(p).filter(z => z.rol === 'diyalog' || z.rol === 'diger');
export function seciliSes(p: Proje, istenen: Kimlik | null): Iz | null { const l = sesler(p); return l.find(z => z.id === istenen) ?? l.find(z => !z.sustur) ?? l[0] ?? null; }
export function komsuSes(p: Proje, simdiki: Kimlik | null, yon: 1 | -1): Iz | null {
  const l = sesler(p), i = l.findIndex(z => z.id === simdiki);
  return l[Math.min(l.length - 1, Math.max(0, i + yon))] ?? null;
}

export interface SesHali { klipler: Klip[]; islenmis: Kimlik[]; bekleyen: Kimlik[]; hal: 'ham' | 'hazir' | 'degisti'; neden: 'ayar' | 'yeni' | 'kayip' | null }
export function sesHali(p: Proje, z: Iz, kayip: readonly Kimlik[] = []): SesHali {
  const klipler = sesKlipleri(p, z.id), belgeler = new Map(p.belgeler.map(b => [b.id, b])), ayar = izAyari(p, z), bos = ayarBos(ayar), islenmis: Kimlik[] = [], bekleyen: Kimlik[] = [];
  let isaretli = 0, eksik = false, ayarli = false;
  for (const k of klipler) {
    const g = klipGuzeli(k), medya = islenmisBelge(k, belgeler)?.kanallar[0]?.[0]?.medya, yok = !!medya && kayip.includes(medya), var_ = !!medya && !yok;
    eksik ||= yok;
    if (g) { isaretli++; ayarli ||= !ayniAyar(g, ayar); }
    if (var_) islenmis.push(k.id);
    if (bos ? g : !g || !ayniAyar(g, ayar) || (g.belge !== null && !var_)) bekleyen.push(k.id);
  }
  const hal = isaretli === 0 ? 'ham' : bekleyen.length ? 'degisti' : 'hazir';
  return { klipler, islenmis, bekleyen, hal, neden: hal !== 'degisti' ? null : ayarli || bos ? 'ayar' : eksik ? 'kayip' : 'yeni' };
}
export function hamKalan(p: Proje, z: Iz, kayip: readonly Kimlik[] = []): number {
  const h = sesHali(p, z, kayip), islenmis = new Set(h.islenmis), bekleyen = new Set(h.bekleyen);
  return ayarBos(izAyari(p, z)) ? 0 : h.klipler.filter(k => !k.sustur && bekleyen.has(k.id) && !islenmis.has(k.id)).length;
}
export function isinHami(p: Proje, isteki: ReadonlySet<Kimlik>, kayip: readonly Kimlik[] = []): number {
  const l = p.klipler.filter(k => isteki.has(k.id)), izler = new Set(l.map(k => k.iz)), belgeler = new Set(l.map(k => k.kaynak.tur === 'belge' ? k.kaynak.belge : null));
  return p.izler.filter(z => izler.has(z.id)).reduce((n, z) => n + (ayarBos(izAyari(p, z)) ? sesKlipleri(p, z.id).filter(k => k.kaynak.tur === 'belge' && belgeler.has(k.kaynak.belge) && !k.sustur && !klipGuzeli(k)).length : hamKalan(p, z, kayip)), 0);
}
const gucsuzMu = (a: GuzelAyar): boolean => a.guc === 0 && a.dertler.length > 0;
export function sesYazisi(h: SesHali, a: GuzelAyar, canli: boolean): string {
  if (h.hal === 'degisti') return h.neden === 'yeni' ? `${h.bekleyen.length} yeni kayıt daha ham` : h.neden === 'kayip' ? 'İşlenmiş dosyası kayıp, ham çalar' : 'Ayar değişti, uygulanmadı';
  if (h.hal === 'hazir') return (gucsuzMu(a) ? '' : a.dertler.map(dertAdi).join(', ')) || (a.duzey ? 'Düzeyi toplanır' : 'Hazır');
  return !ayarBos(a) ? 'Ham ses, ayar uygulanmadı' : canli ? 'Ayrıntı ayarı açık' : 'Ham ses';
}
export function guzelIpucu(h: SesHali, a: GuzelAyar, otekiDuzeysiz: boolean): string {
  const bos = ayarBos(a), gucsuz = gucsuzMu(a), yalnizDuzey = 'Güç 0, yalnız düzey toplanır. Uygula’ya bas.';
  if (h.hal === 'degisti') {
    if (bos) return `${gucsuz ? 'Güç 0.' : 'Seçimi kaldırdın.'} Uygula’ya basınca ham hâline döner.`;
    if (h.neden === 'yeni') return 'Yeni kayıt daha ham. Uygula’ya bas, o da işlensin.';
    if (h.neden === 'kayip') return 'İşlenmiş dosyası kayıp, ham çalıyor. Uygula’ya bas.';
    return gucsuz ? yalnizDuzey : 'Ayar değişti. Duymak için Uygula’ya bas.';
  }
  if (h.hal === 'hazir') return a.duzey && otekiDuzeysiz ? 'Hazır. Öteki seslerde de Düzeyi topla’yı aç.' : 'Hazır. Önce ve Sonra ile karşılaştır.';
  return bos ? gucsuz ? 'Güç 0, ses ham kalır. Gücü artır.' : 'Yukarıdan bir dert seç.' : gucsuz ? yalnizDuzey : 'Seçtin. Duymak için Uygula’ya bas.';
}
export const hepsininAyari = (p: Proje, z: Iz): Islem | null => {
  const a = izAyari(p, z), l = oyuncuSesleri(p).filter(x => x.id !== z.id).flatMap(x => izGuzelAyari(p, x.id, a)?.ileri ?? []);
  return l.length ? islemKur(p, 'Hepsine uygula', l) : null;
};
const acikEfekt = (e: Efekt): boolean => e.acik && e.konum === 'faderOnce';
export const hamMi = (p: Proje, z: Iz): boolean => !sesKlipleri(p, z.id).some(k => klipGuzeli(k)) && !z.efektler.some(acikEfekt);
export function tamHam(p: Proje, z: Iz): Islem | null {
  const l = [...(hamaDon(p, sesKlipleri(p, z.id).map(k => k.id))?.ileri ?? []), ...(z.efektler.some(acikEfekt) ? izDegistir(p, z.id, { efektler: z.efektler.map(e => acikEfekt(e) ? { ...e, acik: false } : e) }, '')?.ileri ?? [] : [])];
  return l.length ? islemKur(p, 'Ham hâline dön', l) : null;
}
export function dinlemeYeri(l: readonly Pick<Klip, 'bas' | 'uzunluk'>[], imlec: number, pay: number): number | null {
  const s = [...l].sort((a, b) => a.bas - b.bas);
  if (s.some(k => imlec >= k.bas && imlec < k.bas + k.uzunluk - pay)) return imlec;
  return (s.find(k => k.bas >= imlec) ?? s[0])?.bas ?? null;
}

export interface AyrintiTuru { efekt: string; ad: string; cumle: string; gosterilen: readonly string[]; baslangic: Readonly<Record<string, number>>; olcer: boolean }
export const AYRINTILAR: readonly AyrintiTuru[] = [
  { efekt: 'klasik-suzgec', ad: 'Süzgeç', cumle: 'Seçtiğin yerin altını ya da üstünü keser.', gosterilen: ['yon', 'frekans', 'derece'], baslangic: { yon: 1, frekans: 80, derece: 2 }, olcer: false },
  { efekt: 'bas-tiz', ad: 'Bas ve tiz', cumle: 'Sesin kalınını ve incesini açar, kısar.', gosterilen: ['bas', 'tiz', 'kazanc'], baslangic: {}, olcer: false },
  { efekt: 'gurultu-kapisi', ad: 'Gürültü kapısı', cumle: 'Konuşma yokken arkadaki sesi kısar.', gosterilen: ['esik', 'azaltma', 'birakma'], baslangic: {}, olcer: true },
  { efekt: 'kompresor', ad: 'Kompresör', cumle: 'Yüksek yerleri kısar, ses daha dengeli olur.', gosterilen: ['esik', 'oran', 'makyaj'], baslangic: { makyaj: 0 }, olcer: true },
];
const ZINCIR = ['klasik-suzgec', 'gurultu-kapisi', 'kompresor', 'bas-tiz'];

export const ilkDeger = (x: EfektParametresi, baslangic: Readonly<Record<string, number>> = {}): number => baslangic[x.kimlik] ?? x.varsayilan;
export const efektBul = (l: readonly Efekt[], tur: string): Efekt | null => l.find(e => e.tur === tur && e.konum === 'faderOnce') ?? null;
export function paramOku(e: Efekt | null, x: EfektParametresi, baslangic: Readonly<Record<string, number>> = {}): number {
  const d = e?.param[x.kimlik], n = typeof d === 'boolean' ? Number(d) : d;
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(x.encok, Math.max(x.enaz, n)) : ilkDeger(x, baslangic);
}
export function efektKoy(l: readonly Efekt[], b: EfektBilgisi, yeni: { acik?: boolean; param?: Record<string, number> }, baslangic: Readonly<Record<string, number>> = {}): Efekt[] {
  const eski = efektBul(l, b.kimlik);
  if (eski) return l.map(e => e === eski ? { ...e, ...(yeni.acik === undefined ? {} : { acik: yeni.acik }), param: { ...e.param, ...yeni.param } } : e);
  const e: Efekt = { id: crypto.randomUUID(), tur: b.kimlik, surum: 1, acik: yeni.acik ?? true, karisim: 1, konum: 'faderOnce', param: { ...Object.fromEntries(b.parametreler.map(x => [x.kimlik, ilkDeger(x, baslangic)])), ...yeni.param } };
  const sira = ZINCIR.indexOf(b.kimlik), yer = sira < 0 ? -1 : l.findIndex(x => ZINCIR.indexOf(x.tur) > sira);
  return yer < 0 ? [...l, e] : [...l.slice(0, yer), e, ...l.slice(yer)];
}
export const kismaSirasi = (l: readonly Efekt[], tur: string): number => l.some(acikEfekt) ? l.filter(e => e.konum === 'faderOnce').findIndex(e => e.tur === tur) : -1;

const katli = (x: EfektParametresi): boolean => x.tur === 'sayi' && x.enaz > 0 && x.encok / x.enaz >= 100;
export const SURGU_BOYU = 1000;
export const paramYeri = (x: EfektParametresi, v: number): number => SURGU_BOYU * (katli(x) ? Math.log(v / x.enaz) / Math.log(x.encok / x.enaz) : (v - x.enaz) / (x.encok - x.enaz || 1));
export function yerdenParam(x: EfektParametresi, yer: number): number {
  const o = yer / SURGU_BOYU, v = katli(x) ? x.enaz * (x.encok / x.enaz) ** o : x.enaz + o * (x.encok - x.enaz);
  if (yer <= 0) return x.enaz;
  if (yer >= SURGU_BOYU) return x.encok;
  return (x.tur === 'tam' ? Math.round(v) : Number(katli(x) ? v.toPrecision(v < 10 ? 2 : 3) : (x.encok - x.enaz > 200 ? Math.round(v) : v).toFixed(1))) + 0;
}
export const paramAdimi = (x: EfektParametresi): number => x.tur === 'tam' ? SURGU_BOYU / (x.encok - x.enaz || 1) : 1;
export function paramYaz(x: EfektParametresi, v: number): string {
  if (x.birim === ':1') return `${sayiYaz(v, v % 1 ? 1 : 0)}:1`;
  if (x.birim === 'Hz' && v >= 1000) return `${sayiYaz(v / 1000, v % 1000 ? 1 : 0)} kHz`;
  return `${x.birim === 'dB' && x.enaz < 0 && x.encok > 0 && v > 0 ? '+' : ''}${sayiYaz(v, Math.abs(v % 1) > 1e-9 && Math.abs(v) < 1000 ? 1 : 0)}${x.birim ? ` ${x.birim}` : ''}`;
}

export function yukseklikCumlesi(lufs: number | null | undefined, tepeDb: number | null | undefined, sinirli: boolean, youtube = false): { iyi: boolean; yazi: string } | null {
  if (typeof lufs !== 'number' || !Number.isFinite(lufs)) return null;
  const olcu = `Ölçülen: ${sayiYaz(lufs)} LUFS.`, patlak = typeof tepeDb === 'number' && tepeDb > -0.95 && !sinirli ? ' Ses tavana çok yakın, sınırlayıcıyı aç.' : '';
  const [iyi, yazi] = lufs > -13 ? [false, 'Ses YouTube için yüksek, YouTube kendisi kısar.'] : lufs >= -16 ? [!patlak, 'Ses yüksekliği YouTube için uygun.']
    : lufs <= -22 && lufs >= -24 ? [false, 'Televizyon için uygun, YouTube’da kısık duyulur.'] : [false, 'Ses YouTube’da öteki videolardan kısık duyulur.'];
  return { iyi: iyi as boolean, yazi: `${yazi} ${olcu}${patlak}${!youtube && lufs < -16 ? ' “YouTube yüksekliğine getir”i açıp yeniden alabilirsin.' : ''}` };
}
