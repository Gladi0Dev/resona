const TUVAL = '#17181A', METIN = '#E8E8E4';
const coz = (h: string): number[] => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const yaz = (a: number[]): string => '#' + a.map(x => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('');
export const karis = (a: string, b: string, o: number): string => { const y = coz(b); return yaz(coz(a).map((x, i) => x * o + (y[i] ?? 0) * (1 - o))); };
const isik = (h: string): number => { const [r = 0, g = 0, b = 0] = coz(h).map(x => (x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const kontrast = (a: string, b: string): number => { const x = isik(a), y = isik(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

export interface Renkler { renk: string; govde: string; dalga: string; baslik: string }
const onbellek = new Map<string, Renkler>();
export function turet(gelen: string | null | undefined): Renkler {
  const renk = gelen && /^#[0-9a-f]{6}$/i.test(gelen) ? gelen : '#7F8A8E';
  const var_ = onbellek.get(renk);
  if (var_) return var_;
  const govde = karis(renk, TUVAL, 0.26);
  let dalga = renk, p = 0, o = 0.5, baslik = karis(renk, TUVAL, o);
  while (kontrast(dalga, govde) < 4.5 && p < 1) { p += 0.01; dalga = karis('#ffffff', renk, p); }
  while (kontrast(METIN, baslik) < 4.5 && o > 0.05) { o -= 0.01; baslik = karis(renk, TUVAL, o); }
  const s = { renk, govde, dalga, baslik };
  if (onbellek.size > 256) onbellek.clear();
  onbellek.set(renk, s);
  return s;
}
