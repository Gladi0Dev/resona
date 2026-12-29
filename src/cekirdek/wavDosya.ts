import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { crc32 } from 'node:zlib';
import type { Kimlik, Medya, Proje } from '../ortak/proje.ts';
import { tepeSorgu, TepeUretici, type TepePiramidi } from './tepe.ts';
import { eskiAdlar } from './yol.ts';
import { DEPO_BAYT, ornekCoz, wavBasligiOku, wavBasligiYaz, type Depo, type WavBilgisi } from './wav.ts';

const PARCA = 1 << 20;
const bekle = (): Promise<void> => new Promise(r => setImmediate(r));
function tamOku(fd: number, konum: number, boy: number): Uint8Array {
  const b = new Uint8Array(Math.max(0, boy));
  let n = 0;
  while (n < b.length) { const k = fs.readSync(fd, b, n, b.length - n, konum + n); if (!k) break; n += k; }
  return b.subarray(0, n);
}
function tamYaz(fd: number, b: Uint8Array, konum: number): void {
  for (let n = 0; n < b.length;) n += fs.writeSync(fd, b, n, b.length - n, konum + n);
}

export async function dosyaOzeti(yol: string): Promise<{ sha256: string; boy: number }> {
  const h = createHash('sha256');
  let boy = 0;
  for await (const p of fs.createReadStream(yol, { highWaterMark: PARCA })) { h.update(p as Buffer); boy += (p as Buffer).length; }
  return { sha256: h.digest('hex'), boy };
}
export const muhurle = (yol: string): void => fs.chmodSync(yol, 0o444);

export class WavDosya {
  readonly bilgi: WavBilgisi;
  private fd: number;
  private constructor(fd: number, bilgi: WavBilgisi) { this.fd = fd; this.bilgi = bilgi; }
  static async ac(yol: string): Promise<WavDosya> {
    const fd = fs.openSync(yol, 'r');
    try { return new WavDosya(fd, await wavBasligiOku(async (k, n) => tamOku(fd, k, n), fs.fstatSync(fd).size)); } catch (h) { fs.closeSync(fd); throw h; }
  }
  oku(bas: number, kare: number): Float32Array {
    const { kanal, blok, depo, veriBas, kare: toplam } = this.bilgi, c = new Float32Array(kare * kanal), a = Math.max(0, bas), b = Math.min(toplam, bas + kare);
    if (b > a) ornekCoz(tamOku(this.fd, veriBas + a * blok, (b - a) * blok), depo, kanal, c.subarray((a - bas) * kanal));
    return c;
  }
  kanal(k: number, bas: number, son: number): Float32Array {
    const n = this.bilgi.kanal, x = this.oku(bas, son - bas);
    if (n === 1) return x;
    const c = new Float32Array(son - bas);
    for (let i = 0; i < c.length; i++) c[i] = x[i * n + k]!;
    return c;
  }
  tepeler(t: TepePiramidi, kanal: number, bas: number, son: number, sutun: number): Float32Array { return tepeSorgu(t, kanal, bas, son, sutun, (k, a, b) => this.kanal(k, a, b)); }
  async tepeUret(): Promise<TepePiramidi> {
    const u = new TepeUretici(this.bilgi.kanal, this.bilgi.kare), adim = Math.max(1, Math.floor(PARCA / this.bilgi.blok));
    for (let k = 0; k < this.bilgi.kare; k += adim) { u.ekle(this.oku(k, Math.min(adim, this.bilgi.kare - k))); await bekle(); }
    return u.bitir();
  }
  kapat(): void { if (this.fd >= 0) fs.closeSync(this.fd); this.fd = -1; }
}

export interface KayitGunlugu {
  basla: { oran: number; kanal: number; depo: Depo; veriBas: number } | null;
  bloklar: { bas: number; bayt: number; crc: string }[];
  bosluklar: { bas: number; boy: number }[];
  bitti: { kare: number; sha256: string } | null;
  bozukSatir: number | null;
}
const sayiMi = (x: unknown, ust = 2 ** 53 - 1): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 && x <= ust;

export function crcSatiri(x: unknown): string { const j = JSON.stringify(x); return `${crc32(j).toString(16).padStart(8, '0')} ${j}\n`; }
export function crcSatiriOku(s: Uint8Array): unknown {
  if (s.length < 10 || s[8] !== 32) return undefined;
  const j = s.subarray(9), ozet = String.fromCharCode(...s.subarray(0, 8));
  if (!/^[0-9a-f]{8}$/.test(ozet) || Number.parseInt(ozet, 16) !== crc32(j)) return undefined;
  try { return JSON.parse(eskiAdlar(new TextDecoder('utf-8', { fatal: true }).decode(j))); } catch { return undefined; }
}
export function* satirlar(b: Uint8Array): Generator<{ satir: Uint8Array; tam: boolean; son: number }> {
  for (let a = 0; a < b.length;) { const n = b.indexOf(10, a), son = n < 0 ? b.length : n + 1; yield { satir: b.subarray(a, n < 0 ? son : n), tam: n >= 0, son }; a = son; }
}

export function kayitGunluguOku(b: Uint8Array): KayitGunlugu {
  const g: KayitGunlugu = { basla: null, bloklar: [], bosluklar: [], bitti: null, bozukSatir: null };
  let no = 0, konum = 0;
  for (const s of satirlar(b)) {
    no++;
    const x = s.tam ? crcSatiriOku(s.satir) as Record<string, unknown> | null | undefined : undefined;
    let iyi = typeof x === 'object' && x !== null;
    if (iyi) {
      const { tur } = x!;
      if (no === 1) {
        iyi = tur === 'basla' && sayiMi(x!['oran'], 384000) && x!['oran'] >= 8000 && sayiMi(x!['kanal'], 64) && x!['kanal'] >= 1 && typeof x!['depo'] === 'string' && Object.hasOwn(DEPO_BAYT, x!['depo']) && sayiMi(x!['veriBas'], 1 << 20);
        if (iyi) g.basla = { oran: x!['oran'] as number, kanal: x!['kanal'] as number, depo: x!['depo'] as Depo, veriBas: x!['veriBas'] as number };
      } else if (tur === 'blok') {
        iyi = x!['bas'] === konum && sayiMi(x!['bayt'], 1 << 30) && typeof x!['crc'] === 'string';
        if (iyi) { g.bloklar.push({ bas: konum, bayt: x!['bayt'] as number, crc: x!['crc'] as string }); konum += x!['bayt'] as number; }
      } else if (tur === 'bosluk') { iyi = sayiMi(x!['bas']) && sayiMi(x!['boy']); if (iyi) g.bosluklar.push({ bas: x!['bas'] as number, boy: x!['boy'] as number }); }
      else if (tur === 'bitti') { iyi = sayiMi(x!['kare']) && typeof x!['sha256'] === 'string'; if (iyi) g.bitti = { kare: x!['kare'] as number, sha256: x!['sha256'] as string }; }
    }
    if (!iyi) { g.bozukSatir = no; break; }
  }
  return g;
}

export interface KurtarmaSonucu {
  yol: string; kare: number; oran: number; kanal: number; depo: Depo; boy: number; sha256: string; bosluklar: { bas: number; boy: number }[];
  dogrulanmayanKare: number;
}
export async function kayitKurtar(wavYolu: string, gunlukYolu: string, hedef: string): Promise<KurtarmaSonucu | null> {
  const g = kayitGunluguOku(fs.readFileSync(gunlukYolu));
  if (!g.basla) return null;
  const { oran, kanal, depo, veriBas } = g.basla, blok = DEPO_BAYT[depo] * kanal, kaynak = fs.openSync(wavYolu, 'r');
  let cikis = -1;
  try {
    const dosyaBoyu = fs.fstatSync(kaynak).size, baslik = wavBasligiYaz({ oran, kanal, depo, kare: 0 });
    cikis = fs.openSync(hedef, 'wx+');
    let bayt = 0;
    for (const b of g.bloklar) {
      if (veriBas + b.bas + b.bayt > dosyaBoyu) break;
      let crc = 0;
      for (let k = 0; k < b.bayt; k += PARCA) {
        const p = tamOku(kaynak, veriBas + b.bas + k, Math.min(PARCA, b.bayt - k));
        crc = crc32(p, crc); tamYaz(cikis, p, baslik.length + b.bas + k);
      }
      if (crc.toString(16).padStart(8, '0') !== b.crc.toLowerCase()) break;
      bayt += b.bayt;
      await bekle();
    }
    const kare = Math.floor(bayt / blok);
    if (!kare) { fs.closeSync(cikis); cikis = -1; fs.rmSync(hedef); return null; }
    fs.ftruncateSync(cikis, baslik.length + kare * blok);
    if (kare * blok % 2) tamYaz(cikis, new Uint8Array(1), baslik.length + kare * blok);
    tamYaz(cikis, wavBasligiYaz({ oran, kanal, depo, kare }), 0);
    fs.fsyncSync(cikis); fs.closeSync(cikis); cikis = -1;
    const o = await dosyaOzeti(hedef);
    muhurle(hedef);
    return { yol: hedef, kare, oran, kanal, depo, ...o, bosluklar: g.bosluklar.filter(b => b.bas < kare).map(b => ({ bas: b.bas, boy: Math.min(b.boy, kare - b.bas) })),
      dogrulanmayanKare: Math.max(0, Math.floor((dosyaBoyu - veriBas) / blok) - kare) };
  } catch (h) {
    if (cikis >= 0) { fs.closeSync(cikis); fs.rmSync(hedef, { force: true }); }
    throw h;
  } finally { fs.closeSync(kaynak); }
}

export function kurtarmaMedyasi(id: Kimlik, kaynakKayit: Kimlik, s: KurtarmaSonucu, ad: string, zaman: string): Medya {
  return { id, ad, konum: { tur: 'proje', yol: `medya/kayit/${path.basename(s.yol)}` }, boy: s.boy, sha256: s.sha256, tur: 'kayit',
    ses: { oran: s.oran, kanal: s.kanal, ornekSayisi: s.kare, depo: s.depo }, kayit: { zaman, olculenOran: null, bosluklar: s.bosluklar, yarim: true },
    uretim: { islem: 'kurtarma', kaynaklar: [], param: { kayit: kaynakKayit } } };
}
export function sahipsizKayitlar(klasor: string, p: Proje): { kayit: Kimlik; wav: string; gunluk: string; bitti: KayitGunlugu['bitti'] }[] {
  const yer = path.join(klasor, 'medya', 'kayit'), bilinen = new Set<string>();
  for (const m of p.medya) { if (m.konum.tur === 'proje') bilinen.add(path.basename(m.konum.yol)); const k = m.uretim?.islem === 'kurtarma' ? m.uretim.param['kayit'] : null; if (typeof k === 'string') bilinen.add(`${k}.wav`); }
  if (!fs.existsSync(yer)) return [];
  return fs.readdirSync(yer).filter(a => a.endsWith('.gunluk.jsonl')).flatMap(a => {
    const kayit = a.slice(0, -'.gunluk.jsonl'.length), wav = path.join(yer, `${kayit}.wav`), gunluk = path.join(yer, a);
    return bilinen.has(`${kayit}.wav`) || !fs.existsSync(wav) ? [] : [{ kayit, wav, gunluk, bitti: kayitGunluguOku(fs.readFileSync(gunluk)).bitti }];
  });
}
