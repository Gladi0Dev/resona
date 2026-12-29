import { ad4, Dilim, Mp4Hatasi, ustBolumler, type Kutu, type Moof, type Oku } from './mp4.ts';

const EN_COK_KARE = 4_000_000;

export class Tablo {
  n = 0; yer = new Float64Array(1024); boy = new Uint32Array(1024); an = new Float64Array(1024); kay = new Int32Array(1024); anahtar = new Uint8Array(1024); tanim = new Uint16Array(1024); toplam = 0;
  ekle(yer: number, boy: number, sure: number, kay: number, anahtar: boolean, tanim: number): void {
    if (this.n >= EN_COK_KARE) throw new Mp4Hatasi('çok fazla kare');
    if (this.n === this.yer.length) this.ayir(this.n * 2);
    const i = this.n++;
    this.yer[i] = yer; this.boy[i] = boy; this.an[i] = this.toplam; this.kay[i] = kay; this.anahtar[i] = anahtar ? 1 : 0; this.tanim[i] = tanim;
    this.toplam += sure;
  }
  ayir(n: number): void {
    if (n <= this.yer.length) return;
    const yeni = <T extends { set(x: T): void }>(y: T, e: T): T => { y.set(e); return y; };
    this.yer = yeni(new Float64Array(n), this.yer); this.boy = yeni(new Uint32Array(n), this.boy); this.an = yeni(new Float64Array(n), this.an);
    this.kay = yeni(new Int32Array(n), this.kay); this.anahtar = yeni(new Uint8Array(n), this.anahtar); this.tanim = yeni(new Uint16Array(n), this.tanim);
  }
  sure(i: number): number { return (i + 1 < this.n ? this.an[i + 1]! : this.toplam) - this.an[i]!; }
}

export interface Duzenleme { sure: number; medya: number; hiz: number }
export interface KaynakIzi {
  no: number; tur: 'video' | 'ses' | 'diger'; isleyici: string; kod: string; zaman: number; trak: Kutu;
  parcali: boolean; ilkAn: number; kesik: boolean; t: Tablo; duzenleme: Duzenleme[]; sifreli: boolean; disarida: boolean;
}
export interface Mp4Kaynagi { m: Dilim; ftyp: Uint8Array | null; ustler: string[]; zaman: number; izler: KaynakIzi[]; parcali: boolean; yarim: boolean }

export async function kaynakOku(oku: Oku, dosyaBoyu: number): Promise<Mp4Kaynagi> {
  const { moov: m, moof, ftyp, ustler, yarim } = await ustBolumler(oku, dosyaBoyu), kok: Kutu = { ad: '', bas: 0, son: m.b.length };
  const mvhd = m.bul(kok, 'mvhd');
  if (!mvhd) throw new Mp4Hatasi('içindekiler tablosu bozuk');
  const zaman = m.u32(mvhd.bas + (m.b[mvhd.bas] === 1 ? 20 : 12)) || 1000, izler: KaynakIzi[] = [];
  for (const trak of m.kutular(0, m.b.length).filter(k => k.ad === 'trak').slice(0, 256)) {
    const iz = izOku(m, trak, dosyaBoyu);
    if (iz) izler.push(iz);
  }
  if (new Set(izler.map(i => i.no)).size !== izler.length) throw new Mp4Hatasi('iki iz aynı numarayı taşıyor');
  if (moof.length) parcalariOku(m, kok, moof, new Map(izler.map(i => [i.no, i])), dosyaBoyu);
  return { m, ftyp, ustler, zaman, izler, parcali: moof.length > 0, yarim };
}

function izOku(m: Dilim, trak: Kutu, dosyaBoyu: number): KaynakIzi | null {
  const tkhd = m.bul(trak, 'tkhd'), mdhd = m.bul(trak, 'mdia', 'mdhd'), hdlr = m.bul(trak, 'mdia', 'hdlr'), stbl = m.bul(trak, 'mdia', 'minf', 'stbl');
  if (!tkhd || !mdhd || !hdlr || !stbl) return null;
  const isleyici = ad4(m.b, hdlr.bas + 8), ic = new Map(m.kutular(stbl.bas, stbl.son).map(k => [k.ad, k])), stsd = ic.get('stsd');
  const girisler = stsd ? m.kutular(stsd.bas + 8, stsd.son) : [], dref = m.bul(trak, 'mdia', 'minf', 'dinf', 'dref');
  const iz: KaynakIzi = {
    no: m.u32(tkhd.bas + (m.b[tkhd.bas] === 1 ? 20 : 12)), tur: isleyici === 'vide' ? 'video' : isleyici === 'soun' ? 'ses' : 'diger', isleyici, kod: girisler[0]?.ad ?? '',
    zaman: m.u32(mdhd.bas + (m.b[mdhd.bas] === 1 ? 20 : 12)), trak, parcali: false, ilkAn: 0, kesik: false, t: new Tablo(), duzenleme: duzenlemeler(m, trak),
    sifreli: girisler.some(g => /^enc[avts]$|^drm[si]$/.test(g.ad)) || ic.has('senc') || ic.has('saio'),
    disarida: !!dref && m.kutular(dref.bas + 8, dref.son).some(k => k.son - k.bas >= 4 && !(m.u32(k.bas) & 1)),
  };
  if (!iz.zaman) return null;
  if (iz.tur !== 'ses') tabloOku(m, ic, iz, dosyaBoyu);
  return iz;
}

function duzenlemeler(m: Dilim, trak: Kutu): Duzenleme[] {
  const e = m.bul(trak, 'edts', 'elst'), l: Duzenleme[] = [];
  if (!e) return l;
  const v1 = m.b[e.bas] === 1, adim = v1 ? 20 : 12, n = Math.min(m.u32(e.bas + 4), 100_000);
  for (let i = 0, k = e.bas + 8; i < n && k + adim <= e.son; i++, k += adim) l.push({ sure: v1 ? m.u64(k) : m.u32(k), medya: v1 ? Number(m.d.getBigInt64(k + 8)) : m.d.getInt32(k + 4), hiz: m.u32(k + adim - 4) });
  return l;
}

const say = (m: Dilim, k: Kutu | undefined, adim: number): number => {
  if (!k) return 0;
  const n = m.u32(k.bas + 4);
  if (k.bas + 8 + n * adim > k.son) throw new Mp4Hatasi('içindekiler tablosu bozuk');
  return n;
};
function boylar(m: Dilim, stsz: Kutu | undefined, stz2: Kutu | undefined): { n: number; al: (i: number) => number } {
  if (stsz) {
    const sabit = m.u32(stsz.bas + 4), n = m.u32(stsz.bas + 8), k = stsz.bas + 12;
    if (!sabit && k + n * 4 > stsz.son) throw new Mp4Hatasi('içindekiler tablosu bozuk');
    return { n, al: i => sabit || m.u32(k + i * 4) };
  }
  if (!stz2) return { n: 0, al: () => 0 };
  const bit = m.b[stz2.bas + 7]!, n = m.u32(stz2.bas + 8), k = stz2.bas + 12;
  if (![4, 8, 16].includes(bit) || k + Math.ceil(n * bit / 8) > stz2.son) throw new Mp4Hatasi('içindekiler tablosu bozuk');
  return { n, al: i => bit === 16 ? m.d.getUint16(k + i * 2) : bit === 8 ? m.b[k + i]! : i % 2 ? m.b[k + (i >> 1)]! & 15 : m.b[k + (i >> 1)]! >> 4 };
}

function tabloOku(m: Dilim, ic: Map<string, Kutu>, iz: KaynakIzi, dosyaBoyu: number): void {
  const { n, al } = boylar(m, ic.get('stsz'), ic.get('stz2')), stsc = ic.get('stsc'), stco = ic.get('stco'), yerK = stco ?? ic.get('co64'), stts = ic.get('stts'), ctts = ic.get('ctts'), stss = ic.get('stss');
  if (!n) return;
  if (n > EN_COK_KARE) throw new Mp4Hatasi('çok fazla kare');
  if (!yerK || !stsc || !stts) throw new Mp4Hatasi('içindekiler tablosu bozuk');
  const scN = say(m, stsc, 12), parcaN = say(m, yerK, stco ? 4 : 8), sN = say(m, stts, 8), cN = say(m, ctts, 8), kN = say(m, stss, 4), t = iz.t;
  t.ayir(n);
  let sc = 0, si = -1, sKalan = 0, sure = 0, ci = -1, cKalan = 0, kay = 0, ki = 0, i = 0;
  for (let c = 0; c < parcaN && i < n; c++) {
    while (sc + 1 < scN && m.u32(stsc.bas + 8 + (sc + 1) * 12) <= c + 1) sc++;
    const adet = m.u32(stsc.bas + 12 + sc * 12), tanim = m.u32(stsc.bas + 16 + sc * 12);
    let yer = stco ? m.u32(yerK.bas + 8 + c * 4) : m.u64(yerK.bas + 8 + c * 8);
    for (let x = 0; x < adet && i < n; x++, i++) {
      while (!sKalan && si + 1 < sN) { sKalan = m.u32(stts.bas + 8 + ++si * 8); sure = m.u32(stts.bas + 12 + si * 8); }
      if (sKalan) sKalan--;
      while (!cKalan && ci + 1 < cN) { cKalan = m.u32(ctts!.bas + 8 + ++ci * 8); kay = m.d.getInt32(ctts!.bas + 12 + ci * 8); }
      if (cKalan) cKalan--; else kay = 0;
      while (ki < kN && m.u32(stss!.bas + 8 + ki * 4) < i + 1) ki++;
      const boy = al(i);
      if (yer + boy > dosyaBoyu) iz.kesik = true;
      t.ekle(yer, boy, sure, kay, !stss || (ki < kN && m.u32(stss.bas + 8 + ki * 4) === i + 1), tanim);
      yer += boy;
    }
  }
  if (i < n) throw new Mp4Hatasi('içindekiler tablosu bozuk');
}

function parcalariOku(m: Dilim, kok: Kutu, moof: Moof[], izler: Map<number, KaynakIzi>, dosyaBoyu: number): void {
  const mvex = m.bul(kok, 'mvex'), v = new Map((mvex ? m.kutular(mvex.bas, mvex.son) : []).filter(k => k.ad === 'trex' && k.bas + 24 <= k.son).map(k => [m.u32(k.bas + 4), k.bas + 8]));
  for (const { konum, d } of moof) {
    let ortuk = konum;
    for (const traf of d.kutular(0, d.b.length)) {
      if (traf.ad !== 'traf') continue;
      const ic = d.kutular(traf.bas, traf.son), tfhd = ic.find(k => k.ad === 'tfhd' && k.bas + 8 <= k.son), tfdt = ic.find(k => k.ad === 'tfdt');
      if (!tfhd) continue;
      const no = d.u32(tfhd.bas + 4), iz = izler.get(no), tb = d.u32(tfhd.bas) & 0xffffff, x = v.get(no);
      let k = tfhd.bas + 8, taban = tb & 0x20000 ? konum : ortuk, [tanim, sure0, boy0, bayrak0] = x === undefined ? [1, 0, 0, 0] : [m.u32(x), m.u32(x + 4), m.u32(x + 8), m.u32(x + 12)];
      if (tb & 1) { taban = d.u64(k); k += 8; }
      if (tb & 2) { tanim = d.u32(k); k += 4; }
      if (tb & 8) { sure0 = d.u32(k); k += 4; }
      if (tb & 0x10) { boy0 = d.u32(k); k += 4; }
      if (tb & 0x20) bayrak0 = d.u32(k);
      if (iz) {
        const ilk = !iz.parcali;
        iz.parcali = true;
        if (ic.some(y => y.ad === 'senc' || y.ad === 'saio')) iz.sifreli = true;
        if (tfdt && !iz.kesik) {
          const an = d.b[tfdt.bas] === 1 ? d.u64(tfdt.bas + 4) : d.u32(tfdt.bas + 4);
          if (ilk && !iz.t.n) iz.ilkAn = an; else if (an - iz.ilkAn > iz.t.toplam) iz.t.toplam = an - iz.ilkAn;
        }
      }
      let yer = taban;
      for (const r of ic) {
        if (r.ad !== 'trun') continue;
        const b = d.u32(r.bas) & 0xffffff, n = d.u32(r.bas + 4), adim = (b & 0x100 ? 4 : 0) + (b & 0x200 ? 4 : 0) + (b & 0x400 ? 4 : 0) + (b & 0x800 ? 4 : 0);
        let q = r.bas + 8, ilkBayrak: number | null = null;
        if (b & 1) { yer = taban + d.d.getInt32(q); q += 4; }
        if (b & 4) { ilkBayrak = d.u32(q); q += 4; }
        if (q + n * adim > r.son || n > EN_COK_KARE || yer < 0) throw new Mp4Hatasi('parça tablosu bozuk');
        if (!adim && (!iz || iz.tur === 'ses')) { yer += n * boy0; continue; }
        if (!(b & 0x200) && n > 1 && (boy0 < 1 || n * boy0 > dosyaBoyu)) throw new Mp4Hatasi('parça tablosu bozuk');
        for (let i = 0; i < n; i++) {
          let sure = sure0, boy = boy0, bayrak = i === 0 && ilkBayrak !== null ? ilkBayrak : bayrak0, kay = 0;
          if (b & 0x100) { sure = d.u32(q); q += 4; }
          if (b & 0x200) { boy = d.u32(q); q += 4; }
          if (b & 0x400) { bayrak = d.u32(q); q += 4; }
          if (b & 0x800) { kay = d.d.getInt32(q); q += 4; }
          if (iz && iz.tur !== 'ses') {
            if (yer + boy > dosyaBoyu) iz.kesik = true;
            if (!iz.kesik) iz.t.ekle(yer, boy, sure, kay, !(bayrak & 0x10000), tanim);
          }
          yer += boy;
        }
      }
      ortuk = yer;
    }
  }
}

export function gorunenSonu(iz: KaynakIzi, filmZamani: number, duzenleme = iz.duzenleme): number {
  const { t } = iz;
  let son = 0;
  for (let i = 0; i < t.n; i++) son = Math.max(son, t.an[i]! + t.kay[i]! + t.sure(i));
  if (!duzenleme.length) return son / iz.zaman;
  return duzenleme.reduce((n, d) => {
    const pay = Math.max(0, son - d.medya) / iz.zaman, sure = d.sure / filmZamani;
    return n + (d.medya < 0 || d.hiz === 0 ? sure : d.sure ? Math.min(sure, pay) : pay);
  }, 0);
}
