import type { Kimlik, Proje } from '../../ortak/proje.ts';
import { kopru } from '../kopru.ts';

export const belgeBoyu = (p: Proje, id: Kimlik): number => (p.belgeler.find(b => b.id === id)?.kanallar[0] ?? []).reduce((t, x) => t + x.boy, 0);

const DOSEME = 1024, EN_COK = 1500;
type Doseme = { veri: Float32Array | null; deneme: number };
const onbellek = new Map<string, Doseme>();
let yoldaki = 0;
let haberci: (() => void) | null = null, surum = 0;
export const tepeSurumu = (): number => surum;
export const tepeHabercisi = (f: (() => void) | null): void => { haberci = f; };
export const tepeleriUnut = (): void => onbellek.clear();

function doseme(belge: Kimlik, boy: number, kat: number, no: number, iste: boolean): Float32Array | null {
  const anahtar = `${belge}/${kat}/${no}`, var_ = onbellek.get(anahtar);
  if (var_) {
    if (var_.veri) { onbellek.delete(anahtar); onbellek.set(anahtar, var_); return var_.veri; }
    if (var_.deneme === 0 || var_.deneme > 3) return null;
  }
  if (!iste || yoldaki >= 8) return null;
  const sik = 2 ** kat, bas = no * DOSEME * sik, son = Math.min(boy, bas + DOSEME * sik);
  if (bas >= boy) return null;
  const deneme = var_?.deneme ?? 0;
  onbellek.set(anahtar, { veri: null, deneme: 0 });
  yoldaki++;
  const bitti = (veri: Float32Array | null): void => {
    yoldaki--;
    onbellek.set(anahtar, { veri, deneme: veri ? 0 : deneme + 1 });
    for (const a of onbellek.keys()) { if (onbellek.size <= EN_COK) break; onbellek.delete(a); }
    if (veri) { surum++; haberci?.(); } else setTimeout(() => haberci?.(), 1500);
  };
  kopru().tepeler(belge, 0, bas, son, Math.max(1, Math.ceil((son - bas) / sik))).then(y => bitti(y.tamam ? y.deger : null), () => bitti(null));
  return null;
}

export function tepeOku(belge: Kimlik, boy: number, bas: number, son: number, kat: number, sonuc: [number, number]): boolean {
  for (let k = kat; k <= kat + 4; k += 2) {
    const sik = 2 ** k, a = Math.max(0, Math.floor(bas / sik)), b = Math.max(a + 1, Math.ceil(Math.min(son, boy) / sik));
    let enAz = Infinity, enCok = -Infinity;
    for (let i = a; i < b; i++) {
      const d = doseme(belge, boy, k, Math.floor(i / DOSEME), k === kat);
      if (!d) { enAz = Infinity; break; }
      const j = (i % DOSEME) * 2;
      if (j + 1 >= d.length) break;
      enAz = Math.min(enAz, d[j]!); enCok = Math.max(enCok, d[j + 1]!);
    }
    if (enAz <= enCok) { sonuc[0] = enAz; sonuc[1] = enCok; return true; }
  }
  return false;
}
export const tepeKati = (kaynakSik: number): number => Math.max(0, Math.floor(Math.log2(Math.max(1, kaynakSik))));
