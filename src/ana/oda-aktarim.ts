import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { ODA_SINIR, type OdaDosyaTuru, type OdaHatasi, type UyeKimligi } from '../ortak/oda.ts';
import { parcaAc, parcaAraligi, parcaSayisi, parcaSifrele, YANIT, type OdaAnahtarlari } from '../cekirdek/oda.ts';
import { Durduruldu, type OdaAgi } from './oda-ag.ts';
import type { Gelen, Giden } from './oda-dosya.ts';

const DILIM = 1024 * 1024, UCUSTA = 2, PARCA_DENEME = 3;
async function oku(d: fs.promises.FileHandle, bas: number, boy: number): Promise<Buffer> {
  const b = Buffer.allocUnsafe(boy);
  let n = 0;
  while (n < boy) { const { bytesRead } = await d.read(b, n, boy - n, bas + n); if (!bytesRead) break; n += bytesRead; }
  return b.subarray(0, n);
}
export async function dosyaOzetle(yol: string, iptal: AbortSignal): Promise<{ boy: number; sha256: string; parcalar: string[] }> {
  const d = await fs.promises.open(yol, 'r');
  try {
    const { size: boy } = await d.stat(), hepsi = createHash('sha256'), parcalar: string[] = [];
    for (let no = 1; no <= parcaSayisi(boy); no++) {
      const p = parcaAraligi(boy, no), h = createHash('sha256');
      for (let n = 0; n < p.boy;) {
        if (iptal.aborted) throw new Durduruldu();
        const b = await oku(d, p.bas + n, Math.min(DILIM, p.boy - n));
        if (!b.length) throw new Error('dosya okunurken kısaldı');
        h.update(b); hepsi.update(b); n += b.length;
      }
      parcalar.push(h.digest('hex'));
    }
    return { boy, sha256: hepsi.digest('hex'), parcalar };
  } finally { await d.close(); }
}

export interface AktarimAyari { iptal: AbortSignal; ilerle(oran: number): void; araMi(): boolean }
interface Bekleme { ne: 'bekle'; sn: number | null }
export type YuklemeSonucu = Bekleme | { ne: 'tamam' | 'ara' | 'kota' | 'bastan' | 'yeniKimlik' | 'gonderilemedi' } | { ne: 'oda'; hata: OdaHatasi };
export type IndirmeSonucu = Bekleme | { ne: 'tamam' | 'ara' | 'bozuk' | 'silindi' } | { ne: 'oda'; hata: OdaHatasi };

function yuklemeHatasi(h: OdaHatasi | null): YuklemeSonucu {
  switch (h?.kod) {
    case undefined: case 'yavas': case 'ic': return { ne: 'bekle', sn: h?.bekleSn ?? null };
    case 'kota': return { ne: 'kota' };
    case 'bastan': return { ne: 'bastan' };
    case 'farkli': return { ne: 'yeniKimlik' };
    case 'atildin': case 'surum': case 'yetki': case 'yok': return { ne: 'oda', hata: h! };
    default: return { ne: 'gonderilemedi' };
  }
}
export async function yukle(ag: OdaAgi, a: OdaAnahtarlari, uye: UyeKimligi, g: Giden, kaynak: string, s: AktarimAyari): Promise<YuklemeSonucu> {
  const b = await ag.iste('PUT', `/dosya/${g.dosya}`, YANIT.baslat(g.boy), { tur: g.tur, boy: g.boy, ustveri: g.ustveri }, s.iptal);
  if (!b.tamam) return yuklemeHatasi(b.hata);
  if (b.deger.bitti) return { ne: 'tamam' };
  const var_ = new Set(b.deger.var), hepsi = parcaSayisi(g.boy), kalan = Array.from({ length: hepsi }, (_, i) => i + 1).filter(n => !var_.has(n)), tanim = { dosya: g.dosya, gonderen: uye, tur: g.tur, boy: g.boy };
  let d: fs.promises.FileHandle;
  try { d = await fs.promises.open(kaynak, 'r'); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { ne: 'yeniKimlik' }; throw e; }
  let son: YuklemeSonucu | null = null, giden = var_.size;
  try {
    s.ilerle(giden / hepsi);
    const isci = async (): Promise<void> => {
      while (!son && kalan.length) {
        if (s.araMi()) { son = { ne: 'ara' }; return; }
        const no = kalan.shift()!, { bas, boy } = parcaAraligi(g.boy, no), veri = parcaSifrele(a, tanim, no, await oku(d, bas, boy), g.parcalar[no - 1] ?? '');
        if (!veri) { son = { ne: 'yeniKimlik' }; return; }
        const y = await ag.parcaKoy(g.dosya, no, veri, YANIT.bos, s.iptal);
        if (!y.tamam) { son ??= yuklemeHatasi(y.hata); return; }
        s.ilerle(++giden / hepsi);
      }
    };
    for (const r of await Promise.allSettled(Array.from({ length: UCUSTA }, isci))) if (r.status === 'rejected') throw r.reason;
  } finally { await d.close(); }
  if (son) return son;
  const y = await ag.iste('POST', `/dosya/${g.dosya}/bitir`, YANIT.bitir, null, s.iptal);
  return y.tamam ? { ne: 'tamam' } : yuklemeHatasi(y.hata);
}

export async function indir(ag: OdaAgi, a: OdaAnahtarlari, g: Pick<Gelen, 'dosya' | 'gonderen' | 'boy'> & { tur: OdaDosyaTuru }, sha256: string, hedef: string, s: AktarimAyari): Promise<IndirmeSonucu> {
  const yarim = `${hedef}.yarim`, hepsi = parcaSayisi(g.boy), saglam = async (yol: string): Promise<boolean> => { const o = await dosyaOzetle(yol, s.iptal); return o.boy === g.boy && o.sha256 === sha256; };
  if (fs.existsSync(hedef)) { if (await saglam(hedef)) return { ne: 'tamam' }; await dosyaSil(hedef); }
  for (let tur = 0; tur < 2; tur++) {
    const d = await fs.promises.open(yarim, fs.constants.O_RDWR | fs.constants.O_CREAT);
    try {
      let no = Math.min(hepsi, Math.floor((await d.stat()).size / ODA_SINIR.parcaDuz)) + 1;
      if ((await d.stat()).size === g.boy) no = hepsi + 1;
      s.ilerle((no - 1) / hepsi);
      for (let bozulan = 0; no <= hepsi;) {
        if (s.araMi()) return { ne: 'ara' };
        const { bas, boy } = parcaAraligi(g.boy, no), y = await ag.parcaAl(g.dosya, no, boy + ODA_SINIR.etiket, s.iptal);
        if (!y.tamam) {
          const kod = y.hata?.kod;
          return kod === undefined || kod === 'yavas' || kod === 'ic' ? { ne: 'bekle', sn: y.hata?.bekleSn ?? null } : kod === 'silindi' || kod === 'gecersiz' || kod === 'rol' ? { ne: 'silindi' } : { ne: 'oda', hata: y.hata! };
        }
        const duz = parcaAc(a, g, no, y.veri);
        if (!duz) { if (++bozulan >= PARCA_DENEME) return { ne: 'bozuk' }; continue; }
        for (let n = 0; n < duz.length;) n += (await d.write(duz, n, duz.length - n, bas + n)).bytesWritten;
        await d.datasync();
        s.ilerle(no++ / hepsi);
      }
    } finally { await d.close(); }
    if (await saglam(yarim)) { await fs.promises.rename(yarim, hedef); return { ne: 'tamam' }; }
    await fs.promises.rm(yarim, { force: true });
  }
  return { ne: 'bozuk' };
}
export const dosyaSil = (yol: string): Promise<void> => fs.promises.rm(yol, { force: true, maxRetries: 3, retryDelay: 50 }).catch(() => {});
