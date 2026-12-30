import fs from 'node:fs';
import { wavBasligiOku } from '../cekirdek/wav.ts';
import type { YoutubeSonucu } from '../ortak/sozlesme.ts';
import type { Efektler } from './efekt.ts';
import { yaz, type Olcu, type YazAyari } from './yaz.ts';

export const YOUTUBE_LUFS = -14;
const EN_COK_KAZANC = 24, YOGUN_EZME = 6, TEPE_EZME = 12, YETER_LU = 0.1, ULASTI_LU = 0.2, EN_COK_TUR = 7, SON_ARAMA = 6, EN_AZ_EGIM = 0.25, TEPE_PAYI = 0.02, PENCERE = 4096, OKUMA = 65536;

export interface YukseltAyari extends Omit<YazAyari, 'gercek'> { tavanDb: number; e: Efektler | null; cikti: string }
const db = (x: number): number => 20 * Math.log10(x), kat = (x: number): number => 10 ** (x / 20);

async function islenmis(d: fs.promises.FileHandle, veriBas: number, k: YukseltAyari, kazanc: number, son: number, sinirla: boolean): Promise<{ kaynak: (n: number, t: Float32Array) => Promise<void> | void; sil(): void }> {
  const z = sinirla ? k.e!.zincir([{ kimlik: 'limiter', etkin: true, karisim: 1, ayar: { esik: k.tavanDb, tavan: k.tavanDb, diz: 0, 'on-bakis': 5, birakma: 100 } }], k.oran, 2, PENCERE) : null;
  const b = new Float32Array(OKUMA * 2), a = kat(kazanc), c = kat(son), g = new Float32Array(PENCERE * 2), o = new Float32Array(PENCERE * 2);
  let bBas = 0, bSon = 0, okunan = 0;
  const doldur = async (): Promise<void> => {
    const n = Math.min(OKUMA, k.kare - bSon), t = new Uint8Array(b.buffer, 0, n * 8);
    for (let i = 0; i < t.length;) { const { bytesRead } = await d.read(t, i, t.length - i, veriBas + bSon * 8 + i); if (!bytesRead) throw new Error('ara dosya eksik'); i += bytesRead; }
    bBas = bSon; bSon += n;
  };
  const al = async (t: Float32Array): Promise<void> => {
    for (let i = 0; i < t.length;) {
      if (okunan >= k.kare) { t.fill(0, i); okunan += (t.length - i) / 2; return; }
      if (okunan >= bSon) await doldur();
      const n = Math.min(t.length - i, (bSon - okunan) * 2), y = (okunan - bBas) * 2;
      for (let x = 0; x < n; x++) t[i + x] = b[y + x]! * a;
      i += n; okunan += n / 2;
    }
  };
  const duz = async (t: Float32Array): Promise<void> => {
    const n = t.length / 2;
    await al(t);
    for (let i = 0; i < n; i++) { g[i] = t[2 * i]!; g[n + i] = t[2 * i + 1]!; }
    z!.isle(g.subarray(0, 2 * n), o.subarray(0, 2 * n), n);
    for (let i = 0; i < n; i++) { t[2 * i] = o[i]! * c; t[2 * i + 1] = o[n + i]! * c; }
  };
  try { if (z) for (let kalan = z.gecikme; kalan > 0;) { const n = Math.min(PENCERE, kalan); await duz(new Float32Array(n * 2)); kalan -= n; } } catch (h) { z?.sil(); throw h; }
  return { kaynak: (_n, t) => z ? duz(t) : al(t).then(() => { if (c !== 1) for (let x = 0; x < t.length; x++) t[x]! *= c; }), sil: () => z?.sil() };
}

export async function yukselt(ham: string, ilk: Olcu, k: YukseltAyari): Promise<{ olcu: Olcu; sonuc: YoutubeSonucu }> {
  const d = await fs.promises.open(ham, 'r');
  try {
    const { veriBas } = await wavBasligiOku(async (konum, n) => { const t = new Uint8Array(n), { bytesRead } = await d.read(t, 0, n, konum); return t.subarray(0, bytesRead); }, (await d.stat()).size);
    const L = ilk.lufs, tavan = k.tavanDb, ezme = L === null ? 0 : k.e ? Math.max(0, Math.min(tavan + YOGUN_EZME - db(ilk.yogun), tavan + TEPE_EZME - db(ilk.gercek))) : tavan - db(ilk.gercek), enCok = Math.min(ezme, EN_COK_KAZANC);
    let kazanc = L === null ? Math.min(0, tavan - db(ilk.gercek)) : Math.min(YOUTUBE_LUFS - L, enCok), son = 0, bitti = 0, once: { kazanc: number; son: number; lufs: number } | null = null, olcu: Olcu;
    for (let tur = 1; ; tur++) {
      const pay = (1 - bitti) * 0.7, taban = bitti, i = await islenmis(d, veriBas, k, kazanc, son, k.e !== null && L !== null && db(ilk.gercek) + kazanc > tavan);
      await fs.promises.unlink(k.cikti).catch(() => {});
      try { olcu = await yaz(k.cikti, { ...k, gercek: true, ilerle: x => k.ilerle(taban + pay * x) }, i.kaynak); } finally { i.sil(); }
      bitti += pay;
      const asan = olcu.gercek > 0 ? db(olcu.gercek) - tavan : -Infinity, eksik = L === null || olcu.lufs === null ? 0 : YOUTUBE_LUFS - olcu.lufs;
      if (tur >= EN_COK_TUR) break;
      const duz = (olcu.lufs ?? 0) - son, egim = once && Math.abs(kazanc - once.kazanc) > 0.01 ? Math.min(1, Math.max(EN_AZ_EGIM, (duz - once.lufs + once.son) / (kazanc - once.kazanc))) : 1;
      const duzelt = asan > 0 ? asan + TEPE_PAYI : 0, yeni = tur < SON_ARAMA ? Math.min(enCok, kazanc + (eksik + duzelt) / egim) : kazanc;
      once = { kazanc, son, lufs: olcu.lufs ?? 0 };
      if (!duzelt && (Math.abs(eksik) <= YETER_LU || Math.abs(yeni - kazanc) < YETER_LU / 2)) break;
      son -= duzelt;
      if (L !== null) kazanc = yeni;
    }
    const durum = L === null || olcu.lufs === null ? 'sessiz' : Math.abs(YOUTUBE_LUFS - olcu.lufs) <= ULASTI_LU ? 'oldu' : olcu.lufs < L - YETER_LU ? 'kisildi' : ezme > EN_COK_KAZANC ? 'cokKisik' : 'ezilirdi';
    return { olcu, sonuc: { onceki: L, gercekTepeDb: olcu.gercek > 0 ? db(olcu.gercek) : null, kisilanDb: L === null ? Math.max(0, -kazanc - son) : 0, durum } };
  } finally { await d.close(); }
}
