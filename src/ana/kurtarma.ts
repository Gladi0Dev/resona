import fs from 'node:fs';
import path from 'node:path';
import { crc32 } from 'node:zlib';
import type { Kimlik, Medya, Proje } from '../ortak/proje.ts';
import { crcSatiriOku, dosyaOzeti, kayitGunluguOku, muhurle, satirlar, WavDosya, type KayitGunlugu, type KurtarmaSonucu } from '../cekirdek/wavDosya.ts';
import { DEPO_BAYT, wavBasligiYaz } from '../cekirdek/wav.ts';
import { kayitDizini } from './niyet.ts';

const GUNLUK = '.gunluk.jsonl', PARCA = 1 << 20, EN_COK_BLOK = 128 * 1024 * 1024, EN_COK_GUNLUK = 256 * 1024 * 1024, EN_COK_BOSLUK_SN = 600;
const KIMLIK_BASI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\.|$)/;
const nefes = (): Promise<void> => new Promise(c => setImmediate(c));

export interface KayitDosyasi { id: Kimlik; wav: string; gunluk: string; yedekte: boolean }
export interface AcikDosya extends KayitDosyasi { g: KayitGunlugu; basKare: number; birlesmis: boolean; son: number }

export function kayitDosyalari(klasor: string, yedek: string | null): Map<Kimlik, KayitDosyasi[]> {
  const m = new Map<Kimlik, KayitDosyasi[]>();
  for (const [dizin, yedekte] of [[kayitDizini(klasor), false], [yedek, true]] as const) {
    if (dizin === null) continue;
    let l: string[];
    try { l = fs.readdirSync(dizin); } catch { continue; }
    const var_ = new Set(l);
    for (const a of l) {
      const id = a.endsWith(GUNLUK) ? KIMLIK_BASI.exec(a)?.[0] : undefined, wav = `${a.slice(0, -GUNLUK.length)}.wav`;
      if (id === undefined || !var_.has(wav)) continue;
      const d = m.get(id) ?? [];
      d.push({ id, wav: path.join(dizin, wav), gunluk: path.join(dizin, a), yedekte });
      m.set(id, d);
    }
  }
  return m;
}
export function bilinenKayitlar(p: Proje): Map<Kimlik, Medya> {
  const m = new Map<Kimlik, Medya>();
  for (const x of p.medya) {
    const a = x.konum.tur === 'proje' ? KIMLIK_BASI.exec(path.basename(x.konum.yol))?.[0] : undefined, k = x.uretim?.islem === 'kurtarma' ? x.uretim.param['kayit'] : null, b = typeof k === 'string' ? KIMLIK_BASI.exec(k)?.[0] : undefined;
    if (a) m.set(a, x);
    if (b) m.set(b, x);
  }
  return m;
}

export function gunluguAc(d: KayitDosyasi): AcikDosya | null {
  let b: Uint8Array;
  try { if (fs.statSync(d.gunluk).size > EN_COK_GUNLUK) return null; b = fs.readFileSync(d.gunluk); } catch { return null; }
  const g = kayitGunluguOku(b);
  if (!g.basla) return null;
  let basKare = 0, birlesmis = false, ilk = true;
  for (const s of satirlar(b)) {
    if (!ilk && !g.bitti) break;
    const x = s.tam ? crcSatiriOku(s.satir) as Record<string, unknown> | undefined : undefined;
    if (!x) break;
    if (ilk) { const k = x['basKare']; if (typeof k === 'number' && Number.isSafeInteger(k) && k >= 0) basKare = k; ilk = false; } else if (x['tur'] === 'bitti') birlesmis = typeof x['birlesik'] === 'string';
  }
  const son = g.bloklar.at(-1), blok = DEPO_BAYT[g.basla.depo] * g.basla.kanal;
  return { ...d, g, basKare, birlesmis, son: basKare + (son ? Math.floor((son.bas + son.bayt) / blok) : 0) };
}

interface Bolum { d: AcikDosya; bas: number; son: number }
async function dogrula(d: AcikDosya): Promise<Bolum | null> {
  const { depo, kanal, veriBas } = d.g.basla!, blok = DEPO_BAYT[depo] * kanal, f = await fs.promises.open(d.wav, 'r');
  let bayt = 0;
  try {
    const boy = (await f.stat()).size, t = Buffer.allocUnsafe(PARCA);
    for (const b of d.g.bloklar) {
      if (b.bayt > EN_COK_BLOK || veriBas + b.bas + b.bayt > boy) break;
      let crc = 0, n = 0;
      while (n < b.bayt) { const { bytesRead } = await f.read(t, 0, Math.min(PARCA, b.bayt - n), veriBas + b.bas + n); if (!bytesRead) break; crc = crc32(t.subarray(0, bytesRead), crc); n += bytesRead; }
      if (n !== b.bayt || crc.toString(16).padStart(8, '0') !== b.crc.toLowerCase()) break;
      bayt = b.bas + b.bayt;
    }
  } catch (e) { console.error('Kayıt parçası okunamadı:', path.basename(d.wav), (e as NodeJS.ErrnoException).code); } finally { await f.close(); }
  const kare = Math.floor(bayt / blok);
  return kare ? { d, bas: d.basKare, son: d.basKare + kare } : null;
}
function sonraki(l: Bolum[], n: number): Bolum | null {
  let v: Bolum | null = null, y: Bolum | null = null;
  for (const b of l) { if (b.bas <= n) { if (b.son > n && (!v || b.son > v.son)) v = b; } else if (!y || b.bas < y.bas) y = b; }
  return v ?? y;
}
const kapsar = (l: Bolum[], son: number): boolean => { for (let n = 0; n < son;) { const b = sonraki(l, n); if (!b || b.bas > n) return false; n = b.son; } return true; };

export interface Toplanan { s: KurtarmaSonucu; yeni: boolean; tam: boolean }
export async function kayitTopla(dosyalar: KayitDosyasi[], hedef: string): Promise<Toplanan | null> {
  const l = dosyalar.map(gunluguAc).filter(d => d !== null), son = Math.max(0, ...l.map(d => d.son));
  const bosluk = (kare: number, ek: { bas: number; boy: number }[]): { bas: number; boy: number }[] => {
    const h = [...ek, ...l.flatMap(d => d.g.bosluklar.map(b => ({ bas: b.bas + d.basKare, boy: b.boy })))].filter(b => b.bas < kare && b.boy > 0).sort((a, b) => a.bas - b.bas), c: { bas: number; boy: number }[] = [];
    for (const b of h) { const o = c.at(-1), s = Math.min(kare, b.bas + b.boy); if (o && b.bas <= o.bas + o.boy) o.boy = Math.max(o.boy, s - o.bas); else c.push({ bas: b.bas, boy: s - b.bas }); }
    return c;
  };
  for (const d of [...l].sort((a, b) => Number(a.yedekte) - Number(b.yedekte) || b.son - a.son)) {
    if (!d.g.bitti || d.birlesmis || d.basKare || d.g.bitti.kare < son || !d.g.bitti.kare) continue;
    try {
      const oz = await dosyaOzeti(d.wav);
      if (oz.sha256 !== d.g.bitti.sha256) continue;
      const w = await WavDosya.ac(d.wav), { kare, oran, kanal, depo } = w.bilgi;
      w.kapat();
      if (kare !== d.g.bitti.kare) continue;
      let yol = d.wav;
      if (d.yedekte) {
        try { await fs.promises.copyFile(d.wav, hedef, fs.constants.COPYFILE_EXCL); await bosalt(hedef); if ((await dosyaOzeti(hedef)).sha256 !== oz.sha256) throw new Error('kopya asılıyla aynı değil'); } catch (e) { derlemeyiSil(hedef); throw e; }
        yol = hedef;
      }
      muhurle(yol);
      return { s: { yol, kare, oran, kanal, depo, ...oz, bosluklar: bosluk(kare, []), dogrulanmayanKare: 0 }, yeni: d.yedekte, tam: !d.yedekte };
    } catch (e) { console.error('Kayıt dosyası okunamadı:', path.basename(d.wav), e); }
  }
  const ilk = l[0]?.g.basla, ayni = l.filter(d => d.g.basla!.oran === ilk!.oran && d.g.basla!.kanal === ilk!.kanal && d.g.basla!.depo === ilk!.depo), b: Bolum[] = [];
  for (const yedekte of [false, true]) if (!yedekte || !kapsar(b, son)) for (const d of ayni) if (d.yedekte === yedekte) { const x = await dogrula(d); if (x) b.push(x); }
  if (!ilk || !b.length) return null;
  const { oran, kanal, depo } = ilk, blok = DEPO_BAYT[depo] * kanal, baslik = wavBasligiYaz({ oran, kanal, depo, kare: 0 }), kayip: { bas: number; boy: number }[] = [];
  const c = await fs.promises.open(hedef, 'wx'), acik = new Map<string, fs.promises.FileHandle>();
  let n = 0, tamam = false;
  try {
    const yaz = async (v: Uint8Array, konum: number): Promise<void> => { for (let o = 0; o < v.length;) o += (await c.write(v, o, v.length - o, konum + o)).bytesWritten; };
    const t = Buffer.allocUnsafe(PARCA - PARCA % blok), sifir = new Uint8Array(t.length);
    for (let x = sonraki(b, 0); x; x = sonraki(b, n)) {
      if (x.bas > n) {
        if (x.bas - n > EN_COK_BOSLUK_SN * oran) break;
        kayip.push({ bas: n, boy: x.bas - n });
        for (; n < x.bas;) { const m = Math.min(sifir.length / blok, x.bas - n); await yaz(sifir.subarray(0, m * blok), baslik.length + n * blok); n += m; }
      }
      let f = acik.get(x.d.wav);
      if (!f) acik.set(x.d.wav, f = await fs.promises.open(x.d.wav, 'r'));
      while (n < x.son) {
        const m = Math.min(t.length / blok, x.son - n), yer = x.d.g.basla!.veriBas + (n - x.bas) * blok;
        for (let o = 0; o < m * blok;) { const { bytesRead } = await f.read(t, o, m * blok - o, yer + o); if (!bytesRead) throw new Error('kayıt parçası okunurken kısaldı'); o += bytesRead; }
        await yaz(t.subarray(0, m * blok), baslik.length + n * blok);
        n += m;
      }
      await nefes();
    }
    if (n) {
      if (n * blok % 2) await yaz(new Uint8Array(1), baslik.length + n * blok);
      await yaz(wavBasligiYaz({ oran, kanal, depo, kare: n }), 0);
      await c.sync();
      tamam = true;
    }
  } finally {
    await c.close();
    for (const f of acik.values()) await f.close();
    if (!tamam) derlemeyiSil(hedef);
  }
  if (!tamam) return null;
  const oz = await dosyaOzeti(hedef);
  muhurle(hedef);
  return { s: { yol: hedef, kare: n, oran, kanal, depo, ...oz, bosluklar: bosluk(n, kayip), dogrulanmayanKare: 0 }, yeni: true, tam: false };
}
export function derlemeyiSil(yol: string): void { try { fs.chmodSync(yol, 0o666); fs.unlinkSync(yol); } catch { } }
async function bosalt(yol: string): Promise<void> { await fs.promises.chmod(yol, 0o666); const f = await fs.promises.open(yol, 'r+'); try { await f.sync(); } finally { await f.close(); } }

export const fazlasiVar = (dosyalar: KayitDosyasi[], kare: number): boolean => dosyalar.filter(d => !d.wav.endsWith('.kopya.wav')).length > 1 && dosyalar.some(d => { const a = gunluguAc(d); return a !== null && a.son > kare; });

export function yedekSil(yedek: string | null, id: Kimlik): void {
  if (yedek === null || !KIMLIK_BASI.test(id)) return;
  let l: string[];
  try { l = fs.readdirSync(yedek); } catch { return; }
  for (const a of l) if (a.startsWith(`${id}.`)) try { const y = path.join(yedek, a); fs.chmodSync(y, 0o666); fs.unlinkSync(y); } catch (e) { console.error('Yedek kopya silinemedi:', (e as NodeJS.ErrnoException).code); }
}
