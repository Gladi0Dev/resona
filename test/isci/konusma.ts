export interface KonusmaAyari { oran?: number; f0?: number; duzey?: number; gurultu?: number; patlama?: number[]; tohum?: number }
export function konusma(sn: number, { oran = 48000, f0 = 130, duzey = 0.12, gurultu = 0, patlama = [], tohum = 5 }: KonusmaAyari = {}): Float32Array {
  const n = Math.round(sn * oran), x = new Float32Array(n);
  let s = tohum, b = 0, faz = 0;
  const rast = (): number => (s = s * 48271 % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < n; i++) {
    const t = i / oran, d = t % 2.4, acik = d < 1.7 ? Math.abs(Math.sin(Math.PI * d / 0.17 / 2)) ** 0.7 : 0;
    faz += 2 * Math.PI * f0 * (1 + 0.05 * Math.sin(t * 5)) / oran;
    let v = 0;
    if (acik) for (let h = 1; h <= 20; h++) v += Math.sin(faz * h) / h ** 1.1;
    b = 0.9 * b + rast();
    x[i] = v * acik * duzey + b * gurultu + rast() * 2e-5;
  }
  for (const y of patlama) for (let i = 0; i < oran * 0.06; i++) x[Math.round(y * oran) + i]! += 0.6 * Math.sin(2 * Math.PI * 45 * i / oran) * Math.sin(Math.PI * i / (oran * 0.06));
  return x;
}
