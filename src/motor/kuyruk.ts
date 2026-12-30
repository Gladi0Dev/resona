import type { MiksGoruntusu } from '../ortak/sozlesme.ts';
import { MiksAkisi } from './akis.ts';
import type { Efektler } from './efekt.ts';
import type { KaynakOku } from './karistir.ts';

const BLOK = 4096, EN_COK_SN = 20, ONCE_SN = 1, ESIK = 1e-4, SONME_SN = 0.5;
export const VIDEO_SONME_SN = 0.25;

export async function kuyrukBoyu(e: Efektler | null, g: MiksGoruntusu, oku: KaynakOku, son: number, caliyor: () => boolean = () => false, dinlen: () => Promise<void> | null = () => null): Promise<{ kare: number; sonme: number }> {
  const yok = { kare: 0, sonme: 0 };
  if (!e || !(g.anaZincir.length || g.izler.some(z => z.zincir.length))) return yok;
  const akis = new MiksAkisi({ e, oku: () => oku, boy: 2 * BLOK, kati: true }, g, 0);
  let boy: number;
  try { boy = Math.min(akis.kuyruk, Math.round(EN_COK_SN * g.oran)); } finally { akis.sil(); }
  if (!(boy > 0)) return yok;
  const bas = Math.max(0, son - boy - Math.round(ONCE_SN * g.oran)), a = new MiksAkisi({ e, oku: () => oku, boy: 2 * BLOK, kati: true }, g, bas), f = new Float32Array(BLOK * 2);
  let kare = 0;
  try {
    for (let v = bas; v < son + boy;) {
      const n = Math.min(caliyor() ? BLOK / 8 : BLOK, (v < son ? son : son + boy) - v), t = f.subarray(0, 2 * n);
      a.uret(v, n, t);
      if (v >= son) for (let i = t.length - 1; i >= 0; i--) if (Math.abs(t[i]!) > ESIK) { kare = v - son + (i >> 1) + 1; break; }
      v += n;
      await dinlen();
    }
  } finally { a.sil(); }
  return { kare, sonme: kare > boy - g.oran / 100 ? Math.min(kare, Math.round(SONME_SN * g.oran)) : 0 };
}
export function sondur(f: Float32Array, kanal: number, kalan: number, boy: number): void {
  const n = f.length / kanal;
  for (let i = Math.max(0, kalan - boy); i < n; i++) { const w = i >= kalan ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * (kalan - i - 0.5) / boy); for (let k = 0; k < kanal; k++) f[i * kanal + k]! *= w; }
}
