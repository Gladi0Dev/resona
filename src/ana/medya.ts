import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ornekCoz, wavBasligiOku, wavBasligiYaz, type WavBilgisi } from '../cekirdek/wav.ts';
import { AkisCevirici } from './akis-cevirici.ts';
import { coz, type CozucuGirdisi } from './cozucu.ts';
import type { CozucuIsi } from './cozucu-sayfa.ts';
import { KullaniciHatasi } from './ipc.ts';
import { mp4Oku, Mp4Hatasi, zamanBosluklari, type Mp4, type Mp4Izi, type Oku, type Pcm } from './mp4.ts';

export type DosyaTuru = 'wav' | 'mp4' | 'mp3' | 'flac' | 'ogg' | 'baska';
const DILIM = 1024 * 1024;

export async function bayrakla<T>(yol: string, f: (oku: Oku, boy: number) => Promise<T>): Promise<T> {
  const d = await fs.promises.open(yol, 'r');
  try {
    const boy = (await d.stat()).size;
    return await f(async (konum, n) => {
      const t = new Uint8Array(Math.max(0, Math.min(n, boy - konum)));
      let o = 0;
      while (o < t.length) { const { bytesRead } = await d.read(t, o, t.length - o, konum + o); if (!bytesRead) break; o += bytesRead; }
      return t.subarray(0, o);
    }, boy);
  } finally { await d.close(); }
}

const yazi = (b: Uint8Array, k: number, n: number): string => String.fromCharCode(...b.subarray(k, k + n));

export function turBul(b: Uint8Array): DosyaTuru {
  const a = yazi(b, 0, 4);
  if ((a === 'RIFF' || a === 'RF64' || a === 'BW64') && yazi(b, 8, 4) === 'WAVE') return 'wav';
  if (['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(yazi(b, 4, 4))) return 'mp4';
  if (a === 'fLaC') return 'flac';
  if (a === 'OggS') return 'ogg';
  if (a.startsWith('ID3') || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0 && (b[1]! & 6) !== 0)) return 'mp3';
  return 'baska';
}

function birakildiMi(iptal: AbortSignal | undefined): void { if (iptal?.aborted) throw new KullaniciHatasi('birakildi', 'Dosya ekleme bırakıldı.'); }
export const sesBoyu = (sn: number, kanal: number, oran: number): number => sn * oran * Math.max(1, kanal) * 4;

export async function kopyala(kaynak: string, hedef: string, iptal?: AbortSignal): Promise<{ boy: number; sha256: string }> {
  const g = await fs.promises.open(kaynak, 'r');
  let c: fs.promises.FileHandle | null = null, tamam = false;
  try {
    const s = await g.stat();
    if (!s.isFile()) throw new KullaniciHatasi('dosyaDegil', 'Bu bir dosya değil.');
    c = await fs.promises.open(hedef, 'wx');
    const h = createHash('sha256'), t = Buffer.allocUnsafe(4 * DILIM);
    let boy = 0;
    for (;;) {
      birakildiMi(iptal);
      const { bytesRead: n } = await g.read(t, 0, t.length, boy);
      if (!n) break;
      h.update(t.subarray(0, n));
      await tamYaz(c, t.subarray(0, n), boy);
      boy += n;
    }
    if (boy !== s.size) throw new KullaniciHatasi('degisti', 'Dosya kopyalanırken değişti. Bir daha dene.');
    await c.sync(); tamam = true;
    return { boy, sha256: h.digest('hex') };
  } finally {
    await g.close();
    if (c) { await c.close(); if (!tamam) await fs.promises.unlink(hedef).catch(() => {}); }
  }
}

async function tamYaz(d: fs.promises.FileHandle, v: Uint8Array, konum: number): Promise<void> {
  for (let o = 0; o < v.length;) o += (await d.write(v, o, v.length - o, konum + o)).bytesWritten;
}

export async function ozet(yol: string, iptal?: AbortSignal): Promise<{ sha256: string; boy: number }> {
  const h = createHash('sha256');
  let boy = 0;
  for await (const p of fs.createReadStream(yol, { highWaterMark: DILIM })) { birakildiMi(iptal); h.update(p as Buffer); boy += (p as Buffer).length; }
  return { sha256: h.digest('hex'), boy };
}

export async function muhurle(yol: string): Promise<void> { await fs.promises.chmod(yol, 0o444); }

export const wavBilgisi = (yol: string): Promise<WavBilgisi> => bayrakla(yol, wavBasligiOku);

export interface AcilanSes { kare: number; kanal: number; sha256: string; boy: number; basSn: number; eksik: string | null }
const YER_ADIMI = 64 * DILIM, YER_PAYI = 200e6;

class WavYazici {
  private d: fs.promises.FileHandle; private yol: string; private oran: number;
  kanal = 0; kare = 0; private bas = 0; private denetlenen = 0;
  private constructor(d: fs.promises.FileHandle, yol: string, oran: number) { this.d = d; this.yol = yol; this.oran = oran; }
  static async ac(yol: string, oran: number): Promise<WavYazici> { return new WavYazici(await fs.promises.open(yol, 'wx'), yol, oran); }
  async yaz(v: Float32Array, kanal: number): Promise<void> {
    if (!this.kanal) { this.kanal = kanal; const b = wavBasligiYaz({ oran: this.oran, kanal, kare: 0, depo: 'f32' }); this.bas = b.length; await tamYaz(this.d, b, 0); }
    if (!v.length) return;
    const boy = this.kare * kanal * 4;
    if (boy - this.denetlenen >= YER_ADIMI) { this.denetlenen = boy; const d = await fs.promises.statfs(path.dirname(this.yol)); if (d.bavail * d.bsize < YER_PAYI) throw new KullaniciHatasi('yerYok', 'Diskte yer kalmadı. Yer açıp dosyayı yeniden ekle.'); }
    await tamYaz(this.d, new Uint8Array(v.buffer, v.byteOffset, v.byteLength), this.bas + this.kare * kanal * 4);
    this.kare += v.length / kanal;
  }
  async bitir(iptal?: AbortSignal): Promise<Omit<AcilanSes, 'basSn' | 'eksik'>> {
    await tamYaz(this.d, wavBasligiYaz({ oran: this.oran, kanal: this.kanal, kare: this.kare, depo: 'f32' }), 0);
    await this.d.sync(); await this.d.close();
    const o = await ozet(this.yol, iptal);
    await muhurle(this.yol);
    return { kare: this.kare, kanal: this.kanal, ...o };
  }
  async vazgec(): Promise<void> { await this.d.close().catch(() => {}); await fs.promises.unlink(this.yol).catch(() => {}); }
}

export interface AkisAyari { at: number; enCok: number; bosluklar?: { konum: number; boy: number }[] }
export class SesHedefi {
  private c: AkisCevirici | null = null; kaynakOran = 0; private kanal = 0; private gelen = 0; private alinan = 0;
  private w: WavYazici; private oran: number; private ayar: (oran: number) => AkisAyari;
  private sinir: AkisAyari = { at: 0, enCok: Infinity }; cozulen = 0; private bi = 0;
  constructor(w: WavYazici, oran: number, ayar: (oran: number) => AkisAyari) { this.w = w; this.oran = oran; this.ayar = ayar; }
  async yaz(v: Float32Array, kanal: number, oran: number): Promise<void> {
    if (!this.c) {
      this.kanal = kanal; this.kaynakOran = oran; this.c = new AkisCevirici(kanal, oran, this.oran); this.sinir = this.ayar(oran);
    }
    if (kanal !== this.kanal || oran !== this.kaynakOran) throw new KullaniciHatasi('degisen', 'Dosyanın ses düzeni ortasında değişiyor. WAV yapıp ekle.');
    for (let k = 0, n = v.length / kanal; k < n;) {
      const b = this.sinir.bosluklar?.[this.bi], m = b ? Math.min(n - k, b.konum - this.cozulen) : n - k;
      if (m > 0) { await this.al(v.subarray(k * kanal, (k + m) * kanal), kanal); k += m; this.cozulen += m; }
      if (b && this.cozulen >= b.konum) { this.bi++; for (let x = b.boy; x > 0; x -= 65536) await this.al(new Float32Array(Math.min(x, 65536) * kanal), kanal); }
    }
  }
  private async al(v: Float32Array, kanal: number): Promise<void> {
    const n = v.length / kanal, a = Math.max(0, Math.min(n, this.sinir.at - this.gelen)), b = Math.min(n, a + Math.max(0, this.sinir.enCok - this.alinan));
    this.gelen += n;
    if (b <= a) return;
    this.alinan += b - a;
    await this.w.yaz(this.c!.ekle(v.subarray(a * kanal, b * kanal)), kanal);
  }
  async bitir(): Promise<void> { if (this.c) await this.w.yaz(this.c.son(), this.kanal); }
}

function mp4Codec(iz: Mp4Izi): { codec: string; tanim: Uint8Array | null } | null {
  if (iz.kod === 'mp4a' && [0x40, 0x66, 0x67, 0x68].includes(iz.nesneTuru) && iz.tanim?.length) {
    let t = iz.tanim[0]! >> 3;
    if (t === 31) t = 32 + ((iz.tanim[0]! & 7) << 3 | iz.tanim[1]! >> 5);
    return { codec: iz.nesneTuru === 0x40 ? `mp4a.40.${t}` : 'mp4a.67', tanim: iz.tanim };
  }
  if ((iz.kod === 'mp4a' && (iz.nesneTuru === 0x6b || iz.nesneTuru === 0x69)) || iz.kod === '.mp3') return { codec: 'mp3', tanim: null };
  if (iz.kod === 'Opus' && iz.tanim && iz.tanim.length >= 11) {
    const s = iz.tanim, d = new DataView(s.buffer, s.byteOffset, s.byteLength), h = new Uint8Array(8 + s.length), y = new DataView(h.buffer);
    h.set([0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64, 1, s[1]!]); y.setUint16(10, d.getUint16(2), true); y.setUint32(12, d.getUint32(4), true); y.setUint16(16, d.getUint16(8), true); h.set(s.subarray(10), 18);
    return { codec: 'opus', tanim: h };
  }
  if (iz.kod === 'fLaC' && iz.tanim) { const h = new Uint8Array(4 + iz.tanim.length - 4); h.set([0x66, 0x4c, 0x61, 0x43]); h.set(iz.tanim.subarray(4), 4); return { codec: 'flac', tanim: h }; }
  return null;
}
const KOD_ADI: Record<string, string> = { 'ac-3': 'Dolby AC-3', 'ec-3': 'Dolby E-AC-3', alac: 'Apple ALAC', 'dtsc': 'DTS', 'dtsh': 'DTS', 'dtsl': 'DTS', 'mlpa': 'Dolby TrueHD',
  sowt: 'sıkıştırılmamış 8 bit PCM', twos: 'sıkıştırılmamış 8 bit PCM', 'raw ': 'sıkıştırılmamış 8 bit PCM', NONE: 'sıkıştırılmamış PCM', lpcm: 'sıkıştırılmamış PCM', ipcm: 'sıkıştırılmamış PCM', fpcm: 'sıkıştırılmamış PCM', ulaw: 'µ-law', alaw: 'A-law', samr: 'AMR', sawb: 'AMR', 'ima4': 'IMA ADPCM' };
const PCM_DEPO = { 16: 's16', 24: 's24', 32: 's32', 64: 'f64' } as const;
async function pcmCoz(pcm: Pcm, kanal: number, oran: number, akis: CozucuGirdisi['paketler'], yaz: CozucuGirdisi['yaz']): Promise<void> {
  const b = pcm.bit / 8, depo = pcm.kayan && pcm.bit === 32 ? 'f32' : PCM_DEPO[pcm.bit];
  for await (const { veri } of akis) {
    if (!pcm.kucuk) for (let k = 0; k + b <= veri.length; k += b) veri.subarray(k, k + b).reverse();
    const v = new Float32Array(Math.floor(veri.length / b / kanal) * kanal);
    ornekCoz(veri, depo, kanal, v);
    await yaz(v, kanal, oran);
  }
}

function bosluklar(iz: Mp4Izi, oran: number): { konum: number; boy: number }[] {
  try { return zamanBosluklari(iz, oran); } catch (e) { if (e instanceof Mp4Hatasi) throw new KullaniciHatasi('bozuk', 'Dosyadaki süre bilgisi bozuk.'); throw e; }
}

async function* paketler(oku: Oku, iz: Mp4Izi): AsyncGenerator<{ boylar: number[]; veri: Uint8Array }> {
  for (let i = 0; i < iz.paketler.length;) {
    const boylar: number[] = [], parca: Uint8Array[] = [];
    let toplam = 0;
    while (i < iz.paketler.length && boylar.length < 200 && toplam < DILIM) {
      const ilk = iz.paketler[i]!;
      let boy = 0;
      while (i < iz.paketler.length && boylar.length < 200 && iz.paketler[i]!.konum === ilk.konum + boy && boy < DILIM) { boylar.push(iz.paketler[i]!.boy); boy += iz.paketler[i]!.boy; i++; }
      const v = await oku(ilk.konum, boy);
      if (v.length !== boy) throw new KullaniciHatasi('yarim', 'Dosya yarım kalmış.');
      parca.push(v); toplam += boy;
    }
    const veri = new Uint8Array(toplam);
    let k = 0;
    for (const p of parca) { veri.set(p, k); k += p.length; }
    yield { boylar, veri };
  }
}

export function mp3Bilgisi(b: Uint8Array): { oran: number; gecikme: number; dolgu: number; etiketli: boolean; cerceve: number; toplam: number } | null {
  let k = 0;
  if (yazi(b, 0, 3) === 'ID3') k = 10 + ((b[6]! & 127) << 21 | (b[7]! & 127) << 14 | (b[8]! & 127) << 7 | b[9]! & 127);
  for (const son = Math.min(b.length - 400, k + 65536); k < son; k++) {
    if (b[k] !== 0xff || (b[k + 1]! & 0xe0) !== 0xe0) continue;
    const surum = b[k + 1]! >> 3 & 3, katman = b[k + 1]! >> 1 & 3, oi = b[k + 2]! >> 2 & 3, bi = b[k + 2]! >> 4;
    if (surum === 1 || katman !== 1 || oi === 3 || bi === 0 || bi === 15) continue;
    const oran = [44100, 48000, 32000][oi]! / (surum === 3 ? 1 : surum === 2 ? 2 : 4);
    const mono = (b[k + 3]! >> 6) === 3, x = k + 4 + (surum === 3 ? (mono ? 17 : 32) : mono ? 9 : 17), ad = yazi(b, x, 4);
    if (ad !== 'Xing' && ad !== 'Info') return { oran, gecikme: 0, dolgu: 0, etiketli: false, cerceve: surum === 3 ? 1152 : 576, toplam: 0 };
    const bayrak = b[x + 7]!;
    let y = x + 8 + (bayrak & 1 ? 4 : 0) + (bayrak & 2 ? 4 : 0) + (bayrak & 4 ? 100 : 0) + (bayrak & 8 ? 4 : 0);
    y += 21;
    const lame = /^(LAME|Lavf|Lavc)/.test(yazi(b, y - 21, 4));
    return { oran, gecikme: lame ? b[y]! << 4 | b[y + 1]! >> 4 : 0, dolgu: lame ? (b[y + 1]! & 15) << 8 | b[y + 2]! : 0, etiketli: lame, cerceve: surum === 3 ? 1152 : 576, toplam: bayrak & 1 ? ((b[x + 8]! << 24 | b[x + 9]! << 16 | b[x + 10]! << 8 | b[x + 11]!) >>> 0) * (surum === 3 ? 1152 : 576) : 0 };
  }
  return null;
}

function dosyaOrani(tur: DosyaTuru, b: Uint8Array): number | null {
  if (tur === 'flac') return b[18]! << 12 | b[19]! << 4 | b[20]! >> 4;
  if (tur === 'mp3') return mp3Bilgisi(b)?.oran ?? null;
  const v = 28 + (b[26] ?? 0);
  const g = 27 + (b[26] ?? 0);
  if (yazi(b, g, 8) === 'OpusHead') return 48000;
  if (yazi(b, g + 1, 6) === 'vorbis') return new DataView(b.buffer, b.byteOffset).getUint32(g + 12, true);
  if (yazi(b, g + 1, 4) === 'FLAC') { const s = v + 8 + 4 + 4; return b[s + 10]! << 12 | b[s + 11]! << 4 | b[s + 12]! >> 4; }
  return null;
}
const EN_COK_DOSYA = 1024 * 1024 * 1024;
async function mp3Basi(oku: Oku): Promise<Uint8Array> {
  let k = 0;
  for (let i = 0; i < 4; i++) { const b = await oku(k, 10); if (b.length < 10 || yazi(b, 0, 3) !== 'ID3') break; k += 10 + ((b[6]! & 127) << 21 | (b[7]! & 127) << 14 | (b[8]! & 127) << 7 | b[9]! & 127) + (b[5]! & 0x10 ? 10 : 0); }
  return oku(k, 68 * 1024);
}
function bildirilenKare(tur: DosyaTuru, b: Uint8Array): number {
  if (tur === 'flac') return (b[21]! & 15) * 2 ** 32 + ((b[22]! << 24 | b[23]! << 16 | b[24]! << 8 | b[25]!) >>> 0);
  return tur === 'mp3' ? mp3Bilgisi(b)?.toplam ?? 0 : 0;
}
async function oggBitti(oku: Oku, boy: number): Promise<boolean> {
  const b = await oku(Math.max(0, boy - 66000), 66000);
  for (let k = b.length - 27; k >= 0; k--) if (b[k] === 0x4f && yazi(b, k, 4) === 'OggS' && b[k + 4] === 0) return (b[k + 5]! & 4) !== 0;
  return false;
}
const sn = (x: number): string => x.toFixed(1).replace('.', ',');

export async function sesiAc(kaynak: string, hedef: string, projeOrani: number, mainKlasor: string, iptal?: AbortSignal): Promise<AcilanSes | null> {
  return bayrakla(kaynak, async (oku, boy) => {
    let bas = await oku(0, 256 * 1024);
    const tur = turBul(bas);
    let is: CozucuIsi | null = null, pcm: Pcm | null = null, kanal = 2, oranPcm = 0, akis: CozucuGirdisi['paketler'], ayar: (oran: number) => AkisAyari, basSn = 0, eksik: string | null = null, beklenen = 0;
    if (tur === 'mp4') {
      const m = await mp4Ac(oku, boy), iz = m.izler.find(i => i.tur === 'ses' && i.paketler.length);
      if (!iz) return null;
      const c = mp4Codec(iz);
      kanal = iz.kanal || 2; pcm = iz.pcm; oranPcm = iz.oran || iz.zaman;
      if (!c && !(pcm && kanal <= 8 && oranPcm >= 8000 && oranPcm <= 384000)) throw new KullaniciHatasi('sesTuru', `Bu dosyanın ses türü (${KOD_ADI[iz.kod] ?? iz.kod}) açılamıyor. Sesi WAV olarak ekle.`);
      if (iz.gecikmeSn > 24 * 3600) throw new KullaniciHatasi('bozuk', 'Dosyadaki süre bilgisi bozuk.');
      if (c) is = { tur: 'paket', codec: c.codec, oran: oranPcm, kanal, tanim: c.tanim };
      basSn = iz.gecikmeSn;
      if (pcm) beklenen = Math.round(iz.sure * oranPcm / iz.zaman) - bosluklar(iz, oranPcm).reduce((t, x) => t + x.boy, 0);
      if (m.yarim) eksik = 'sonu yok. Okunabilen bölüm eklendi; dosyanın tamamını bulup yeniden ekle.';
      const boyu = Math.min(iz.sure - iz.sunumBas, iz.sunumSure ?? Infinity);
      akis = paketler(oku, iz);
      ayar = oran => ({ at: Math.round(iz.sunumBas * oran / iz.zaman), enCok: boyu > 0 ? Math.round(boyu * oran / iz.zaman) : Infinity, bosluklar: bosluklar(iz, oran) });
    } else if (tur === 'mp3' || tur === 'flac' || tur === 'ogg') {
      if (boy > EN_COK_DOSYA) throw new KullaniciHatasi('buyuk', 'Bu ses dosyası çok büyük. WAV yapıp ekle.');
      if (tur === 'mp3') bas = await mp3Basi(oku);
      const oran = dosyaOrani(tur, bas);
      if (!oran || oran < 8000 || oran > 384000) throw new KullaniciHatasi('bozuk', 'Bu ses dosyası okunamadı, bozuk olabilir.');
      is = { tur: 'dosya', oran, boy };
      beklenen = bildirilenKare(tur, bas);
      if (tur === 'ogg' && !await oggBitti(oku, boy)) eksik = 'sonu eksik olabilir. Dinleyip denetle.';
      akis = (async function* () { for (let k = 0; k < boy;) { const veri = await oku(k, 8 * DILIM); if (!veri.length) break; k += veri.length; yield { boylar: [veri.length], veri }; } })();
      ayar = () => ({ at: 0, enCok: Infinity });
    } else throw new KullaniciHatasi('tur', 'Bu dosya türü açılamıyor. WAV, MP3, FLAC, M4A, OGG ya da MP4 ekle.');
    const w = await WavYazici.ac(hedef, projeOrani), h = new SesHedefi(w, projeOrani, ayar);
    try {
      const yaz: CozucuGirdisi['yaz'] = (v, k, o) => { birakildiMi(iptal); return h.yaz(v, k, o); };
      birakildiMi(iptal);
      if (is) await coz({ is, paketler: akis, yaz, iptal }, mainKlasor); else await pcmCoz(pcm!, kanal, oranPcm, akis, yaz);
      await h.bitir();
      if (!w.kare) throw new KullaniciHatasi('bos', 'Bu dosyada ses bulunamadı.');
      if (beklenen && h.cozulen < beklenen - h.kaynakOran / 10) eksik = `${sn(beklenen / h.kaynakOran)} saniyelik dosyanın ${sn(h.cozulen / h.kaynakOran)} saniyesi okunabildi. Dosyanın tamamını bulup yeniden ekle.`;
      return { ...await w.bitir(iptal), basSn, eksik };
    } catch (e) {
      await w.vazgec();
      if (e instanceof KullaniciHatasi || (e as NodeJS.ErrnoException).code) throw e;
      console.error('Ses çözülemedi:', e);
      throw new KullaniciHatasi('cozulemedi', 'Bu dosyanın sesi çözülemedi. Dosya bozuk olabilir; WAV yapıp eklemeyi dene.');
    }
  });
}

export async function mp4Ac(oku: Oku, boy: number): Promise<Mp4> {
  try { return await mp4Oku(oku, boy); }
  catch (e) { if (e instanceof Mp4Hatasi || e instanceof RangeError) throw new KullaniciHatasi('mp4', `Bu MP4 açılamadı: ${e instanceof RangeError ? 'dosya bozuk' : e.message}.`); throw e; }
}
