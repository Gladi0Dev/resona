export interface Gorunum { bas: number; sik: number }

export const kis = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const EN_SIK = 0.25;

export const pikselde = (g: Gorunum, ornek: number): number => (ornek - g.bas) / g.sik;
export const ornekte = (g: Gorunum, x: number): number => Math.max(0, Math.round(g.bas + x * g.sik));

export const enSeyrek = (uzunluk: number, en: number, oran: number): number => Math.max(uzunluk * 1.1, oran * 10) / Math.max(1, en);

export function sinirla(g: Gorunum, uzunluk: number, en: number, oran: number): Gorunum {
  const sik = kis(g.sik, EN_SIK, enSeyrek(uzunluk, en, oran));
  const son = Math.max(uzunluk * 1.1, oran * 10) - en * sik;
  return { sik, bas: kis(g.bas, 0, Math.max(0, son)) };
}

export function yakinlastir(g: Gorunum, x: number, carpan: number, uzunluk: number, en: number, oran: number): Gorunum {
  const sik = kis(g.sik / carpan, EN_SIK, enSeyrek(uzunluk, en, oran));
  return sinirla({ sik, bas: g.bas + x * (g.sik - sik) }, uzunluk, en, oran);
}

export const kaydir = (g: Gorunum, piksel: number, uzunluk: number, en: number, oran: number): Gorunum =>
  sinirla({ sik: g.sik, bas: g.bas + piksel * g.sik }, uzunluk, en, oran);

export const sigdir = (uzunluk: number, en: number, oran: number): Gorunum =>
  ({ bas: 0, sik: kis(Math.max(uzunluk * 1.02, oran * 10) / Math.max(1, en), EN_SIK, enSeyrek(uzunluk, en, oran)) });

export function goster(g: Gorunum, ornek: number, en: number, sayfa = false): Gorunum {
  const x = pikselde(g, ornek);
  if (x >= 0 && x <= en) return g;
  return { sik: g.sik, bas: Math.max(0, ornek - en * (sayfa && x > en ? 0.05 : 0.3) * g.sik) };
}

const ADIMLAR = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600, 7200, 18000];
const BOLME: Record<number, number> = { 15: 3, 30: 3, 60: 6, 120: 4, 1800: 6, 3600: 6, 7200: 4 };
export function cetvelAdimi(sik: number, oran: number, enAz = 90): { buyuk: number; kucuk: number; basamak: number } {
  const pps = oran / sik;
  const buyuk = ADIMLAR.find(a => a * pps >= enAz) ?? 18000;
  return { buyuk, kucuk: buyuk / (BOLME[buyuk] ?? 5), basamak: buyuk >= 1 ? 0 : buyuk >= 0.1 ? 1 : buyuk >= 0.01 ? 2 : 3 };
}
