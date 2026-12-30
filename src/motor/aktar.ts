import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { MiksGoruntusu, YoutubeSonucu } from '../ortak/sozlesme.ts';
import { MiksAkisi } from './akis.ts';
import type { Efektler } from './efekt.ts';
import type { KaynakOku } from './karistir.ts';
import { KUYRUKSUZ, kuyrukBoyu, sondur, VIDEO_SONME_SN } from './kuyruk.ts';
import type { Okuyucu } from './okuyucu.ts';
import { nefes, yaz } from './yaz.ts';
import { yukselt } from './yukselt.ts';

const BLOK = 4096, MIKS_PAYI = 0.6;
export const dosyaAkisi = (e: Efektler | null, g: MiksGoruntusu, oku: KaynakOku, konum: number): MiksAkisi => new MiksAkisi({ e, oku: () => oku, boy: 2 * BLOK, kati: true }, g, konum);

const YARIM_ESKI_MS = 10 * 60_000;
async function yarimlariSil(yol: string): Promise<void> {
  const klasor = path.dirname(yol), bas = `.${path.basename(yol)}.`;
  try {
    for (const a of await fs.promises.readdir(klasor)) if (a.startsWith(bas) && /^[0-9a-f]{8}\.yarim$/.test(a.slice(bas.length))) {
      const y = path.join(klasor, a), s = await fs.promises.lstat(y);
      if (s.isFile() && Date.now() - s.mtimeMs > YARIM_ESKI_MS) await fs.promises.unlink(y).catch(() => {});
    }
  } catch { }
}

export interface AktarIsi { yol: string; bit: 16 | 24 | 32; bas: number; son: number; kuyruk?: 'uzat' | 'sondur'; youtube?: number }
export interface AktarSonucu { kare: number; tepe: number; kirpilan: number; lufs: number | null; uyarilar: string[]; kuyruk?: number; youtube?: YoutubeSonucu }

export async function aktar(
  g: MiksGoruntusu, k: AktarIsi, okuyucu: Okuyucu, e: Efektler | null, caliyor: () => boolean, ilerle: (oran: number) => void, vazgecti: () => boolean = () => false,
): Promise<AktarSonucu> {
  if (!(k.son > k.bas)) throw new Error('aralık boş');
  for (const h of await Promise.all(g.kaynaklar.map(s => okuyucu.ac(s)))) if (h) throw new Error(`bir ses dosyası açılamadı (${h})`);
  await yarimlariSil(k.yol);
  const ad = (): string => path.join(path.dirname(k.yol), `.${path.basename(k.yol)}.${randomBytes(4).toString('hex')}.yarim`), gecici = [ad()], dinlen = nefes(caliyor), { oran } = g, ortak = { oran, caliyor, dinlen, vazgecti };
  const oku = (kaynak: number, bas: number, n: number): Float32Array | null => {
    const v = okuyucu.al(g.kaynaklar[kaynak]!.yol, bas, n, true);
    if (!v) throw new Error('ses dosyası okunamadı');
    return v;
  };
  let akis: MiksAkisi | null = null, olcum = 0;
  const ilerle2 = (x: number): void => ilerle(olcum + (1 - olcum) * x);
  try {
    const kalan = k.kuyruk && (k.kuyruk === 'uzat' || g.klipler.every(x => x.bas + x.uzunluk <= k.son)) ? await kuyrukBoyu(e, g, oku, k.son, { caliyor, dinlen, vazgecti, ilerle: (v, t) => ilerle(olcum = v / (t + k.son - k.bas)) }) : KUYRUKSUZ, uzat = k.kuyruk === 'uzat', kuyruklu = uzat ? kalan.kare > 0 : kalan.duyulur;
    const kare = k.son - k.bas + (uzat ? kalan.kare : 0), sonme = uzat ? kalan.sonme : kuyruklu ? Math.min(kare, Math.round(VIDEO_SONME_SN * oran)) : 0;
    akis = dosyaAkisi(e, g, oku, k.bas);
    const a = akis, kaynak = (n: number, t: Float32Array): void => { a.uret(k.bas + n, t.length / 2, t); if (sonme) sondur(t, 2, kare - n, sonme); };
    let s = await yaz(gecici[0]!, { ...ortak, kare, bit: k.youtube === undefined ? k.bit : 32, gercek: k.youtube !== undefined, ilerle: x => ilerle2(k.youtube === undefined ? x : x * MIKS_PAYI) }, kaynak), youtube: YoutubeSonucu | undefined;
    if (k.youtube !== undefined) {
      gecici.push(ad());
      const y = await yukselt(gecici[0]!, s, { ...ortak, kare, bit: k.bit, tavanDb: k.youtube, e, cikti: gecici[1]!, ilerle: x => ilerle2(MIKS_PAYI + (1 - MIKS_PAYI) * x) });
      s = y.olcu; youtube = y.sonuc;
    }
    await fs.promises.rename(gecici.at(-1)!, k.yol);
    return { kare, tepe: s.tepe, kirpilan: s.kirpilan, lufs: s.lufs, uyarilar: [...a.sorunlar], ...(kuyruklu ? { kuyruk: kalan.kare } : {}), ...(youtube ? { youtube } : {}) };
  } finally { akis?.sil(); for (const y of gecici) await fs.promises.unlink(y).catch(() => {}); }
}
