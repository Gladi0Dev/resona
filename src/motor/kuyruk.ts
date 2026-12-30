import type { MiksGoruntusu } from '../ortak/sozlesme.ts';
import { yankiliMi } from '../cekirdek/miks.ts';
import { MiksAkisi } from './akis.ts';
import type { Efektler } from './efekt.ts';
import type { KaynakOku } from './karistir.ts';
import { Vazgecildi } from './yaz.ts';

const BLOK = 4096, EN_COK_SN = 20, ONCE_SN = 1, ESIK = 1e-4, DUYULUR = 1e-3, EN_AZ_SN = 0.1, SONME_SN = 0.5;
export const VIDEO_SONME_SN = 0.25;

export interface Kuyruk { kare: number; sonme: number; duyulur: boolean }
export const KUYRUKSUZ: Kuyruk = { kare: 0, sonme: 0, duyulur: false };
export interface KuyrukAyari { caliyor(): boolean; dinlen(): Promise<void> | null; vazgecti(): boolean; ilerle(olculen: number, toplam: number): void }
export async function kuyrukBoyu(e: Efektler | null, g: MiksGoruntusu, oku: KaynakOku, son: number, k: KuyrukAyari): Promise<Kuyruk> {
  if (!e || !(yankiliMi(g.anaZincir) || g.izler.some(z => yankiliMi(z.zincir)))) return KUYRUKSUZ;
  const akis = new MiksAkisi({ e, oku: () => oku, boy: 2 * BLOK, kati: true }, g, 0);
  let boy: number;
  try { boy = Math.min(akis.kuyruk, Math.round(EN_COK_SN * g.oran)); } finally { akis.sil(); }
  if (!(boy > 0)) return KUYRUKSUZ;
  const bas = Math.max(0, son - boy - Math.round(ONCE_SN * g.oran)), a = new MiksAkisi({ e, oku: () => oku, boy: 2 * BLOK, kati: true }, g, bas), f = new Float32Array(BLOK * 2);
  const enAz = Math.round(EN_AZ_SN * g.oran);
  let kare = 0, duyulan = 0;
  try {
    for (let v = bas; v < son + boy;) {
      if (k.vazgecti()) throw new Vazgecildi();
      const n = Math.min(k.caliyor() ? BLOK / 8 : BLOK, (v < son ? son : son + boy) - v), t = f.subarray(0, 2 * n);
      a.uret(v, n, t);
      if (v >= son) for (let i = t.length - 1, bu = 0; i >= 0; i--) { const x = Math.abs(t[i]!); if (!bu && x > ESIK) kare = bu = v - son + (i >> 1) + 1; if (x > DUYULUR) { duyulan = v - son + (i >> 1) + 1; break; } }
      v += n;
      k.ilerle(v - bas, son + boy - bas);
      await k.dinlen();
    }
  } finally { a.sil(); }
  return kare <= enAz ? KUYRUKSUZ : { kare, duyulur: duyulan > enAz, sonme: kare > boy - g.oran / 100 ? Math.min(kare, Math.round(SONME_SN * g.oran)) : 0 };
}
export function sondur(f: Float32Array, kanal: number, kalan: number, boy: number): void {
  const n = f.length / kanal;
  for (let i = Math.max(0, kalan - boy); i < n; i++) { const w = i >= kalan ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * (kalan - i - 0.5) / boy); for (let k = 0; k < kanal; k++) f[i * kanal + k]! *= w; }
}
