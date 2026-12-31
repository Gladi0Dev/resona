import type { Alim, Altyazi, Db, Fade, Isaret, Iz, Json, Karakter, Kimlik, Klip, Medya, Ornek, Proje, Replik, SesBelgesi, Varlik, Video } from '../ortak/proje.ts';
import { BEKLER, YENIDEN_ISTEGI } from '../ortak/paket.ts';
import type { Degisiklik, Islem } from '../ortak/sozlesme.ts';
import { RENKLER } from './bosProje.ts';
import { bosIz, islemOku, istegeBagli, SemaHatasi, SINIR, type Tablo } from './sema.ts';
import type { SrtSatiri } from './srt.ts';
import { msOrnek } from './zamanKodu.ts';

export class IslemHatasi extends Error { override name = 'IslemHatasi'; }

const YAKIN = 64;
export class Yazim {
  readonly p: Proje;
  private tablolar = new Map<Tablo, { dizi: Varlik[]; yer: Map<Kimlik, number> }>();
  constructor(p: Proje) { this.p = { ...p }; }

  private tablo(t: Tablo): { dizi: Varlik[]; yer: Map<Kimlik, number> } {
    let k = this.tablolar.get(t);
    if (!k) {
      const dizi: Varlik[] = [...this.p[t]];
      k = { dizi, yer: new Map(dizi.map((v, i) => [v.id, i])) };
      this.tablolar.set(t, k);
      (this.p as unknown as Record<string, Varlik[]>)[t] = dizi;
    }
    return k;
  }
  private bul(t: Tablo, id: Kimlik): number {
    const k = this.tablo(t), i = k.yer.get(id);
    if (i === undefined) return -1;
    for (let n = 0; n <= YAKIN; n++) { if (k.dizi[i - n]?.id === id) return i - n; if (k.dizi[i + n]?.id === id) return i + n; }
    k.yer = new Map(k.dizi.map((v, n) => [v.id, n]));
    return k.yer.get(id)!;
  }
  varMi(t: Tablo, id: Kimlik): boolean { return this.tablo(t).yer.has(id); }

  yap(d: Degisiklik): [Degisiklik, Degisiklik] {
    const { tablo: t, id, alan } = d;
    if (alan !== undefined) {
      const tek = t === 'proje' ? this.p : t === 'master' ? this.p.master : null, i = tek ? 0 : this.bul(t as Tablo, id);
      const eski = tek ?? this.tablo(t as Tablo).dizi[i];
      if (!eski || eski.id !== id) throw new IslemHatasi(`Değiştirilecek nesne projede yok (${t}).`);
      const v = eski as unknown as Record<string, unknown>, onceki = Object.hasOwn(v, alan) ? v[alan] : null, yeni = { ...v };
      if (d.deger === null && istegeBagli(t, alan)) delete yeni[alan]; else yeni[alan] = d.deger;
      if (t === 'proje') { if (d.deger === null && istegeBagli(t, alan)) delete (this.p as unknown as Record<string, unknown>)[alan]; else (this.p as unknown as Record<string, unknown>)[alan] = d.deger; }
      else if (t === 'master') this.p.master = yeni as unknown as Proje['master'];
      else this.tablo(t).dizi[i] = yeni as unknown as Varlik;
      return [d, { tablo: t, id, alan, deger: onceki }];
    }
    if (t === 'proje' || t === 'master') throw new IslemHatasi('Proje bütünüyle değiştirilemez.');
    const k = this.tablo(t), i = this.bul(t, id);
    if (d.deger === null) {
      if (i < 0) throw new IslemHatasi(`Silinecek nesne projede yok (${t}).`);
      const [eski] = k.dizi.splice(i, 1);
      k.yer.delete(id);
      return [d, { tablo: t, id, deger: eski, sira: i }];
    }
    if (i >= 0) { const eski = k.dizi[i]; k.dizi[i] = d.deger as Varlik; return [{ tablo: t, id, deger: d.deger }, { tablo: t, id, deger: eski }]; }
    const yer = Math.min(d.sira ?? k.dizi.length, k.dizi.length);
    k.dizi.splice(yer, 0, d.deger as Varlik);
    k.yer.set(id, yer);
    return [{ tablo: t, id, deger: d.deger, sira: yer }, { tablo: t, id, deger: null }];
  }
  kaliciYap(l: readonly Degisiklik[] | undefined): Degisiklik[] {
    const c: Degisiklik[] = [];
    for (const d of l ?? []) if (d.alan === undefined && d.deger !== null && d.tablo !== 'proje' && d.tablo !== 'master' && !this.varMi(d.tablo, d.id)) c.push(this.yap(d)[0]);
    return c;
  }
}

export function uygula(p: Proje, i: Islem, yon: 'ileri' | 'geri'): Proje {
  const y = new Yazim(p);
  if (yon === 'ileri') y.kaliciYap(i.kalici);
  for (const d of yon === 'ileri' ? i.ileri : i.geri) y.yap(d);
  return y.p;
}

export function islemKur(p: Proje, ad: string, ileri: Degisiklik[], kalici?: Degisiklik[]): Islem {
  const y = new Yazim(p), k = y.kaliciYap(kalici), i: Degisiklik[] = [], g: Degisiklik[] = [];
  for (const d of ileri) { const [a, b] = y.yap(d); i.push(a); g.push(b); }
  g.reverse();
  const izler = new Set(y.p.izler.map(v => v.id)), sinirlar = SINIR as Record<string, number>;
  for (const d of i) if (d.tablo === 'klipler' && d.deger !== null) { const iz = d.alan === undefined ? (d.deger as Klip).iz : d.alan === 'iz' ? d.deger as Kimlik : null; if (iz !== null && !izler.has(iz)) throw new IslemHatasi('Klibin izi projede yok.'); }
  for (const [ad2, t] of [['klip', y.p.klipler], ['replik', y.p.replikler], ['alim', y.p.alimlar], ['medya', y.p.medya], ['iz', y.p.izler], ['karakter', y.p.karakterler]] as const) if (t.length > sinirlar[ad2]!) throw new IslemHatasi('Projenin sınırı aşılıyor.');
  return k.length ? { ad, ileri: i, geri: g, kalici: k } : { ad, ileri: i, geri: g };
}

const ayni = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));
function kur(p: Proje, ad: string, ileri: Degisiklik[], kalici?: Degisiklik[]): Islem | null {
  if (!ileri.length && !kalici?.length) return null;
  try { const t = islemOku({ ad, geri: [], ileri, kalici }); return islemKur(p, ad, t.ileri, t.kalici); } catch (h) {
    if (h instanceof SemaHatasi || h instanceof IslemHatasi) return null;
    throw h;
  }
}
function alanlar<T extends Varlik>(tablo: Degisiklik['tablo'], v: T, yeni: Partial<T>): Degisiklik[] {
  return Object.entries(yeni).filter(([a, d]) => d !== undefined && !ayni((v as unknown as Record<string, unknown>)[a], d)).map(([alan, deger]) => ({ tablo, id: v.id, alan, deger }));
}
const ekle = <T extends Varlik>(tablo: Tablo, v: T, sira?: number): Degisiklik => (sira === undefined ? { tablo, id: v.id, deger: v } : { tablo, id: v.id, deger: v, sira });
const sil = (tablo: Tablo, l: readonly Varlik[], ids: ReadonlySet<Kimlik>): Degisiklik[] => l.filter(v => ids.has(v.id)).reverse().map(v => ({ tablo, id: v.id, deger: null }));
const bul = <T extends Varlik>(l: readonly T[], id: Kimlik): T | undefined => l.find(v => v.id === id);
const yeniKimlik = (): Kimlik => crypto.randomUUID();
function renkci(p: Proje): () => string {
  const n = new Map<string, number>(RENKLER.map(r => [r, 0])), say = (r: string): void => { const x = n.get(r); if (x !== undefined) n.set(r, x + 1); };
  for (const v of [...p.izler, ...p.karakterler]) say(v.renk);
  return () => { const r = RENKLER.reduce<string>((a, b) => n.get(b)! < n.get(a)! ? b : a, RENKLER[0]); say(r); return r; };
}
const EN_COK_NO = 1e9;
export const sonraki = (n: number, kac = 1): number => Math.min(EN_COK_NO, n + kac);
const katla = (s: string): string => s.trim().toLocaleLowerCase('tr');
function bosIzAdi(izler: readonly Iz[], taban: string, ilk: number): string { const v = new Set(izler.map(z => katla(z.ad))); let n = ilk; while (v.has(katla(`${taban} ${n}`))) n++; return `${taban} ${n}`; }

export function belgeBoyu(b: SesBelgesi, projeOrani: number): Ornek {
  const n = Math.max(0, ...b.kanallar.map(k => k.reduce((t, x) => t + x.boy, 0)));
  return Math.ceil(n * projeOrani / b.oran);
}
function icerikSiniri(p: Proje, k: Klip): [Ornek, Ornek] {
  if (k.kaynak.tur === 'belge') { const b = bul(p.belgeler, k.kaynak.belge); if (b) return [Math.min(0, k.icerikBas), Math.max(belgeBoyu(b, p.oran), k.icerikBas + k.uzunluk)]; }
  return [k.icerikBas, k.icerikBas + k.uzunluk];
}
function ustKat(p: Proje, iz: Kimlik, bas: Ornek, son: Ornek, haric?: ReadonlySet<Kimlik>): number {
  let kat = 0;
  for (const k of p.klipler) if (k.iz === iz && k.bas < son && k.bas + k.uzunluk > bas && !haric?.has(k.id)) kat = Math.max(kat, k.kat + 1);
  return kat;
}
const fadeSigdir = (f: Fade | null, yer: number): Fade | null => !f || yer <= 0 ? null : f.uzunluk <= yer ? f : { ...f, uzunluk: yer };
const bosKlip = (a: Pick<Klip, 'iz' | 'ad' | 'kaynak' | 'bas' | 'uzunluk' | 'icerikBas' | 'kat'>): Klip => ({ id: yeniKimlik(), renk: null, grup: null, kazanc: 0, pan: 0, sustur: false, fazTers: false,
  kilit: 'yok', girisFade: null, cikisFade: null, hamKenar: false, zarflar: [], isaretler: [], efektler: [], ...a });
const secili = (p: Proje, ids: readonly Kimlik[]): Klip[] => { const s = new Set(ids); return p.klipler.filter(k => s.has(k.id)); };

const AYRI = 'resona.ayri';
export const ayriKlip = (k: Klip): boolean => k.ekler?.[AYRI] === true;
function klipEki(k: Klip, ad: string, deger: Json | undefined): Degisiklik[] {
  const { [ad]: eski, ...ekler } = k.ekler ?? {}, yeni = deger === undefined ? ekler : { ...ekler, [ad]: deger };
  return ayni(eski, deger) ? [] : [{ tablo: 'klipler', id: k.id, alan: 'ekler', deger: Object.keys(yeni).length ? yeni : null }];
}
function ayrisiz(k: Klip): Klip {
  if (!ayriKlip(k)) return k;
  const { ekler: { [AYRI]: _ayri, ...ekler } = {}, ...govde } = k;
  return Object.keys(ekler).length ? { ...govde, ekler } : govde;
}
const belgeKlipleri = (p: Proje, belge: Kimlik): Klip[] => p.klipler.filter(k => k.kaynak.tur === 'belge' && k.kaynak.belge === belge);
export function replikKlipleri(p: Proje, replik: Kimlik): Klip[] {
  const b = new Set(p.alimlar.filter(a => a.replik === replik).map(a => a.belge));
  return p.klipler.filter(k => !ayriKlip(k) && (k.kaynak.tur === 'belge' ? b.has(k.kaynak.belge) : k.kaynak.replik === replik));
}

export function replikKlipDizini(p: Proje): Map<Kimlik, Klip[]> {
  const sahip = new Map(p.alimlar.map(a => [a.belge, a.replik])), c = new Map<Kimlik, Klip[]>();
  for (const k of p.klipler) { const r = ayriKlip(k) ? null : k.kaynak.tur === 'belge' ? sahip.get(k.kaynak.belge) : k.kaynak.replik; if (r) { const l = c.get(r); if (l) l.push(k); else c.set(r, [k]); } }
  return c;
}

export function klipTasi(p: Proje, ids: Kimlik[], fark: Ornek, hedefIz?: Kimlik): Islem | null {
  const l = secili(p, ids), ilk = l.find(k => k.id === ids[0]) ?? l[0];
  if (!ilk || !Number.isFinite(fark) || l.some(k => k.kilit === 'tam' || (k.kilit === 'zaman' && fark !== 0))) return null;
  fark = Math.max(Math.round(fark), -Math.min(...l.map(k => Math.max(0, k.bas))));
  const yer = new Map(p.izler.map((z, i) => [z.id, i])), izFarki = hedefIz === undefined ? 0 : (yer.get(hedefIz) ?? NaN) - (yer.get(ilk.iz) ?? NaN);
  const haric = new Set(l.map(k => k.id)), yeniler: { k: Klip; bas: Ornek; iz: Kimlik }[] = [];
  for (const k of l) { const z = p.izler[(yer.get(k.iz) ?? NaN) + izFarki]; if (!z) return null; yeniler.push({ k, bas: k.bas + fark, iz: z.id }); }
  if (!fark && !izFarki) return null;
  const kat = Math.max(0, ...yeniler.map(y => ustKat(p, y.iz, y.bas, y.bas + y.k.uzunluk, haric) - y.k.kat));
  return kur(p, l.length > 1 ? `${l.length} klibi taşı` : 'Klibi taşı', yeniler.flatMap(y => alanlar('klipler', y.k, { bas: y.bas, iz: y.iz, kat: y.k.kat + kat })));
}

function ortakKisi(p: Proje, l: readonly Klip[]): Karakter | null {
  const kisiler = new Set(l.map(k => { const r = klibinRepligi(p, k); return r && !metinsizMi(r) ? r.karakter : null; })), [k] = kisiler;
  return kisiler.size === 1 && k ? bul(p.karakterler, k) ?? null : null;
}
export function klipTasiYeniIze(p: Proje, ids: Kimlik[], fark: Ornek): Islem | null {
  const l = secili(p, ids), ilk = l.find(k => k.id === ids[0]) ?? l[0];
  if (!ilk || !Number.isFinite(fark) || l.some(k => k.kilit === 'tam' || (k.kilit === 'zaman' && fark !== 0))) return null;
  fark = Math.max(Math.round(fark), -Math.min(...l.map(k => Math.max(0, k.bas))));
  const yer = new Map(p.izler.map((z, i) => [z.id, i])), izFarki = p.izler.length - (yer.get(ilk.iz) ?? NaN), haric = new Set(l.map(k => k.id)), renk = renkci(p), yeniler: Iz[] = [], hedefler = new Map<number, Kimlik>();
  if (!Number.isFinite(izFarki)) return null;
  for (const n of [...new Set(l.map(k => (yer.get(k.iz) ?? NaN) + izFarki))].sort((a, b) => a - b)) {
    const z = p.izler[n];
    if (!z) {
      const var_ = [...p.izler, ...yeniler], kisi = ortakKisi(p, l.filter(k => (yer.get(k.iz) ?? NaN) + izFarki === n)), bagla = kisi !== null && !var_.some(x => x.karakter === kisi.id && x.rol !== 'kilavuz');
      yeniler.push(bosIz(yeniKimlik(), kisi === null ? bosIzAdi(var_, 'İz', var_.length + 1) : var_.some(x => katla(x.ad) === katla(kisi.ad)) ? bosIzAdi(var_, kisi.ad, 2) : kisi.ad, bagla ? kisi.renk : renk(), 'diger', p.master.id, bagla ? kisi.id : null));
    }
    hedefler.set(n, (z ?? yeniler[yeniler.length - 1]!).id);
  }
  const hedefi = (k: Klip): Kimlik => hedefler.get(yer.get(k.iz)! + izFarki)!;
  const kat = Math.max(0, ...l.map(k => ustKat(p, hedefi(k), k.bas + fark, k.bas + fark + k.uzunluk, haric) - k.kat));
  return kur(p, l.length > 1 ? `${l.length} klibi yeni ize taşı` : 'Klibi yeni ize taşı', [...yeniler.map(z => ekle('izler', z)), ...l.flatMap(k => alanlar('klipler', k, { bas: k.bas + fark, iz: hedefi(k), kat: k.kat + kat }))]);
}

export function klipKirp(p: Proje, id: Kimlik, kenar: 'bas' | 'son', konum: Ornek): Islem | null {
  const k = bul(p.klipler, id);
  if (!k || k.kilit === 'tam' || !Number.isFinite(konum)) return null;
  const [alt, ust] = icerikSiniri(p, k), capa = k.bas - k.icerikBas, son = k.bas + k.uzunluk;
  konum = Math.round(konum);
  const b = kenar === 'bas' ? Math.min(Math.max(konum, capa + alt, Math.min(0, k.bas)), son - 1) : k.bas, s = kenar === 'son' ? Math.max(Math.min(konum, capa + ust), k.bas + 1) : son;
  const u = s - b, once = kenar === 'bas' ? k.cikisFade : k.girisFade, a = fadeSigdir(once, u), d = fadeSigdir(kenar === 'bas' ? k.girisFade : k.cikisFade, u - (a?.uzunluk ?? 0));
  return kur(p, 'Klibi kırp', alanlar('klipler', k, { bas: b, uzunluk: u, icerikBas: b - capa, girisFade: kenar === 'bas' ? d : a, cikisFade: kenar === 'bas' ? a : d }));
}

export function bolunebilir(k: Klip, konum: Ornek): 'evet' | 'disinda' | 'fade' | 'kilitli' {
  const x = konum - k.bas;
  return !Number.isSafeInteger(konum) || x <= 0 || x >= k.uzunluk ? 'disinda' : k.kilit === 'tam' ? 'kilitli' : x < (k.girisFade?.uzunluk ?? 0) || k.uzunluk - x < (k.cikisFade?.uzunluk ?? 0) ? 'fade' : 'evet';
}
export function klipBol(p: Proje, ids: Kimlik[], konum: Ornek): Islem | null {
  konum = Math.round(konum);
  const l = secili(p, ids).filter(k => bolunebilir(k, konum) === 'evet'), sira = new Map(p.klipler.map((k, i) => [k.id, i])), d: Degisiklik[] = [], sag: Degisiklik[] = [];
  let eklenen = 0;
  for (const k of l) {
    const sol = konum - k.bas;
    d.push(...alanlar('klipler', k, { uzunluk: sol, cikisFade: null }));
    sag.push(ekle('klipler', { ...k, id: yeniKimlik(), bas: konum, uzunluk: k.uzunluk - sol, icerikBas: k.icerikBas + sol, girisFade: null }, sira.get(k.id)! + 1 + eklenen++));
  }
  return kur(p, l.length > 1 ? `${l.length} klibi böl` : 'Klibi böl', [...d, ...sag]);
}

const beklemezEki = (a: Alim): Record<string, Json> => { const { [BEKLER]: _bekler, ...ekler } = a.ekler ?? {}; return ekler; };
function beklemez(alimlar: readonly Alim[], replikler: ReadonlySet<Kimlik>): Degisiklik[] {
  return alimlar.flatMap(a => { if (a.replik === null || a.ekler?.[BEKLER] === undefined || !replikler.has(a.replik)) return []; return alanlar('alimlar', a, { ekler: beklemezEki(a) }); });
}
function repligiBosalt(p: Proje, silinen: ReadonlySet<Kimlik>): Degisiklik[] {
  const belge = new Map(p.alimlar.filter(a => a.replik !== null).map(a => [a.belge, a.replik!])), etkilenen = new Set<Kimlik>(), duyulan = new Set<Kimlik>();
  for (const k of p.klipler) { const r = k.kaynak.tur === 'comp' ? k.kaynak.replik : belge.get(k.kaynak.belge); if (r !== undefined) (silinen.has(k.id) ? etkilenen : duyulan).add(r); }
  const bosalan = new Set([...etkilenen].filter(r => !duyulan.has(r)));
  return [...p.replikler.filter(r => bosalan.has(r.id)).flatMap(r => alanlar('replikler', r, { comp: [], durum: r.durum === 'gereksiz' || r.durum === 'yeniden' ? r.durum : 'bos' })), ...beklemez(p.alimlar, bosalan)];
}
export function klipSil(p: Proje, ids: Kimlik[]): Islem | null {
  const l = secili(p, ids);
  if (!l.length || l.some(k => k.kilit === 'tam')) return null;
  const s = new Set(l.map(k => k.id));
  return kur(p, l.length > 1 ? `${l.length} klibi sil` : 'Klibi sil', [...sil('klipler', p.klipler, s), ...repligiBosalt(p, s)]);
}
export function klipKazanc(p: Proje, ids: Kimlik[], db: Db): Islem | null {
  const l = secili(p, ids), acik = enYuksekKazanc(l), kisik = (k: Klip): Db => { const e = k.ekler?.[KISILMADAN]; return acik === '-inf' && typeof e === 'number' ? e : k.kazanc; }, ust = enYuksekKazanc(l.map(k => ({ ...k, kazanc: kisik(k) })));
  return kur(p, 'Klip düzeyi', l.flatMap(k => {
    const eski = kisik(k);
    if (db === '-inf') return k.kazanc === '-inf' ? [] : [...alanlar('klipler', k, { kazanc: db }), ...klipEki(k, KISILMADAN, l.length > 1 ? k.kazanc : undefined)];
    if (ust !== '-inf' && eski === '-inf') return [];
    return [...alanlar('klipler', k, { kazanc: ust === '-inf' || eski === '-inf' || eski === ust ? db : Math.max(EN_AZ_DB, Math.round((eski + db - ust) * 10) / 10 + 0) }), ...klipEki(k, KISILMADAN, undefined)];
  }));
}
const KISILMADAN = 'resona.kisilmadan';
const EN_AZ_DB = -144;
export const enYuksekKazanc = (l: readonly Klip[]): Db => l.reduce<Db>((a, k) => k.kazanc !== '-inf' && (a === '-inf' || k.kazanc > a) ? k.kazanc : a, '-inf');
export function klipFade(p: Proje, id: Kimlik, kenar: 'giris' | 'cikis', uzunluk: Ornek): Islem | null {
  const k = bul(p.klipler, id);
  if (!k || k.kilit === 'tam' || !Number.isFinite(uzunluk)) return null;
  const alan = kenar === 'giris' ? 'girisFade' : 'cikisFade', karsi = (kenar === 'giris' ? k.cikisFade : k.girisFade)?.uzunluk ?? 0;
  const u = Math.max(0, Math.min(Math.round(uzunluk), k.uzunluk - karsi));
  if (u === (k[alan]?.uzunluk ?? 0)) return null;
  return kur(p, kenar === 'giris' ? 'Yumuşak giriş' : 'Yumuşak çıkış', alanlar('klipler', k, { [alan]: u ? { egri: 'kosinus', bukum: 0, capraz: false, ...k[alan], uzunluk: u } : null }));
}

export function izDegistir(p: Proje, id: Kimlik, yeni: Partial<Iz>, ad: string): Islem | null {
  if (id === p.master.id) return kur(p, ad, alanlar('master', p.master as unknown as Iz, yeni));
  const z = bul(p.izler, id);
  return z ? kur(p, ad, alanlar('izler', z, yeni)) : null;
}
export function izEkle(p: Proje, ad: string, r?: string): Islem | null {
  return kur(p, 'İz ekle', [ekle('izler', bosIz(yeniKimlik(), ad, r ?? renkci(p)(), 'diger', p.master.id))]);
}
export function izSil(p: Proje, id: Kimlik): Islem | null {
  const z = bul(p.izler, id), l = p.klipler.filter(k => k.iz === id);
  if (!z || l.some(k => k.kilit === 'tam')) return null;
  const s = new Set(l.map(k => k.id));
  return kur(p, `“${z.ad}” izini sil`, [...sil('klipler', p.klipler, s), ...repligiBosalt(p, s), { tablo: 'izler', id, deger: null }]);
}

export function replikDegistir(p: Proje, id: Kimlik, yeni: Partial<Replik>): Islem | null {
  const r = bul(p.replikler, id);
  if (!r) return null;
  const s = { ...r, ...yeni };
  if (!(s.cikis > s.giris) || !bul(p.karakterler, s.karakter)) return null;
  const surum = s.metin !== r.metin || s.giris !== r.giris || s.cikis !== r.cikis ? { surum: sonraki(r.surum) } : {};
  const ilkMetin = r.altyazi && s.metin !== r.metin && r.ekler?.[SRT_METNI] === undefined ? { ekler: { ...s.ekler, [SRT_METNI]: r.metin } } : {};
  return kur(p, 'Repliği değiştir', alanlar('replikler', r, { ...yeni, ...surum, ...ilkMetin }));
}
const SRT_METNI = 'resona.srtMetni', SRT_KISISI = 'resona.srtKisisi';
export const metinsizMi = (r: Replik): boolean => !r.metin.trim() && !r.altyazi;
export const replikAdi = (p: Proje, r: Replik): string => metinsizMi(r) ? `Kayıt ${r.no}` : `${bul(p.karakterler, r.karakter)?.ad ?? BELIRSIZ} ${r.no}`;
export function replikKisi(p: Proje, id: Kimlik, ad: string): Islem | null {
  const r = bul(p.replikler, id), eski = r && bul(p.karakterler, r.karakter);
  ad = ad.trim();
  if (!r || !ad || eski?.ad === ad) return null;
  const var_ = p.karakterler.find(k => katla(k.ad) === katla(ad) && k.id !== eski?.id), ilkKisi = r.altyazi && r.ekler?.[SRT_KISISI] === undefined ? { ekler: { ...r.ekler, [SRT_KISISI]: eski?.ad ?? BELIRSIZ } } : {};
  if (!var_ && eski && !p.replikler.some(x => x.id !== id && x.karakter === eski.id)) return kur(p, 'Kişiyi yaz', [...alanlar('replikler', r, ilkKisi), ...alanlar('karakterler', eski, { ad }), ...p.izler.filter(z => z.karakter === eski.id && z.ad === eski.ad).flatMap(z => alanlar('izler', z, { ad }))]);
  const k = karakterci(p);
  return kur(p, 'Kişiyi yaz', [...(var_ ? [] : (k.al(ad), k.ekler)), ...alanlar('replikler', r, { karakter: var_?.id ?? k.al(ad), ...ilkKisi })]);
}
const ONCEKI_DURUM = 'resona.oncekiDurum', KAYITLI: ReadonlySet<Json | undefined> = new Set<Replik['durum']>(['kaydedildi', 'secildi', 'onaylandi', 'mikste', 'bitti']);
export const kayitliMi = (durum: Json | undefined): durum is Replik['durum'] => KAYITLI.has(durum);
const istekId = (r: Replik): Kimlik | null => { const i = r.ekler?.[YENIDEN_ISTEGI]; return typeof i === 'string' ? i : null; };
export function yenidenIste(p: Proje, id: Kimlik, neden: string): Islem | null {
  const r = bul(p.replikler, id);
  if (!r || metinsizMi(r)) return null;
  const yeni = r.durum === 'yeniden' && istekId(r) !== null ? {} : { ekler: { ...r.ekler, [YENIDEN_ISTEGI]: yeniKimlik(), ...(r.durum === 'yeniden' ? {} : { [ONCEKI_DURUM]: r.durum }) } };
  return kur(p, 'Yeniden iste', alanlar('replikler', r, { durum: 'yeniden', yenidenNedeni: neden.trim().slice(0, 500), ...yeni }));
}
export function yenidenVazgec(p: Proje, id: Kimlik): Islem | null {
  const r = bul(p.replikler, id);
  if (r?.durum !== 'yeniden') return null;
  const onceki = r.ekler?.[ONCEKI_DURUM];
  return kur(p, 'Yeniden istemekten vazgeç', alanlar('replikler', r, { durum: !replikKlipleri(p, id).length ? 'bos' : kayitliMi(onceki) ? onceki : 'kaydedildi', yenidenNedeni: '' }));
}
const replikYeri = (l: readonly { giris: Ornek }[], giris: Ornek): number => { let a = 0, b = l.length; while (a < b) { const o = (a + b) >> 1; if (l[o]!.giris <= giris) a = o + 1; else b = o; } return a; };
const BELIRSIZ = 'Konuşan';
function karakterci(p: Proje): { al(ad: string | null, r?: string): Kimlik; ekler: Degisiklik[] } {
  const m = new Map(p.karakterler.map(k => [katla(k.ad), k.id])), renk = renkci(p), ekler: Degisiklik[] = [];
  return { ekler, al(ad, r) {
    const a = ad?.trim() || BELIRSIZ, k = m.get(katla(a));
    if (k !== undefined) return k;
    const y = { id: yeniKimlik(), ad: a, renk: r ?? renk(), tarif: '', oyuncu: null };
    ekler.push(ekle('karakterler', y)); m.set(katla(a), y.id);
    return y.id;
  } };
}
const enBuyukNo = (p: Proje): number => p.replikler.reduce((n, r) => Math.max(n, r.no), 0);
export function replikEkle(p: Proje, r: Partial<Replik> & Pick<Replik, 'giris' | 'cikis'>): Islem | null {
  if (!(r.cikis > r.giris)) return null;
  const k = karakterci(p), karakter = r.karakter !== undefined && bul(p.karakterler, r.karakter) ? r.karakter : k.al(null);
  const y: Replik = { ...bosReplik(sonraki(enBuyukNo(p)), karakter, r.giris, r.cikis, ''), ...r, karakter };
  if (bul(p.replikler, y.id)) return null;
  return kur(p, 'Replik ekle', [...k.ekler, ekle('replikler', y, replikYeri(p.replikler, y.giris))]);
}
const bosReplik = (no: number, karakter: Kimlik, giris: Ornek, cikis: Ornek, metin: string): Replik => ({ id: yeniKimlik(), no, karakter, giris, cikis, surum: 1, metin, ozgunMetin: '', not: '',
  kilitli: false, tur: 'normal', gorunurluk: 'ekranda', durum: 'bos', comp: [], dudak: [] });
export function replikSil(p: Proje, ids: Kimlik[]): Islem | null {
  const s = new Set(ids), giris = new Map(p.replikler.filter(r => s.has(r.id)).map(r => [r.id, r.giris]));
  if (!giris.size) return null;
  return kur(p, giris.size > 1 ? `${giris.size} repliği sil` : 'Repliği sil', [
    ...p.alimlar.flatMap(a => a.replik !== null && giris.has(a.replik) ? alanlar('alimlar', a, { replik: null, ankraj: alimKonumu(p, a), ...(a.ekler?.[BEKLER] === undefined ? {} : { ekler: beklemezEki(a) }) }) : []),
    ...sil('replikler', p.replikler, s)]);
}
export interface SrtSonucu { islem: Islem | null; eklenen: number; guncellenen: number; atlanan: number; kalanKayit: number; ezilen: number; disSes: boolean; ileti: string }
const sozler = (s: string): string[] => katla(s).match(/[\p{L}\p{N}]+/gu) ?? [];
function benzer(a: string, b: string): boolean {
  const x = new Set(sozler(a)), y = new Set(sozler(b));
  let ortak = 0;
  for (const s of x) if (y.has(s)) ortak++;
  return ortak > 0 && ortak * 2 >= Math.max(x.size, y.size);
}
export const SRT_ISLERI = ['Altyazı ekle', 'Altyazıyı güncelle'] as const;
export function srtBirlestir(p: Proje, satirlar: SrtSatiri[], kaynak?: Medya): SrtSonucu {
  interface Yeni { s: SrtSatiri; giris: Ornek; cikis: Ornek }
  const bosta = new Set(p.replikler), eslesen = new Map<Yeni, Replik>(), yeniler = satirlar.map((s): Yeni => { const giris = msOrnek(s.basMs, p.oran); return { s, giris, cikis: Math.max(giris + 1, msOrnek(s.sonMs, p.oran)) }; });
  let kalan = yeniler, atlanan = 0;
  const srtMetni = (r: Replik): string => { const m = r.ekler?.[SRT_METNI]; return typeof m === 'string' ? m : r.metin; }, srtKisisi = (r: Replik): string | null => { const m = r.ekler?.[SRT_KISISI]; return typeof m === 'string' ? katla(m) : null; };
  const dizin = (anahtar: (r: Replik) => string | null): Map<string, Replik[]> => { const m = new Map<string, Replik[]>(); for (const r of bosta) { const a = anahtar(r); if (a !== null) { const l = m.get(a); if (l) l.push(r); else m.set(a, [r]); } } return m; };
  const gecir = (bul_: (y: Yeni) => Replik | undefined, yap: (y: Yeni, r: Replik) => void): void => { kalan = kalan.filter(y => { const r = bul_(y); if (r) { bosta.delete(r); yap(y, r); } return !r; }); };
  const esle = (y: Yeni, r: Replik): void => { if (r.kilitli) atlanan++; else eslesen.set(y, r); };
  if (bosta.size) {
    const ayniDosyada = dizin(r => r.altyazi ? `${r.altyazi.basMs}|${r.altyazi.sonMs}|${srtMetni(r)}` : null), ayniYerde = dizin(r => `${r.giris}|${r.cikis}|${r.metin}`);
    const al = (l: Replik[] | undefined): Replik | undefined => { while (l?.length) { const r = l.shift()!; if (bosta.has(r)) return r; } return undefined; };
    gecir(y => al(ayniDosyada.get(`${y.s.basMs}|${y.s.sonMs}|${y.s.metin}`)) ?? al(ayniYerde.get(`${y.giris}|${y.cikis}|${y.s.metin}`)), () => { atlanan++; });
    for (const r of bosta) if (!r.altyazi) bosta.delete(r);
    const ayniZaman = dizin(r => `${r.altyazi!.basMs}|${r.altyazi!.sonMs}`);
    gecir(y => al(ayniZaman.get(`${y.s.basMs}|${y.s.sonMs}`)), esle);
    const metinle = dizin(r => katla(srtMetni(r))), YAKIN = 10_000, sayim = new Map<number, number>();
    const gruplar = new Map<string, Yeni[]>();
    for (const y of kalan) { const a = katla(y.s.metin), l = gruplar.get(a); if (l) l.push(y); else gruplar.set(a, [y]); }
    for (const [a, l] of gruplar) { const e = metinle.get(a); if (e?.length === l.length) l.forEach((y, i) => { const f = Math.round((y.s.basMs - e[i]!.altyazi!.basMs) / 500); sayim.set(f, (sayim.get(f) ?? 0) + 1); }); }
    const [enCok, kac] = [...sayim].reduce((a, b) => b[1] > a[1] ? b : a, [0, 0] as [number, number]), kayma = kac >= 3 && kac * 2 >= kalan.length ? enCok * 500 : 0;
    const uzak = (y: Yeni, r: Replik): number => Math.abs(y.s.basMs - r.altyazi!.basMs - kayma);
    gecir(y => (metinle.get(katla(y.s.metin)) ?? []).filter(r => bosta.has(r) && uzak(y, r) <= YAKIN).sort((a, b) => uzak(y, a) - uzak(y, b))[0], esle);
    const sirali = [...bosta].sort((a, b) => a.altyazi!.basMs - b.altyazi!.basMs), enUzun = sirali.reduce((n, r) => Math.max(n, r.altyazi!.sonMs - r.altyazi!.basMs), 0);
    gecir(y => {
      const bas = y.s.basMs - kayma, son = y.s.sonMs - kayma;
      let a = 0, b = sirali.length;
      while (a < b) { const o = (a + b) >> 1; if (sirali[o]!.altyazi!.basMs < bas - enUzun) a = o + 1; else b = o; }
      for (; a < sirali.length && sirali[a]!.altyazi!.basMs < son; a++) {
        const r = sirali[a]!, z = r.altyazi!, ortak = Math.min(son, z.sonMs) - Math.max(bas, z.basMs);
        if (bosta.has(r) && ortak * 2 >= Math.min(son - bas, z.sonMs - z.basMs) && benzer(y.s.metin, srtMetni(r))) return r;
      }
      return undefined;
    }, esle);
  }
  const k = karakterci(p), altyazi: Altyazi | null = kaynak ? { id: yeniKimlik(), medya: kaynak.id, tur: 'srt', dil: 'tr' } : null;
  const enBuyuk = enBuyukNo(p), l: Replik[] = [...p.replikler], d: Degisiklik[] = [];
  const alimlari = new Map<Kimlik, Alim[]>();
  for (const a of p.alimlar) if (a.replik !== null) { const e = alimlari.get(a.replik); if (e) e.push(a); else alimlari.set(a.replik, [a]); }
  const altyazisi = (s: SrtSatiri): Pick<Replik, 'altyazi'> => altyazi ? { altyazi: { belge: altyazi.id, satir: String(s.no), basMs: s.basMs, sonMs: s.sonMs } } : {};
  const adlar = new Map(p.karakterler.map(x => [x.id, katla(x.ad)]));
  let ezilen = 0;
  for (const [y, r] of eslesen) {
    const ilkMetin = srtMetni(r), ilkKisi = srtKisisi(r), metinAyni = y.s.metin === ilkMetin, kisiAyni = y.s.konusan === null || ilkKisi === katla(y.s.konusan), karakter = kisiAyni ? r.karakter : k.al(y.s.konusan);
    if ((!metinAyni && r.metin !== ilkMetin && r.metin !== y.s.metin) || (karakter !== r.karakter && ilkKisi !== null && ilkKisi !== adlar.get(r.karakter))) ezilen++;
    const ekler = { ...r.ekler }, { ekler: _ekler, ...govde } = r;
    if (!metinAyni) delete ekler[SRT_METNI];
    if (!kisiAyni) delete ekler[SRT_KISISI];
    const n: Replik = { ...govde, ...(Object.keys(ekler).length ? { ekler } : {}), giris: y.giris, cikis: y.cikis, metin: metinAyni ? r.metin : y.s.metin, surum: sonraki(r.surum), karakter,
      altyazi: { ...r.altyazi!, satir: String(y.s.no), basMs: y.s.basMs, sonMs: y.s.sonMs, ...altyazisi(y.s).altyazi } };
    const eskiYer = l.indexOf(r);
    if (y.giris === r.giris) { l[eskiYer] = n; d.push(ekle('replikler', n)); continue; }
    const fark = y.giris - r.giris;
    n.comp = n.comp.map(c => ({ ...c, bas: c.bas - fark, son: c.son - fark }));
    for (const a of alimlari.get(r.id) ?? []) {
      const { giris, iz, klip } = kayitYeri(a);
      d.push(...alanlar('alimlar', a, { ankraj: a.ankraj - fark, ...yerEki(a, giris ?? r.giris, iz, klip) }));
    }
    l.splice(eskiYer, 1);
    const yer = replikYeri(l, y.giris);
    l.splice(yer, 0, n); d.push({ tablo: 'replikler', id: r.id, deger: null }, ekle('replikler', n, yer));
  }
  kalan.forEach((y, i) => {
    const r: Replik = { ...bosReplik(sonraki(enBuyuk, i + 1), k.al(y.s.konusan), y.giris, y.cikis, y.s.metin), ...altyazisi(y.s) }, yer = replikYeri(l, y.giris);
    l.splice(yer, 0, r); d.push(ekle('replikler', r, yer));
  });
  const eskiGiris = new Map(p.replikler.map(r => [r.id, r.giris])), yeniGiris = new Map(l.map(r => [r.id, r.giris])), calan = new Set(p.klipler.map(k => k.kaynak.tur === 'belge' ? k.kaynak.belge : null));
  const n = { eklenen: kalan.length, guncellenen: eslesen.size, atlanan, ezilen, kalanKayit: p.alimlar.filter(a => a.replik !== null && calan.has(a.belge) && yeniGiris.get(a.replik) !== (kayitYeri(a).giris ?? eskiGiris.get(a.replik))).length };
  const kendi = new Set(p.alimlar.map(a => a.belge)), haric = new Set([...ozgunSes(p)?.klipler ?? [], ...p.klipler.filter(k => k.sustur)].map(k => k.id)), susan = new Set(p.izler.filter(z => z.sustur).map(z => z.id));
  const dis = p.klipler.filter(k => k.kaynak.tur === 'belge' && !kendi.has(k.kaynak.belge) && !haric.has(k.id) && !susan.has(k.iz)), disSes = dis.length > 0 && [...eslesen].some(([y, r]) => y.giris !== r.giris && dis.some(k => k.bas < r.cikis && k.bas + k.uzunluk > r.giris));
  const parca = [n.eklenen && `${n.eklenen} satır eklendi`, n.guncellenen && `${n.guncellenen} satır güncellendi`, n.atlanan && `${n.atlanan} satır zaten vardı, atlandı`].filter(Boolean).join(', ');
  const islem = d.length ? kur(p, SRT_ISLERI[n.eklenen ? 0 : 1], [...(altyazi ? [ekle('medya', kaynak!), ekle('altyazilar', altyazi)] : []), ...k.ekler, ...d]) : null;
  return d.length && !islem ? { islem, eklenen: 0, guncellenen: 0, atlanan, kalanKayit: 0, ezilen: 0, disSes: false, ileti: `Altyazı eklenemedi. Bir projede en çok ${SINIR.replik.toLocaleString('tr')} replik olabilir.` } : { ...n, disSes, islem, ileti: [parca && `Altyazı: ${parca}.`, ezilen && `Elle düzelttiğin ${ezilen} satırın yerine altyazıdaki yazıldı.`, n.kalanKayit && `${n.kalanKayit} kaydın sesi eski yerinde kaldı.`, disSes && 'Dışarıdan eklediğin sesler yerinde kaldı, dinleyip denetle.'].filter(Boolean).join(' ') };
}
export function yerindeKalanlar(p: Proje): Set<Kimlik> {
  const giris = new Map(p.replikler.map(r => [r.id, r.giris])), klipleri = new Map<Kimlik, Klip[]>();
  for (const k of p.klipler) if (k.kaynak.tur === 'belge') { const e = klipleri.get(k.kaynak.belge); if (e) e.push(k); else klipleri.set(k.kaynak.belge, [k]); }
  const belgeler = new Map(p.belgeler.map(b => [b.id, b.oran]));
  return new Set(p.alimlar.filter(a => {
    const simdi = a.replik === null ? undefined : giris.get(a.replik), eski = kayitYeri(a).giris, l = klipleri.get(a.belge) ?? [];
    return simdi !== undefined && eski !== null && eski !== simdi && l.length > 0 && l.every(k => k.kilit === 'yok' && k.bas - k.icerikBas + Math.round(((a.dosyaBas + a.gecikme) * p.oran) / (belgeler.get(a.belge) ?? p.oran)) === a.ankraj + simdi);
  }).map(a => a.id));
}
export function kayitlariTasi(p: Proje, yalniz?: ReadonlySet<Kimlik>): Islem | null {
  const replikler = new Map(p.replikler.map(r => [r.id, r])), klipleri = new Map<Kimlik, Klip[]>(), comp = new Map<Kimlik, number>(), d: Degisiklik[] = [];
  for (const k of p.klipler) if (k.kaynak.tur === 'belge') { const e = klipleri.get(k.kaynak.belge); if (e) e.push(k); else klipleri.set(k.kaynak.belge, [k]); }
  const kaydir = (k: Klip, fark: Ornek): Klip | null => {
    const at = Math.max(0, -(k.bas + fark)), uzunluk = k.uzunluk - at;
    if (uzunluk <= 0) return null;
    const cikisFade = fadeSigdir(k.cikisFade, uzunluk);
    return { ...k, bas: k.bas + fark + at, icerikBas: k.icerikBas + at, uzunluk, cikisFade, girisFade: fadeSigdir(k.girisFade, uzunluk - (cikisFade?.uzunluk ?? 0)) };
  };
  for (const a of p.alimlar) {
    const r = a.replik === null ? undefined : replikler.get(a.replik), { giris, iz } = kayitYeri(a), fark = r && giris !== null ? r.giris - giris : 0, l = klipleri.get(a.belge) ?? [];
    if (!r || !fark || (yalniz && !yalniz.has(a.id)) || l.some(k => k.kilit !== 'yok')) continue;
    const yeni = l.map(k => kaydir(k, fark));
    if (yeni.includes(null)) continue;
    d.push(...l.flatMap((k, i) => alanlar('klipler', k, { bas: yeni[i]!.bas, uzunluk: yeni[i]!.uzunluk, icerikBas: yeni[i]!.icerikBas, girisFade: yeni[i]!.girisFade, cikisFade: yeni[i]!.cikisFade })));
    d.push(...alanlar('alimlar', a, { ankraj: a.ankraj + fark, ...yerEki(a, r.giris, iz), ...(a.sonKlipler ? { sonKlipler: a.sonKlipler.flatMap(k => kaydir(k, fark) ?? []) } : {}) }));
    if (r.comp.some(c => c.alim === a.id)) comp.set(r.id, fark);
  }
  for (const [id, fark] of comp) { const r = replikler.get(id)!; d.push(...alanlar('replikler', r, { comp: r.comp.map(c => ({ ...c, bas: c.bas + fark, son: c.son + fark })) })); }
  return kur(p, 'Kayıtları repliklerin yeni yerine taşı', d);
}
export const srtEkle = (p: Proje, satirlar: SrtSatiri[], kaynak?: Medya): Islem | null => srtBirlestir(p, satirlar, kaynak).islem;

export function belgeKur(m: Medya): SesBelgesi {
  const s = m.ses;
  if (!s) throw new IslemHatasi('Bu dosyada ses yok.');
  return { id: yeniKimlik(), onceki: null, oran: s.oran, isaretler: [], kanallar: Array.from({ length: s.kanal }, (_, i) => [{ medya: m.id, kaynakKanal: i, bas: 0, boy: s.ornekSayisi }]) };
}
export function alimKur(m: Medya, belge: SesBelgesi, ek: Partial<Alim> = {}): Alim {
  return { id: yeniKimlik(), replik: null, replikSurum: 0, belge: belge.id, hamMedya: m.id, dosyaBas: 0, dosyaBoy: m.ses?.ornekSayisi ?? 0, gecikme: 0, ankraj: 0, puan: 0, etiket: '', kisa: false,
    kirpma: false, tepe: '-inf', gurultu: '-inf', oyuncu: null, paket: null, copte: false, ...ek };
}
export function sesEkle(p: Proje, medya: Medya, belge: SesBelgesi, izAdi: string, rol: Iz['rol'], konum: Ornek, yeniIz = false): Islem | null {
  if (bul(p.medya, medya.id) || bul(p.belgeler, belge.id)) return null;
  const u = belgeBoyu(belge, p.oran), bas = Math.max(0, Math.round(konum));
  if (u < 1 || !Number.isFinite(bas)) return null;
  const dolu = new Set(p.klipler.filter(k => k.bas < bas + u && k.bas + k.uzunluk > bas).map(k => k.iz));
  let var_: Iz | undefined, ad = izAdi;
  for (let n = 1; ; n++) {
    ad = n === 1 ? izAdi : `${izAdi} ${n}`;
    var_ = p.izler.find(z => z.rol === rol && katla(z.ad) === katla(ad));
    if (!var_ || (!yeniIz && (rol === 'kilavuz' || !dolu.has(var_.id)))) break;
  }
  const z = var_ ?? bosIz(yeniKimlik(), ad, renkci(p)(), rol, p.master.id);
  return kur(p, 'Ses ekle', [ekle('medya', medya), ekle('belgeler', belge), ...(var_ ? [] : [ekle('izler', z)]),
    ekle('klipler', bosKlip({ iz: z.id, ad: medya.ad, kaynak: { tur: 'belge', belge: belge.id }, bas, uzunluk: u, icerikBas: 0, kat: ustKat(p, z.id, bas, bas + u) }))]);
}
export function videodanKayma(p: Proje, k: Klip): Ornek | null {
  const kay = k.kaynak, m = kay.tur === 'belge' ? bul(p.medya, bul(p.belgeler, kay.belge)?.kanallar[0]?.[0]?.medya ?? '') : undefined;
  const v = m?.uretim && p.videolar.find(x => x.goster && m.uretim!.kaynaklar.includes(x.medya));
  const dogal = m?.uretim?.param['bas'];
  return v ? k.bas - k.icerikBas - v.bas - (typeof dogal === 'number' ? dogal : 0) : null;
}
export interface OzgunSes { izler: Iz[]; klipler: Klip[]; acik: boolean; kazanc: Db }
function ozgunBul(p: Proje): { iz: Iz; l: Klip[]; tek: boolean }[] {
  const video = new Set(p.videolar.filter(v => v.goster).map(v => v.medya)), medya = new Set(p.medya.filter(m => m.uretim?.kaynaklar.some(k => video.has(k))).map(m => m.id)), kayit = new Set(p.alimlar.map(a => a.belge));
  const belge = new Set(p.belgeler.filter(b => medya.has(b.kanallar[0]?.[0]?.medya ?? '')).map(b => b.id)), izler = new Map(p.izler.map(z => [z.id, { iz: z, l: [] as Klip[], tek: true }]));
  for (const k of p.klipler) {
    const z = izler.get(k.iz), b = k.kaynak.tur === 'belge' ? k.kaynak.belge : null;
    if (z) { if (b !== null && !kayit.has(b) && (z.iz.rol === 'kilavuz' || belge.has(b))) z.l.push(k); else z.tek = false; }
  }
  return [...izler.values()].filter(z => z.l.length);
}
export function ozgunSes(p: Proje): OzgunSes | null {
  const l = ozgunBul(p), ilk = l[0];
  return ilk ? { izler: l.filter(z => z.tek).map(z => z.iz), klipler: l.flatMap(z => z.l), acik: l.some(z => !z.iz.sustur && z.l.some(k => !k.sustur)), kazanc: ilk.tek ? ilk.iz.kazanc : ilk.l[0]!.kazanc } : null;
}
export function ozgunDegistir(p: Proje, yeni: { sustur?: boolean; kazanc?: Db }, ad: string): Islem | null {
  const ac = yeni.sustur === false;
  return kur(p, ad, ozgunBul(p).flatMap(z => [...(z.tek || ac ? alanlar('izler', z.iz, z.tek ? yeni : { sustur: false }) : []), ...(!z.tek || ac ? z.l.flatMap(k => alanlar('klipler', k, z.tek ? { sustur: false } : yeni)) : [])]));
}
export function videoEkle(p: Proje, medya: Medya, uzunluk: Ornek): Islem | null {
  if (bul(p.medya, medya.id)) return null;
  const v: Video = { id: yeniKimlik(), medya: medya.id, vekil: null, bas: 0, uzunluk: Math.round(uzunluk), ilkKare: 0, goster: true }, hiz = medya.video?.hiz;
  return kur(p, 'Video ekle', [ekle('medya', medya), ...p.videolar.flatMap(x => alanlar('videolar', x, { goster: false })), ekle('videolar', v),
    ...(hiz ? alanlar('proje', p as Proje & Varlik, { zamanKodu: { ...p.zamanKodu, hiz } }) : [])]);
}

function alimYeri(p: Proje, a: Alim, b: SesBelgesi, konum: Ornek): Pick<Klip, 'bas' | 'uzunluk' | 'icerikBas'> | null {
  const o = p.oran / b.oran, x0 = Math.round((a.dosyaBas + a.gecikme) * o), x1 = Math.min(belgeBoyu(b, p.oran), Math.ceil((a.dosyaBas + a.dosyaBoy) * o));
  const ilk = Math.max(x0, Math.ceil(a.dosyaBas * o), x0 - konum, 0), bas = konum + ilk - x0;
  return x1 > ilk ? { bas, icerikBas: ilk, uzunluk: x1 - ilk } : null;
}
const KAYIT_YERI = 'resona.kayit';
export type ParcaYeri = [icerikBas: Ornek, uzunluk: Ornek, yer: Ornek];
const parcaMi = (x: Json): x is ParcaYeri => Array.isArray(x) && x.length === 3 && x.every(n => Number.isSafeInteger(n));
function kayitYeri(a: Alim): { giris: Ornek | null; iz: Kimlik | null; klip: ParcaYeri[] | null } {
  const e = a.ekler?.[KAYIT_YERI], o = typeof e === 'object' && e !== null && !Array.isArray(e) ? e : {}, { giris, iz, klip } = o, sayi = (x: Json | undefined): Ornek | null => Number.isSafeInteger(x) ? x as number : null;
  return { giris: sayi(giris), iz: typeof iz === 'string' ? iz : null, klip: Array.isArray(klip) && klip.length > 0 && klip.every(parcaMi) ? klip : null };
}
const yerEki = (a: Pick<Alim, 'ekler'>, giris: Ornek | null, iz: Kimlik | null, klip: ParcaYeri[] | null = null): Pick<Alim, 'ekler'> => ({ ekler: { ...a.ekler, [KAYIT_YERI]: { giris, iz, ...(klip === null ? {} : { klip }) } } });
export function alimKonumu(p: Proje, a: Alim): Ornek { return a.ankraj + (a.replik === null ? 0 : bul(p.replikler, a.replik)?.giris ?? kayitYeri(a).giris ?? 0); }

export function kayitIzi(p: Proje, replik: Kimlik | null, iz?: Kimlik | null): { iz: Iz; yeni: boolean } {
  const r = replik === null ? undefined : bul(p.replikler, replik), uygun = (id: Kimlik | null | undefined): Iz | undefined => id ? p.izler.find(z => z.id === id && z.rol !== 'kilavuz') : undefined;
  let z = uygun(iz);
  if (!z && r) z = p.izler.find(i => i.karakter === r.karakter && i.rol !== 'kilavuz') ?? replikKlipleri(p, r.id).map(k => uygun(k.iz)).find(Boolean);
  if (!z && !r) for (let i = p.alimlar.length - 1; i >= 0 && !z; i--) { const a = p.alimlar[i]!; z = uygun(p.klipler.find(k => k.kaynak.tur === 'belge' && k.kaynak.belge === a.belge)?.iz) ?? uygun(kayitYeri(a).iz); }
  if (z) return { iz: z, yeni: false };
  const k = r && bul(p.karakterler, r.karakter);
  return { yeni: true, iz: bosIz(yeniKimlik(), r ? k?.ad ?? BELIRSIZ : bosIzAdi(p.izler, 'Ses', 1), k?.renk ?? renkci(p)(), 'diyalog', p.master.id, r?.karakter ?? null) };
}

function klipleriSakla(alimlar: readonly Alim[], l: readonly Klip[]): Degisiklik[] {
  const belge = new Map<Kimlik, Klip[]>();
  for (const k of l) if (k.kaynak.tur === 'belge') { const b = belge.get(k.kaynak.belge); if (b) b.push(k); else belge.set(k.kaynak.belge, [k]); }
  return belge.size ? alimlar.filter(a => belge.has(a.belge)).flatMap(a => alanlar('alimlar', a, { sonKlipler: belge.get(a.belge)! })) : [];
}
export function klipGirisi(p: Proje): (k: Klip) => Ornek {
  const sahip = new Map(p.alimlar.map(a => [a.belge, a.replik])), giris = new Map(p.replikler.map(x => [x.id, x.giris]));
  return k => giris.get((k.kaynak.tur === 'comp' ? k.kaynak.replik : sahip.get(k.kaynak.belge)) ?? '') ?? -Infinity;
}
function sonSiniri(p: Proje, r: Replik, iz: Kimlik, bas: Ornek, haric: ReadonlySet<Kimlik>, girisi = klipGirisi(p)): Ornek {
  let son = Infinity;
  for (const k of p.klipler) if (k.iz === iz && k.bas > bas && !k.sustur && !haric.has(k.id)) {
    const g = girisi(k);
    son = Math.min(son, Math.max(k.bas, Math.min(r.cikis, g > r.giris ? g : r.cikis)));
  }
  return son;
}
const kisalt = (k: Klip, son: Ornek): Klip => {
  if (k.bas >= son || k.bas + k.uzunluk <= son) return k;
  const uzunluk = son - k.bas, girisFade = fadeSigdir(k.girisFade, uzunluk);
  return { ...k, uzunluk, girisFade, cikisFade: fadeSigdir(k.cikisFade, uzunluk - (girisFade?.uzunluk ?? 0)) };
};
function repligeKoy(p: Proje, r: Replik, a: Alim, yeniler: Klip[], durum: Replik['durum'], yeniIz: Iz | null, eski: Klip[] = [...replikKlipleri(p, r.id), ...belgeKlipleri(p, a.belge).filter(ayriKlip)], alimlar: readonly Alim[] = p.alimlar): Degisiklik[] {
  const bas = Math.min(...yeniler.map(k => k.bas)), son = Math.max(...yeniler.map(k => k.bas + k.uzunluk));
  return [...klipleriSakla(alimlar, eski.filter(k => k.kaynak.tur !== 'belge' || k.kaynak.belge !== a.belge)), ...sil('klipler', eski, new Set(eski.map(k => k.id))), ...(yeniIz ? [ekle('izler', yeniIz)] : []), ...yeniler.map(k => ekle('klipler', k)),
    ...alanlar('replikler', r, { durum, comp: [{ alim: a.id, bas: bas - r.giris, son: son - r.giris, kayma: 0, kazanc: 0, gecis: 0 }], ...(metinsizMi(r) ? { cikis: Math.max(r.giris + 1, son) } : {}) }), ...beklemez(alimlar, new Set([r.id]))];
}
function alimKlibi(p: Proje, r: Replik, a: Alim, b: SesBelgesi, konum: Ornek, durum: Replik['durum'], hedef: { iz: Iz; yeni: boolean }): Degisiklik[] {
  const yer = alimYeri(p, a, b, konum);
  if (!yer) return [];
  const eskiler = new Set(replikKlipleri(p, r.id).map(k => k.id)), iz = hedef.iz.id, uzunluk = Math.min(yer.uzunluk, sonSiniri(p, r, iz, yer.bas, eskiler) - yer.bas);
  const klip = bosKlip({ iz, ad: replikAdi(p, r), kaynak: { tur: 'belge', belge: b.id }, ...yer, uzunluk, kat: ustKat(p, iz, yer.bas, yer.bas + uzunluk, eskiler) });
  return repligeKoy(p, r, a, [klip], durum, hedef.yeni ? hedef.iz : null);
}
export interface KayitSonu { medya: Medya; belge: SesBelgesi; alim: Alim; replik: Kimlik | null; konum: Ornek; iz?: Kimlik | null }
export function alimYerlestir(p: Proje, k: KayitSonu): Islem | null {
  if (bul(p.medya, k.medya.id) || bul(p.belgeler, k.belge.id) || bul(p.alimlar, k.alim.id) || !Number.isFinite(k.konum)) return null;
  const r = k.replik === null ? undefined : bul(p.replikler, k.replik), konum = Math.round(k.konum), hedef = kayitIzi(p, r?.id ?? null, k.iz);
  const a: Alim = { ...k.alim, belge: k.belge.id, hamMedya: k.medya.id, replik: r?.id ?? null, replikSurum: r?.surum ?? 0, ankraj: konum - (r?.giris ?? 0), ...yerEki(k.alim, r?.giris ?? null, hedef.iz.id) };
  const kalici = [ekle('medya', k.medya), ekle('belgeler', k.belge), ekle('alimlar', a)];
  if (r) return kur(p, metinsizMi(r) ? `${replikAdi(p, r)}: yeniden kaydet` : `Replik ${r.no} kaydı`, alimKlibi(p, r, a, k.belge, konum, 'kaydedildi', hedef), kalici);

  const yer = alimYeri(p, a, k.belge, konum);
  if (!yer) return kur(p, 'Kayıt', [], kalici);
  const son = yer.bas + yer.uzunluk, kr = karakterci(p), { iz } = hedef, bagli = iz.karakter !== null && bul(p.karakterler, iz.karakter) ? iz.karakter : null;
  const karakter = bagli ?? kr.al(iz.rol === 'kilavuz' ? null : iz.ad, iz.renk), bagla = !bagli && iz.rol !== 'kilavuz' && !p.izler.some(z => z.karakter === karakter);
  const y: Replik = { ...bosReplik(sonraki(enBuyukNo(p)), karakter, yer.bas, son, ''), durum: 'kaydedildi', comp: [{ alim: a.id, bas: 0, son: yer.uzunluk, kayma: 0, kazanc: 0, gecis: 0 }] };
  return kur(p, replikAdi(p, y), [...kr.ekler, ...(hedef.yeni ? [ekle('izler', bagla ? { ...iz, karakter } : iz)] : bagla ? alanlar('izler', iz, { karakter }) : []), ekle('replikler', y, replikYeri(p.replikler, y.giris)),
    ...alanlar('alimlar', a, { replik: y.id, replikSurum: y.surum, ankraj: konum - y.giris, ...yerEki(k.alim, y.giris, iz.id) }),
    ekle('klipler', bosKlip({ iz: iz.id, ad: replikAdi(p, y), kaynak: { tur: 'belge', belge: k.belge.id }, ...yer, kat: ustKat(p, iz.id, yer.bas, son) }))], kalici);
}
export function kayitUyarilari(p: Proje, i: Islem): string[] {
  const c: string[] = [], s = uygula(p, i, 'ileri');
  for (const d of i.ileri) if (d.tablo === 'klipler' && d.alan === undefined && d.deger !== null) {
    const k = d.deger as Klip, belge = k.kaynak.tur === 'belge' ? k.kaynak.belge : null, a = s.alimlar.find(x => x.belge === belge), b = belge && bul(s.belgeler, belge), yer = a && b && alimYeri(s, a, b, alimKonumu(s, a));
    const r = a && bul(s.replikler, a.replik ?? ''), ad = !r ? 'Kayıt' : metinsizMi(r) ? replikAdi(s, r) : `${r.no} · ${bul(s.karakterler, r.karakter)?.ad ?? BELIRSIZ}`;
    if (yer && yer.icerikBas === k.icerikBas && yer.uzunluk > k.uzunluk) c.push(`${ad}, aynı izdeki sonraki kaydı örtmesin diye ${((yer.uzunluk - k.uzunluk) / p.oran).toFixed(1).replace('.', ',')} sn erken bitirildi. Kaydın tamamı duruyor; klibin sonunu çekince açılır.`);
  }
  return c;
}
const klibinRepligi = (p: Proje, k: Klip): Replik | undefined => { const { kaynak } = k; return bul(p.replikler, (kaynak.tur === 'comp' ? kaynak.replik : p.alimlar.find(a => a.belge === kaynak.belge)?.replik) ?? ''); };
export function ortulenler(p: Proje, k: Klip): Klip[] {
  const sira = p.klipler.findIndex(x => x.id === k.id), son = k.bas + k.uzunluk;
  return k.sustur ? [] : p.klipler.filter((x, i) => x.iz === k.iz && x.id !== k.id && !x.sustur && (x.kat < k.kat || (x.kat === k.kat && i < sira)) && x.bas < son && x.bas + x.uzunluk > k.bas && !(x.bas > k.bas && son <= (klibinRepligi(p, x)?.giris ?? -Infinity)));
}
export function altindakiEskiler(p: Proje, k: Klip): Klip[] {
  const r = klibinRepligi(p, k), kuyruk = (x: Klip): boolean => { const q = klibinRepligi(p, x); return !!q && !!r && q.id !== r.id && x.bas < q.cikis && q.cikis <= k.bas; };
  return ortulenler(p, k).filter(x => !kuyruk(x));
}
export function binenReplikler(p: Proje, k: Klip): Replik[] {
  const r = klibinRepligi(p, k), l = altindakiEskiler(p, k).map(x => klibinRepligi(p, x)), baskasi = l.filter(q => q !== undefined && !metinsizMi(q) && q.id !== r?.id) as Replik[];
  return r && !metinsizMi(r) && baskasi.length === l.length ? [...new Set(baskasi)].sort((a, b) => a.no - b.no) : [];
}
export function alimGorunumu(p: Proje, a: Alim): Klip | null {
  const b = bul(p.belgeler, a.belge), yer = b && alimYeri(p, a, b, alimKonumu(p, a));
  return yer ? bosKlip({ iz: '', ad: '', kaynak: { tur: 'belge', belge: b.id }, ...yer, kat: 0 }) : null;
}
export function alimiAyir(p: Proje, alim: Kimlik): Islem | null {
  const a = bul(p.alimlar, alim), ham = a && alimGorunumu(p, a), r = a?.replik ? bul(p.replikler, a.replik) : undefined;
  if (!a || !ham || belgeKlipleri(p, a.belge).length) return null;
  const sakli = (a.sonKlipler ?? []).filter(k => k.kaynak.tur === 'belge' && k.kaynak.belge === a.belge), l = sakli.length ? sakli : [{ ...ham, ad: r ? replikAdi(p, r) : 'Kayıt' }];
  const yani = bul(p.izler, l[0]!.iz) ?? bul(p.izler, kayitYeri(a).iz ?? '') ?? kayitIzi(p, r?.id ?? null).iz, sira = p.izler.findIndex(z => z.id === yani.id);
  const z = bosIz(yeniKimlik(), bosIzAdi(p.izler, yani.ad.replace(/\s+\d+$/, ''), 2), yani.renk, yani.rol === 'kilavuz' ? 'diyalog' : yani.rol, p.master.id);
  return kur(p, 'İkisini de tut', [ekle('izler', z, sira < 0 ? p.izler.length : sira + 1), ...l.map(k => ekle('klipler', { ...k, id: yeniKimlik(), iz: z.id, kat: 0, ekler: { ...k.ekler, [AYRI]: true } }))]);
}
export function alimSec(p: Proje, replik: Kimlik, alim: Kimlik): Islem | null {
  const r = bul(p.replikler, replik), a = bul(p.alimlar, alim), b = a && bul(p.belgeler, a.belge);
  if (!r || !a || !b || a.replik !== replik) return null;
  const l = replikKlipleri(p, replik), ad = `${metinsizMi(r) ? replikAdi(p, r) : `Replik ${r.no}`}: tekrar seç`, hedef = kayitIzi(p, replik, kayitYeri(a).iz);
  if (l.length && l.every(k => k.kaynak.tur === 'belge' && k.kaynak.belge === b.id)) return null;
  const ayri = belgeKlipleri(p, b.id).filter(ayriKlip), son = (a.sonKlipler ?? []).filter(k => k.kaynak.tur === 'belge' && k.kaynak.belge === b.id), sakli = ayri.length ? ayri : son;
  if (!sakli.length) return kur(p, ad, alimKlibi(p, r, a, b, alimKonumu(p, a), 'secildi', hedef));
  const izler = new Set(p.izler.map(z => z.id)), kalan = new Set([...l, ...ayri].map(k => k.id)), anaIz = son[0]?.iz ?? '', var_ = new Set(p.klipler.filter(k => !kalan.has(k.id)).map(k => k.id));
  const yeniler = sakli.map(k => { const eskiIz = ayri.length ? anaIz : k.iz, iz = izler.has(eskiIz) ? eskiIz : hedef.iz.id, kat = ayri.length ? ustKat(p, iz, k.bas, k.bas + k.uzunluk, kalan) : k.kat; return kisalt({ ...ayrisiz(k), iz, kat, id: var_.has(k.id) ? yeniKimlik() : k.id }, sonSiniri(p, r, iz, k.bas, kalan)); });
  return kur(p, ad, [...repligeKoy(p, r, a, yeniler, 'secildi', hedef.yeni && yeniler.some(k => k.iz === hedef.iz.id) ? hedef.iz : null), ...(a.sonKlipler ? [{ tablo: 'alimlar' as const, id: a.id, alan: 'sonKlipler', deger: null }] : [])]);
}
export function alimDinleme(p: Proje, alim: Kimlik): { proje: Proje; bas: Ornek; son: Ornek } | null {
  const a = bul(p.alimlar, alim), b = a && bul(p.belgeler, a.belge), yer = b && alimYeri(p, a, b, alimKonumu(p, a));
  if (!yer) return null;
  const r = a.replik === null ? undefined : bul(p.replikler, a.replik), cikan = new Set([...(r ? replikKlipleri(p, r.id) : []), ...p.klipler.filter(k => k.kaynak.tur === 'belge' && k.kaynak.belge === b.id)].map(k => k.id));
  const { iz, yeni } = kayitIzi(p, r?.id ?? null, kayitYeri(a).iz), son = yer.bas + yer.uzunluk, solo = p.izler.some(z => z.solo);
  const klip = bosKlip({ iz: iz.id, ad: '', kaynak: { tur: 'belge', belge: b.id }, ...yer, kat: ustKat(p, iz.id, yer.bas, son, cikan) }), duyulan: Iz = { ...iz, sustur: false, solo };
  return { bas: yer.bas, son, proje: { ...p, klipler: [...p.klipler.filter(k => !cikan.has(k.id)), klip], izler: yeni ? [...p.izler, duyulan] : p.izler.map(z => z.id === iz.id ? duyulan : z) } };
}
export function sahipsizAlimlar(p: Proje): Alim[] { const r = new Set(p.replikler.map(x => x.id)); return p.alimlar.filter(a => !a.copte && (a.replik === null || !r.has(a.replik))); }
export function alimBagla(p: Proje, alim: Kimlik, replik: Kimlik): Islem | null {
  const a = bul(p.alimlar, alim), r = bul(p.replikler, replik), b = a && bul(p.belgeler, a.belge);
  if (!a || !r || !b || (a.replik !== null && bul(p.replikler, a.replik))) return null;
  const konum = alimKonumu(p, a), yer = alimYeri(p, a, b, konum), kendi = p.klipler.filter(k => k.kaynak.tur === 'belge' && k.kaynak.belge === b.id), dolu = replikKlipleri(p, r.id).length > 0, hedef = kayitIzi(p, r.id, kayitYeri(a).iz);
  const ankraj = kendi.length || (yer && yer.bas < r.cikis && yer.bas + yer.uzunluk > r.giris) ? konum - r.giris : a.replik === null ? 0 : a.ankraj;
  const y: Alim = { ...a, replik: r.id, replikSurum: r.surum, ankraj, ...yerEki(a, r.giris, hedef.iz.id) }, bagla = alanlar('alimlar', a, { replik: y.replik, replikSurum: y.replikSurum, ankraj, ekler: y.ekler! });
  const bas = Math.min(...kendi.map(k => k.bas)), son = Math.max(...kendi.map(k => k.bas + k.uzunluk));
  return kur(p, `Tekrarı ${metinsizMi(r) ? replikAdi(p, r) : `replik ${r.no}`} için kullan`, [...bagla, ...(kendi.length
    ? dolu ? [...klipleriSakla(p.alimlar, kendi), ...sil('klipler', p.klipler, new Set(kendi.map(k => k.id)))] : [...kendi.flatMap(k => klipEki(k, AYRI, undefined)), ...alanlar('replikler', r, { durum: 'secildi', comp: [{ alim: a.id, bas: bas - r.giris, son: son - r.giris, kayma: 0, kazanc: 0, gecis: 0 }] })]
    : dolu ? [] : alimKlibi(p, r, y, b, r.giris + ankraj, 'secildi', hedef))]);
}

export { alanlar, bosKlip, bosReplik, ekle, fadeSigdir, katla, kayitYeri, kisalt, kur as islemOlustur, repligeKoy, replikYeri, sonSiniri, ustKat, yerEki };

export const ISARET_RENGI = RENKLER[1];
const EN_COK_ISARET = 100_000, ISARET_ADI = /^İşaret (\d{1,6})$/, ISARET_ARASI_SN = 0.02;
export const yalnizIsaret = (i: Islem): boolean => !i.kalici?.length && i.ileri.length > 0 && [...i.ileri, ...i.geri].every(d => d.tablo === 'isaretler');
export function isaretEkle(p: Proje, konum: Ornek): Islem | null {
  const k = Math.max(0, Math.round(konum));
  if (p.isaretler.length >= EN_COK_ISARET || p.isaretler.some(x => Math.abs(x.konum - k) < ISARET_ARASI_SN * p.oran)) return null;
  const no = p.isaretler.reduce((n, x) => Math.max(n, Number(ISARET_ADI.exec(x.ad)?.[1] ?? 0)), 0) + 1;
  return kur(p, 'İşaret koy', [ekle<Isaret>('isaretler', { id: yeniKimlik(), konum: k, uzunluk: 0, ad: `İşaret ${no}`, not: '', renk: ISARET_RENGI, tur: 'isaret' })]);
}
export function isaretDegistir(p: Proje, id: Kimlik, yeni: Partial<Pick<Isaret, 'ad' | 'renk' | 'konum'>>, ad: string): Islem | null {
  const x = bul(p.isaretler, id);
  return x ? kur(p, ad, alanlar<Isaret>('isaretler', x, yeni.konum === undefined ? yeni : { ...yeni, konum: Math.max(0, Math.round(yeni.konum)) })) : null;
}
export function isaretSil(p: Proje, ids: readonly Kimlik[]): Islem | null {
  const l = sil('isaretler', p.isaretler, new Set(ids));
  return kur(p, l.length > 1 ? `${l.length} işareti sil` : 'İşareti sil', l);
}

export function farkIslemi(p: Proje, hedef: Proje, ad: string): Islem | null {
  const d: Degisiklik[] = [], kalan = new Set(hedef.replikler.map(r => r.id));
  const sahipsiz = (a: Alim): Alim => a.replik === null || kalan.has(a.replik) ? a : { ...a, replik: null, ankraj: alimKonumu(p, a) };
  for (const t of ['medya', 'belgeler', 'karakterler', 'replikler', 'alimlar', 'izler', 'klipler', 'isaretler', 'videolar', 'altyazilar'] as const) {
    const simdi: readonly Varlik[] = p[t], ist = new Set(hedef[t].map(v => v.id));
    const fazla = simdi.filter(v => !ist.has(v.id));
    const h: readonly Varlik[] = t === 'alimlar' ? [...hedef[t], ...(fazla as Alim[]).map(sahipsiz)] : t === 'medya' || t === 'belgeler' ? [...hedef[t], ...fazla] : hedef[t];
    let ilk = 0;
    while (ilk < simdi.length && ilk < h.length && simdi[ilk]!.id === h[ilk]!.id) { if (!ayni(simdi[ilk], h[ilk])) d.push(ekle(t, h[ilk]!)); ilk++; }
    d.push(...simdi.slice(ilk).reverse().map(v => ({ tablo: t, id: v.id, deger: null })), ...h.slice(ilk).map(v => ekle(t, v)));
  }
  const { ad: a, zamanCizgisi, zamanKodu, panYasasi } = hedef, { id: _i, ...ana } = hedef.master;
  d.push(...alanlar('proje', p as Proje & Varlik, { ad: a, zamanCizgisi, zamanKodu, panYasasi }), ...alanlar('master', p.master, ana));
  return kur(p, ad, d);
}
