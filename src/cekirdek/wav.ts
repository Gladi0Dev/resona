export type Depo = 's16' | 's24' | 's32' | 'f32' | 'f64';
export interface WavBilgisi {
  oran: number; kanal: number; kare: number; depo: Depo;
  veriBas: number;
  blok: number;
  kesik: boolean;
  uyarilar: string[];
}
export class WavHatasi extends Error { override name = 'WavHatasi'; }
export type BaytOku = (konum: number, boy: number) => Promise<Uint8Array>;

export const DEPO_BAYT: Record<Depo, number> = { s16: 2, s24: 3, s32: 4, f32: 4, f64: 8 };
const EN_COK_PARCA = 4096, BOS = 0xffffffff;
const ALT_BICIM = [0, 0, 0, 0, 0x10, 0, 0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71];

const kimlik = (b: Uint8Array, k: number): string => String.fromCharCode(b[k]!, b[k + 1]!, b[k + 2]!, b[k + 3]!);
const gorunum = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);

function bicimOku(b: Uint8Array): { oran: number; kanal: number; depo: Depo; blok: number } {
  if (b.length < 16) throw new WavHatasi('WAV biçim bölümü eksik.');
  const d = gorunum(b);
  let tur = d.getUint16(0, true);
  const kanal = d.getUint16(2, true), oran = d.getUint32(4, true), blok = d.getUint16(12, true), bit = d.getUint16(14, true);
  if (tur === 0xfffe) {
    if (b.length < 40 || ALT_BICIM.some((x, i) => b[26 + i] !== x)) throw new WavHatasi('WAV alt biçimi tanınmıyor.');
    tur = d.getUint16(24, true);
  }
  if (kanal < 1 || kanal > 64) throw new WavHatasi(`Kanal sayısı desteklenmiyor: ${kanal}.`);
  if (oran < 8000 || oran > 384000) throw new WavHatasi(`Örnekleme hızı desteklenmiyor: ${oran}.`);
  const depo: Depo | undefined = tur === 1 ? ({ 16: 's16', 24: 's24', 32: 's32' } as const)[bit as 16] : tur === 3 ? ({ 32: 'f32', 64: 'f64' } as const)[bit as 32] : undefined;
  if (!depo) throw new WavHatasi(`Bu WAV türü açılamıyor (tür ${tur}, ${bit} bit).`);
  if (blok !== kanal * bit / 8) throw new WavHatasi('WAV başlığındaki sayılar birbirini tutmuyor.');
  return { oran, kanal, depo, blok };
}

export async function wavBasligiOku(oku: BaytOku, dosyaBoyu: number): Promise<WavBilgisi> {
  const bas = await oku(0, 12);
  if (bas.length < 12) throw new WavHatasi('Dosya WAV değil.');
  const tur = kimlik(bas, 0), buyuk = tur === 'RF64' || tur === 'BW64';
  if ((tur !== 'RIFF' && !buyuk) || kimlik(bas, 8) !== 'WAVE') throw new WavHatasi('Dosya WAV değil.');
  const riffBoy = gorunum(bas).getUint32(4, true), uyarilar: string[] = [];
  let ds64: number | null = null, bicim: ReturnType<typeof bicimOku> | null = null, veri: { bas: number; boy: number } | null = null, kesik = false;

  let konum = 12;
  for (let i = 0; konum + 8 <= dosyaBoyu && !(bicim && veri); i++) {
    if (i >= EN_COK_PARCA) throw new WavHatasi('WAV dosyasında çok fazla bölüm var.');
    const b = await oku(konum, 8);
    if (b.length < 8) break;
    const ad = kimlik(b, 0), ic = konum + 8;
    let boy = gorunum(b).getUint32(4, true);
    if (ad === 'ds64' && buyuk && ds64 === null) {
      const d = await oku(ic, 24);
      if (d.length < 24) throw new WavHatasi('RF64 başlığı eksik.');
      const n = gorunum(d).getBigUint64(8, true);
      if (n > BigInt(Number.MAX_SAFE_INTEGER)) throw new WavHatasi('RF64 başlığındaki boy geçersiz.');
      ds64 = Number(n);
    } else if (ad === 'fmt ' && !bicim) bicim = bicimOku(await oku(ic, Math.min(boy, 40)));
    else if (ad === 'data' && !veri) {
      const kalan = dosyaBoyu - ic;
      const kapanmamis = !buyuk && (boy === BOS || (boy === 0 && kalan > 0 && riffBoy + 8 !== dosyaBoyu && riffBoy + 9 !== dosyaBoyu));
      if (buyuk && boy === BOS && ds64 !== null) boy = ds64;
      if (kapanmamis || (buyuk && boy === BOS) || boy > kalan) { kesik = true; boy = kalan; }
      veri = { bas: ic, boy };
    }
    konum = ic + boy + (boy % 2);
  }
  if (!bicim) throw new WavHatasi('WAV biçim bölümü bulunamadı.');
  if (!veri) throw new WavHatasi('WAV dosyasında ses bölümü yok.');
  if (kesik) uyarilar.push('Dosya yarım kalmış; içindeki sağlam bölüm okunacak.');
  if (!kesik && veri.boy % bicim.blok) uyarilar.push('Dosyanın sonunda yarım bir örnek var; atlandı.');
  return { ...bicim, kare: Math.floor(veri.boy / bicim.blok), veriBas: veri.bas, kesik, uyarilar };
}

const kucukUclu = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;

export function ornekCoz(bayt: Uint8Array, depo: Depo, kanal: number, hedef: Float32Array): void {
  const b = DEPO_BAYT[depo];
  const n = Math.min(Math.floor(bayt.length / (b * kanal)), Math.floor(hedef.length / kanal)) * kanal;
  if (depo === 's24') { for (let i = 0, k = 0; i < n; i++, k += 3) hedef[i] = ((bayt[k]! << 8 | bayt[k + 1]! << 16 | bayt[k + 2]! << 24) >> 8) / 8388608; return; }
  if (depo === 'f32' && kucukUclu) {
    new Uint8Array(hedef.buffer, hedef.byteOffset, n * 4).set(bayt.subarray(0, n * 4));
    for (let i = 0; i < n; i++) { const x = hedef[i]!; if (x - x !== 0) hedef[i] = 0; }
    return;
  }
  const d = gorunum(bayt);
  if (depo === 's16') for (let i = 0; i < n; i++) hedef[i] = d.getInt16(i * 2, true) / 32768;
  else if (depo === 's32') for (let i = 0; i < n; i++) hedef[i] = d.getInt32(i * 4, true) / 2147483648;
  else for (let i = 0; i < n; i++) { const x = Math.fround(depo === 'f32' ? d.getFloat32(i * 4, true) : d.getFloat64(i * 8, true)); hedef[i] = x - x !== 0 ? 0 : x; }
}

export function ornekKodla(kaynak: Float32Array, depo: Depo, hedef: Uint8Array): number {
  const b = DEPO_BAYT[depo], n = Math.min(kaynak.length, Math.floor(hedef.length / b)), d = gorunum(hedef);
  let kirpilan = 0;
  if (depo === 'f32' || depo === 'f64') { for (let i = 0; i < n; i++) depo === 'f32' ? d.setFloat32(i * 4, kaynak[i]!, true) : d.setFloat64(i * 8, kaynak[i]!, true); return 0; }
  const tam = 2 ** (b * 8 - 1);
  for (let i = 0; i < n; i++) {
    let v = Math.round(kaynak[i]! * tam);
    if (!(v >= -tam)) { v = v !== v ? 0 : -tam; kirpilan++; } else if (v > tam - 1) { if (kaynak[i]! > 1) kirpilan++; v = tam - 1; }
    if (b === 2) d.setInt16(i * 2, v, true); else if (b === 4) d.setInt32(i * 4, v, true);
    else { hedef[i * 3] = v; hedef[i * 3 + 1] = v >> 8; hedef[i * 3 + 2] = v >> 16; }
  }
  return kirpilan;
}

export function wavBasligiYaz(b: { oran: number; kanal: number; kare: number; depo: Depo }): Uint8Array {
  const bayt = DEPO_BAYT[b.depo], blok = bayt * b.kanal, reel = b.depo === 'f32' || b.depo === 'f64', genis = b.kanal > 2;
  const fmtBoy = genis ? 40 : reel ? 18 : 16, boy = 12 + 36 + 8 + fmtBoy + (reel ? 12 : 0) + 8;
  const c = new Uint8Array(boy), d = gorunum(c), veri = b.kare * blok, dolgu = veri % 2, riff = boy - 8 + veri + dolgu;
  if (!Number.isSafeInteger(riff) || b.kare < 0) throw new WavHatasi('WAV boyu geçersiz.');
  const buyuk = riff >= BOS, yaz = (k: number, s: string): void => { for (let i = 0; i < 4; i++) c[k + i] = s.charCodeAt(i); };
  yaz(0, buyuk ? 'RF64' : 'RIFF'); d.setUint32(4, buyuk ? BOS : riff, true); yaz(8, 'WAVE');
  yaz(12, buyuk ? 'ds64' : 'JUNK'); d.setUint32(16, 28, true);
  if (buyuk) { d.setBigUint64(20, BigInt(riff), true); d.setBigUint64(28, BigInt(veri), true); d.setBigUint64(36, BigInt(b.kare), true); }
  let k = 48;
  yaz(k, 'fmt '); d.setUint32(k + 4, fmtBoy, true); k += 8;
  d.setUint16(k, genis ? 0xfffe : reel ? 3 : 1, true); d.setUint16(k + 2, b.kanal, true); d.setUint32(k + 4, b.oran, true);
  d.setUint32(k + 8, b.oran * blok, true); d.setUint16(k + 12, blok, true); d.setUint16(k + 14, bayt * 8, true);
  if (genis) {
    d.setUint16(k + 16, 22, true); d.setUint16(k + 18, bayt * 8, true);
    d.setUint32(k + 20, b.kanal === 6 ? 0x3f : b.kanal === 8 ? 0x63f : 0, true); d.setUint16(k + 24, reel ? 3 : 1, true); c.set(ALT_BICIM, k + 26);
  }
  k += fmtBoy;
  if (reel) { yaz(k, 'fact'); d.setUint32(k + 4, 4, true); d.setUint32(k + 8, Math.min(b.kare, BOS), true); k += 12; }
  yaz(k, 'data'); d.setUint32(k + 4, buyuk ? BOS : veri, true);
  return c;
}
