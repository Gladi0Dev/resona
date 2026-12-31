interface Ileti { duzey: 'bilgi' | 'uyari' | 'hata' }
export const GORUNEN_UYARI = 2;
const EN_COK_ILETI = 12;
const sonlar = <T extends Ileti>(l: readonly T[], n: number): T[] => { const son = new Set(l.filter(u => u.duzey !== 'hata').slice(-n)); return l.filter(u => u.duzey === 'hata' || son.has(u)); };
export const uyariBiriktir = <T extends Ileti>(l: readonly T[]): T[] => sonlar(l, EN_COK_ILETI);
export function gorunenUyarilar<T extends Ileti>(l: readonly T[]): { gorunen: T[]; gizli: number } {
  const yeni = new Set(l.slice(-GORUNEN_UYARI)), gorunen = l.filter(u => u.duzey === 'hata' || yeni.has(u));
  return { gorunen, gizli: l.length - gorunen.length };
}
