import type { Akis, Kanallar } from './akis.ts';
import { bantGecir, Suzgec } from './suzgec.ts';

const MERKEZ = 6500, OLCU_SN = 0.005, ATAK_SN = 0.001, BIRAKMA_SN = 0.04, EN_KISIK = 1e-5, EGIM = 0.75;
export async function* sYumusat(a: Akis, oran: number, kanal: number, enCok: number, esik: number): AsyncGenerator<Kanallar> {
  const s = Array.from({ length: kanal }, () => new Suzgec([bantGecir(MERKEZ, oran, 1)])), [q, qa, qb] = [OLCU_SN, ATAK_SN, BIRAKMA_SN].map(t => 1 - Math.exp(-1 / (oran * t))) as [number, number, number], alt = EN_KISIK * kanal;
  let bant = 0, hepsi = 0, d = 0;
  for await (const k of a) {
    const n = k[0]!.length, b = k.map((z, i) => s[i]!.isle(z, new Float64Array(n))), c = k.map(z => z.slice());
    for (let i = 0; i < n; i++) {
      let p = 0, h = 0;
      for (let j = 0; j < kanal; j++) { p += b[j]![i]! ** 2; h += k[j]![i]! ** 2; }
      bant += q * (p - bant); hepsi += q * (h - hepsi);
      const v = bant > alt ? 10 * Math.log10(bant / hepsi) - esik : 0, hedef = v > 0 ? -Math.min(enCok, v * EGIM) : 0;
      d += (hedef < d ? qa : qb) * (hedef - d);
      if (d > -1e-6) { d = 0; continue; }
      const g = 10 ** (d / 20) - 1;
      for (let j = 0; j < kanal; j++) c[j]![i] = k[j]![i]! + g * b[j]![i]!;
    }
    yield c;
  }
}
