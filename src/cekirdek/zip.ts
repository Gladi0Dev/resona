import { crc32 } from 'node:zlib';

export class ZipHatasi extends Error { override name = 'ZipHatasi'; }
export interface ZipGirisi { ad: string; boy: number; crc: number; veri: number }
export type ZipOku = (konum: number, boy: number) => Promise<Uint8Array>;
export type ZipYaz = (bayt: Uint8Array, konum: number) => Promise<void>;

export const EN_COK_GIRIS = 20_000;
const YEREL = 0x04034b50, MERKEZ = 0x02014b50, SON = 0x06054b50, SON64 = 0x06064b50, YER64 = 0x07064b50;
const DOLU = 0xffffffff, DOLU16 = 0xffff, UTF8 = 0x0800, EN_COK_DIZIN = 16 * 1024 * 1024, EN_COK_AD = 1024, EK64 = 1, BIRLIKTE = 64;
const AYGIT = /^(con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])$/i, YASAK = /[\x00-\x1f\x7f<>:"\\|?*\u200e\u200f\u202a-\u202e\u2066-\u2069\ufffd]/;
const ret = (neden: string): never => { throw new ZipHatasi(neden); };
const gorunum = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

export function zipAdiGecerli(ad: string): boolean {
  return ad.length > 0 && ad.length <= EN_COK_AD && ad.isWellFormed() && ad === ad.normalize('NFC') && !YASAK.test(ad) && ad.split('/').every(p => p !== '' && !/[. ]$/.test(p) && !/^ /.test(p) && !AYGIT.test(p.split('.')[0]!.trim()));
}

function zaman(t: Date): number {
  const yil = Math.min(127, Math.max(0, t.getFullYear() - 1980));
  return ((yil << 9 | t.getMonth() + 1 << 5 | t.getDate()) << 16 | t.getHours() << 11 | t.getMinutes() << 5 | t.getSeconds() >> 1) >>> 0;
}
function baslik(merkez: boolean, g: { ad: Uint8Array; boy: number; crc: number }, yer: number, an: number): Uint8Array {
  const buyuk = g.boy >= DOLU, uzak = merkez && yer >= DOLU, ek = buyuk || uzak ? 4 + (buyuk ? 16 : 0) + (uzak ? 8 : 0) : 0, k = merkez ? 46 : 30, c = new Uint8Array(k + g.ad.length + ek), d = gorunum(c), o = merkez ? 2 : 0, surum = ek ? 45 : 20;
  d.setUint32(0, merkez ? MERKEZ : YEREL, true);
  if (merkez) d.setUint16(4, surum, true);
  d.setUint16(4 + o, surum, true); d.setUint16(6 + o, UTF8, true); d.setUint32(10 + o, an, true); d.setUint32(14 + o, g.crc, true);
  d.setUint32(18 + o, buyuk ? DOLU : g.boy, true); d.setUint32(22 + o, buyuk ? DOLU : g.boy, true); d.setUint16(26 + o, g.ad.length, true); d.setUint16(28 + o, ek, true);
  if (merkez) d.setUint32(42, uzak ? DOLU : yer, true);
  c.set(g.ad, k);
  if (ek) {
    let e = k + g.ad.length;
    d.setUint16(e, EK64, true); d.setUint16(e + 2, ek - 4, true); e += 4;
    if (buyuk) { d.setBigUint64(e, BigInt(g.boy), true); d.setBigUint64(e + 8, BigInt(g.boy), true); e += 16; }
    if (uzak) d.setBigUint64(e, BigInt(yer), true);
  }
  return c;
}

export class ZipYazici {
  private yaz: ZipYaz; private an: number; private konum = 0; private adlar = new Set<string>();
  private girisler: { ad: Uint8Array; boy: number; crc: number; yer: number }[] = [];
  constructor(yaz: ZipYaz, t: Date) { this.yaz = yaz; this.an = zaman(t); }

  async ekle(ad: string, boy: number, parcalar: AsyncIterable<Uint8Array> | Iterable<Uint8Array>): Promise<void> {
    if (!zipAdiGecerli(ad) || this.adlar.has(ad.toLowerCase())) ret(`ad olmaz: ${ad.slice(0, 80)}`);
    if (this.girisler.length >= EN_COK_GIRIS) ret('çok fazla dosya');
    this.adlar.add(ad.toLowerCase());
    const g = { ad: new TextEncoder().encode(ad), boy, crc: 0, yer: this.konum }, veri = this.konum + baslik(false, g, 0, this.an).length;
    let n = 0;
    for await (const p of parcalar) {
      if (n + p.length > boy) ret('dosya yazılırken büyüdü');
      g.crc = crc32(p, g.crc);
      await this.yaz(p, veri + n);
      n += p.length;
    }
    if (n !== boy) ret('dosya yazılırken kısaldı');
    await this.yaz(baslik(false, g, 0, this.an), g.yer);
    this.girisler.push(g);
    this.konum = veri + boy;
  }
  async bitir(): Promise<number> {
    const l = this.girisler.map(g => baslik(true, g, g.yer, this.an)), boy = l.reduce((n, x) => n + x.length, 0), sayi = l.length, bas = this.konum;
    if (boy > EN_COK_DIZIN) ret('çok fazla dosya');
    const buyuk = sayi >= DOLU16 || bas >= DOLU || boy >= DOLU, c = new Uint8Array(boy + (buyuk ? 76 : 0) + 22), d = gorunum(c);
    let k = 0;
    for (const x of l) { c.set(x, k); k += x.length; }
    if (buyuk) {
      d.setUint32(k, SON64, true); d.setBigUint64(k + 4, 44n, true); d.setUint16(k + 12, 45, true); d.setUint16(k + 14, 45, true);
      d.setBigUint64(k + 24, BigInt(sayi), true); d.setBigUint64(k + 32, BigInt(sayi), true); d.setBigUint64(k + 40, BigInt(boy), true); d.setBigUint64(k + 48, BigInt(bas), true);
      d.setUint32(k + 56, YER64, true); d.setBigUint64(k + 64, BigInt(bas + boy), true); d.setUint32(k + 72, 1, true); k += 76;
    }
    d.setUint32(k, SON, true); d.setUint16(k + 8, Math.min(sayi, DOLU16), true); d.setUint16(k + 10, Math.min(sayi, DOLU16), true); d.setUint32(k + 12, Math.min(boy, DOLU), true); d.setUint32(k + 16, Math.min(bas, DOLU), true);
    await this.yaz(c, bas);
    return bas + c.length;
  }
}

function sayi64(d: DataView, k: number): number { const n = d.getBigUint64(k, true); return n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : ret('boy geçersiz'); }
function ek64(b: Uint8Array, istenen: number[]): number[] {
  const d = gorunum(b);
  for (let k = 0; k + 4 <= b.length;) {
    const tur = d.getUint16(k, true), n = d.getUint16(k + 2, true);
    if (k + 4 + n > b.length) break;
    if (tur === EK64) { let y = k + 4; return istenen.map(x => { if (x !== DOLU) return x; if (y + 8 > k + 4 + n) return ret('büyük dosya bilgisi eksik'); y += 8; return sayi64(d, y - 8); }); }
    k += 4 + n;
  }
  return istenen.includes(DOLU) ? ret('büyük dosya bilgisi eksik') : istenen;
}
function adOku(b: Uint8Array, bayrak: number): string {
  if (!(bayrak & UTF8) && b.some(x => x > 127)) ret('ad okunamadı');
  let ad: string;
  try { ad = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b); } catch { return ret('ad okunamadı'); }
  return zipAdiGecerli(ad) ? ad : ret('ad geçersiz');
}
async function dizinYeri(oku: ZipOku, boy: number): Promise<{ sayi: number; bas: number; boy: number }> {
  if (!Number.isSafeInteger(boy) || boy < 22) ret('dosya yarım');
  const b = await oku(Math.max(0, boy - 98), Math.min(98, boy)), d = gorunum(b), k = b.length - 22;
  if (b.length !== Math.min(98, boy) || d.getUint32(k, true) !== SON || d.getUint16(k + 20, true) !== 0) ret('dosyanın sonu yok');
  const s = { sayi: d.getUint16(k + 10, true), boy: d.getUint32(k + 12, true), bas: d.getUint32(k + 16, true) };
  if (d.getUint16(k + 4, true) !== 0 || d.getUint16(k + 6, true) !== 0 || d.getUint16(k + 8, true) !== s.sayi) ret('çok parçalı');
  let son = boy - 22;
  if (k >= 76 && d.getUint32(k - 20, true) === YER64) {
    const y = k - 76, yer = sayi64(d, k - 12);
    if (d.getUint32(k - 16, true) !== 0 || d.getUint32(k - 4, true) !== 1 || yer !== boy - 98 || d.getUint32(y, true) !== SON64 || d.getBigUint64(y + 4, true) !== 44n) ret('dizin sonu tutarsız');
    if (d.getUint32(y + 16, true) !== 0 || d.getUint32(y + 20, true) !== 0) ret('çok parçalı');
    const g = { sayi: sayi64(d, y + 32), boy: sayi64(d, y + 40), bas: sayi64(d, y + 48) };
    if (sayi64(d, y + 24) !== g.sayi || (s.sayi !== DOLU16 && s.sayi !== g.sayi) || (s.boy !== DOLU && s.boy !== g.boy) || (s.bas !== DOLU && s.bas !== g.bas)) ret('dizin sonu tutarsız');
    Object.assign(s, g); son = boy - 98;
  }
  if (s.sayi > EN_COK_GIRIS || s.boy > EN_COK_DIZIN) ret('çok fazla dosya');
  return s.bas + s.boy === son ? s : ret('dizin yerinde değil');
}

export async function zipOku(oku: ZipOku, boy: number): Promise<ZipGirisi[]> {
  const s = await dizinYeri(oku, boy), b = await oku(s.bas, s.boy), d = gorunum(b), adlar = new Set<string>(), l: (ZipGirisi & { yer: number; bayrak: number })[] = [];
  if (b.length !== s.boy) ret('dizin okunamadı');
  let k = 0;
  for (let i = 0; i < s.sayi; i++) {
    if (k + 46 > b.length || d.getUint32(k, true) !== MERKEZ) ret('dizin bozuk');
    const bayrak = d.getUint16(k + 8, true), adBoy = d.getUint16(k + 28, true), ekBoy = d.getUint16(k + 30, true), son = k + 46 + adBoy + ekBoy + d.getUint16(k + 32, true);
    if (bayrak & ~UTF8) ret('şifreli ya da akışla yazılmış');
    if (d.getUint16(k + 10, true) !== 0) ret('sıkıştırılmış');
    if (d.getUint16(k + 34, true) !== 0) ret('çok parçalı');
    if (son > b.length || adBoy > EN_COK_AD) ret('dizin bozuk');
    const ad = adOku(b.subarray(k + 46, k + 46 + adBoy), bayrak), [acik, sikisik, yer] = ek64(b.subarray(k + 46 + adBoy, k + 46 + adBoy + ekBoy), [d.getUint32(k + 24, true), d.getUint32(k + 20, true), d.getUint32(k + 42, true)]) as [number, number, number];
    if (acik !== sikisik) ret('boylar tutmuyor');
    if (adlar.has(ad.toLowerCase())) ret('aynı ad iki kez geçiyor');
    adlar.add(ad.toLowerCase());
    l.push({ ad, boy: acik, crc: d.getUint32(k + 16, true), veri: 0, yer, bayrak });
    k = son;
  }
  if (k !== b.length) ret('dizin bozuk');
  l.sort((x, y) => x.yer - y.yer);
  for (let i = 0; i < l.length; i++) if (l[i]!.yer + 30 + l[i]!.boy > (l[i + 1]?.yer ?? s.bas)) ret('dosyalar örtüşüyor');
  if ((l[0]?.yer ?? s.bas) !== 0) ret('başında fazla veri var');
  const yerel = async (g: typeof l[number], bitis: number): Promise<void> => {
    const n = bitis - g.yer - g.boy, h = await oku(g.yer, Math.min(n, 30 + 2 * DOLU16)), e = gorunum(h);
    if (h.length !== n || e.getUint32(0, true) !== YEREL || 30 + e.getUint16(26, true) + e.getUint16(28, true) !== n) ret('dosya başlığı bozuk');
    const adBoy = e.getUint16(26, true), [acik, sikisik] = ek64(h.subarray(30 + adBoy), [e.getUint32(22, true), e.getUint32(18, true)]) as [number, number];
    if (e.getUint16(6, true) !== g.bayrak || e.getUint16(8, true) !== 0 || e.getUint32(14, true) !== g.crc || acik !== g.boy || sikisik !== g.boy || adOku(h.subarray(30, 30 + adBoy), g.bayrak) !== g.ad) ret('dosya başlığı dizinle tutmuyor');
    g.veri = g.yer + n;
  };
  for (let i = 0; i < l.length; i += BIRLIKTE) await Promise.all(l.slice(i, i + BIRLIKTE).map((g, j) => yerel(g, l[i + j + 1]?.yer ?? s.bas)));
  return l.map(({ ad, boy: n, crc, veri }) => ({ ad, boy: n, crc, veri }));
}
