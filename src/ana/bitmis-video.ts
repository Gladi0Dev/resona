import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ornekCoz, wavBasligiOku } from '../cekirdek/wav.ts';
import { AkisCevirici } from './akis-cevirici.ts';
import { KullaniciHatasi } from './ipc.ts';
import { kodla } from './kodlayici.ts';
import { bayrakla, ozet } from './medya.ts';
import { Mp4Hatasi } from './mp4.ts';
import { kaynakOku } from './mp4-tablo.ts';
import { planla, sec, videoDenetle, videoYaz, type SesAkisi } from './mp4-yaz.ts';

export interface VideoGirdisi {
  kaynak: string; hedef: string; mainKlasor: string; projeOrani: number; bas: number; araKat?: number; iptal: AbortSignal;
  miks(yol: string, bas: number, son: number, ilerle: (oran: number) => void): Promise<{ tamam: boolean; kod?: string }>;
  ilerle(oran: number): void;
}
export interface VideoSonucu { notlar: string[]; tepe: number; kirpilan: number }

export const AAC_BIT = 192000;
const PAY = 50e6, ESKI_MS = 10 * 60_000, OKUMA = 65536, GECICI = /^\.{1,2}resona-[0-9a-f]{8}\.(yarim|ses|aac|ses\.[0-9a-f]{8}\.yarim)$/;
export const sesOrani = (projeOrani: number): number => projeOrani % 44100 === 0 ? 44100 : 48000;
const geciciSil = (y: string): Promise<void> => fs.promises.rm(y, { force: true, recursive: true, maxRetries: 5, retryDelay: 40 }).catch(() => {});
const vazgecildi = (): KullaniciHatasi => new KullaniciHatasi('vazgecildi', 'Vazgeçildi.');

export async function hedefDenetle(hedef: string, medyaKlasoru: string, kaynak: string, sha256: string | null): Promise<void> {
  const gercek = (y: string): Promise<string> => fs.promises.realpath(y).catch(() => path.resolve(y)), klasor = await gercek(path.dirname(hedef)), g = path.relative(await gercek(medyaKlasoru), path.join(klasor, path.basename(hedef)));
  if (!g.startsWith('..') && !path.isAbsolute(g)) throw new KullaniciHatasi('hedef', 'Projenin medya klasörüne yazılamaz. Başka bir klasör seç.');
  const s = await fs.promises.stat(hedef, { bigint: true }).catch(() => null);
  if (!s) return;
  if (!s.isFile()) throw new KullaniciHatasi('hedef', 'Bu adda bir klasör var. Başka bir ad ver.');
  const k = await fs.promises.stat(kaynak, { bigint: true });
  if ((s.ino === k.ino && s.dev === k.dev) || (s.size === k.size && sha256 !== null && (await ozet(hedef)).sha256 === sha256)) throw new KullaniciHatasi('ozgun', 'Seçtiğin dosya videonun özgün hâli. Üstüne yazılmaz; başka bir ad ver.');
}

async function eskileriSil(klasor: string): Promise<void> {
  try {
    for (const a of await fs.promises.readdir(klasor)) if (GECICI.test(a)) {
      const y = path.join(klasor, a), s = await fs.promises.lstat(y);
      if (s.isFile() && Date.now() - s.mtimeMs > ESKI_MS) await fs.promises.unlink(y).catch(() => {});
    }
  } catch { }
}
async function yerDenetle(klasor: string, gereken: number): Promise<void> {
  const d = await fs.promises.statfs(klasor);
  if (d.bavail * d.bsize < gereken + PAY) throw new KullaniciHatasi('yerYok', `Bitmiş video için diskte yaklaşık ${Math.max(0.1, (gereken + PAY) / 1e9).toFixed(1).replace('.', ',')} GB boş yer gerekiyor. Yer aç ya da başka bir disk seç.`);
}
async function yerineKoy(gecici: string, hedef: string): Promise<void> {
  for (let i = 0; ; i++) try { return await fs.promises.rename(gecici, hedef); } catch (e) {
    if (i >= 4 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    await new Promise(c => setTimeout(c, 250));
  }
}

async function* sesAkisi(yol: string, oran: number, bosluk: number, kare: number, s: VideoSonucu, ilerle: (oran: number) => void): AsyncGenerator<Float32Array> {
  const d = await fs.promises.open(yol, 'r');
  try {
    const oku = async (konum: number, n: number): Promise<Uint8Array> => { const t = new Uint8Array(n); let o = 0; while (o < n) { const { bytesRead } = await d.read(t, o, n - o, konum + o); if (!bytesRead) break; o += bytesRead; } return t.subarray(0, o); };
    const w = await wavBasligiOku(oku, (await d.stat()).size), c = new AkisCevirici(w.kanal, w.oran, oran);
    let verilen = 0;
    const kes = (v: Float32Array): Float32Array => {
      const x = v.subarray(0, Math.max(0, kare - verilen) * w.kanal);
      verilen += x.length / w.kanal;
      for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]!); if (a > s.tepe) s.tepe = a; if (a > 1) s.kirpilan++; }
      return x;
    };
    for (let n = bosluk; n > 0; n -= OKUMA) { const v = kes(c.ekle(new Float32Array(Math.min(n, OKUMA) * w.kanal))); if (v.length) yield v; }
    for (let k = 0; k < w.kare; k += OKUMA) {
      const n = Math.min(OKUMA, w.kare - k), b = await oku(w.veriBas + k * w.blok, n * w.blok), v = new Float32Array(n * w.kanal);
      if (b.length !== n * w.blok) throw new Error('miks dosyası eksik');
      ornekCoz(b, w.depo, w.kanal, v);
      const x = kes(c.ekle(v));
      if (x.length) yield x;
      ilerle((k + n) / w.kare);
    }
    const son = kes(c.son());
    if (son.length) yield son;
    while (verilen < kare) yield kes(new Float32Array(Math.min(OKUMA, kare - verilen) * w.kanal));
  } finally { await d.close(); }
}

export async function bitmisVideo(g: VideoGirdisi): Promise<VideoSonucu> {
  const klasor = path.dirname(g.hedef), taban = path.join(klasor, `.resona-${randomBytes(4).toString('hex')}`), wav = `${taban}.ses`, aac = `${taban}.aac`, cikti = `${taban}.yarim`, sonuc: VideoSonucu = { notlar: [], tepe: 0, kirpilan: 0 };
  const dur = (): void => { if (g.iptal.aborted) throw vazgecildi(); };
  let son = 0, sonMs = 0, taban0 = 0;
  const ilerle = (pay: number) => (oran: number): void => { const v = taban0 + pay * Math.min(1, oran), s = performance.now(); if (v > son && (s - sonMs > 100 || v >= 1)) { son = v; sonMs = s; g.ilerle(v); } };
  try {
    return await bayrakla(g.kaynak, async (oku, boy) => {
      const k = await kaynakOku(oku, boy), s = sec(k), oran = sesOrani(g.projeOrani), kare = Math.round(s.sureSn * oran), uzunluk = Math.round(s.sureSn * g.projeOrani), bosluk = Math.max(0, -g.bas), aacBoyu = s.sureSn * AAC_BIT / 8 + 8192;
      if (!(kare > 0)) throw new Mp4Hatasi('görüntünün süresi okunamadı');
      await eskileriSil(klasor);
      await yerDenetle(klasor, aacBoyu + Math.max(uzunluk * 8 * (g.araKat ?? 1), boy + aacBoyu));
      const isler = [s.sureSn / 250, s.sureSn / 250, boy / 400e6, boy / 800e6], toplam = isler.reduce((a, b) => a + b, 0), pay = isler.map(x => x / toplam);
      const bas = Math.max(0, g.bas), m = await g.miks(wav, bas, Math.max(bas + 1, g.bas + uzunluk), ilerle(pay[0]!));
      dur();
      if (!m.tamam) throw m.kod === 'ENOSPC' ? new KullaniciHatasi('yerYok', 'Diskte yer kalmadı. Video yazılmadı.') : new KullaniciHatasi('miks', 'Ses hazırlanamadı, video yazılmadı. Bir daha dene.');
      taban0 += pay[0]!;
      const boylar: number[] = [], a = await fs.promises.open(aac, 'wx');
      let kod: { tanim: Uint8Array; atla: number };
      try {
        let yer = 0;
        kod = await kodla({ is: { oran, kanal: 2, bit: AAC_BIT }, ses: sesAkisi(wav, oran, bosluk, kare, sonuc, ilerle(pay[1]!)), iptal: g.iptal, yaz: async (b, v) => { dur(); for (const x of b) boylar.push(x); const y = yer; yer += v.length; await tamYaz(a, v, y); } }, g.mainKlasor);
      } finally { await a.close(); }
      await geciciSil(wav);
      taban0 += pay[1]!;
      const ses: SesAkisi = { oran, kanal: 2, bit: AAC_BIT, kare, boylar, ...kod }, plan = planla(k, s, ses), c = await fs.promises.open(cikti, 'wx+');
      try {
        const ozetler = await bayrakla(aac, aacOku => videoYaz(plan, oku, aacOku, (v, konum) => tamYaz(c, v, konum), ilerle(pay[2]!), dur));
        await c.sync();
        taban0 += pay[2]!;
        await videoDenetle(plan, ozetler, async (konum, n) => { const t = new Uint8Array(Math.max(0, Math.min(n, plan.boy - konum))); let o = 0; while (o < t.length) { const { bytesRead } = await c.read(t, o, t.length - o, konum + o); if (!bytesRead) break; o += bytesRead; } return t.subarray(0, o); }, (await c.stat()).size, ilerle(pay[3]!), dur);
      } finally { await c.close(); }
      dur();
      await yerineKoy(cikti, g.hedef);
      sonuc.notlar = s.gidenler;
      return sonuc;
    });
  } catch (e) {
    if (g.iptal.aborted) throw vazgecildi();
    if (e instanceof Mp4Hatasi || e instanceof RangeError) { console.error('Bitmiş video:', e); throw new KullaniciHatasi('mp4', `Bitmiş video yapılamadı: ${e instanceof RangeError ? 'videonun içindekiler tablosu bozuk' : e.message}.`); }
    throw e;
  } finally { for (const y of [wav, aac, cikti]) await geciciSil(y); }
}
async function tamYaz(d: fs.promises.FileHandle, v: Uint8Array, konum: number): Promise<void> {
  for (let o = 0; o < v.length;) o += (await d.write(v, o, v.length - o, konum + o)).bytesWritten;
}
