import { createHash, type Hash } from 'node:crypto';
import { ad4, Mp4Hatasi, type Dilim, type Kutu, type Oku } from './mp4.ts';
import { gorunenSonu, kaynakOku, type Duzenleme, type KaynakIzi, type Mp4Kaynagi } from './mp4-tablo.ts';

export const AAC_KARE = 1024;
export interface SesAkisi { oran: number; kanal: number; tanim: Uint8Array; bit: number; atla: number; kare: number; boylar: number[] }
export interface Secim { ana: KaynakIzi; izler: KaynakIzi[]; duzen: Map<KaynakIzi, Duzenleme[]>; sureSn: number; gidenler: string[] }
interface Parca { iz: KaynakIzi | null; ilk: number; son: number; an: number; yer: number }
export interface Plan { bas: Uint8Array; boy: number; parcalar: Parca[]; secim: Secim; ses: SesAkisi }
type Bayt = Uint8Array;

const U32 = 0xffffffff, PARCA_SN = 0.5, EN_COK_PARCA = 16 * 1024 * 1024, DILIM = 4 * 1024 * 1024;
const VIDEO_KOD = new Set(['avc1', 'avc3', 'hvc1', 'hev1', 'av01', 'vp09', 'vp08']);
const YER_KUTUSU = new Set(['\u00a9xyz', 'loci', 'GPS ', 'gps ']);
const SESSIZ_UST = new Set(['ftyp', 'moov', 'mdat', 'moof', 'free', 'skip', 'wide', 'styp', 'sidx', 'ssix', 'mfra', 'emsg', 'prft', 'pdin', 'pnot', 'PICT', 'pict']);
const SESSIZ_MOOV = new Set(['mvhd', 'trak', 'udta', 'meta', 'iods', 'mvex', 'free', 'skip', 'ctab']);

const birles = (l: Bayt[]): Bayt => { const c = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of l) { c.set(x, k); k += x.length; } return c; };
const u32l = (v: ArrayLike<number>): Bayt => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); for (let i = 0; i < v.length; i++) d.setUint32(i * 4, v[i]!); return b; };
const u32 = (...v: number[]): Bayt => u32l(v);
const u16 = (...v: number[]): Bayt => { const b = new Uint8Array(v.length * 2), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint16(i * 2, x)); return b; };
const u64l = (v: number[]): Bayt => { const b = new Uint8Array(v.length * 8), d = new DataView(b.buffer); v.forEach((x, i) => d.setBigInt64(i * 8, BigInt(x))); return b; };
const u64 = (...v: number[]): Bayt => u64l(v);
const yazi = (s: string): Bayt => Uint8Array.from(s, c => c.charCodeAt(0));
export function kutu(ad: string, ...ic: Bayt[]): Bayt { const g = birles(ic); return birles([u32(g.length + 8), yazi(ad), g]); }
const tam = (ad: string, surum: number, bayrak: number, ...ic: Bayt[]): Bayt => kutu(ad, u32((surum << 24 | bayrak) >>> 0), ...ic);
const ici = (m: Dilim, k: Kutu): Bayt => m.b.subarray(k.bas, k.son);
const aynen = (m: Dilim, k: Kutu): Bayt => kutu(k.ad, ici(m, k));

function yeniDuzen(iz: KaynakIzi, film: number, taban: number): Duzenleme[] {
  const i = iz.duzenleme.findIndex(d => d.medya >= 0), ilk = iz.duzenleme[i], bosluk = iz.duzenleme.slice(0, i < 0 ? undefined : i).reduce((n, d) => n + d.sure, 0);
  const x = (ilk?.medya ?? 0) - Math.round(iz.ilkAn - taban * iz.zaman), medya = Math.max(0, x), bos = bosluk + Math.round(Math.max(0, -x) * film / iz.zaman);
  if (!medya && !bos && iz.duzenleme.length < 2) return [];
  const son = gorunenSonu(iz, film, []) * iz.zaman, sure = ilk?.sure || Math.max(0, Math.round((son - medya) * film / iz.zaman));
  return [...(bos ? [{ sure: bos, medya: -1, hiz: 0x10000 }] : []), { sure, medya, hiz: ilk?.hiz ?? 0x10000 }, ...(i < 0 ? [] : iz.duzenleme.slice(i + 1))];
}

export function sec(k: Mp4Kaynagi): Secim {
  const ana = k.izler.find(i => i.tur === 'video' && VIDEO_KOD.has(i.kod)) ?? k.izler.find(i => i.tur === 'video' && i.sifreli);
  if (!ana) throw new Mp4Hatasi('görüntü bulunamadı');
  if (ana.sifreli) throw new Mp4Hatasi('video kopya korumalı');
  if (ana.disarida) throw new Mp4Hatasi('görüntü başka bir dosyada duruyor');
  if (!ana.t.n || (ana.kesik && !ana.parcali)) throw new Mp4Hatasi('dosya yarım kalmış');
  const gidenler: string[] = [], sesler = k.izler.filter(i => i.tur === 'ses').length;
  let olcum = false, digerleri = 0;
  const izler = k.izler.filter(i => {
    if (i.tur === 'ses') return false;
    if (i.isleyici === 'meta' || ['gpmd', 'camm', 'rtmd', 'djmd', 'mebx'].includes(i.kod)) { olcum = true; return false; }
    if (i !== ana && (i.sifreli || i.disarida || i.isleyici === 'hint' || (i.kesik && !i.parcali))) { digerleri++; return false; }
    return true;
  });
  if (sesler > 1) gidenler.push(`Videoda ${sesler} ses izi vardı. Hepsinin yerine senin miksin kondu.`);
  if (olcum) gidenler.push('Kameranın eklediği ölçüm izi (konum olabilir) dosyaya konmadı.');
  if (digerleri) gidenler.push(`Videodaki ${digerleri} ek iz okunamadığı için dosyaya konmadı.`);
  if (ana.kesik || k.yarim) gidenler.push('Videonun sonu eksik. Dosyada olduğu kadarı var.');
  const baslar = k.izler.filter(i => i.parcali && i.tur !== 'diger').map(i => i.ilkAn / i.zaman), enKucuk = Math.min(...baslar), taban = baslar.length && enKucuk >= 1 ? enKucuk : 0;
  const duzen = new Map(izler.map(i => [i, i.parcali ? yeniDuzen(i, k.zaman, taban) : i.duzenleme]));
  return { ana, izler, duzen, sureSn: gorunenSonu(ana, k.zaman, duzen.get(ana)!), gidenler };
}

function sureYaz(m: Dilim, k: Kutu, sure: number, sonNo?: number): Bayt {
  const v1 = m.b[k.bas] === 1, z = v1 ? 8 : 4, orta = k.ad === 'tkhd' ? 8 : 4, bas = k.bas + 4 + 2 * z, bayrak = m.u32(k.bas) & 0xffffff, genis = v1 || sure >= U32, kalan = m.b.slice(bas + orta + z, k.son);
  if (sonNo !== undefined) new DataView(kalan.buffer).setUint32(kalan.length - 4, sonNo);
  const zamanlar = m.b.subarray(k.bas + 4, bas), an = genis && !v1 ? u64(m.u32(k.bas + 4), m.u32(k.bas + 8)) : zamanlar;
  return tam(k.ad, genis ? 1 : 0, bayrak, an, m.b.subarray(bas, bas + orta), genis ? u64(sure) : u32(sure), kalan);
}
function elst(l: Duzenleme[]): Bayt {
  const v1 = l.some(d => d.sure > U32 || d.medya > 0x7fffffff);
  return kutu('edts', tam('elst', v1 ? 1 : 0, 0, u32(l.length), ...l.flatMap(d => [...(v1 ? [u64(d.sure), u64(d.medya)] : [u32(d.sure, d.medya >>> 0)]), u32(d.hiz)])));
}
function sirali(n: number, al: (i: number) => number): number[] {
  const l: number[] = [];
  for (let i = 0; i < n; i++) { const v = al(i); if (l.length && l[l.length - 1] === v) l[l.length - 2]!++; else l.push(1, v); }
  return l;
}
function yerler(parcalar: Parca[], tanim: (i: number) => number, genis: boolean): Bayt[] {
  const sc: number[] = [];
  parcalar.forEach((p, i) => { const n = p.son - p.ilk, t = tanim(p.ilk); if (sc.at(-2) !== n || sc.at(-1) !== t) sc.push(i + 1, n, t); });
  const y = parcalar.map(p => p.yer);
  return [tam('stsc', 0, 0, u32(sc.length / 3), u32l(sc)), genis ? tam('co64', 0, 0, u32(y.length), u64l(y)) : tam('stco', 0, 0, u32(y.length), u32l(y))];
}
function yeniTablolar(iz: KaynakIzi): Bayt[] {
  const { t } = iz, ts = sirali(t.n, i => t.sure(i)), cs = sirali(t.n, i => t.kay[i]!), anahtarlar: number[] = [];
  for (let i = 0; i < t.n; i++) if (t.anahtar[i]) anahtarlar.push(i + 1);
  const kayVar = cs.length > 2 || (cs[1] ?? 0) !== 0, eksi = cs.some((v, i) => i % 2 === 1 && v < 0), b = u32l(t.boy.subarray(0, t.n));
  return [tam('stts', 0, 0, u32(ts.length / 2), u32l(ts)), ...(kayVar ? [tam('ctts', eksi ? 1 : 0, 0, u32(cs.length / 2), u32l(cs))] : []), ...(anahtarlar.length < t.n ? [tam('stss', 0, 0, u32(anahtarlar.length), u32l(anahtarlar))] : []), tam('stsz', 0, 0, u32(0, t.n), b)];
}

class Temizlik {
  yer = false; ek = false;
  private m: Dilim;
  constructor(m: Dilim) { this.m = m; }
  udta(k: Kutu): Bayt {
    const l = this.m.kutular(k.bas, k.son);
    if (!l.some(x => YER_KUTUSU.has(x.ad) || x.ad === 'meta')) return aynen(this.m, k);
    return kutu('udta', ...l.flatMap(x => { if (YER_KUTUSU.has(x.ad)) { this.yer = true; return []; } return x.ad === 'meta' ? this.meta(x) : [aynen(this.m, x)]; }));
  }
  meta(k: Kutu): Bayt[] {
    const { m } = this, qt = k.bas + 8 <= k.son && ad4(m.b, k.bas + 4) === 'hdlr', l = m.kutular(k.bas + (qt ? 0 : 4), k.son), keys = l.find(x => x.ad === 'keys'), yerNo = new Set<number>();
    if (l.some(x => x.ad === 'iloc')) { this.ek = true; return []; }
    if (keys) for (let i = 1, y = keys.bas + 8, n = Math.min(m.u32(keys.bas + 4), 10_000); i <= n && y + 8 <= keys.son; i++) {
      const boy = m.u32(y);
      if (boy < 8 || y + boy > keys.son) break;
      if (/location|gps/i.test(String.fromCharCode(...m.b.subarray(y + 8, Math.min(y + boy, y + 208))))) yerNo.add(i);
      y += boy;
    }
    return [kutu('meta', qt ? u32(0) : m.b.subarray(k.bas, k.bas + 4), ...l.map(x => {
      if (x.ad !== 'ilst') return aynen(m, x);
      return kutu('ilst', ...m.kutular(x.bas, x.son).flatMap(y => { if (YER_KUTUSU.has(y.ad) || yerNo.has(m.u32(y.bas - 4))) { this.yer = true; return []; } return [aynen(m, y)]; }));
    }))];
  }
}

function izYaz(k: Mp4Kaynagi, iz: KaynakIzi, s: Secim, parcalar: Parca[], genis: boolean, kalanNo: Set<number>, tz: Temizlik): Bayt {
  const { m } = k, sureSn = gorunenSonu(iz, k.zaman, s.duzen.get(iz)!);
  const stbl = (b: Kutu): Bayt => {
    const l = m.kutular(b.bas, b.son).filter(x => iz.parcali ? x.ad === 'stsd' : !['stsc', 'stco', 'co64'].includes(x.ad));
    return kutu('stbl', ...l.map(x => aynen(m, x)), ...(iz.parcali ? yeniTablolar(iz) : []), ...yerler(parcalar, i => iz.t.tanim[i]!, genis));
  };
  const minf = (b: Kutu): Bayt => kutu('minf', ...m.kutular(b.bas, b.son).map(x => {
    if (x.ad === 'stbl') return stbl(x);
    const dref = x.ad === 'dinf' ? m.bul(x, 'dref') : null;
    return dref ? kutu('dinf', tam('dref', 0, 0, u32(Math.max(1, m.u32(dref.bas + 4))), ...Array.from({ length: Math.max(1, Math.min(1000, m.u32(dref.bas + 4))) }, () => tam('url ', 0, 1)))) : aynen(m, x);
  }));
  const mdia = (b: Kutu): Bayt => kutu('mdia', ...m.kutular(b.bas, b.son).map(x => x.ad === 'minf' ? minf(x) : x.ad === 'mdhd' && iz.parcali ? sureYaz(m, x, iz.t.toplam) : aynen(m, x)));
  const tref = (b: Kutu): Bayt[] => {
    const l = m.kutular(b.bas, b.son).flatMap(x => { const n: number[] = []; for (let y = x.bas; y + 4 <= x.son; y += 4) if (kalanNo.has(m.u32(y))) n.push(m.u32(y)); return n.length ? [kutu(x.ad, u32(...n))] : []; });
    return l.length ? [kutu('tref', ...l)] : [];
  };
  const ic = m.kutular(iz.trak.bas, iz.trak.son), d = s.duzen.get(iz)!;
  return kutu('trak', ...ic.flatMap(x => {
    switch (x.ad) {
      case 'tkhd': return [iz.parcali ? sureYaz(m, x, Math.round(sureSn * k.zaman)) : aynen(m, x), ...(iz.parcali && d.length ? [elst(d)] : [])];
      case 'edts': return iz.parcali ? [] : [aynen(m, x)];
      case 'mdia': return [mdia(x)];
      case 'tref': return tref(x);
      case 'udta': return [tz.udta(x)];
      case 'meta': return tz.meta(x);
      default: return [aynen(m, x)];
    }
  }));
}

function esds(s: SesAkisi): Bayt {
  const et = (no: number, ...ic: Bayt[]): Bayt => { const g = birles(ic), n = g.length; return birles([Uint8Array.of(no, 0x80 | n >> 21 & 127, 0x80 | n >> 14 & 127, 0x80 | n >> 7 & 127, n & 127), g]); };
  return tam('esds', 0, 0, et(3, u16(0), Uint8Array.of(0), et(4, Uint8Array.of(0x40, 0x15, 0, 0, 0), u32(s.bit, s.bit), et(5, s.tanim)), et(6, Uint8Array.of(2))));
}
function sesIzi(s: SesAkisi, no: number, film: number, sureSn: number, parcalar: Parca[], genis: boolean, tref: Bayt[]): Bayt {
  const sure = Math.round(sureSn * film), medya = s.boylar.length * AAC_KARE, dil = [...'tur'].reduce((n, c) => n << 5 | c.charCodeAt(0) - 0x60, 0), v1 = sure >= U32 ? 1 : 0;
  const matris = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
  const stsd = tam('stsd', 0, 0, u32(1), kutu('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(s.kanal, 16, 0, 0), u32(s.oran * 65536), esds(s)));
  const stbl = kutu('stbl', stsd, tam('stts', 0, 0, u32(1, s.boylar.length, AAC_KARE)), tam('stsz', 0, 0, u32(0, s.boylar.length), u32l(s.boylar)), ...yerler(parcalar, () => 1, genis),
    tam('sgpd', 1, 0, yazi('roll'), u32(2, 1), u16(0xffff)), tam('sbgp', 0, 0, yazi('roll'), u32(1, s.boylar.length, 1)));
  return kutu('trak', tam('tkhd', v1, 3, v1 ? u64(0, 0) : u32(0, 0), u32(no, 0), v1 ? u64(sure) : u32(sure), u32(0, 0), u16(0, 0, 0x100, 0), matris, u32(0, 0)),
    elst([{ sure, medya: s.atla, hiz: 0x10000 }]), ...tref,
    kutu('mdia', tam('mdhd', medya >= U32 ? 1 : 0, 0, ...(medya >= U32 ? [u64(0, 0), u32(s.oran), u64(medya)] : [u32(0, 0, s.oran, medya)]), u16(dil, 0)), tam('hdlr', 0, 0, u32(0), yazi('soun'), u32(0, 0, 0), yazi('Resona\0')),
      kutu('minf', tam('smhd', 0, 0, u32(0)), kutu('dinf', tam('dref', 0, 0, u32(1), tam('url ', 0, 1))), stbl)));
}

function ftyp(k: Mp4Kaynagi, s: Secim): Bayt {
  const f = k.ftyp, ad = (i: number): string => ad4(f!, i), eski: string[] = [];
  if (f) for (let i = 8; i + 4 <= f.length; i += 4) eski.push(ad(i));
  const ana = f && f.length >= 8 ? ad(0) : 'qt  ', mp4 = /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV|dby1|XAVC|3gp[4-9])$/.test(ana) && !k.parcali;
  const uyum = [...new Set([...(mp4 ? [ana] : []), 'isom', 'iso2', ...(s.ana.kod === 'avc1' ? ['avc1'] : []), 'mp41', 'mp42', ...eski.filter(x => /^(isom|iso[2-6]|mp4[12]|avc1|hvc1|hev1|av01|M4V |MSNV|dby1|XAVC|3gp[4-9])$/.test(x)), ...(k.parcali ? ['iso4'] : [])])];
  return kutu('ftyp', yazi(mp4 ? ana : 'isom'), mp4 ? f!.subarray(4, 8) : u32(0x200), yazi(uyum.join('')));
}

function parcala(iz: KaynakIzi, film: number, d: Duzenleme[]): Parca[] {
  const { t } = iz, l: Parca[] = [], i0 = d.findIndex(x => x.medya >= 0), kay = d.slice(0, i0 < 0 ? 0 : i0).reduce((n, x) => n + x.sure, 0) / film - (i0 < 0 ? 0 : d[i0]!.medya / iz.zaman);
  for (let i = 0; i < t.n;) {
    let j = i, boy = 0;
    while (j < t.n && (j === i || ((t.an[j]! - t.an[i]!) / iz.zaman < PARCA_SN && boy + t.boy[j]! <= EN_COK_PARCA && t.tanim[j] === t.tanim[i]))) boy += t.boy[j++]!;
    l.push({ iz, ilk: i, son: j, an: t.an[i]! / iz.zaman + kay, yer: 0 });
    i = j;
  }
  return l;
}
function sesParcalari(s: SesAkisi): Parca[] {
  const l: Parca[] = [], adim = Math.max(1, Math.round(PARCA_SN * s.oran / AAC_KARE));
  for (let i = 0; i < s.boylar.length; i += adim) l.push({ iz: null, ilk: i, son: Math.min(s.boylar.length, i + adim), an: (i * AAC_KARE - s.atla) / s.oran, yer: 0 });
  return l;
}

export function planla(k: Mp4Kaynagi, secim: Secim, ses: SesAkisi): Plan {
  if (ses.boylar.length * AAC_KARE < ses.atla + ses.kare) throw new Mp4Hatasi('ses eksik kodlandı');
  const { m } = k, kok: Kutu = { ad: '', bas: 0, son: m.b.length }, ust = m.kutular(0, m.b.length), tz = new Temizlik(m), eskiSes = k.izler.find(i => i.tur === 'ses');
  const enBuyuk = Math.max(...k.izler.map(i => i.no)), yeniNo = eskiSes?.no ?? enBuyuk + 1, kalanNo = new Set([...secim.izler.map(i => i.no), yeniNo]);
  const parcaIz = new Map(secim.izler.map(i => [i, parcala(i, k.zaman, secim.duzen.get(i)!)])), sesP = sesParcalari(ses);
  const parcalar = [...parcaIz.values(), sesP].flat().sort((a, b) => a.an - b.an);
  const boyu = (p: Parca): number => { let n = 0; for (let i = p.ilk; i < p.son; i++) n += p.iz ? p.iz.t.boy[i]! : ses.boylar[i]!; return n; }, boylari = parcalar.map(boyu), veri = boylari.reduce((a, b) => a + b, 0);
  const izSure = Math.max(...secim.izler.map(i => Math.round(gorunenSonu(i, k.zaman, secim.duzen.get(i)!) * k.zaman)), Math.round(ses.kare / ses.oran * k.zaman));
  const chap = eskiSes && m.bul(eskiSes.trak, 'tref', 'chap'), chapNo: number[] = [];
  if (chap) for (let y = chap.bas; y + 4 <= chap.son; y += 4) if (kalanNo.has(m.u32(y))) chapNo.push(m.u32(y));
  const kur = (genis: boolean): Bayt => {
    let sesKondu = false;
    const sesKoy = (): Bayt[] => { if (sesKondu) return []; sesKondu = true; return [sesIzi(ses, yeniNo, k.zaman, ses.kare / ses.oran, sesP, genis, chapNo.length ? [kutu('tref', kutu('chap', u32(...chapNo)))] : [])]; };
    const l = ust.flatMap(x => {
      switch (x.ad) {
        case 'mvhd': return [sureYaz(m, x, izSure, Math.max(enBuyuk, yeniNo) + 1)];
        case 'trak': { const iz = k.izler.find(i => i.trak.bas === x.bas); return !iz ? [] : iz === eskiSes ? sesKoy() : parcaIz.has(iz) ? [izYaz(k, iz, secim, parcaIz.get(iz)!, genis, kalanNo, tz)] : []; }
        case 'udta': return [...sesKoy(), tz.udta(x)];
        case 'meta': return [...sesKoy(), ...tz.meta(x)];
        case 'iods': return [aynen(m, x)];
        default: return [];
      }
    });
    return kutu('moov', ...l, ...sesKoy());
  };
  const f = ftyp(k, secim), buyukVeri = veri + 8 > U32, mdatBas = buyukVeri ? 16 : 8;
  let genis = false, ilk = f.length + kur(false).length + mdatBas;
  if (ilk + veri > U32) { genis = true; ilk = f.length + kur(true).length + mdatBas; }
  let yer = ilk;
  parcalar.forEach((p, i) => { p.yer = yer; yer += boylari[i]!; });
  const moov = kur(genis), mdat = buyukVeri ? birles([u32(1), yazi('mdat'), u64(veri + 16)]) : birles([u32(veri + 8), yazi('mdat')]), bas = birles([f, moov, mdat]);
  if (bas.length !== ilk) throw new Error('mp4 başlığının boyu tutmadı');
  if (!m.bul(kok, 'mvhd')) throw new Mp4Hatasi('içindekiler tablosu bozuk');
  if (tz.yer) secim.gidenler.push('Videonun çekildiği yerin bilgisi dosyaya konmadı.');
  if (tz.ek || k.ustler.some(a => !SESSIZ_UST.has(a)) || ust.some(x => !SESSIZ_MOOV.has(x.ad))) secim.gidenler.push('Videoya gömülü program notları dosyaya konmadı.');
  return { bas, boy: yer, parcalar, secim, ses };
}

class Pencere {
  private v: Bayt = new Uint8Array(0); private bas = 0; private oku: Oku; private boy: number;
  constructor(oku: Oku, boy: number) { this.oku = oku; this.boy = boy; }
  async al(konum: number, n: number): Promise<Bayt> {
    if (konum < this.bas || konum + n > this.bas + this.v.length) { this.v = await this.oku(konum, Math.max(n, this.boy)); this.bas = konum; }
    const s = this.v.subarray(konum - this.bas, konum - this.bas + n);
    if (s.length !== n) throw new Mp4Hatasi('dosya yarım kalmış');
    return s;
  }
}
async function* ornekler(iz: KaynakIzi, ilk: number, son: number, p: Pencere): AsyncGenerator<Bayt> {
  const { yer, boy } = iz.t;
  for (let i = ilk; i < son;) {
    let j = i, n = 0;
    while (j < son && yer[j] === yer[i]! + n && (j === i || n + boy[j]! <= DILIM)) n += boy[j++]!;
    if (n) yield await p.al(yer[i]!, n);
    i = j;
  }
}

export interface IzOzeti { no: number; n: number; sha256: string }
export async function videoYaz(plan: Plan, kaynak: Oku, aac: Oku, yaz: (v: Bayt, konum: number) => Promise<void>, ilerle: (oran: number) => void, dur: () => void): Promise<IzOzeti[]> {
  const ozet = new Map<KaynakIzi, Hash>(plan.secim.izler.map(i => [i, createHash('sha256')])), pencere = new Map(plan.secim.izler.map(i => [i, new Pencere(kaynak, i.tur === 'video' ? DILIM : 65536)])), sesP = new Pencere(aac, 262144), t = new Uint8Array(2 * DILIM);
  let dolu = 0, konum = 0, sesYer = 0;
  const bosalt = async (): Promise<void> => { if (!dolu) return; dur(); await yaz(t.subarray(0, dolu), konum); konum += dolu; dolu = 0; ilerle(konum / plan.boy); };
  const koy = async (v: Bayt): Promise<void> => { for (let k = 0; k < v.length;) { const n = Math.min(v.length - k, t.length - dolu); t.set(v.subarray(k, k + n), dolu); dolu += n; k += n; if (dolu === t.length) await bosalt(); } };
  await koy(plan.bas);
  for (const p of plan.parcalar) {
    if (konum + dolu !== p.yer) throw new Error('mp4 parçasının yeri tutmadı');
    if (p.iz) for await (const v of ornekler(p.iz, p.ilk, p.son, pencere.get(p.iz)!)) { ozet.get(p.iz)!.update(v); await koy(v); }
    else { let n = 0; for (let i = p.ilk; i < p.son; i++) n += plan.ses.boylar[i]!; await koy(await sesP.al(sesYer, n)); sesYer += n; }
  }
  await bosalt();
  if (konum !== plan.boy) throw new Error('mp4 boyu tutmadı');
  return plan.secim.izler.map(i => ({ no: i.no, n: i.t.n, sha256: ozet.get(i)!.digest('hex') }));
}

export async function videoDenetle(plan: Plan, beklenen: IzOzeti[], oku: Oku, boy: number, ilerle: (oran: number) => void, dur: () => void): Promise<void> {
  const uymadi = (ne: string): never => { throw new Mp4Hatasi(`yazılan dosya denetimden geçmedi (${ne})`); };
  if (boy !== plan.boy) uymadi('boy');
  const c = await kaynakOku(oku, boy), toplam = plan.secim.izler.reduce((n, i) => { for (let x = 0; x < i.t.n; x++) n += i.t.boy[x]!; return n; }, 0) || 1;
  if (c.izler.length !== beklenen.length + 1 || c.izler.filter(i => i.tur === 'ses').length !== 1) uymadi('iz sayısı');
  let okunan = 0;
  for (const [x, b] of beklenen.entries()) {
    const a = plan.secim.izler[x]!, y = c.izler.find(i => i.no === b.no);
    if (!y || y.t.n !== b.n || y.kod !== a.kod || y.zaman !== a.zaman || y.t.toplam !== a.t.toplam) return uymadi('kare sayısı');
    for (let i = 0; i < b.n; i++) if (y.t.boy[i] !== a.t.boy[i] || y.t.an[i] !== a.t.an[i] || y.t.kay[i] !== a.t.kay[i] || y.t.anahtar[i] !== a.t.anahtar[i] || y.t.tanim[i] !== a.t.tanim[i]) uymadi('kare tablosu');
    const h = createHash('sha256'), p = new Pencere(oku, y.tur === 'video' ? DILIM : 65536);
    for await (const v of ornekler(y, 0, y.t.n, p)) { dur(); h.update(v); okunan += v.length; ilerle(okunan / toplam); }
    if (h.digest('hex') !== b.sha256) uymadi('görüntü');
  }
}
