import type { IslemAdimi, IslenmisDosya, ZincirDugumu } from '../ortak/sozlesme.ts';
import { WavDosya } from '../cekirdek/wavDosya.ts';
import type { Efektler } from '../motor/efekt.ts';
import { iptalBak, kanallariOku, kaynakAkisi, wavaYaz, type Akis, type Kanallar } from './akis.ts';
import { patlamaZarflari } from './cozumle.ts';
import { ADIM_SN, alcakSuzgec, kismaDb, patlamaBul } from './patlama.ts';
import { YukseklikOlcer } from './yukseklik.ts';

export const PATLAMA_GIDER = 'patlama-gider';
const HIZA = 8192, EN_COK_ORNEK = 1 << 21, PAY_SN = 0.75, ZINCIR_BLOK = 4096, GECIS_SN = 0.01;

const yeniKanallar = (kanal: number, n: number): Kanallar => Array.from({ length: kanal }, () => new Float32Array(n));

class Pencere {
  private l: Kanallar; private bas = 0; private boy = 0; private bitti = false; private i: AsyncIterator<Kanallar>;
  constructor(a: Akis, kanal: number) { this.i = a[Symbol.asyncIterator](); this.l = yeniKanallar(kanal, 0); }
  async al(bas: number, son: number): Promise<{ k: Kanallar; bas: number; son: number }> {
    const at = Math.min(this.boy, Math.max(0, bas - this.bas)), parcalar: Kanallar[] = [];
    let kalan = this.boy - at, gelen = 0;
    while (!this.bitti && this.bas + this.boy + gelen < son) { const x = await this.i.next(); if (x.done) this.bitti = true; else { parcalar.push(x.value); gelen += x.value[0]!.length; } }
    if (at || gelen) this.l = this.l.map((e, c) => { const y = new Float32Array(kalan + gelen); y.set(e.subarray(at, this.boy)); let o = kalan; for (const p of parcalar) { y.set(p[c]!, o); o += p[c]!.length; } return y; });
    this.bas += at; kalan += gelen; this.boy = kalan;
    const s = Math.min(son, this.bas + this.boy);
    return { k: this.l.map(x => x.subarray(0, s - this.bas)), bas: this.bas, son: s };
  }
  async kapat(): Promise<void> { await this.i.return?.(); }
}

async function* pencereli(a: Akis, o: Bilgi, dilim: number, pay: number, is: (k: Kanallar, bas: number, x: number, y: number) => Promise<Kanallar>): AsyncGenerator<Kanallar> {
  const p = new Pencere(a, o.kanal);
  try {
    for (let x = 0; x < o.kare; x += dilim) {
      const { k, bas, son } = await p.al(Math.max(0, x - pay), Math.min(o.kare, x + dilim + pay));
      yield await is(k, bas, x, Math.min(x + dilim, son));
    }
  } finally { await p.kapat(); }
}

interface Bilgi { oran: number; kanal: number; kare: number }
async function* patlamaGider(a: Akis, o: Bilgi, kisma: Float32Array): AsyncGenerator<Kanallar> {
  const h = alcakSuzgec(o.oran), m = (h.length - 1) / 2, adim = Math.round(o.oran * ADIM_SN);
  yield* pencereli(a, o, HIZA * 4, m, (k, bas, x, y) => {
    const c = k.map(z => z.slice(x - bas, y - bas));
    for (let i = x; i < y; i++) {
      const d = kismaDb(kisma, adim, i);
      if (!(d < 0)) continue;
      const g = 10 ** (d / 20) - 1, a0 = i - bas - m;
      k.forEach((z, q) => { let s = 0; for (let j = Math.max(0, -a0), son = Math.min(h.length, z.length - a0); j < son; j++) s += h[j]! * z[a0 + j]!; c[q]![i - x] = z[i - bas]! + g * s; });
    }
    return Promise.resolve(c);
  });
}
async function* parcaIsle(e: Efektler, a: Akis, o: Bilgi, adim: IslemAdimi, profil: Uint8Array[] | null, iptal: AbortSignal): AsyncGenerator<Kanallar> {
  const pay = Math.ceil(o.oran * PAY_SN / HIZA) * HIZA, dilim = Math.max(pay, Math.floor(EN_COK_ORNEK / o.kanal / HIZA) * HIZA);
  yield* pencereli(a, o, dilim, pay, async (k, bas, x, y) => {
    const s: Kanallar = [], ortak = { efekt: adim.efekt, ayar: adim.ayar, oran: o.oran };
    if (profil) for (const [i, z] of k.entries()) s.push(...(await e.parca({ ...ortak, kanallar: [z], profil: profil[i]! }, { iptal })).kanallar); else s.push(...(await e.parca({ ...ortak, kanallar: k }, { iptal })).kanallar);
    if (s.some(z => z.length !== k[0]!.length)) throw new Error(`${adim.efekt} sesin boyunu değiştirdi.`);
    const c = s.map(z => z.slice(x - bas, y - bas)), q = adim.karisim;
    if (q < 1) c.forEach((z, j) => { const g = k[j]!; for (let i = 0; i < z.length; i++) { const v = g[x - bas + i]!; z[i] = v + (z[i]! - v) * q; } });
    return c;
  });
}
async function* zincirle(e: Efektler, a: Akis, o: Bilgi, dugumler: ZincirDugumu[]): AsyncGenerator<Kanallar> {
  e.canliDenetle(dugumler);
  const z = e.zincir(dugumler, o.oran, o.kanal, ZINCIR_BLOK), g = new Float32Array(ZINCIR_BLOK * o.kanal), c = new Float32Array(ZINCIR_BLOK * o.kanal);
  let atla = z.gecikme;
  const yurut = (k: Kanallar | null, n: number): Kanallar => {
    const cikis = yeniKanallar(o.kanal, Math.max(0, n - atla));
    let yer = 0;
    for (let i = 0; i < n; i += ZINCIR_BLOK) {
      const m = Math.min(ZINCIR_BLOK, n - i), d = Math.min(atla, m);
      for (let q = 0; q < o.kanal; q++) if (k) g.set(k[q]!.subarray(i, i + m), q * m); else g.fill(0, q * m, (q + 1) * m);
      z.isle(g.subarray(0, m * o.kanal), c.subarray(0, m * o.kanal), m);
      for (let q = 0; q < o.kanal; q++) cikis[q]!.set(c.subarray(q * m + d, (q + 1) * m), yer);
      yer += m - d; atla -= d;
    }
    return cikis;
  };
  try {
    const son = z.gecikme;
    for await (const k of a) { const y = yurut(k, k[0]!.length); if (y[0]!.length) yield y; }
    if (son) { const y = yurut(null, son); if (y[0]!.length) yield y; }
  } finally { z.sil(); }
}

function ekle(k: Kanallar[], oran: number): Kanallar {
  const gecis = Math.round(oran * GECIS_SN), boy = k.reduce((n, x) => n + x[0]!.length - gecis, gecis), c = yeniKanallar(k[0]!.length, boy);
  let yer = 0;
  k.forEach((x, s) => {
    x.forEach((z, q) => { const y = c[q]!; for (let i = 0; i < z.length; i++) { let w = 1; if (s && i < gecis) w = Math.sin(Math.PI / 2 * (i + 0.5) / gecis); if (s < k.length - 1 && i >= z.length - gecis) w *= Math.cos(Math.PI / 2 * (i - z.length + gecis + 0.5) / gecis); y[yer + i] = y[yer + i]! + z[i]! * w; } });
    yer += x[0]!.length - gecis;
  });
  return c;
}
async function profilAl(e: Efektler, w: WavDosya, adim: IslemAdimi, iptal: AbortSignal): Promise<Uint8Array[]> {
  const l = adim.ogren?.map(x => kanallariOku(w, x.bas, x.son - x.bas)) ?? [];
  if (!l.length) throw new Error('Gürültü örneği yok.');
  const s: Uint8Array[] = [];
  for (const z of ekle(l, w.bilgi.oran)) s.push(await e.ogren({ efekt: adim.efekt, ayar: adim.ayar, oran: w.bilgi.oran, kanallar: [z] }, { iptal }));
  return s;
}

export async function isle(e: Efektler, k: { kaynak: string; hedef: string; adimlar: IslemAdimi[]; ornek: string | null }, iptal: AbortSignal, ilerle: (oran: number) => void = () => {}, parca = 65536): Promise<IslenmisDosya> {
  const w = await WavDosya.ac(k.kaynak);
  let ornek: WavDosya | null = null;
  try {
    const { oran, kanal, kare } = w.bilgi, o: Bilgi = { oran, kanal, kare };
    if (!kare) throw new Error('Dosyada ses yok.');
    ornek = k.ornek === null ? null : await WavDosya.ac(k.ornek);
    if (ornek && (ornek.bilgi.oran !== oran || ornek.bilgi.kanal !== kanal)) throw new Error('Gürültü örneğinin biçimi farklı.');
    let a: Akis = kaynakAkisi(w, parca, iptal), canli: ZincirDugumu[] = [];
    const kapat = (): void => { if (canli.length) a = zincirle(e, a, o, canli); canli = []; };
    for (const [i, x] of k.adimlar.entries()) {
      if (x.efekt === PATLAMA_GIDER) {
        if (i) throw new Error('Patlama giderme ilk adım olmalı.');
        const z = await patlamaZarflari(w, iptal), { kisma } = patlamaBul(z.alcak, z.orta, x.ayar['azaltma'] ?? 0);
        if (kisma) a = patlamaGider(a, o, kisma);
      } else if (e.tanim(x.efekt).yetenek.has('canli')) canli.push({ kimlik: x.efekt, etkin: true, karisim: x.karisim, ayar: x.ayar });
      else { kapat(); const profil = x.ogren ? await profilAl(e, ornek ?? w, x, iptal) : null; await iptalBak(iptal); a = parcaIsle(e, a, o, x, profil, iptal); }
    }
    kapat();
    const y = new YukseklikOlcer(oran, kanal);
    const s = await wavaYaz(a, k.hedef, o, iptal, (z, n) => { y.ekle(z); ilerle(n / kare); });
    return { ...s, ...o, lufs: y.lufs, tepeDb: y.tepeDb };
  } finally { w.kapat(); ornek?.kapat(); }
}
