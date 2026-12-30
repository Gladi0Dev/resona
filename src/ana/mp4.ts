import type { Kesir } from '../ortak/proje.ts';

export type Oku = (konum: number, boy: number) => Promise<Uint8Array>;
export interface Paket { konum: number; boy: number; sure: number }
export interface Mp4Izi {
  no: number; tur: 'video' | 'ses' | 'diger'; kod: string;
  zaman: number;
  sure: number;
  gorunenSon: number;
  sunumBas: number;
  sunumSure: number | null;
  cokParca: boolean;
  gecikmeSn: number;
  enUzunSn: number;
  en: number; boy: number; kareSayisi: number; hiz: Kesir | null;
  oran: number; kanal: number; tanim: Uint8Array | null; nesneTuru: number;
  pcm: Pcm | null;
  paketler: Paket[];
}
export interface Pcm { bit: 16 | 24 | 32 | 64; kayan: boolean; kucuk: boolean }
export interface Mp4 { izler: Mp4Izi[]; zaman: number; sureSn: number; parcali: boolean; yarim: boolean }
export class Mp4Hatasi extends Error {}

const gorunenBoy = (iz: Mp4Izi): number => iz.tur === 'video' ? iz.gorunenSon > iz.sunumBas ? iz.gorunenSon - iz.sunumBas : iz.sure : Math.max(0, iz.sure - iz.sunumBas);
export function sunumSn(iz: Mp4Izi): number {
  const tam = gorunenBoy(iz);
  return iz.gecikmeSn + (iz.sunumSure === null ? tam : Math.min(tam, iz.sunumSure)) / iz.zaman;
}

const EN_COK_MOOV = 256 * 1024 * 1024, EN_COK_KAYIT = 8_000_000, PCM_PARCA = 16384;
class Sayac { private n = 0; ekle(n: number): void { if ((this.n += n) > EN_COK_KAYIT) throw new Mp4Hatasi('çok fazla kare'); } }
export const ad4 = (b: Uint8Array, k: number): string => String.fromCharCode(b[k]!, b[k + 1]!, b[k + 2]!, b[k + 3]!);
export interface Kutu { ad: string; bas: number; son: number }

export class Dilim {
  readonly b: Uint8Array; readonly d: DataView;
  constructor(b: Uint8Array) { this.b = b; this.d = new DataView(b.buffer, b.byteOffset, b.byteLength); }
  u32(k: number): number { return this.d.getUint32(k); }
  u64(k: number): number { const v = this.d.getBigUint64(k); if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new Mp4Hatasi('sayı çok büyük'); return Number(v); }
  kutular(bas: number, son: number): Kutu[] {
    const l: Kutu[] = [];
    for (let k = bas; k + 8 <= son;) {
      let boy = this.u32(k), baslik = 8;
      const ad = ad4(this.b, k + 4);
      if (boy === 1) { if (k + 16 > son) break; boy = this.u64(k + 8); baslik = 16; } else if (boy === 0) boy = son - k;
      if (boy < baslik || k + boy > son) break;
      l.push({ ad, bas: k + baslik, son: k + boy });
      if (l.length > 100_000) throw new Mp4Hatasi('çok fazla bölüm');
      k += boy;
    }
    return l;
  }
  adYeri(k: Kutu): number { const bas = k.bas - 8; return ad4(this.b, bas + 4) === k.ad ? bas + 4 : bas - 4; }
  bul(k: Kutu, ...yol: string[]): Kutu | null {
    let s: Kutu | null = k;
    for (const a of yol) { s = this.kutular(s.bas, s.son).find(x => x.ad === a) ?? null; if (!s) return null; }
    return s;
  }
}

function sadelestir(pay: number, payda: number): Kesir {
  let a = pay, b = payda;
  while (b) [a, b] = [b, a % b];
  return { pay: pay / a, payda: payda / a };
}

export function kareHizi(sureler: Map<number, number>, zaman: number, kare: number): Kesir | null {
  if (kare < 2 || !sureler.size) return null;
  const sirali = [...sureler].sort((a, b) => b[1] - a[1]);
  let toplam = 0, n = 0, enCok = 0;
  const cok = sirali[0]![0], pay = Math.max(1, Math.ceil(zaman / 1000));
  for (const [s, k] of sirali) if (Math.abs(s - cok) <= pay) { toplam += s * k; n += k; enCok = Math.max(enCok, Math.abs(s - cok)); }
  if (kare - n > 1 || toplam <= 0) return null;
  const hiz = zaman * n / toplam, tolerans = sureler.size === 1 && zaman >= 10000 ? 1e-6 : enCok ? Math.max(4e-4, zaman / 500 / toplam) : 4e-4;
  let yakin: Kesir | null = null, fark = tolerans;
  for (const [p, q] of [[24000, 1001], [24, 1], [25, 1], [30000, 1001], [30, 1], [48, 1], [48000, 1001], [50, 1], [60000, 1001], [60, 1], [12, 1], [15, 1], [100, 1], [120000, 1001], [120, 1]] as const)
    if (Math.abs(hiz * q / p - 1) < fark) { fark = Math.abs(hiz * q / p - 1); yakin = { pay: p, payda: q }; }
  if (yakin) return yakin;
  if (enCok > 1) return null;
  return sirali.length === 1 || n === kare ? sadelestir(zaman * n, toplam) : sadelestir(zaman, cok);
}

function esds(b: Uint8Array): { tur: number; tanim: Uint8Array | null } {
  let k = 4, tur = 0;
  const boyOku = (): number => { let n = 0; for (let i = 0; i < 4 && k < b.length; i++) { const x = b[k++]!; n = n << 7 | x & 0x7f; if (!(x & 0x80)) break; } return n; };
  while (k < b.length) {
    const et = b[k++]!, boy = boyOku();
    if (et === 3) { k += 2; const f = b[k++] ?? 0; if (f & 0x80) k += 2; if (f & 0x40) k += 1 + (b[k] ?? 0); if (f & 0x20) k += 2; }
    else if (et === 4) { tur = b[k] ?? 0; k += 13; }
    else if (et === 5) return { tur, tanim: b.slice(k, k + boy) };
    else k += boy;
  }
  return { tur, tanim: null };
}

export interface Moof { konum: number; govde: number; d: Dilim }
export interface UstBolumler { moov: Dilim; moovKonum: number; moof: Moof[]; ftyp: Uint8Array | null; ustler: string[]; yarim: boolean }
export async function ustBolumler(oku: Oku, dosyaBoyu: number): Promise<UstBolumler> {
  const bas = await oku(0, 12);
  if (bas.length < 12 || !['ftyp', 'moov', 'mdat', 'free', 'wide', 'skip'].includes(ad4(bas, 4))) throw new Mp4Hatasi('MP4 değil');
  let moov: Dilim | null = null, ftyp: Uint8Array | null = null, yarim = false, moofBoyu = 0, moovKonum = 0;
  const moof: Moof[] = [], ustler: string[] = [];
  for (let k = 0, i = 0; k + 8 <= dosyaBoyu; i++) {
    if (i > 300_000) throw new Mp4Hatasi('çok fazla bölüm');
    const h = new Dilim(await oku(k, 16));
    if (h.b.length < 8) break;
    let boy = h.u32(0), baslik = 8;
    const ad = ad4(h.b, 4);
    if (boy === 1) { if (h.b.length < 16) break; boy = h.u64(8); baslik = 16; } else if (boy === 0) boy = dosyaBoyu - k;
    if (boy < baslik) throw new Mp4Hatasi('bölüm boyu geçersiz');
    if (ustler.length < 1000 && !ustler.includes(ad)) ustler.push(ad);
    if (ad === 'ftyp' && !ftyp) ftyp = await oku(k + baslik, Math.min(4096, boy - baslik));
    if (ad === 'moov' && !moov) {
      if (boy > EN_COK_MOOV || k + boy > dosyaBoyu) throw new Mp4Hatasi('dosya yarım ya da bozuk');
      moov = new Dilim(await oku(k + baslik, boy - baslik)); moovKonum = k + baslik;
    } else if (ad === 'moof') {
      if (k + boy > dosyaBoyu) { yarim = true; break; }
      if ((moofBoyu += boy) > EN_COK_MOOV) throw new Mp4Hatasi('içindekiler tablosu çok büyük');
      moof.push({ konum: k, govde: k + baslik, d: new Dilim(await oku(k + baslik, boy - baslik)) });
    } else if (ad === 'mdat' && k + boy > dosyaBoyu) yarim = true;
    k += boy;
  }
  if (!moov) throw new Mp4Hatasi('dosya yarım kalmış (içindekiler bölümü yok)');
  return { moov, moovKonum, moof, ftyp, ustler, yarim };
}

export interface GoruntuZamani { basSn: number; durgunSn: number | null }
export async function goruntuZamani(oku: Oku, dosyaBoyu: number): Promise<GoruntuZamani> {
  const m = await mp4Oku(oku, dosyaBoyu), v = m.izler.find(i => i.tur === 'video');
  return { basSn: v?.gecikmeSn ?? 0, durgunSn: !v || m.parcali || v.cokParca ? null : v.gecikmeSn + v.enUzunSn };
}

export async function sesYerleri(oku: Oku, dosyaBoyu: number): Promise<number[]> {
  const bas = await oku(0, 12);
  if (bas.length < 12 || !['ftyp', 'moov', 'mdat', 'free', 'wide', 'skip'].includes(ad4(bas, 4))) return [];
  const { moov: m, moovKonum, moof } = await ustBolumler(oku, dosyaBoyu), sesler = new Set<number>(), yerler: number[] = [];
  let goruntu = false;
  for (const trak of m.kutular(0, m.b.length)) {
    if (trak.ad !== 'trak') continue;
    const tkhd = m.bul(trak, 'tkhd'), hdlr = m.bul(trak, 'mdia', 'hdlr'), tur = hdlr && ad4(m.b, hdlr.bas + 8);
    if (tur === 'vide') goruntu = true;
    if (tur !== 'soun' || !tkhd) continue;
    sesler.add(m.u32(tkhd.bas + (m.b[tkhd.bas] === 1 ? 20 : 12)));
    yerler.push(moovKonum + m.adYeri(trak));
  }
  if (!goruntu || !yerler.length) return [];
  for (const t of trafOku(moof)) {
    if (sesler.has(t.no)) yerler.push(t.govde + t.d.adYeri(t.kutu));
    else if (!(t.d.u32(t.tfhd.bas) & 0x020001)) return [];
  }
  return yerler;
}

export async function mp4Oku(oku: Oku, dosyaBoyu: number): Promise<Mp4> {
  const u = await ustBolumler(oku, dosyaBoyu), { moov: m, moof } = u, sayac = new Sayac();
  let { yarim } = u;
  const kok: Kutu = { ad: '', bas: 0, son: m.b.length };
  const mvhd = m.bul(kok, 'mvhd');
  const zaman = mvhd ? m.u32(mvhd.bas + (m.b[mvhd.bas] === 1 ? 20 : 12)) : 1000;
  const izler: Mp4Izi[] = [], mvex = m.bul(kok, 'mvex'), trexler = mvex ? m.kutular(mvex.bas, mvex.son).filter(k => k.ad === 'trex' && k.bas + 24 <= k.son) : [];
  const parca = new Map<number, Traf[]>();
  if (moof.length) for (const t of trafOku(moof)) { const l = parca.get(t.no); if (l) l.push(t); else parca.set(t.no, [t]); }
  for (const trak of m.kutular(0, m.b.length).filter(k => k.ad === 'trak').slice(0, 256)) {
    const tkhd = m.bul(trak, 'tkhd'), mdhd = m.bul(trak, 'mdia', 'mdhd'), hdlr = m.bul(trak, 'mdia', 'hdlr'), stbl = m.bul(trak, 'mdia', 'minf', 'stbl');
    if (!tkhd || !mdhd || !hdlr || !stbl) continue;
    const iz: Mp4Izi = {
      no: m.u32(tkhd.bas + (m.b[tkhd.bas] === 1 ? 20 : 12)), tur: 'diger', kod: '', zaman: m.u32(mdhd.bas + (m.b[mdhd.bas] === 1 ? 20 : 12)),
      sure: 0, gorunenSon: 0, sunumBas: 0, sunumSure: null, cokParca: false, gecikmeSn: 0, enUzunSn: 0, en: 0, boy: 0, kareSayisi: 0, hiz: null, oran: 0, kanal: 0, tanim: null, nesneTuru: 0, pcm: null, paketler: [],
    };
    if (!iz.zaman) continue;
    const isleyici = ad4(m.b, hdlr.bas + 8);
    iz.tur = isleyici === 'vide' ? 'video' : isleyici === 'soun' ? 'ses' : 'diger';
    const stsd = m.bul(stbl, 'stsd');
    if (stsd) {
      const g = m.kutular(stsd.bas + 8, stsd.son)[0];
      if (g) {
        iz.kod = g.ad;
        if (iz.tur === 'video' && g.bas + 28 <= g.son) { iz.en = m.d.getUint16(g.bas + 24); iz.boy = m.d.getUint16(g.bas + 26); }
        if (iz.tur === 'ses' && g.bas + 28 <= g.son) {
          const qt = m.d.getUint16(g.bas + 8);
          iz.kanal = m.d.getUint16(g.bas + 16); iz.oran = m.u32(g.bas + 24) >>> 16;
          const ic = m.kutular(g.bas + 28 + (qt === 1 ? 16 : qt === 2 ? 36 : 0), g.son);
          const wave = ic.find(k => k.ad === 'wave');
          const e = ic.find(k => k.ad === 'esds') ?? (wave ? m.kutular(wave.bas, wave.son).find(k => k.ad === 'esds') : undefined);
          if (e) { const s = esds(m.b.subarray(e.bas, e.son)); iz.nesneTuru = s.tur; iz.tanim = s.tanim; }
          if (qt === 2 && g.bas + 64 <= g.son) { iz.oran = Math.round(m.d.getFloat64(g.bas + 32)); iz.kanal = m.u32(g.bas + 40); }
          iz.pcm = pcmBul(m, g, qt, ic, wave);
          const oz = ic.find(k => k.ad === 'dOps' || k.ad === 'dfLa');
          if (oz) iz.tanim = m.b.slice(oz.bas, oz.son);
        }
      }
    }
    const elst = m.bul(trak, 'edts', 'elst');
    if (elst) {
      const v1 = m.b[elst.bas] === 1, n = Math.min(m.u32(elst.bas + 4), 1000), adim = v1 ? 20 : 12;
      let ilk = false;
      for (let i = 0, k = elst.bas + 8; i < n && k + adim <= elst.son; i++, k += adim) {
        const sure = v1 ? m.u64(k) : m.u32(k), medya = v1 ? Number(m.d.getBigInt64(k + 8)) : m.d.getInt32(k + 4);
        if (medya === -1) { if (!ilk) iz.gecikmeSn += sure / (zaman || 1000); }
        else if (ilk) iz.cokParca ||= sure > 0;
        else { ilk = true; iz.sunumBas = Math.max(0, medya); if (sure > 0) iz.sunumSure = sure * iz.zaman / (zaman || 1000); }
      }
    }
    const sureler = new Map<number, number>(), sureListe: [number, number][] = [];
    const stts = m.bul(stbl, 'stts');
    if (stts) for (let i = 0, k = stts.bas + 8, n = m.u32(stts.bas + 4); i < n && k + 8 <= stts.son; i++, k += 8) {
      const adet = m.u32(k), s = m.u32(k + 4);
      sayac.ekle(iz.pcm ? 1 : adet + 1);
      sureler.set(s, (sureler.get(s) ?? 0) + adet); sureListe.push([adet, s]); iz.kareSayisi += adet; iz.sure += adet * s;
    }
    if (iz.tur === 'video') iz.gorunenSon = sonAn(m, m.bul(stbl, 'ctts'), sureListe, sayac);
    const stsz = m.bul(stbl, 'stsz'), stsc = m.bul(stbl, 'stsc'), stco = m.bul(stbl, 'stco'), co64 = m.bul(stbl, 'co64'), yerK = stco ?? co64;
    const trex = trexler.find(k => m.u32(k.bas + 4) === iz.no), v0 = trex ? [m.u32(trex.bas + 12), m.u32(trex.bas + 16)] as const : [0, 0] as const;
    if (iz.pcm?.bit === 32 && !iz.pcm.kayan) {
      const uc = 3 * iz.kanal, bolum = (t: Traf): boolean => { const { sure0, boy0 } = varsayilanlar(v0, t); return sure0 > 0 && iz.oran === iz.zaman && boy0 === sure0 * uc; };
      if ((stsz && m.u32(stsz.bas + 4) === uc) || parca.get(iz.no)?.some(bolum)) iz.pcm = { ...iz.pcm, bit: 24 };
    }
    const blok = iz.pcm ? iz.pcm.bit / 8 * iz.kanal : 0;
    if (yerK && iz.kareSayisi) {
      const parcaN = m.u32(yerK.bas + 4), en = stco ? 4 : 8, yeri = (c: number): number => stco ? m.u32(yerK.bas + 8 + c * 4) : m.u64(yerK.bas + 8 + c * 8);
      if (yerK.bas + 8 + parcaN * en > yerK.son) throw new Mp4Hatasi('içindekiler tablosu bozuk');
      if (iz.tur === 'video') for (let c = 0; c < parcaN && !yarim; c++) yarim = yeri(c) >= dosyaBoyu;
      if (iz.tur === 'ses' && stsz && stsc) {
        const sabit = m.u32(stsz.bas + 4), n = Math.min(m.u32(stsz.bas + 8), iz.kareSayisi), scN = m.u32(stsc.bas + 4);
        if ((!iz.pcm && !sabit && stsz.bas + 12 + n * 4 > stsz.son) || stsc.bas + 8 + scN * 12 > stsc.son) throw new Mp4Hatasi('içindekiler tablosu bozuk');
        if (n * (blok || sabit) > dosyaBoyu) throw new Mp4Hatasi('dosya yarım kalmış');
        let s = 0, sc = 0, si = 0, sKalan = sureListe[0]?.[0] ?? 0;
        for (let c = 0; c < parcaN && s < n; c++) {
          while (sc + 1 < scN && m.u32(stsc.bas + 8 + (sc + 1) * 12) <= c + 1) sc++;
          let konum = yeri(c);
          const adet = m.u32(stsc.bas + 8 + sc * 12 + 4);
          if (iz.pcm) { const x = Math.min(adet, n - s); if (konum + x * blok > dosyaBoyu) throw new Mp4Hatasi('dosya yarım kalmış'); pcmPaketleri(iz, konum, x, blok, sayac); s += x; continue; }
          for (let i = 0; i < adet && s < n; i++, s++) {
            const boy = sabit || m.u32(stsz.bas + 12 + s * 4);
            while (sKalan === 0 && si + 1 < sureListe.length) sKalan = sureListe[++si]![0];
            if (konum + boy > dosyaBoyu) throw new Mp4Hatasi('dosya yarım kalmış');
            iz.paketler.push({ konum, boy, sure: sureListe[si]?.[1] ?? 0 });
            sKalan--; konum += boy;
          }
        }
      }
    }
    for (const t of parca.get(iz.no) ?? []) if (!parcaEkle(v0, t, iz, blok, sureler, dosyaBoyu, sayac)) { yarim = true; break; }
    if (iz.sunumSure !== null && Math.abs(gorunenBoy(iz) - iz.sunumSure) <= 2 * iz.zaman / (zaman || 1000)) iz.sunumSure = null;
    if (iz.tur === 'video') { iz.hiz = kareHizi(sureler, iz.zaman, iz.kareSayisi); for (const s of sureler.keys()) iz.enUzunSn = Math.max(iz.enUzunSn, s / iz.zaman); }
    izler.push(iz);
  }
  return { izler, zaman, sureSn: Math.max(0, ...izler.filter(i => i.tur !== 'diger').map(sunumSn)), parcali: moof.length > 0, yarim };
}

function sonAn(m: Dilim, ctts: Kutu | null, sureler: readonly [number, number][], sayac: Sayac): number {
  const n = ctts ? Math.min(m.u32(ctts.bas + 4), Math.floor((ctts.son - ctts.bas - 8) / 8)) : 0;
  let son = 0, an = 0, i = -1, kalan = 0, kay = 0;
  sayac.ekle(n);
  for (const [adet, sure] of sureler) for (let k = 0; k < adet;) {
    while (!kalan && i + 1 < n) { kalan = m.u32(ctts!.bas + 8 + ++i * 8); kay = m.d.getInt32(ctts!.bas + 12 + i * 8); }
    const x = kalan ? Math.min(kalan, adet - k) : adet - k;
    if (kalan) kalan -= x; else kay = 0;
    k += x; an += x * sure; son = Math.max(son, an + kay);
  }
  return son;
}
function pcmBul(m: Dilim, g: Kutu, qt: number, ic: Kutu[], wave: Kutu | undefined): Pcm | null {
  const ad = g.ad, bit = (n: number): 16 | 24 | 32 | 64 | null => n === 16 || n === 24 || n === 32 || n === 64 ? n : null;
  if (ad === 'lpcm' && qt === 2 && g.bas + 64 <= g.son) { const b = bit(m.u32(g.bas + 48)), f = m.u32(g.bas + 52), kayan = (f & 1) !== 0; return b && (kayan || b !== 64) && (!kayan || b >= 32) ? { bit: b, kayan, kucuk: !(f & 2) } : null; }
  if (ad === 'ipcm' || ad === 'fpcm') { const c = ic.find(k => k.ad === 'pcmC' && k.bas + 6 <= k.son), b = c && bit(m.b[c.bas + 5]!), kayan = ad === 'fpcm'; return c && b && (kayan ? b >= 32 : b <= 32) ? { bit: b, kayan, kucuk: (m.b[c.bas + 4]! & 1) !== 0 } : null; }
  const enda = wave && m.kutular(wave.bas, wave.son).find(k => k.ad === 'enda'), kucuk = !!enda && enda.bas + 2 <= enda.son && m.d.getUint16(enda.bas) === 1;
  switch (ad) {
    case 'sowt': return m.d.getUint16(g.bas + 18) === 16 ? { bit: 16, kayan: false, kucuk: true } : null;
    case 'twos': return m.d.getUint16(g.bas + 18) === 16 ? { bit: 16, kayan: false, kucuk: false } : null;
    case 'in24': return { bit: 24, kayan: false, kucuk };
    case 'in32': return { bit: 32, kayan: false, kucuk };
    case 'fl32': return { bit: 32, kayan: true, kucuk };
    case 'fl64': return { bit: 64, kayan: true, kucuk };
    default: return null;
  }
}
function pcmPaketleri(iz: Mp4Izi, konum: number, kare: number, blok: number, sayac: Sayac): void {
  for (let k = 0; k < kare; k += PCM_PARCA) { const n = Math.min(PCM_PARCA, kare - k); sayac.ekle(1); iz.paketler.push({ konum: konum + k * blok, boy: n * blok, sure: iz.oran ? n * iz.zaman / iz.oran : n }); }
}

interface Traf { no: number; konum: number; govde: number; d: Dilim; kutu: Kutu; tfhd: Kutu; trun: Kutu[] }
function trafOku(moof: Moof[]): Traf[] {
  const l: Traf[] = [];
  for (const { konum, govde, d } of moof) for (const k of d.kutular(0, d.b.length)) if (k.ad === 'traf') {
    const ic = d.kutular(k.bas, k.son), tfhd = ic.find(x => x.ad === 'tfhd' && x.bas + 8 <= x.son);
    if (tfhd) l.push({ no: d.u32(tfhd.bas + 4), konum, govde, d, kutu: k, tfhd, trun: ic.filter(x => x.ad === 'trun') });
  }
  return l;
}
function varsayilanlar(v: readonly [number, number], { konum, d, tfhd }: Traf): { taban: number; sure0: number; boy0: number } {
  const tb = d.u32(tfhd.bas) & 0xffffff;
  let k = tfhd.bas + 8, taban = konum, [sure0, boy0] = v;
  if (tb & 1) { taban = d.u64(k); k += 8; }
  if (tb & 2) k += 4;
  if (tb & 8) { sure0 = d.u32(k); k += 4; }
  if (tb & 0x10) boy0 = d.u32(k);
  return { taban, sure0, boy0 };
}
function parcaEkle(v: readonly [number, number], traf: Traf, iz: Mp4Izi, blok: number, sureler: Map<number, number>, dosyaBoyu: number, sayac: Sayac): boolean {
  const { d, trun } = traf, { taban, sure0, boy0 } = varsayilanlar(v, traf);
  let yer = taban;
  for (const t of trun) {
    const b = d.u32(t.bas) & 0xffffff, n = d.u32(t.bas + 4), adim = (b & 0x100 ? 4 : 0) + (b & 0x200 ? 4 : 0) + (b & 0x400 ? 4 : 0) + (b & 0x800 ? 4 : 0);
    let q = t.bas + 8;
    if (b & 1) { yer = taban + d.d.getInt32(q); q += 4; }
    if (b & 4) q += 4;
    if (q + n * adim > t.son || (!(b & 0x200) && n > 1 && (boy0 < 1 || n * boy0 > dosyaBoyu)) || yer < 0) throw new Mp4Hatasi('parça tablosu bozuk');
    if (iz.pcm && !adim) {
      sayac.ekle(1);
      sureler.set(sure0, (sureler.get(sure0) ?? 0) + n); iz.kareSayisi += n; iz.sure += n * sure0;
      if (boy0 > blok && boy0 % blok) throw new Mp4Hatasi('parça tablosu bozuk');
      const kare = boy0 > blok ? n * (boy0 / blok) : n;
      if (yer + kare * blok > dosyaBoyu) return false;
      pcmPaketleri(iz, yer, kare, blok, sayac); yer += kare * blok;
      continue;
    }
    sayac.ekle(n + 1);
    for (let i = 0; i < n; i++) {
      let sure = sure0, boy = boy0, kay = 0;
      if (b & 0x100) { sure = d.u32(q); q += 4; }
      if (b & 0x200) { boy = d.u32(q); q += 4; }
      if (b & 0x400) q += 4;
      if (b & 0x800) { kay = d.d.getInt32(q); q += 4; }
      if (yer + boy > dosyaBoyu) return false;
      sureler.set(sure, (sureler.get(sure) ?? 0) + 1); iz.kareSayisi++; iz.sure += sure; iz.gorunenSon = Math.max(iz.gorunenSon, iz.sure + kay);
      if (iz.tur === 'ses') iz.paketler.push({ konum: yer, boy, sure });
      yer += boy;
    }
  }
  return true;
}

export function zamanBosluklari(iz: Mp4Izi, oran: number): { konum: number; boy: number }[] {
  if (iz.pcm) {
    const blok = iz.pcm.bit / 8 * (iz.kanal || 2), l: { konum: number; boy: number }[] = [];
    let kare = 0, toplam = 0;
    iz.paketler.forEach((p, i) => {
      const n = Math.floor(p.boy / blok), fazla = Math.round(p.sure * oran / iz.zaman) - n;
      kare += n;
      if (fazla <= oran * 0.005 || i === iz.paketler.length - 1) return;
      toplam += fazla;
      l.push({ konum: kare, boy: fazla });
    });
    if (toplam > Math.max(600 * oran, kare)) throw new Mp4Hatasi('süre bilgisi bozuk');
    return l;
  }
  const sayim = new Map<number, number>();
  for (const p of iz.paketler) sayim.set(p.sure, (sayim.get(p.sure) ?? 0) + 1);
  const olagan = [...sayim].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0, l: { konum: number; boy: number }[] = [];
  let toplam = 0;
  const enCok = Math.max(600 * iz.zaman, olagan * iz.paketler.length);
  iz.paketler.forEach((p, i) => {
    const fazla = p.sure - olagan;
    if (fazla <= iz.zaman * 0.005 || i === iz.paketler.length - 1) return;
    if ((toplam += fazla) > enCok) throw new Mp4Hatasi('süre bilgisi bozuk');
    l.push({ konum: Math.round((i + 1) * olagan * oran / iz.zaman), boy: Math.round(fazla * oran / iz.zaman) });
  });
  return l;
}
