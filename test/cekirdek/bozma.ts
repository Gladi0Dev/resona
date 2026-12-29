import fs from 'node:fs';
import path from 'node:path';
import { afterAll, expect, test } from 'vitest';
import type { Proje } from '../../src/ortak/proje.ts';
import { Depo } from '../../src/cekirdek/depo.ts';
import { gecici, ozet, rast, rastgeleIslem, sec, sesMedyasi, tam, temizle, wavYap } from './uretec.ts';

const duz = (x: unknown): unknown => Array.isArray(x) ? x.map(duz) : typeof x === 'object' && x !== null ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, duz(v)])) : x;
const damga = (p: Proje): string => ozet(JSON.stringify(duz(p)));

export function bozmaSinamasi(tohum: number, hal: number): void {
  const kok = gecici(`bozma${tohum}`);
  afterAll(() => temizle(kok));
  test(`${hal} kesik ve bozuk hâl hep son sağlam duruma açılır (tohum ${tohum})`, () => {
    const r = rast(tohum), k = path.join(kok, 'p');
    let d = Depo.olustur(k, 'x', 48000);
    const durum: string[] = [damga(d.proje)], nesilN: number[] = [0];
    for (let t = 0; t < 5; t++) {
      for (let i = 0; i < 8;) {
        const z = r();
        if (z < 0.15 ? d.geriAl() : z < 0.25 ? d.yinele() : (x => x !== null && (d.uygula(x), true))(rastgeleIslem(r, d.proje, () => sesMedyasi(5000)))) { durum.push(damga(d.proje)); i++; }
      }
      if (t < 4) { d.kapat(); d = Depo.ac(k); nesilN.push(durum.length - 1); }
    }
    const ham = path.join(k, 'medya', 'kayit', 'a.wav'), wav = wavYap(new Float32Array(500).fill(0.1), 48000, 1, 'f32');
    fs.writeFileSync(ham, wav);
    const asil = new Map<string, Buffer>(), son = durum.length - 1;
    for (const a of ['nesil', 'islem']) for (const e of fs.readdirSync(path.join(k, a))) asil.set(path.join(a, e), fs.readFileSync(path.join(k, a, e)));
    asil.set('x.resona', fs.readFileSync(path.join(k, 'x.resona')));
    (d as unknown as { birak(): void }).birak();
    const adlar = (u: string): string[] => [...asil.keys()].filter(a => a.endsWith(u)).sort(), nesiller = adlar('.json'), gunlukler = adlar('.gunluk');
    expect(nesiller).toHaveLength(5); expect(son).toBe(40);

    const boz = (b: Buffer): Buffer => {
      const c = Buffer.from(b), n = c.length;
      switch (tam(r, 0, 4)) {
        case 0: return c.subarray(0, tam(r, 0, n - 1));
        case 1: { const i = tam(r, 0, n - 1); c[i] = c[i]! ^ (1 << tam(r, 0, 7)); return c; }
        case 2: { c.fill(0, tam(r, 0, n - 1)); return c; }
        case 3: { const i = tam(r, 0, n - 1); for (let j = i; j < Math.min(n, i + 512); j++) c[j] = tam(r, 0, 255); return c; }
        default: return Buffer.concat([c, Buffer.from(Array.from({ length: tam(r, 1, 80) }, () => tam(r, 0, 255)))]);
      }
    };
    const saglamN = (g: string, b: Buffer): number => {
      const a = asil.get(g)!, bas = nesilN[gunlukler.indexOf(g)]!; let konum = 0, n = bas - 1;
      while (konum < a.length) { const s = a.indexOf(10, konum), satir = a.subarray(konum, s); if (!b.subarray(konum, s).equals(satir) || (b.length > s && b[s] !== 10)) break; n++; konum = s + 1; }
      return n;
    };
    let kayipsiz = 0;
    for (let h = 0; h < hal; h++) {
      const degisen = new Map<string, Buffer | null>(), tur: number = tam(r, 0, 9), sonG = gunlukler.at(-1)!;
      if (tur < 5) degisen.set(sonG, boz(asil.get(sonG)!));
      else if (tur === 5) degisen.set(nesiller.at(-1)!, r() < 0.3 ? null : boz(asil.get(nesiller.at(-1)!)!));
      else if (tur === 6) { for (const x of nesiller.slice(1)) if (r() < 0.6) degisen.set(x, boz(asil.get(x)!)); }
      else if (tur === 7) degisen.set(sonG, null);
      else if (tur === 8) { const g = sec(r, gunlukler); degisen.set(g, boz(asil.get(g)!)); }
      else { degisen.set(nesiller.at(-1)!, boz(asil.get(nesiller.at(-1)!)!)); const g = sec(r, gunlukler); degisen.set(g, boz(asil.get(g)!)); }
      const iyi = (a: string): boolean => { const x = degisen.get(a); return x === undefined || (x !== null && x.equals(asil.get(a)!)); };
      const nG = (i: number): number => { const x = degisen.get(gunlukler[i]!); return x === undefined ? (i + 1 < nesilN.length ? nesilN[i + 1]! : son) : x === null ? -1 : saglamN(gunlukler[i]!, x); };
      let i = nesiller.length - 1; while (!iyi(nesiller[i]!)) i--;
      let beklenen = Math.max(nesilN[i]!, nG(i));
      for (; i + 1 < nesilN.length && beklenen === nesilN[i + 1]! && nG(i + 1) >= beklenen; i++) beklenen = Math.max(beklenen, nG(i + 1));

      for (const [a, b] of degisen) if (b) fs.writeFileSync(path.join(k, a), b); else fs.rmSync(path.join(k, a));
      const e = Depo.ac(k);
      if (damga(e.proje) !== durum[beklenen]) { const v = durum.indexOf(damga(e.proje)); throw new Error(`hâl ${h}, tür ${tur}: ${v} açıldı, ${beklenen} bekleniyordu. ${JSON.stringify(e.rapor)} ${[...degisen.keys()].join()}`); }
      expect(e.salt).toBeNull();
      const temizKesik = [...degisen].every(([a, b]) => b !== null && b.at(-1) === 10 && asil.get(a)!.subarray(0, b.length).equals(b));
      if (beklenen === son) kayipsiz++; else if (!temizKesik) expect(e.rapor.uyarilar.length, `kayıp söylenmedi: ${h}`).toBeGreaterThan(0);
      if (h % 5 === 0) {
        const x = rastgeleIslem(r, e.proje, () => sesMedyasi(5000)); if (x) e.uygula(x);
        const p = damga(e.proje); e.kapat(); const f = Depo.ac(k); expect(damga(f.proje)).toBe(p); expect(f.rapor.bozukGunluk).toBeNull(); f.kapat();
      } else e.kapat();
      for (const [a, b] of degisen) if (b) { const y = fs.readFileSync(path.join(k, a)); expect(y.subarray(0, b.length).equals(b)).toBe(true); if (y.length > b.length) expect(asil.get(a)!.subarray(0, b.length).equals(b) && b.at(-1) === 10, `bozuk dosyaya yazıldı: ${a}`).toBe(true); }
      for (const a of ['nesil', 'islem']) for (const y of fs.readdirSync(path.join(k, a))) if (!asil.has(path.join(a, y))) fs.rmSync(path.join(k, a, y));
      for (const [a, b] of asil) { const y = path.join(k, a); if (!fs.existsSync(y) || !fs.readFileSync(y).equals(b)) fs.writeFileSync(y, b); }
    }
    expect(kayipsiz).toBeGreaterThan(hal / 10);
    expect(ozet(fs.readFileSync(ham))).toBe(ozet(wav));
  });
}
