import type { Isaret, Kimlik, Klip, Proje } from '../../ortak/proje.ts';
import { cetvelAdimi, pikselde, type Gorunum } from '../mantik/gorunum.ts';
import { ISARET_BOY, isaretYerleri, siraliIsaretler, type IsaretYeri } from '../mantik/isaret.ts';
import { klipAlimi, replikAdi } from '../mantik/replik.ts';
import { turet } from '../mantik/renk.ts';
import { canliSutunlar, type CanliDalga } from '../mantik/serit.ts';
import { cizimSirasi } from '../mantik/secim.ts';
import { dbSayi, kisaZaman } from '../mantik/yazim.ts';
import type { IzYerleri } from '../mantik/yerlesim.ts';
import { TUTAMAC, tutamaclar } from '../mantik/yumusak.ts';
import { belgeBoyu, tepeKati, tepeOku } from './tepeler.ts';

export const CETVEL = 28, KLIP_BASLIK = 20;
const YAZI = '"Segoe UI Variable Text","Segoe UI Variable","Segoe UI",sans-serif';

export const ROZET_GENIS = 110;

export interface CanliKlip { ust: number; boy: number; ad: string; ilk: number; son: number; dalga: CanliDalga }
export interface AlimKatlari { ust: number; kat: number; renk: string; l: { klip: Klip | null; kul: boolean }[] }
export interface CizimGirdisi { p: Proje; g: Gorunum; en: number; boy: number; yer: IzYerleri; kayit: CanliKlip | null; kayitIz: Kimlik | null; dikey: number; tavan: number; seciliIsaret: Kimlik | null; secili: ReadonlySet<Kimlik>; tutamacli: ReadonlySet<Kimlik>; cizgi: number | null; rozetler?: ReadonlyMap<Kimlik, unknown>; katlar?: AlimKatlari | null }

export function cizelgeCiz(x: CanvasRenderingContext2D, { p, g, en, boy, yer, kayit, kayitIz, dikey, tavan, seciliIsaret, secili, tutamacli, cizgi, rozetler, katlar }: CizimGirdisi): void {
  const { buyuk, kucuk, basamak } = cetvelAdimi(g.sik, p.oran), bas = g.bas / p.oran, son = (g.bas + en * g.sik) / p.oran;
  const kac = Math.round(buyuk / kucuk);
  for (let i = Math.ceil(bas / kucuk); i * kucuk <= son; i++) {
    x.fillStyle = i % kac ? '#222527' : '#34393B';
    x.fillRect(Math.round(pikselde(g, i * kucuk * p.oran)), tavan, 1, boy - tavan);
  }
  x.save();
  x.beginPath(); x.rect(0, tavan, en, boy - tavan); x.clip();
  p.izler.forEach((z, i) => {
    const izBoy = yer.boy[i] ?? 0, y = tavan + (yer.ust[i] ?? 0) - dikey;
    if (y > boy || y + izBoy < tavan) return;
    if (z.id === kayitIz) { x.fillStyle = 'rgb(255 90 77 / .08)'; x.fillRect(0, y, en, izBoy - 1); }
    x.fillStyle = '#3A3F42'; x.fillRect(0, y + izBoy - 1, en, 1);
    const soluk = z.sustur || (!z.solo && p.izler.some(q => q.solo));
    for (const k of cizimSirasi(p.klipler.filter(q => q.iz === z.id))) {
      const a = pikselde(g, k.bas), b = pikselde(g, k.bas + k.uzunluk);
      if (b < 0 || a > en) continue;
      klipCiz(x, p, k, a, b, y + 2, izBoy - 5, g, en, k.renk ?? z.renk, secili.has(k.id), soluk || k.sustur, rozetler?.has(k.id) ? (b - a >= ROZET_GENIS ? 64 : 26) : 0, KLIP_BASLIK, tutamacli.has(k.id));
    }
  });
  katlar?.l.forEach(({ klip: k, kul }, i) => {
    const y = tavan + katlar.ust + i * katlar.kat - dikey;
    if (y > boy || y + katlar.kat < tavan) return;
    x.fillStyle = 'rgb(17 19 20 / .55)'; x.fillRect(0, y, en, katlar.kat - 1);
    x.fillStyle = '#3A3F42'; x.fillRect(0, y + katlar.kat - 1, en, 1);
    const a = k ? pikselde(g, k.bas) : 0, b = k ? pikselde(g, k.bas + k.uzunluk) : -1;
    if (k && b >= 0 && a <= en) klipCiz(x, p, k, a, b, y + 3, katlar.kat - 7, g, en, katlar.renk, false, !kul, 0, 0);
  });
  if (kayit) canliCiz(x, kayit, g, en, tavan + kayit.ust - dikey + 2);
  const isaretler = isaretYerleri(p.isaretler, g, en, isaretEni);
  x.globalAlpha = 0.6;
  let cizilen = -1;
  for (const { i, x: a } of isaretler) { const q = Math.round(a); if (q > cizilen) { cizilen = q; x.fillStyle = turet(i.renk).renk; x.fillRect(q, tavan, 1, boy - tavan); } }
  x.globalAlpha = 1;
  if (cizgi !== null) { x.fillStyle = '#F0B43C'; x.fillRect(Math.round(pikselde(g, cizgi)), tavan, 1, boy); }
  x.restore();
  x.fillStyle = '#25282A'; x.fillRect(0, 0, en, CETVEL);
  x.fillStyle = '#3A3F42'; x.fillRect(0, CETVEL - 1, en, 1);
  if (tavan > CETVEL) isaretleriCiz(x, isaretler, en, tavan, seciliIsaret);
  x.font = `13px ${YAZI}`; x.textBaseline = 'middle'; x.textAlign = 'left';
  for (let i = Math.floor(bas / kucuk); i * kucuk <= son; i++) {
    const px = Math.round(pikselde(g, i * kucuk * p.oran)), ana = i % kac === 0;
    x.fillStyle = ana ? '#8A9193' : '#565E61'; x.fillRect(px, ana ? 18 : 23, 1, ana ? 9 : 4);
    if (!ana) continue;
    const yazi = kisaZaman(i * kucuk, basamak);
    if (px + 4 + x.measureText(yazi).width <= en) { x.fillStyle = '#B4B8B8'; x.fillText(yazi, px + 4, 11); }
  }
}

let olcer: CanvasRenderingContext2D | null = null;
const isaretEnleri = new Map<string, number>();
export function isaretEni(ad: string): number {
  let w = isaretEnleri.get(ad);
  if (w !== undefined) return w;
  olcer ??= document.createElement('canvas').getContext('2d');
  if (!olcer) return 60;
  olcer.font = `13px ${YAZI}`; w = olcer.measureText(ad).width;
  if (isaretEnleri.size > 2000) isaretEnleri.clear();
  isaretEnleri.set(ad, w);
  return w;
}
export const cizelgeIsaretleri = (l: readonly Isaret[], g: Gorunum, en: number): IsaretYeri[] => isaretYerleri(l, g, en, isaretEni);
function isaretleriCiz(x: CanvasRenderingContext2D, l: readonly IsaretYeri[], en: number, tavan: number, secili: Kimlik | null): void {
  x.fillStyle = '#1D1F21'; x.fillRect(0, CETVEL, en, ISARET_BOY);
  x.fillStyle = '#3A3F42'; x.fillRect(0, tavan - 1, en, 1);
  x.font = `13px ${YAZI}`; x.textBaseline = 'middle'; x.textAlign = 'left';
  for (const { i, x: a, w } of l) {
    const c = turet(i.renk), q = Math.round(a), sec = i.id === secili, y = CETVEL + 2, h = ISARET_BOY - 5;
    x.fillStyle = sec ? '#E8E8E4' : c.baslik; x.beginPath(); x.roundRect(q, y, w, h, [0, 4, 4, 0]); x.fill();
    x.fillStyle = c.renk; x.fillRect(q, y, 3, h + 3);
    const yazi = w > 20 ? sigan(x, i.ad, w - 11) : '';
    if (yazi) { x.fillStyle = sec ? '#17181A' : '#E8E8E4'; x.fillText(yazi, q + 7, y + h / 2 + 0.5); }
  }
}
export function flamaCiz(x: CanvasRenderingContext2D, l: readonly Isaret[], g: Gorunum, en: number, boy: number, ust = 0): void {
  let once = -Infinity;
  for (const i of siraliIsaretler(l)) {
    const q = Math.round(pikselde(g, i.konum));
    if (q > en) break;
    if (q < -10 || q === once) continue;
    once = q;
    x.fillStyle = turet(i.renk).dalga;
    const h = Math.min(8, boy - ust);
    x.globalAlpha = 0.6; x.fillRect(q, ust, 1, boy - ust); x.globalAlpha = 1;
    x.beginPath(); x.moveTo(q, ust); x.lineTo(q + 9, ust + h / 2); x.lineTo(q, ust + h); x.fill();
  }
}

function canliCiz(x: CanvasRenderingContext2D, k: CanliKlip, g: Gorunum, en: number, y: number): void {
  const a = pikselde(g, k.ilk), b = pikselde(g, k.son), sol = Math.max(-4, a), w = Math.min(en + 4, b) - sol, h = k.boy - 5, dy = y + KLIP_BASLIK, dh = h - KLIP_BASLIK, orta = dy + dh / 2;
  if (w < 1 || b < 0 || a > en) return;
  x.save();
  x.beginPath(); x.roundRect(sol, y, w, h, 2); x.clip();
  x.fillStyle = '#4A1815'; x.fillRect(sol, y, w, h);
  x.fillStyle = '#C62A22'; x.fillRect(sol, y, w, KLIP_BASLIK);
  x.fillStyle = '#FF8A80';
  canliSutunlar(k.dalga, g, a, Math.min(en, b), (i, v, u) => x.fillRect(i, orta - u * (dh / 2 - 2), 1, Math.max(1, (u - v) * (dh / 2 - 2))));
  x.fillStyle = '#fff'; x.font = `600 13px ${YAZI}`; x.textBaseline = 'middle'; x.textAlign = 'left';
  if (w > 60) x.fillText(k.ad, Math.max(sol, 0) + 6, y + KLIP_BASLIK / 2 + 0.5);
  x.restore();
}

const sonuc: [number, number] = [0, 0];
function klipCiz(x: CanvasRenderingContext2D, p: Proje, k: Proje['klipler'][number], a: number, b: number, y: number, h: number, g: Gorunum, en: number, renk: string, secili: boolean, soluk: boolean, rozet: number, baslik = KLIP_BASLIK, tutamacli = false): void {
  const r = turet(renk), sol = Math.max(-4, a), sag = Math.min(en + 4, b), w = Math.max(2, sag - sol);
  x.save();
  x.beginPath(); x.roundRect(sol, y, w, h, 2); x.clip();
  if (soluk) x.globalAlpha = 0.45;
  x.fillStyle = r.govde; x.fillRect(sol, y, w, h);
  x.fillStyle = r.baslik; x.fillRect(sol, y, w, baslik);
  const dy = y + baslik, dh = h - baslik, orta = dy + dh / 2, kay = k.kaynak, belge = kay.tur === 'belge' ? p.belgeler.find(q => q.id === kay.belge) : undefined;
  x.fillStyle = r.dalga;
  if (belge && dh > 8) {
    const bd = belge.oran / p.oran, boy = belgeBoyu(p, belge.id), sik = g.sik * bd, kat = tepeKati(sik), kaz = 10 ** (Math.max(-90, dbSayi(k.kazanc)) / 20), yar = dh / 2 - 2;
    const x0 = Math.max(0, Math.floor(a)), x1 = Math.min(en, Math.ceil(b));
    for (let i = x0; i < x1; i++) {
      const t = (k.icerikBas + (g.bas + i * g.sik - k.bas)) * bd;
      if (t + sik < 0 || t >= boy) continue;
      if (!tepeOku(belge.id, boy, t, t + sik, kat, sonuc)) { x.fillRect(i, orta, 1, 1); continue; }
      const u = Math.min(1, Math.max(-1, sonuc[1] * kaz)), v = Math.min(1, Math.max(-1, sonuc[0] * kaz));
      x.fillRect(i, orta - u * yar, 1, Math.max(1, (u - v) * yar));
    }
  }
  x.strokeStyle = '#E8E8E4'; x.lineWidth = 1.5;
  if (k.girisFade?.uzunluk) { x.beginPath(); x.moveTo(a, y + h); x.lineTo(a + k.girisFade.uzunluk / g.sik, dy); x.stroke(); }
  if (k.cikisFade?.uzunluk) { x.beginPath(); x.moveTo(b - k.cikisFade.uzunluk / g.sik, dy); x.lineTo(b, y + h); x.stroke(); }
  if (baslik && w - rozet > 24) {
    const { replik } = klipAlimi(p, k), metin = replik?.metin.replace(/\s+/g, ' ').trim();
    x.fillStyle = '#E8E8E4'; x.font = `13px ${YAZI}`; x.textBaseline = 'middle';
    x.fillText(sigan(x, metin || (replik ? replikAdi(p, replik) : k.ad), w - 12 - rozet), Math.max(sol, 0) + 6, y + KLIP_BASLIK / 2 + 0.5);
  }
  x.restore();
  const t = tutamacli ? tutamaclar(k, a, b, dy, dh, g.sik) : null;
  if (t) for (const [q, yon] of [[t.giris, 1], [t.cikis, -1]] as const) {
    x.fillStyle = '#17181A'; x.beginPath(); x.roundRect(q - 1, t.y - 1, TUTAMAC + 2, TUTAMAC + 2, 4); x.fill();
    x.fillStyle = '#E8E8E4'; x.beginPath(); x.roundRect(q, t.y, TUTAMAC, TUTAMAC, 3); x.fill();
    const dis = yon > 0 ? q + 2.5 : q + TUTAMAC - 2.5, ic = yon > 0 ? q + TUTAMAC - 2.5 : q + 2.5;
    x.fillStyle = '#17181A'; x.beginPath(); x.moveTo(dis, t.y + TUTAMAC - 3); x.lineTo(ic, t.y + 3); x.lineTo(ic, t.y + TUTAMAC - 3); x.fill();
  }
  if (secili) {
    x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.roundRect(sol, y, w, h, 2); x.stroke();
    if (b - a > 24) { x.fillStyle = '#fff'; for (const q of [a, b]) x.fillRect(q - 2, y + h / 2 - 9, 4, 18); }
  }
}
const enler = new Map<string, string>();
function sigan(x: CanvasRenderingContext2D, m: string, en: number): string {
  const a = `${Math.round(en)}|${m}`, v = enler.get(a);
  if (v !== undefined) return v;
  let s = m;
  if (x.measureText(m).width > en) { let l = 0, u = m.length; while (l < u) { const o = (l + u + 1) >> 1; if (x.measureText(m.slice(0, o) + '…').width <= en) l = o; else u = o - 1; } if (/[\uD800-\uDBFF]/.test(m.charAt(l - 1))) l--; s = l ? m.slice(0, l).trimEnd() + '…' : ''; }
  if (enler.size > 2000) enler.clear();
  enler.set(a, s);
  return s;
}
