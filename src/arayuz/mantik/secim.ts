import type { Kimlik, Klip, Proje } from '../../ortak/proje.ts';
import { bolunebilir } from '../../cekirdek/islemler.ts';
import { pikselde, type Gorunum } from './gorunum.ts';

export const KENAR = 8;
export type Yer = 'govde' | 'bas' | 'son';
export interface Isabet { klip: Klip; yer: Yer }

export const cizimSirasi = (klipler: Klip[]): Klip[] =>
  klipler.map((k, i) => [k, i] as const).sort((a, b) => a[0].kat - b[0].kat || a[1] - b[1]).map(a => a[0]);

const DAR = 24, DAR_PAY = 7;
export function klipBul(p: Proje, iz: Kimlik, g: Gorunum, x: number, secili: ReadonlySet<Kimlik>): Isabet | null {
  const l = cizimSirasi(p.klipler.filter(k => k.iz === iz)).reverse();
  const yer = (k: Klip, tasma: number): Yer | null => {
    const a = pikselde(g, k.bas), b = pikselde(g, k.bas + k.uzunluk);
    if (x < a - tasma || x > b + tasma) return null;
    if (b - a < DAR) return 'govde';
    const kenar = Math.min(KENAR, (b - a) / 4);
    return x <= a + kenar ? 'bas' : x >= b - kenar ? 'son' : 'govde';
  };
  for (const k of l) if (secili.has(k.id)) { const y = yer(k, 4); if (y && y !== 'govde') return { klip: k, yer: y }; }
  for (const k of l) { const y = yer(k, 0); if (y) return { klip: k, yer: y }; }
  let yakin: Klip | null = null, uzak = DAR_PAY + 1e-6;
  for (const k of l) {
    const a = pikselde(g, k.bas), b = pikselde(g, k.bas + k.uzunluk), u = x < a ? a - x : x - b;
    if (b - a < DAR && u < uzak) { yakin = k; uzak = u; }
  }
  return yakin && { klip: yakin, yer: 'govde' };
}

export function secimTikla(secili: ReadonlySet<Kimlik>, id: Kimlik, ekle: boolean): Set<Kimlik> {
  if (!ekle) return secili.has(id) ? new Set(secili) : new Set([id]);
  const y = new Set(secili);
  if (!y.delete(id)) y.add(id);
  return y;
}

export function yapis(kenarlar: number[], fark: number, noktalar: number[], g: Gorunum, piksel = 8): { fark: number; nokta: number | null } {
  let enYakin = piksel * g.sik, sonuc = fark, nokta: number | null = null;
  for (const k of kenarlar) for (const n of noktalar) {
    const u = Math.abs(k + fark - n);
    if (u < enYakin) { enYakin = u; sonuc = n - k; nokta = n; }
  }
  return { fark: Math.round(sonuc), nokta };
}

export const DIKEY_KILIT = 12;
export const YERINDE = 4;
export function tasimaFarki(kenarlar: number[], ham: number, noktalar: number[], g: Gorunum, baskaIz: boolean, serbest: boolean): { fark: number; nokta: number | null } {
  if (Math.abs(ham) < (baskaIz ? DIKEY_KILIT : serbest ? 0 : YERINDE) * g.sik) return { fark: 0, nokta: null };
  const f = yapis(kenarlar, ham, serbest ? [] : noktalar, g);
  return !serbest && Math.abs(ham) < 8 * g.sik && Math.abs(ham) <= (f.nokta === null ? Infinity : Math.abs(f.fark - ham)) ? { fark: 0, nokta: null } : f;
}
const IMLEC_DISINDA = 'İmleç seçili klibin içinde değil. Cetvelde bölmek istediğin yere tıkla.';
export const KENARDAN_KESILMEZ = 'Burası klibin tam ucu, kesilecek bir şey yok. Biraz daha içeriden kes.';
export function bolmeEngeli(l: readonly Klip[], konum: number, disinda = IMLEC_DISINDA): string | null {
  const d = l.map(k => bolunebilir(k, Math.round(konum)));
  return d.includes('evet') ? null : d.includes('fade') ? 'Sesin yumuşatılan ucu bölünmez. Biraz daha içeriden böl.' : d.includes('kilitli') ? 'Bu klip kilitli, bölünmez.' : disinda;
}
