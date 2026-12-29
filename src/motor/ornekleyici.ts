export interface Ornekleyici {
  pay: number; payda: number;
  yari: number;
  cevir(ham: Float32Array, kanal: number, evre: number, kare: number, cikis: Float32Array): void;
}

function obeb(a: number, b: number): number { while (b) [a, b] = [b, a % b]; return a; }
function bessel(x: number): number { let t = 1, s = 1; for (let k = 1; k < 60; k++) { t *= (x / (2 * k)) ** 2; s += t; if (t < 1e-18 * s) break; } return s; }

const tablolar = new Map<string, Ornekleyici>();
const EN_COK_EVRE = 8192;

export function ornekleyici(kaynakOran: number, hedefOran: number): Ornekleyici {
  const ad = `${kaynakOran}/${hedefOran}`;
  const eski = tablolar.get(ad);
  if (eski) return eski;
  const g = obeb(kaynakOran, hedefOran), pay = kaynakOran / g, payda = hedefOran / g;
  const olcek = Math.min(1, payda / pay);
  const yari = Math.ceil(48 / olcek), bant = 0.96 * olcek, beta = 11, i0 = bessel(beta);
  const evre = Math.min(payda, EN_COK_EVRE), boy = 2 * yari;
  const t = new Float64Array(evre * boy);
  for (let e = 0; e < evre; e++) {
    let top = 0;
    for (let j = 0; j < boy; j++) {
      const x = j - yari + 1 - e / evre, r = x / yari;
      const s = x === 0 ? 1 : Math.sin(Math.PI * bant * x) / (Math.PI * bant * x);
      const v = Math.abs(r) >= 1 ? 0 : s * bessel(beta * Math.sqrt(1 - r * r)) / i0;
      t[e * boy + j] = v; top += v;
    }
    for (let j = 0; j < boy; j++) t[e * boy + j]! /= top;
  }
  const o: Ornekleyici = {
    pay, payda, yari,
    cevir(ham, kanal, evre0, kare, cikis) {
      let p = evre0, i = 0;
      for (let n = 0; n < kare; n++) {
        const s = (payda === evre ? p : Math.floor(p * evre / payda)) * boy;
        for (let c = 0; c < kanal; c++) {
          let y = 0;
          for (let j = 0, q = i * kanal + c; j < boy; j++, q += kanal) y += t[s + j]! * ham[q]!;
          cikis[n * kanal + c] = y;
        }
        p += pay;
        if (p >= payda) { const a = Math.floor(p / payda); i += a; p -= a * payda; }
      }
    },
  };
  tablolar.set(ad, o);
  return o;
}
