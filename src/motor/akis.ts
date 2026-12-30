import type { MiksGoruntusu, ZincirDugumu, ZincirKismasi } from '../ortak/sozlesme.ts';
import { zincirKanali } from '../cekirdek/miks.ts';
import type { Efektler } from './efekt.ts';
import { IzZinciri } from './izZinciri.ts';
import { anaGirisi, gerekenler, izBilgisi, karistir, zincirGirisi, type IzBilgisi, type KaynakOku, type ZincirOku } from './karistir.ts';
import { sarmaKat } from './sarma.ts';

export const GECIS = 256;
const PARCA = 1024, EN_COK_DUGUM = 64, KUYRUK_SN = 0.3, ONCE_SN = 0.4, SONRA_SN = 0.5, ATLA_SN = 0.5;

const IZ_DURDU = 'Bir izin efektleri çalışmadı. O iz efektsiz.';

export interface AkisAyari {
  e: Efektler | null; oku: (g: MiksGoruntusu) => KaynakOku; boy: number; kati: boolean;
  dongu?: [number, number] | null; sarma?: { konum: number; hiz: number }; sorun?: (ileti: string) => void;
}
export interface Takim { g: MiksGoruntusu; izler: (IzKanali | null)[]; ayarlar: ZincirDugumu[][]; ana: ZincirDugumu[] }
type Ekle = (g: MiksGoruntusu, iz: number, bas: number, son: number) => void;

export const gercekKonum = (d: [number, number] | null | undefined, v: number): number => !d || v < d[1] ? v : d[0] + (v - d[0]) % (d[1] - d[0]);
export function donguBol(d: [number, number] | null | undefined, bas: number, son: number, f: (gercek: number, sanal: number, kare: number) => void): void {
  for (let v = bas; v < son;) { const r = gercekKonum(d, v), n = d ? Math.min(son - v, d[1] - r) : son - v; f(r, v, n); v += n; }
}

function suz(e: Efektler, dugumler: ZincirDugumu[], sorun: (ileti: string) => void): ZincirDugumu[] {
  const l = dugumler.filter(d => {
    const t = e.bul(d.kimlik), olur = t !== null && t.yetenek.has('canli') && !t.yetenek.has('denetimKanali');
    if (!olur && d.etkin) sorun(t ? `“${t.ad}” ize takılamıyor, uygulanmadı.` : `“${d.kimlik.slice(0, 40)}” efekti bu sürümde yok, uygulanmadı.`);
    return olur;
  });
  if (l.length > EN_COK_DUGUM) sorun(`Bir izde en çok ${EN_COK_DUGUM} efekt çalışır. Fazlası uygulanmadı.`);
  return l.slice(0, EN_COK_DUGUM);
}

export class IzKanali {
  son = NaN;
  private a: AkisAyari; private g: MiksGoruntusu; private iz: number; private bilgi: IzBilgisi; private kanal: number;
  private z: IzZinciri; private ayar: string; private halka: Float32Array; private cikti: Float32Array;
  private bas = NaN; private yer = NaN; private dolu = -Infinity; private okunamadi: unknown = null; private bozuk = false;

  constructor(a: AkisAyari, e: Efektler, g: MiksGoruntusu, iz: number, bilgi: IzBilgisi, dugumler: ZincirDugumu[], kanal: 1 | 2) {
    this.a = a; this.g = g; this.iz = iz; this.bilgi = bilgi; this.kanal = kanal; this.ayar = JSON.stringify(dugumler);
    this.halka = new Float32Array(a.boy * kanal); this.cikti = new Float32Array(PARCA * kanal);
    const oku = a.oku(g);
    this.z = new IzZinciri(e, dugumler, g.oran, kanal, (konum, kare, hedef) => {
      try { donguBol(a.dongu, konum, konum + kare, (r, v, n) => zincirGirisi(g, iz, r, n, oku, hedef, v - konum, kare)); } catch (h) { this.okunamadi = h; throw h; }
    }, null, KUYRUK_SN);
  }

  ayarla(dugumler: ZincirDugumu[]): void {
    const y = JSON.stringify(dugumler);
    if (y === this.ayar || this.bozuk) return;
    this.ayar = y;
    this.dene(() => this.z.dugumler(dugumler), undefined);
  }
  get kuyruk(): number { return this.z.kuyruk; }
  basla(konum: number): void { this.bas = this.son = konum; this.yer = NaN; this.dolu = -Infinity; }
  geride(konum: number): boolean { return !this.bozuk && !(this.son >= konum); }
  kopuk(konum: number): boolean { return !(this.son >= konum - ATLA_SN * this.g.oran); }
  gerek(hedef: number, ekle: Ekle): void {
    if (!this.geride(hedef)) return;
    const [bas, son] = this.dene(() => [this.son - (this.yer === this.son ? 0 : this.z.isinma), hedef + this.z.gecikme], [0, 0]);
    donguBol(this.a.dongu, bas, son, (r, _v, n) => ekle(this.g, this.iz, r, r + n));
  }

  private durum(p: number): { acik: boolean; sinir: number; kur: number } {
    if (this.a.dongu) return { acik: true, sinir: Infinity, kur: -Infinity };
    const l = this.bilgi.adalar, once = ONCE_SN * this.g.oran, sonra = this.z.kuyruk + SONRA_SN * this.g.oran, basi = (k: number): number => Math.ceil(l[k]![0] - once), sonu = (k: number): number => Math.ceil(l[k]![1] + sonra);
    let alt = 0, ust = l.length;
    while (alt < ust) { const o = (alt + ust) >> 1; if (basi(o) <= p) alt = o + 1; else ust = o; }
    let k = alt - 1;
    const sinir = k >= 0 && p < sonu(k) ? sonu(k) : alt < l.length ? basi(alt) : Infinity;
    if (k < 0 || p >= sonu(k)) return { acik: false, sinir, kur: 0 };
    while (k > 0 && sonu(k - 1) >= basi(k)) k--;
    return { acik: true, sinir, kur: basi(k) };
  }
  private dene<T>(f: () => T, yoksa: T): T {
    if (this.bozuk) return yoksa;
    try { return f(); } catch (h) {
      if (this.a.kati || this.okunamadi) throw h;
      console.error('Efekt zinciri durdu:', h);
      this.bozuk = true;
      this.a.sorun?.(IZ_DURDU);
      return yoksa;
    }
  }

  adim(hedef: number): void {
    const p = this.son, { boy } = this.a, yer = ((p % boy) + boy) % boy;
    const d = this.dene(() => this.durum(p), null);
    if (!d) return;
    const n = Math.min(PARCA, hedef - p, d.sinir - p, boy - yer);
    if (d.acik) {
      this.dene(() => {
        if (this.yer !== p) { this.z.basla(p, d.kur); this.yer = p; }
        if (this.z.isinacak > 0) this.z.isit(PARCA);
        else { this.z.uret(p, n, this.cikti); this.yer = p + n; }
      }, undefined);
      if (this.yer === p || this.bozuk) return;
      for (let k = 0; k < this.kanal; k++) this.halka.set(this.cikti.subarray(k * n, (k + 1) * n), k * boy + yer);
      this.dolu = p + n;
    } else for (let k = 0; k < this.kanal; k++) this.halka.fill(0, k * boy + yer, k * boy + yer + n);
    this.son = p + n;
    this.bas = Math.max(this.bas, this.son - boy);
  }

  al(konum: number, kare: number, sol: Float64Array, sag: Float64Array): boolean | null {
    if (this.kopuk(konum)) this.basla(konum);
    while (this.geride(konum + kare)) this.adim(konum + kare);
    if (this.bozuk) return null;
    if (konum >= this.dolu) return false;
    const { boy } = this.a, h = this.halka, ikinci = (this.kanal - 1) * boy;
    let y = ((konum % boy) + boy) % boy;
    for (let i = 0; i < kare; i++) {
      const var_ = konum + i >= this.bas;
      sol[i] = var_ ? h[y]! : 0; sag[i] = var_ ? h[ikinci + y]! : 0;
      if (++y === boy) y = 0;
    }
    return true;
  }
  azaltma(dugum: number): number | null { const o = this.dene(() => this.z.olcer(dugum), null); return o && (this.son > this.dolu ? 0 : Math.min(0, o.azaltmaDb)); }
  sil(): void { this.bozuk = true; this.z.sil(); }
}

const ozler = new WeakMap<MiksGoruntusu, string>();
function oz(g: MiksGoruntusu): string {
  let s = ozler.get(g);
  if (s === undefined) ozler.set(g, s = JSON.stringify({ ...g, surum: 0, anaZincir: 0, izler: g.izler.map(z => ({ ...z, zincir: z.zincir.length > 0 })) }));
  return s;
}

export class MiksAkisi {
  private a: AkisAyari; private t: Takim; private kanallar = new Map<string, IzKanali>();
  private gecis: { eski: Takim; g0: number } | null = null; private isinan: Takim | null = null;
  private ana: IzZinciri | null = null; private anaBozuk = false; private anaOkunamadi: unknown = null;
  private sol = new Float64Array(PARCA); private sag = new Float64Array(PARCA); private solE = new Float64Array(PARCA); private sagE = new Float64Array(PARCA);
  private cikti = new Float32Array(0); private olcer: Float32Array | undefined; private olculen = -Infinity; private anaYer = NaN;
  readonly sorunlar = new Set<string>();

  constructor(a: AkisAyari, g: MiksGoruntusu, konum: number) {
    this.a = a;
    this.t = this.takimKur(g);
    if (this.t.ana.length) this.anaDene(() => this.anaKur(this.t.ana, konum));
    const once = konum - (this.ana?.isinma ?? 0);
    for (const k of this.t.izler) k?.basla(once);
  }

  get g(): MiksGoruntusu { return this.t.g; }
  get zincirli(): boolean { return this.ana !== null || this.kanallar.size > 0; }
  get anaVar(): boolean { return this.ana !== null; }
  get anaGecikme(): number { return this.ana?.gecikme ?? 0; }
  get kuyruk(): number { return Math.max(0, ...this.t.izler.map(k => k?.kuyruk ?? 0)) + (this.ana?.kuyruk ?? 0); }
  get geciste(): boolean { return this.gecis !== null; }
  get takim(): Takim { return this.t; }
  get gorunumler(): MiksGoruntusu[] { return this.gecis ? [this.gecis.eski.g, this.t.g] : [this.t.g]; }

  private sorun = (ileti: string): void => { if (!this.sorunlar.has(ileti)) { this.sorunlar.add(ileti); this.a.sorun?.(ileti); } };

  private anaKur(d: ZincirDugumu[], konum: number): void {
    this.ana = new IzZinciri(this.a.e!, d, this.t.g.oran, 2, this.anaOku, null, KUYRUK_SN);
    this.ana.basla(konum); this.anaYer = konum;
  }

  private takimKur(g: MiksGoruntusu): Takim {
    const { e } = this.a, t: Takim = { g, izler: g.izler.map(() => null), ayarlar: g.izler.map(() => []), ana: [] };
    if (this.a.sarma) return t;
    if (!e) { if (g.anaZincir.length || g.izler.some(z => z.zincir.length)) this.sorun('Efektler kapalı, uygulanmadı.'); return t; }
    if (!this.anaBozuk) t.ana = suz(e, g.anaZincir, this.sorun);
    g.izler.forEach((m, i) => {
      const bilgi = m.zincir.length ? izBilgisi(g, i) : null, d = bilgi ? suz(e, m.zincir, this.sorun) : [];
      if (!bilgi || !d.length) return;
      const kanal = zincirKanali(d, bilgi.tekKanal), anahtar = `${m.id}|${kanal}|${d.map(x => x.kimlik).join('>')}|${bilgi.imza}`;
      let k = this.kanallar.get(anahtar);
      if (!k) {
        try { k = new IzKanali({ ...this.a, sorun: this.sorun }, e, g, i, bilgi, d, kanal); } catch (h) {
          if (this.a.kati) throw h;
          console.error('Efekt zinciri kurulamadı:', h); this.sorun(IZ_DURDU);
          return;
        }
        this.kanallar.set(anahtar, k);
      }
      t.izler[i] = k; t.ayarlar[i] = d;
    });
    return t;
  }
  isinacakTakim(g: MiksGoruntusu): Takim { return this.isinan = this.takimKur(g); }
  geride(t: Takim, konum: number): IzKanali | null {
    let en: IzKanali | null = null;
    for (const k of t.izler) if (k?.geride(konum) && (!en || !(k.son >= en.son))) en = k;
    return en;
  }
  yalnizAyar(t: Takim): boolean { return this.t.izler.every((k, i) => k === t.izler[i]) && oz(this.t.g) === oz(t.g); }

  gec(t: Takim, g0: number | null, konum: number): void {
    const eski = this.t;
    this.t = t; this.isinan = null;
    t.izler.forEach((k, i) => k?.ayarla(t.ayarlar[i]!));
    this.gecis = g0 === null ? null : { eski, g0 };
    if (this.ana) this.anaDene(() => this.ana!.dugumler(t.ana));
    else if (t.ana.length) this.anaDene(() => { this.anaKur([], konum); this.ana!.dugumler(t.ana); });
    this.temizle();
  }
  private temizle(): void {
    const l = new Set<IzKanali | null>([...this.t.izler, ...this.gecis?.eski.izler ?? [], ...this.isinan?.izler ?? []]);
    for (const [a, k] of this.kanallar) if (!l.has(k)) { k.sil(); this.kanallar.delete(a); }
  }
  bitti(v: number): boolean {
    if (!this.gecis || v < this.gecis.g0 + GECIS) return false;
    this.gecis = null; this.temizle();
    return true;
  }

  sinir(v: number): number {
    const d = this.a.dongu, G = this.gecis, r = d ? d[1] - gercekKonum(d, v) : Infinity;
    return !G ? r : Math.min(r, v < G.g0 ? G.g0 - v : v < G.g0 + GECIS ? G.g0 + GECIS - v : Infinity);
  }
  gerekler(v: number, n: number, ekle: Ekle): void {
    const son = v + n + this.anaGecikme, l = new Set([...this.t.izler, ...this.gecis?.eski.izler ?? []]);
    for (const k of l) k?.gerek(son, ekle);
    if (this.ana) for (const g of this.gorunumler) donguBol(this.a.dongu, v - (this.ana.isinacak > 0 ? this.ana.isinma : 0), son, (r, _v, m) => ekle(g, -1, r, r + m));
  }

  private zincir = (t: Takim): ZincirOku | null => t.izler.some(k => k) ? (i, konum, kare, sol, sag) => t.izler[i]?.al(konum, kare, sol, sag) ?? null : null;
  private kat(t: Takim, v: number, n: number, f: Float32Array, olcer?: Float32Array): void {
    const s = this.a.sarma;
    if (s) sarmaKat(t.g, s.konum + (v - s.konum) * s.hiz, s.hiz, n, this.a.oku(t.g), f, olcer);
    else karistir(t.g, gercekKonum(this.a.dongu, v), n, this.a.oku(t.g), f, olcer, this.zincir(t), v);
  }

  uret(v: number, n: number, f: Float32Array, olcer?: Float32Array): void {
    if (this.ana) {
      this.anaDene(() => this.anaUret(v, n, f, olcer));
      if (this.ana) return;
    }
    const G = this.gecis;
    if (!G || v >= G.g0 + GECIS) return this.kat(this.t, v, n, f, olcer);
    if (v < G.g0) return this.kat(G.eski, v, n, f, olcer);
    this.kat(this.t, v, n, f, olcer);
    const e = new Float32Array(n * 2), a = v - G.g0;
    this.kat(G.eski, v, n, e);
    for (let i = 0; i < n; i++) { const w = (a + i + 0.5) / GECIS; f[2 * i] = e[2 * i]! * (1 - w) + f[2 * i]! * w; f[2 * i + 1] = e[2 * i + 1]! * (1 - w) + f[2 * i + 1]! * w; }
  }

  private anaDene(f: () => void): void {
    try { f(); } catch (h) {
      if (this.a.kati || this.anaOkunamadi) throw h;
      console.error('Ana çıkış zinciri durdu:', h);
      this.ana?.sil(); this.ana = null; this.anaBozuk = true;
      this.sorun('Ana çıkıştaki efektler çalışmadı, uygulanmadı.');
    }
  }

  private parcala(v: number, n: number, f: (eski: Takim | null, yeni: Takim, v: number, i: number, m: number) => void): void {
    for (let i = 0; i < n;) {
      const p = v + i, G = this.gecis, m = Math.min(n - i, PARCA, this.sinir(p));
      if (!G || p >= G.g0 + GECIS) f(null, this.t, p, i, m);
      else if (p < G.g0) f(null, G.eski, p, i, m);
      else f(G.eski, this.t, p, i, m);
      i += m;
    }
  }
  private anaOku = (konum: number, kare: number, hedef: Float32Array): void => {
    try {
      this.parcala(konum, kare, (eski, yeni, v, i, m) => {
        const r = gercekKonum(this.a.dongu, v), olcer = v >= this.olculen ? this.olcer : undefined;
        this.olculen = Math.max(this.olculen, v + m);
        anaGirisi(yeni.g, r, m, this.a.oku(yeni.g), olcer, this.zincir(yeni), v, 'ana', this.sol, this.sag);
        if (eski) {
          anaGirisi(eski.g, r, m, this.a.oku(eski.g), undefined, this.zincir(eski), v, 'ana', this.solE, this.sagE);
          for (let x = 0; x < m; x++) { const w = (v + x + 0.5 - this.gecis!.g0) / GECIS; this.sol[x] = this.solE[x]! * (1 - w) + this.sol[x]! * w; this.sag[x] = this.sagE[x]! * (1 - w) + this.sag[x]! * w; }
        }
        for (let x = 0; x < m; x++) { hedef[i + x] = this.sol[x]!; hedef[kare + i + x] = this.sag[x]!; }
      });
    } catch (h) { this.anaOkunamadi = h; throw h; }
  };
  private anaUret(v: number, n: number, f: Float32Array, olcer?: Float32Array): void {
    if (this.cikti.length < n * 2) this.cikti = new Float32Array(n * 2);
    const c = this.cikti;
    this.olcer = olcer;
    if (v > this.anaYer && v - this.anaYer <= ATLA_SN * this.t.g.oran) for (let m; this.anaYer < v; this.anaYer += m) { m = Math.min(n, v - this.anaYer); this.ana!.uret(this.anaYer, m, c); }
    this.ana!.uret(v, n, c);
    this.anaYer = v + n;
    let tl = 0, tr = 0;
    this.parcala(v, n, (eski, yeni, p, i, m) => {
      const r = gercekKonum(this.a.dongu, p), dis = (t: Takim, sol: Float64Array, sag: Float64Array): void => anaGirisi(t.g, r, m, this.a.oku(t.g), olcer, null, p, 'anaDisi', sol, sag);
      dis(yeni, this.sol, this.sag);
      if (eski) dis(eski, this.solE, this.sagE);
      for (let x = 0; x < m; x++) {
        const w = eski ? (p + x + 0.5 - this.gecis!.g0) / GECIS : 1, a = c[i + x]!, b = c[n + i + x]!;
        let l = (a + this.sol[x]!) * yeni.g.anaKazanc, s = (b + this.sag[x]!) * yeni.g.anaKazanc;
        if (eski) { l = (a + this.solE[x]!) * eski.g.anaKazanc * (1 - w) + l * w; s = (b + this.sagE[x]!) * eski.g.anaKazanc * (1 - w) + s * w; }
        f[2 * (i + x)] = l; f[2 * (i + x) + 1] = s;
        const al = Math.abs(f[2 * (i + x)]!), as = Math.abs(f[2 * (i + x) + 1]!);
        if (al > tl) tl = al;
        if (as > tr) tr = as;
      }
    });
    if (olcer) { const s = this.t.g.izler.length; if (tl > olcer[s]!) olcer[s] = tl; if (tr > olcer[s + 1]!) olcer[s + 1] = tr; }
  }

  kisma(): ZincirKismasi | null {
    const { g, izler, ayarlar } = this.t, l = izler.flatMap((k, i) => k ? [[g.izler[i]!.id, g.izler[i]!.zincir.map(d => { const j = ayarlar[i]!.indexOf(d); return j < 0 || !d.etkin ? null : k.azaltma(j); })] as const] : []);
    return l.length ? Object.fromEntries(l) : null;
  }

  sil(): void {
    for (const k of this.kanallar.values()) k.sil();
    this.kanallar.clear(); this.ana?.sil(); this.ana = null;
  }
}

export function kaynakEkle(g: MiksGoruntusu, iz: number, bas: number, son: number, f: (yol: string, bas: number, son: number) => void): void {
  gerekenler(g, bas, son, (k, x, y) => f(g.kaynaklar[k]!.yol, x, y), iz);
}
