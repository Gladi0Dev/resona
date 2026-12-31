import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { Depo } from '../../src/cekirdek/depo.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { donusHazirla, donusIslemi, gidisIslemi, gidisManifesti, paketOku } from '../../src/cekirdek/paket.ts';
import { projeOku, projeYaz, TABLOLAR, type Tablo } from '../../src/cekirdek/sema.ts';
import type { DonusManifesti, GidisManifesti } from '../../src/ortak/paket.ts';
import type { Kimlik, Medya, Proje, Replik } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { gecici, ozet, rast, rastgeleIslem, sec, sesMedyasi, tam, temizle, yeni, type Rast } from './uretec.ts';

const ESKI = 'a91b56c';
const kok = gecici('gelen'), yer = (ad: string): string => path.join(kok, ad);
let Eski: typeof Depo | null = null;
async function eskiyiAl(): Promise<void> {
  const git = (...a: string[]): Buffer => execFileSync('git', a, { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  let l: string[];
  try { l = git('ls-tree', '-r', '--name-only', ESKI, 'src/cekirdek', 'src/ortak').toString().trim().split('\n'); } catch { return; }
  for (const y of l) { const h = yer(`eski/${y}`); fs.mkdirSync(path.dirname(h), { recursive: true }); fs.writeFileSync(h, git('show', `${ESKI}:${y}`)); }
  fs.writeFileSync(yer('eski/package.json'), '{"type":"module"}');
  Eski = (await import(/* @vite-ignore */ pathToFileURL(yer('eski/src/cekirdek/depo.ts')).href) as { Depo: typeof Depo }).Depo;
}

interface Adim { n: number; islem: Islem; asil?: Islem & { izler?: { id: Kimlik }[] } }
interface Ic { n: number; gecmis: { geri: Adim[]; ileri: Adim[] }; nesilYaz(): void }
const ic = (d: Depo): Ic => d as unknown as Ic;
const esit = (a: unknown, b: unknown): void => { if (!isDeepStrictEqual(a, b)) expect(a).toEqual(b); };
const duz = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const gecmisi = (d: Depo): Ic['gecmis'] => ({ geri: [...ic(d).gecmis.geri], ileri: [...ic(d).gecmis.ileri] });
const tablolar = Object.keys(TABLOLAR) as Tablo[];
let saat = Date.UTC(2026, 9, 1);
const simdi = (): string => new Date(saat += 1000).toISOString();
const yap = (p: Proje, i: Islem | null): Proje => i ? I.uygula(p, i, 'ileri') : p;

function kaydet(r: Rast, p: Proje, replik: Kimlik): Islem | null {
  const m: Medya = { ...sesMedyasi(tam(r, 20_000, 90_000)), kayit: { zaman: simdi(), olculenOran: null, bosluklar: [], yarim: false } }, tamam = { ...m, sha256: ozet(m.id) }, b = I.belgeKur(tamam), q = p.replikler.find(x => x.id === replik)!;
  return I.alimYerlestir(p, { medya: tamam, belge: b, alim: I.alimKur(tamam, b), replik, konum: q.giris + tam(r, -500, 500) });
}
const gidis = (y: Proje, kisi: string): GidisManifesti => paketOku(duz(gidisManifesti(y, { kisi, karakterler: [], video: false }, yeni(), simdi(), null))) as GidisManifesti;
const sesler = (m: DonusManifesti): Map<Kimlik, Medya> => new Map(m.alimlar.map(a => [a.id, { ...sesMedyasi(a.dosyaBas + a.dosyaBoy), sha256: a.dosya.sha256, kayit: { zaman: a.zaman ?? '', olculenOran: null, bosluklar: [], yarim: false } }]));
class Oyuncu {
  p: Proje; readonly ad: string;
  constructor(y: Proje, ad: string) { this.ad = ad; const b = bosProje(y.ad, y.oran); this.p = yap(b, gidisIslemi(b, gidis(y, ad)).islem); }
  tekrar(r: Rast, y: Proje): Islem | null {
    if (r() < 0.6) this.p = yap(this.p, gidisIslemi(this.p, gidis(y, this.ad)).islem);
    const l = this.p.replikler.filter(q => q.metin.trim());
    if (!l.length) return null;
    const q = sec(r, l);
    this.p = yap(this.p, kaydet(r, this.p, q.id));
    const son = this.p.alimlar.at(-1)!.id, m = donusHazirla(this.p, { kisi: this.ad, hepsi: false }, yeni(), simdi()).manifest;
    m.alimlar = m.alimlar.filter(a => a.id === son); m.replikler = m.replikler.filter(x => x.id === q.id);
    const g = paketOku(duz(m)) as DonusManifesti;
    return g.alimlar.length ? donusIslemi(y, g, sesler(g)).islem : null;
  }
}
function metinIsi(r: Rast, p: Proje): Islem | null {
  const q = p.replikler.length ? sec(r, p.replikler) : null, bas = tam(r, 0, 3_000_000);
  if (!q || r() < 0.15) return I.replikEkle(p, { giris: bas, cikis: bas + tam(r, 10_000, 90_000), metin: `yeni ${tam(r, 1, 999)}` });
  switch (tam(r, 0, 6)) {
    case 0: case 1: return I.replikDegistir(p, q.id, { metin: `söz ${tam(r, 1, 9999)}` });
    case 2: { const kay = tam(r, -q.giris, 200_000); return I.replikDegistir(p, q.id, { giris: q.giris + kay, cikis: q.cikis + kay }); }
    case 3: return I.yenidenIste(p, q.id, 'gürültü');
    case 4: return q.durum === 'yeniden' ? I.yenidenVazgec(p, q.id) : I.replikDegistir(p, q.id, { cikis: q.cikis + tam(r, 1, 9000) });
    case 5: return I.replikKisi(p, q.id, sec(r, ['Ayşe', 'Mehmet', `Kişi ${tam(r, 1, 9)}`]));
    default: return p.replikler.length > 4 ? I.replikSil(p, [q.id]) : null;
  }
}
function kullaniciIsi(r: Rast, p: Proje): Islem | null {
  const z = r();
  if (z < 0.2 && p.replikler.length) return kaydet(r, p, sec(r, p.replikler).id);
  if (z < 0.35) return metinIsi(r, p);
  if (z < 0.45 && p.klipler.length) return I.klipSil(p, [sec(r, p.klipler).id]);
  if (z < 0.55) { const a = p.alimlar.filter(x => x.replik !== null); return a.length ? I.alimSec(p, sec(r, a).replik!, sec(r, a).id) ?? I.alimSec(p, a[0]!.replik!, a[0]!.id) : null; }
  return rastgeleIslem(r, p);
}

function ciftler(p: Proje): Kimlik[] {
  const sahip = new Map(p.alimlar.map(a => [a.belge, a.replik])), c = new Map<Kimlik, Set<string>>();
  for (const k of p.klipler) if (!I.ayriKlip(k)) { const b = k.kaynak.tur === 'belge' ? k.kaynak.belge : 'comp', r = k.kaynak.tur === 'belge' ? sahip.get(k.kaynak.belge) : k.kaynak.replik; if (r) { const l = c.get(r); if (l) l.add(b); else c.set(r, new Set([b])); } }
  return [...c].filter(([, l]) => l.size > 1).map(([r]) => r);
}
function saglam(p: Proje): void {
  const { bayt } = projeYaz({ bicim: 'resona-proje', surum: [1, 0], gerekenler: [], nesil: 1, oncekiOzet: null, yazan: 'x', yazildi: 'x', proje: p }, []), o = projeOku(bayt);
  expect(o.uyarilar).toEqual([]);
  esit(o.dosya.proje, duz(p));
}
type Alanlar = Map<string, string>;
const gorulen = new WeakMap<object, Alanlar>();
function alanlari(t: string, v: object): Alanlar {
  let c = gorulen.get(v);
  if (c) return c;
  c = new Map();
  for (const [a, x] of Object.entries(v)) if (a === 'ekler') for (const [e, y] of Object.entries(x as object)) c.set(`${t}|${(v as Replik).id}|ekler|${e}`, JSON.stringify(y)); else c.set(`${t}|${(v as Replik).id}|${a}`, JSON.stringify(x));
  gorulen.set(v, c);
  return c;
}
function dokum(p: Proje): Alanlar {
  const c: Alanlar = new Map(), { ad, panYasasi, zamanCizgisi, zamanKodu, ekler } = p;
  for (const x of [alanlari('proje', { id: p.id, ad, panYasasi, zamanCizgisi, zamanKodu, ...(ekler ? { ekler } : {}) }), alanlari('master', p.master), ...tablolar.flatMap(t => p[t].map(v => alanlari(t, v)))]) for (const [k, v] of x) c.set(k, v);
  return c;
}
function farkli(a: Proje, b: Proje): Set<string> {
  const x = dokum(a), y = dokum(b), c = new Set<string>();
  for (const [k, v] of x) if (y.get(k) !== v) c.add(k);
  for (const k of y.keys()) if (!x.has(k)) c.add(k);
  return c;
}
const kaliciler = (i: Islem): string[] => (i.kalici ?? []).map(d => `${d.tablo}|${d.id}`);
interface Iz { once: Proje; sonra: Proje; dokunan: Set<string> | null }

function kopyala(k: string, h: string): void {
  for (const a of ['nesil', 'islem', 'medya']) if (fs.existsSync(path.join(k, a))) fs.cpSync(path.join(k, a), path.join(h, a), { recursive: true });
}
const sayac = { dizi: 0, kullanici: 0, gelen: 0, geriAl: 0, yinele: 0, yuzen: 0, dusen: 0, donen: 0, nokta: 0, acilis: 0, kesik: 0, nesilsiz: 0, eski: 0, sikistirma: 0 };

function dizi(tohum: number, klasor: string): void {
  const r = rast(tohum), yonetmen = tohum % 2 === 0, k = path.join(klasor, `d${tohum}`);
  let d = Depo.olustur(k, 'Bölüm', 48000), taban = bosProje('Bölüm', 48000);
  const geriY: string[] = [], ileriY: string[] = [], izler = new Map<number, Iz>(), kayitlar = new Set<string>(), anlar = new Map<number, { proje: Proje; gecmis: Ic['gecmis'] }>(), noktalar: string[] = [];
  const sakla = (): void => { anlar.set(ic(d).n, { proje: d.proje, gecmis: gecmisi(d) }); };
  const denetle = (): void => {
    expect(d.geriAd).toBe(geriY.at(-1) ?? null); expect(d.yineleAd).toBe(ileriY.at(-1) ?? null);
    expect(ciftler(d.proje)).toEqual([]);
    const var_ = new Set([...d.proje.medya.map(x => `medya|${x.id}`), ...d.proje.belgeler.map(x => `belgeler|${x.id}`), ...d.proje.alimlar.map(x => `alimlar|${x.id}`)]);
    for (const x of kayitlar) expect(var_.has(x)).toBe(true);
    saglam(d.proje);
  };
  const uygula = (i: Islem | null, gelen: boolean): void => {
    if (!i) return;
    const once = d.proje, { n } = ic(d);
    d.uygula(i, gelen);
    if (ic(d).n === n) return;
    const { islem } = ic(d).gecmis.geri.at(-1)!;
    for (const x of kaliciler(islem)) kayitlar.add(x);
    izler.set(ic(d).n, { once, sonra: d.proje, dokunan: gelen ? farkli(once, d.proje) : null });
    if (gelen) sayac.gelen++; else { sayac.kullanici++; geriY.push(islem.ad); ileriY.length = 0; }
    sakla();
  };
  const dokunulmayan = (hedef: Proje, n: number): void => {
    const dokunan = new Set(ic(d).gecmis.geri.filter(a => a.asil && a.n > n).flatMap(a => [...izler.get(a.n)!.dokunan!]));
    for (const x of dokunan) if (x.endsWith('|giris')) dokunan.add(x.replace(/giris$/, 'comp'));
    const izi = new Set(hedef.izler.map(z => z.id));
    for (const a of ic(d).gecmis.geri) if (a.asil && a.n > n) for (const z of a.asil.izler ?? []) if (!izi.has(z.id)) dokunan.add(`izler|${z.id}|id`);
    for (const x of farkli(hedef, d.proje)) { const [t, id] = x.split('|'); if (!dokunan.has(x) && !dokunan.has(`${t}|${id}|id`) && !kayitlar.has(`${t}|${id}`)) throw new Error(`gelen adımın dokunmadığı alan değişti: ${x} ${dokum(hedef).get(x)} > ${dokum(d.proje).get(x)} (tohum ${tohum})`); }
  };
  const adim = (tur: 'geriAl' | 'yinele'): boolean => {
    const [al, ver] = tur === 'geriAl' ? [geriY, ileriY] : [ileriY, geriY], g = ic(d).gecmis, a = tur === 'geriAl' ? g.geri.findLast(x => !x.asil) : g.ileri.at(-1), once = d.proje;
    const bos = g.geri.filter(x => x.asil && !x.islem.ileri.length).length;
    const oldu = al.length > 0;
    expect(d[tur]()).toBe(oldu);
    if (!oldu) { expect(d.proje).toBe(once); return false; }
    ver.push(al.pop()!); sayac[tur]++; sayac.dusen += d.dusen;
    const yeniBos = ic(d).gecmis.geri.filter(x => x.asil && !x.islem.ileri.length).length;
    sayac.donen += Math.max(0, bos + d.dusen - yeniBos);
    const z = izler.get(a!.n)!, ustte = ic(d).gecmis.geri.some(x => x.asil && x.n > a!.n);
    if (ustte) sayac.yuzen++;
    dokunulmayan(tur === 'geriAl' ? z.once : z.sonra, a!.n);
    sakla();
    return true;
  };
  const ac = (h: string, n: number, uyari = false): void => {
    const e = Depo.ac(h), x = anlar.get(n)!;
    expect(ic(e).n).toBe(n); esit(e.proje, duz(x.proje)); esit(duz(gecmisi(e)), duz(x.gecmis));
    if (!uyari) expect(e.rapor.uyarilar).toEqual([]);
    e.kapat();
  };
  const kes = (): void => {
    const h = `${k}-kesik`; kopyala(k, h);
    const l = fs.readdirSync(path.join(h, 'islem')).filter(a => a.endsWith('.gunluk')).sort(), y = path.join(h, 'islem', l.at(-1)!), b = fs.readFileSync(y), ilk = b.indexOf(10) + 1, basN = (JSON.parse(b.subarray(9, ilk).toString()) as { n: number }).n;
    const son = tam(r, ilk, b.length), kalan = b.subarray(0, son), tamSatir = kalan.subarray(ilk).filter(x => x === 10).length, artik = son > ilk && b[son - 1] !== 10;
    const eksikSatirTam = artik && b[son] === 10, n = basN + tamSatir + (eksikSatirTam ? 1 : 0);
    fs.writeFileSync(y, kalan); sayac.kesik++;
    const nesiller = fs.readdirSync(path.join(h, 'nesil')).filter(a => a.endsWith('.json')).sort(), nesilsiz = nesiller.length > 1 && r() < 0.35;
    if (nesilsiz) { fs.rmSync(path.join(h, 'nesil', nesiller.at(-1)!)); sayac.nesilsiz++; }
    if (Eski) { const e = Eski.ac(h, { salt: true }); esit(e.proje, duz(anlar.get(n)!.proje)); e.kapat(); sayac.eski++; }
    ac(h, n, nesilsiz || (artik && !eksikSatirTam));
    if (Eski && r() < 0.3) { const e = Eski.ac(h), p = e.proje; esit(p, duz(anlar.get(n)!.proje)); if (r() < 0.5) e.geriAl(); if (r() < 0.5) e.uygula(I.izEkle(e.proje, 'eski')!); const s = duz(e.proje); e.kapat(); const f = Depo.ac(h); esit(f.proje, s); f.geriAl(); f.kapat(); }
    temizle(h);
  };
  sakla();
  for (let i = 0; i < 4; i++) taban = yap(taban, I.replikEkle(taban, { giris: 50_000 + i * 200_000, cikis: 150_000 + i * 200_000, metin: `söz ${i}` }));
  for (const [i, q] of taban.replikler.entries()) taban = yap(taban, I.replikKisi(taban, q.id, ['Ayşe', 'Mehmet'][i % 2]!));
  if (yonetmen) for (const q of taban.replikler) { uygula(I.replikEkle(d.proje, { giris: q.giris, cikis: q.cikis, metin: q.metin }), false); uygula(I.replikKisi(d.proje, d.proje.replikler.at(-1)!.id, I.replikAdi(taban, q).split(' ')[0]!), false); }
  else { uygula(gidisIslemi(d.proje, gidis(taban, 'Bölüm')).islem, false); geriY.length = 0; }
  const oyuncular = yonetmen ? ['Ayşe', 'Mehmet'].map(ad => new Oyuncu(d.proje, ad)) : [];
  const gelen = (): void => {
    if (yonetmen) return uygula(sec(r, oyuncular).tekrar(r, d.proje), true);
    if (r() < 0.08 && d.proje.videolar.length < 3) { const m: Medya = { ...sesMedyasi(1), tur: 'video', video: { en: 1920, boy: 1080, hiz: { pay: 25, payda: 1 }, kareSayisi: 100 } }; delete m.ses; return uygula(I.videoEkle(d.proje, m, 1e6), true); }
    for (let i = tam(r, 1, 3); i > 0; i--) taban = yap(taban, metinIsi(r, taban));
    uygula(gidisIslemi(d.proje, gidis(taban, 'Bölüm')).islem, true);
  };
  for (let i = tam(r, 14, 34); i > 0; i--) {
    const z = r();
    if (z < 0.3) uygula(kullaniciIsi(r, d.proje), false);
    else if (z < 0.58) gelen();
    else if (z < 0.76) { const once = d.proje; if (adim('geriAl') && r() < 0.4) { expect(adim('yinele')).toBe(true); esit(duz(d.proje), duz(once)); } }
    else if (z < 0.86) { const once = d.proje; if (adim('yinele') && r() < 0.3) { expect(adim('geriAl')).toBe(true); esit(duz(d.proje), duz(once)); } }
    else if (z < 0.89) { d.nokta(`n${i}`); sayac.sikistirma++; const l = d.noktalar(); noktalar.push(l.at(-1)!.dosya); }
    else if (z < 0.92) { const once = d.proje, n = ic(d).n; if (noktalar.length && r() < 0.7) d.noktayaDon(sec(r, noktalar)); else d.acilisaDon(); if (ic(d).n !== n) { izler.set(ic(d).n, { once, sonra: d.proje, dokunan: null }); geriY.push(ic(d).gecmis.geri.at(-1)!.islem.ad); ileriY.length = 0; sayac.nokta++; sakla(); } }
    else if (z < 0.95) { ic(d).nesilYaz(); sayac.sikistirma++; }
    else if (z < 0.98) { d.kapat(); d = Depo.ac(k); expect(d.rapor.uyarilar).toEqual([]); const x = anlar.get(ic(d).n)!; esit(d.proje, duz(x.proje)); esit(duz(gecmisi(d)), duz(x.gecmis)); sayac.acilis++; }
    else kes();
    denetle();
  }
  kes();
  while (adim('geriAl')) denetle();
  while (adim('yinele')) denetle();
  d.kapat(); ac(k, ic(d).n);
  if (Eski) { const e = Eski.ac(k, { salt: true }); esit(e.proje, duz(d.proje)); e.kapat(); }
  sayac.dizi++;
  temizle(k);
}

export function gelenSinamasi(parca: number, parcalar: number, diziler: number): void {
  beforeAll(eskiyiAl);
  afterAll(() => { vi.restoreAllMocks(); temizle(kok); });
  for (let p = 0; p < 6; p++) test(`OS12: rastgele kullanıcı işleri arasına gelen adımlar, ${parca}. bölüm, ${p + 1}/6`, () => {
    const bosalt = vi.spyOn(fs, 'fsyncSync').mockImplementation(() => {});
    try { for (let i = parca - 1 + p * parcalar; i < diziler; i += parcalar * 6) try { dizi(i, kok); } catch (h) { throw new Error(`tohum ${i}`, { cause: h }); } } finally { bosalt.mockRestore(); }
  });
  test('OS12: her durum gerçekten denendi', () => {
    for (const [ad, n] of Object.entries(sayac)) if (ad !== 'eski' || Eski) expect(n, ad).toBeGreaterThan(10);
  });
}
