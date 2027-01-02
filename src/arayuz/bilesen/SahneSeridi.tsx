import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent as KE, type PointerEvent as PE, type ReactNode } from 'react';
import type { Kesir, Kimlik, Proje } from '../../ortak/proje.ts';
import { cetvelAdimi, kis, pikselde, type Gorunum } from '../mantik/gorunum.ts';
import { isaretYakin, sonIsaret } from '../mantik/isaret.ts';
import { turet } from '../mantik/renk.ts';
import {
  AkanImlec, BOY_EN_AZ, BOY_VARSAYILAN, boyEnCok, boySinirla, CanliDalga, canliSutunlar, elleDegisti as elleDegis, eneCevir, enYakinSik, gorunenBoy, hepsi, izle, IZLEME_BASI,
  kareAtla, kareBoyu, kareHizi, katlar, oradaki, pencere, pencereKaydir, pencereOrtala, secilenYer, seritDizini, sinirda, tumBoy, uctanCek, yakinlas, type CanliKayit, type SeritDizini, type SeritKlip, type Sinir,
} from '../mantik/serit.ts';
import { dbSayi, kisaZaman, sayacYaz, sayiYaz } from '../mantik/yazim.ts';
import { flamaCiz } from './cizim.ts';
import { degisken, Simge, tuvalHazirla, useBoy, useHerKare } from './ortak.tsx';
import '../stil/serit.css';

export type TepeOkuyucu = (belge: Kimlik, boy: number, bas: number, son: number, kat: number, sonuc: [number, number]) => boolean;
export interface SahneSeridiOzellikleri {
  p: Proje; sol?: ReactNode; seciliReplik?: Kimlik | null | undefined;
  imlecOku: () => number; imlecTasi: (ornek: number) => void;
  cal: () => void; dur: () => void; caliyorMu: () => boolean; kayittaMi: () => boolean;
  gorunumOku: () => Gorunum | null; gorunumKoy: (g: Gorunum) => void;
  gorunumEn?: number | undefined;
  enYakin?: number | undefined;
  izler?: boolean; elleDegisti?: (() => void) | undefined;
  canliOku: () => CanliKayit | null; kayitIlkiOku?: (bas: number) => number; tepeOku: TepeOkuyucu;
  tepeSurumu?: () => number;
  boy: number | null | undefined; boyKoy: (px: number | null, yaz: boolean) => void; varsayilanBoy?: number;
  duzMu?: () => boolean; bolgeOku?: () => readonly [number, number] | null; bolgeCiz?: (a: number, b: number, bitti: boolean) => void;
  surukBildir?: (iptal: (() => boolean) | null) => void;
}

const YAZI = '"Segoe UI Variable Text","Segoe UI Variable","Segoe UI",sans-serif';
const R = { kuyu: '#101112', zemin: '#1D1F21', cizgi: '#3A3F42', ince: '#565E61', kenar: '#8A9193', metin: '#B4B8B8', ses: '#87949A', canli: '#FF8A80', canliZemin: 'rgb(255 90 77/.2)' };
const tepe: [number, number] = [0, 0];

export function dalgaCiz(x: CanvasRenderingContext2D, o: SeritKlip, oran: number, g: Gorunum, en: number, y: number, h: number, oku: TepeOkuyucu): boolean {
  if (!o.belge || h < 6) return false;
  const { k, belge, belgeBoy } = o, bd = belge.oran / oran, sik = g.sik * bd, kat = Math.max(0, Math.floor(Math.log2(Math.max(1, sik)))), kaz = 10 ** (Math.max(-90, dbSayi(k.kazanc)) / 20), yar = h / 2 - 1, orta = y + h / 2;
  const x0 = Math.max(0, Math.floor(pikselde(g, k.bas))), x1 = Math.min(en, Math.ceil(pikselde(g, k.bas + k.uzunluk)));
  let eksik = false;
  for (let i = x0; i < x1; i++) {
    const t = (k.icerikBas + g.bas + i * g.sik - k.bas) * bd;
    if (t + sik < 0 || t >= belgeBoy) continue;
    if (!oku(belge.id, belgeBoy, t, t + sik, kat, tepe)) { eksik = true; continue; }
    const u = kis(tepe[1] * kaz, -1, 1), v = kis(tepe[0] * kaz, -1, 1);
    x.fillRect(i, orta - u * yar, 1, Math.max(1, (u - v) * yar));
  }
  return eksik;
}

function yakinCiz(x: CanvasRenderingContext2D, d: SeritDizini, g: Gorunum, en: number, boy: number, cetvel: number, oran: number, hiz: Kesir | null, secili: Kimlik | null, oku: TepeOkuyucu): boolean {
  const ic = boy - cetvel, kayitBoy = Math.round(ic * 0.42), sesBoy = ic - kayitBoy, ky = cetvel + sesBoy;
  let eksik = false;
  for (const r of d.replikler) {
    const a = pikselde(g, r.giris), b = pikselde(g, r.cikis);
    if (b < 0 || a > en) continue;
    const c = turet(r.renk), w = Math.max(1, b - a - 1);
    x.fillStyle = r.id === secili ? c.baslik : c.govde; x.fillRect(a, cetvel, w, ic);
    x.fillStyle = r.id === secili ? '#fff' : c.renk; x.fillRect(a, cetvel, w, 3);
  }
  const kare = kareBoyu(oran, hiz) / g.sik;
  if (hiz && kare >= 6) {
    x.fillStyle = 'rgb(255 255 255/.09)';
    for (let i = Math.floor(g.bas / (kare * g.sik)); ; i++) { const q = pikselde(g, i * kare * g.sik); if (q > en) break; x.fillRect(Math.round(q), cetvel, 1, ic); }
  }
  x.fillStyle = R.ses;
  for (const o of d.ozgun) if (dalgaCiz(x, o, oran, g, en, cetvel + 3, sesBoy - 4, oku)) eksik = true;
  for (const o of d.kayitlar) {
    const a = pikselde(g, o.k.bas), b = pikselde(g, o.k.bas + o.k.uzunluk);
    if (b < 0 || a > en) continue;
    const c = turet(o.renk), sol = Math.max(-4, a), w = Math.max(2, Math.min(en + 4, b) - sol);
    x.fillStyle = c.baslik; x.fillRect(sol, ky, w, kayitBoy);
    x.fillStyle = c.dalga;
    if (w < 6 || kayitBoy < 8) x.fillRect(sol, ky, w, kayitBoy); else if (dalgaCiz(x, o, oran, g, en, ky, kayitBoy, oku)) eksik = true;
  }
  if (cetvel) {
    x.fillStyle = R.zemin; x.fillRect(0, 0, en, cetvel);
    const { buyuk, kucuk, basamak } = cetvelAdimi(g.sik, oran), kac = Math.round(buyuk / kucuk), son = (g.bas + en * g.sik) / oran;
    x.font = `13px ${YAZI}`; x.textBaseline = 'middle';
    for (let i = Math.floor(g.bas / oran / kucuk); i * kucuk <= son; i++) {
      const q = Math.round(pikselde(g, i * kucuk * oran)), ana = i % kac === 0;
      x.fillStyle = ana ? R.kenar : R.ince; x.fillRect(q, ana ? 4 : cetvel - 4, 1, ana ? cetvel - 4 : 4);
      if (!ana) continue;
      const m = kisaZaman(i * kucuk, basamak);
      if (q + 4 + x.measureText(m).width <= en) { x.fillStyle = R.metin; x.fillText(m, q + 4, cetvel / 2 + 1); }
    }
  }
  return eksik;
}

function haritaCiz(x: CanvasRenderingContext2D, d: SeritDizini, tum: number, en: number, boy: number, oran: number, oku: TepeOkuyucu): boolean {
  const g = { bas: 0, sik: tum / en };
  let eksik = false;
  x.fillStyle = '#4E575B';
  for (const o of d.ozgun) if (dalgaCiz(x, o, oran, g, en, 2, boy - 4, oku)) eksik = true;
  for (const r of d.replikler) { x.fillStyle = turet(r.renk).dalga; x.fillRect(r.giris / g.sik, 2, Math.max(1, (r.cikis - r.giris) / g.sik - 0.5), 3); }
  for (const o of d.kayitlar) { x.fillStyle = turet(o.renk).dalga; x.fillRect(o.k.bas / g.sik, boy - 6, Math.max(1.5, o.k.uzunluk / g.sik), 4); }
  return eksik;
}

function canliCiz(x: CanvasRenderingContext2D, c: CanliDalga, g: Gorunum, en: number, boy: number, cetvel: number, ilk: number): void {
  if (c.bas === null || !c.sayi) return;
  const ic = boy - cetvel, h = Math.max(6, Math.round(ic * 0.42)), y = boy - h, orta = y + h / 2, a = Math.max(0, pikselde(g, ilk)), b = Math.min(en, pikselde(g, c.son));
  if (b <= a || a >= en) return;
  x.fillStyle = R.canliZemin; x.fillRect(a, cetvel, b - a, ic);
  x.fillStyle = '#4A1A17'; x.fillRect(a, y, b - a, h);
  x.fillStyle = R.canli;
  canliSutunlar(c, g, Math.ceil(a), en, (i, enAz, enCok) => x.fillRect(i, orta - enCok * (h / 2 - 1), 1, Math.max(1, (enCok - enAz) * (h / 2 - 1))));
}

type Suruk = { no: number; el: HTMLElement; x: number; y: number } & (
  | { tur: 'imlec'; once: number; caliyordu: boolean; basladi: boolean; bekle: boolean }
  | { tur: 'bolge'; t0: number; t: number; basladi: boolean }
  | { tur: 'kay' | 'pencere' | 'sol' | 'sag'; g0: Gorunum; basladi: boolean }
  | { tur: 'boy'; boy0: number; once: number | null; son: number | null });

const sureYaz = (sn: number): string => (sn >= 60 ? `${kisaZaman(sn)}${sn >= 3600 ? '' : ' dk'}` : `${sayiYaz(sn, sn < 1 ? 2 : sn < 10 ? 1 : 0)} sn`);
const ekranDinle = (f: () => void): (() => void) => { addEventListener('resize', f); return () => removeEventListener('resize', f); };
const yazKoy = (e: HTMLElement | null, m: string): void => { if (e && e.textContent !== m) e.textContent = m; };
const degKoy = (e: HTMLElement | null, ad: string, d: string): void => { if (e && e.style.getPropertyValue(ad) !== d) e.style.setProperty(ad, d); };

export function SahneSeridi(o: SahneSeridiOzellikleri) {
  const { p, izler = true, varsayilanBoy = BOY_VARSAYILAN } = o, ekran = useSyncExternalStore(ekranDinle, () => innerHeight), boy = boySinirla(o.boy ?? varsayilanBoy, ekran), kat = katlar(boy), hiz = kareHizi(p), d = seritDizini(p);
  const ic = useRef<HTMLDivElement>(null), yakin = useRef<HTMLDivElement>(null), harita = useRef<HTMLDivElement>(null), pen = useRef<HTMLDivElement>(null), balon = useRef<HTMLSpanElement>(null), bant = useRef<HTMLDivElement>(null), sure = useRef<HTMLOutputElement>(null), gecen = useRef<HTMLElement>(null), toplam = useRef<HTMLSpanElement>(null);
  const tY = useRef<HTMLCanvasElement>(null), tC = useRef<HTMLCanvasElement>(null), tH = useRef<HTMLCanvasElement>(null);
  const [en, yBoy] = useBoy(yakin), [enH, hBoy] = useBoy(harita);
  const suruk = useRef<Suruk | null>(null), fare = useRef<number | null>(null), izleme = useRef(IZLEME_BASI), akan = useRef(new AkanImlec()), dalga = useRef(new CanliDalga());
  const cizilen = useRef({ y: '', p: null as Proje | null, h: '', hp: null as Proje | null, c: '', eksik: 0, taze: 0, bekle: 0, ms: 0, surum: 0 });

  const disEn = o.gorunumEn || en;
  const sinir = (): Sinir => ({ uzunluk: Math.max(gorunenBoy(d.uzunluk, o.imlecOku(), p.oran), sonIsaret(p.isaretler)), en, oran: p.oran, enYakin: o.enYakin !== undefined ? eneCevir({ bas: 0, sik: o.enYakin }, disEn, en).sik : enYakinSik(p.oran, hiz) });
  const oku = (s: Sinir): Gorunum => { const g = o.gorunumOku(); return g ? sinirda(eneCevir(g, disEn, en), s) : hepsi(s); };
  const yaz = (g: Gorunum): void => o.gorunumKoy(eneCevir(g, en, disEn));
  const elle = (f: (g: Gorunum, s: Sinir) => Gorunum): void => {
    if (!en || !enH) return;
    const s = sinir(), g = f(oku(s), s);
    yaz(g); izleme.current = elleDegis(izleme.current, g, o.imlecOku(), en); o.elleDegisti?.();
  };
  const buyut = (carpan: number): void => elle((g, s) => { const x = pikselde(g, o.imlecOku()); return yakinlas(g, x >= 0 && x <= en ? x : en / 2, carpan, s); });
  const hepsiniGoster = (): void => elle((_, s) => hepsi(s));
  const git = (ornek: number): void => { akan.current.sifirla(); o.imlecTasi(ornek); };

  const basla = (e: PE<HTMLElement>, s: Suruk): void => {
    if (suruk.current) bitir(false);
    suruk.current = s;
    try { s.el.setPointerCapture(e.pointerId); } catch { }
    s.el.classList.add(s.tur === 'kay' || s.tur === 'pencere' ? 'kay' : 'tutuk');
    o.surukBildir?.(() => { if (!suruk.current) return false; bitir(true); return true; });
  };
  const bitir = (iptal: boolean): void => {
    const s = suruk.current;
    if (!s) return;
    suruk.current = null; o.surukBildir?.(null);
    s.el.classList.remove('kay', 'tutuk');
    if (s.el.hasPointerCapture(s.no)) s.el.releasePointerCapture(s.no);
    if (s.tur === 'imlec') {
      if (o.kayittaMi()) return;
      if (iptal) git(s.once); else if (s.bekle) scrub();
      if (s.caliyordu) o.cal();
    } else if (s.tur === 'bolge') { if (!iptal && s.basladi) o.bolgeCiz?.(s.t0, s.t, true); }
    else if (s.tur === 'boy') { if (iptal) o.boyKoy(s.once, true); else if (s.son !== null) o.boyKoy(s.son, true); }
    else if (iptal && s.basladi) elle(() => s.g0);
  };
  const isaretli = (x: number): number => { const s = sinir(), g = oku(s); return isaretYakin(p.isaretler, g, kis(x, 0, en))?.konum ?? secilenYer(g, x, s, hiz); };
  const scrub = (): void => { if (fare.current !== null) git(isaretli(fare.current)); };
  const yeri = (e: { clientX: number }, k: HTMLElement | null): number => e.clientX - (k?.getBoundingClientRect().left ?? 0);
  const kok = (e: PE): { no: number; x: number; y: number } => ({ no: e.pointerId, x: e.clientX, y: e.clientY });

  const yakinBas = (e: PE<HTMLDivElement>): void => {
    fare.current = yeri(e, yakin.current);
    if (!en || (e.button !== 0 && e.button !== 1)) return;
    if (e.button === 1) { e.preventDefault(); return basla(e, { ...kok(e), el: e.currentTarget, tur: 'kay', g0: oku(sinir()), basladi: false }); }
    if (o.kayittaMi()) return;
    if (e.shiftKey && o.bolgeCiz) { const t = isaretli(fare.current); return basla(e, { ...kok(e), el: e.currentTarget, tur: 'bolge', t0: t, t, basladi: false }); }
    const caliyordu = o.caliyorMu(), once = o.imlecOku();
    if (caliyordu) o.dur();
    basla(e, { ...kok(e), el: e.currentTarget, tur: 'imlec', once, caliyordu, basladi: false, bekle: false });
    scrub();
  };
  const haritaBas = (e: PE<HTMLDivElement>): void => {
    if (e.button !== 0 || !enH) return;
    const h = e.target as HTMLElement, uc = h.closest<HTMLElement>('i.sol,i.sag'), g0 = oku(sinir());
    if (uc) return basla(e, { ...kok(e), el: uc, tur: uc.classList.contains('sol') ? 'sol' : 'sag', g0, basladi: false });
    if (h.closest('.ssPencere')) return basla(e, { ...kok(e), el: pen.current!, tur: 'pencere', g0, basladi: false });
    const x = yeri(e, harita.current);
    elle((g, s) => pencereOrtala(g, x, s, enH));
    basla(e, { ...kok(e), el: pen.current!, tur: 'pencere', g0: oku(sinir()), basladi: false });
  };
  const boyBas = (e: PE<HTMLDivElement>): void => { if (e.button === 0) basla(e, { ...kok(e), el: e.currentTarget, tur: 'boy', boy0: boy, once: o.boy ?? null, son: null }); };
  const gez = (e: PE): void => {
    const s = suruk.current;
    if (s && s.no !== e.pointerId) return;
    if (s && !e.buttons) return bitir(false);
    const x = e.clientX;
    if (!s || s.tur === 'imlec' || s.tur === 'kay' || s.tur === 'bolge') fare.current = yakin.current?.contains(e.target as Node) || s ? yeri(e, yakin.current) : null;
    if (!s) return;
    if (s.tur === 'boy') { const y = boySinirla(s.boy0 + s.y - e.clientY, ekran); if (y !== (s.son ?? s.boy0)) { s.son = y; o.boyKoy(y, false); } return; }
    if (!s.basladi && Math.abs(x - s.x) < 3) return;
    s.basladi = true;
    if (s.tur === 'bolge') { s.t = isaretli(fare.current ?? 0); o.bolgeCiz?.(s.t0, s.t, false); }
    else if (s.tur === 'imlec') s.bekle = true;
    else if (s.tur === 'kay') elle((_, q) => sinirda({ sik: s.g0.sik, bas: s.g0.bas - (x - s.x) * s.g0.sik }, q));
    else if (s.tur === 'pencere') elle((_, q) => pencereKaydir(s.g0, x - s.x, q, enH));
    else { const uc = s.tur; elle((_, q) => uctanCek(s.g0, uc, x - s.x, q, enH)); }
  };
  const birak = (e: PE): void => { if (suruk.current?.no === e.pointerId) bitir(false); };
  const vazgec = (e: PE): void => { if (suruk.current?.no === e.pointerId) bitir(true); };
  const isaretci = { onPointerMove: gez, onPointerUp: birak, onPointerCancel: vazgec, onLostPointerCapture: birak };

  const teker = (e: WheelEvent): void => {
    e.preventDefault();
    if (!en || !enH) return;
    const kt = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, dy = e.deltaY * kt, dx = e.deltaX * kt, ust = !!yakin.current?.contains(e.target as Node);
    if (!e.ctrlKey && (e.shiftKey || Math.abs(dx) > Math.abs(dy))) return elle((g, s) => sinirda({ sik: g.sik, bas: g.bas + (dy || dx) * g.sik }, s));
    elle((g, s) => {
      const x = ust ? yeri(e, yakin.current) : pikselde(g, (yeri(e, harita.current) / enH) * tumBoy(s));
      return yakinlas(g, x >= 0 && x <= en ? x : en / 2, Math.exp(-dy * (e.ctrlKey ? 0.006 : 0.0022)), s);
    });
  };
  const pencereTusu = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && suruk.current) { e.preventDefault(); e.stopImmediatePropagation(); return bitir(true); }
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented || (e.target instanceof Element && e.target.closest('dialog,input:not([type=range]),textarea'))) return;
    const f = e.key === '+' || e.key === '=' || e.code === 'NumpadAdd' ? () => buyut(1.6) : e.key === '-' || e.code === 'NumpadSubtract' ? () => buyut(1 / 1.6) : null;
    if (f) { e.preventDefault(); e.stopImmediatePropagation(); f(); }
  };
  const islev = useRef({ teker, pencereTusu });
  useEffect(() => { islev.current = { teker, pencereTusu }; });
  useEffect(() => {
    const e = ic.current!, t = (q: WheelEvent): void => islev.current.teker(q), k = (q: KeyboardEvent): void => islev.current.pencereTusu(q);
    e.addEventListener('wheel', t, { passive: false }); addEventListener('keydown', k, true);
    return () => { e.removeEventListener('wheel', t); removeEventListener('keydown', k, true); };
  }, []);
  const bildir = useRef(o.surukBildir);
  useEffect(() => { bildir.current = o.surukBildir; });
  useEffect(() => () => { if (suruk.current) { suruk.current = null; bildir.current?.(null); } }, []);
  const kareTusu = (e: KE): void => {
    const y = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!y || e.ctrlKey || e.altKey || o.kayittaMi()) return;
    e.preventDefault(); e.stopPropagation();
    if (o.caliyorMu()) o.dur();
    git(e.shiftKey ? Math.max(0, o.imlecOku() + y * p.oran) : kareAtla(o.imlecOku(), y, p.oran, hiz));
  };
  const haritaTusu = (e: KE): void => {
    const y = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!y || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); elle((g, s) => sinirda({ sik: g.sik, bas: g.bas + y * en * g.sik * 0.2 }, s));
  };
  const boyTusu = (e: KE): void => {
    const y = e.key === 'ArrowUp' ? 8 : e.key === 'ArrowDown' ? -8 : 0;
    if (y) { e.preventDefault(); e.stopPropagation(); o.boyKoy(boySinirla(boy + y, ekran), true); }
  };
  const odaksiz = (e: { preventDefault: () => void }): void => { e.preventDefault(); if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); };

  useHerKare(() => {
    if (!en || !enH || !yBoy || !hBoy) return;
    const ms = performance.now(), kayit = o.kayittaMi(), akiyor = kayit || o.caliyorMu(), s = suruk.current, c = cizilen.current;
    if (s?.tur === 'imlec') {
      if (kayit) { suruk.current = null; o.surukBildir?.(null); s.el.classList.remove('tutuk'); }
      else if (s.basladi && fare.current !== null) {
        const x = fare.current, h = x < 24 ? x - 24 : x > en - 24 ? x - en + 24 : 0;
        if (h) { const q = sinir(), g = oku(q), y = sinirda({ sik: g.sik, bas: g.bas + kis(h, -60, 60) * 0.4 * g.sik }, q); if (y.bas !== g.bas) { yaz(y); s.bekle = true; } }
        if (s.bekle) { s.bekle = false; scrub(); }
      }
    }
    const konum = akan.current.adim(o.imlecOku(), ms, akiyor && (kayit || o.duzMu?.() !== false), p.oran), q = sinir();
    let g = oku(q);
    if (kayit && !o.gorunumOku()) yaz(g);
    if (izler) { const y = izle(izleme.current, g, konum, akiyor, !!suruk.current, q); izleme.current = y.d; if (y.g !== g) { g = y.g; yaz(g); } }

    const surum = o.tepeSurumu?.() ?? 0, yeniTepeler = surum !== c.surum && ms - c.ms >= 120, yeniden = yeniTepeler || ((c.eksik > 0 || c.taze > 0) && ms - c.ms >= c.bekle), olcek = devicePixelRatio, tum = tumBoy(q);
    const aY = `${g.bas}|${g.sik}|${en}|${yBoy}|${olcek}|${o.seciliReplik ?? ''}`, aH = `${tum}|${enH}|${hBoy}|${olcek}`, yDegisti = aY !== c.y || c.p !== p, hDegisti = aH !== c.h || c.hp !== p;
    if (yDegisti || hDegisti) { c.bekle = 100; c.taze = 8; }
    if (yDegisti || yeniden) {
      const x = tY.current && tuvalHazirla(tY.current, en, yBoy);
      if (x) { c.eksik = (c.eksik & 2) | (yakinCiz(x, d, g, en, yBoy, kat.cetvel, p.oran, hiz, o.seciliReplik ?? null, o.tepeOku) ? 1 : 0); flamaCiz(x, p.isaretler, g, en, yBoy); c.y = aY; c.p = p; c.ms = ms; }
    }
    if (hDegisti || (yeniden && (yeniTepeler || c.taze > 0 || c.eksik & 2))) {
      const x = tH.current && tuvalHazirla(tH.current, enH, hBoy);
      if (x) { c.eksik = (c.eksik & 1) | (haritaCiz(x, d, tum, enH, hBoy, p.oran, o.tepeOku) ? 2 : 0); flamaCiz(x, p.isaretler, { bas: 0, sik: tum / enH }, enH, hBoy); c.h = aH; c.hp = p; c.ms = ms; }
    }
    if (yeniTepeler) c.surum = surum;
    if (yeniden) { c.bekle = Math.min(2000, c.bekle * 1.7); c.taze--; }
    const yeniTepe = dalga.current.guncelle(kayit ? o.canliOku() : null);
    if (yeniTepe || (aY !== c.c && (dalga.current.sayi > 0 || c.c !== ''))) {
      const x = tC.current && tuvalHazirla(tC.current, en, yBoy);
      if (x) { canliCiz(x, dalga.current, g, en, yBoy, kat.cetvel, o.kayitIlkiOku?.(dalga.current.bas ?? 0) ?? dalga.current.bas ?? 0); c.c = dalga.current.sayi ? aY : ''; }
    }

    const nokta = (x: number): string => `${Math.round(x * olcek) / olcek}px`;
    degKoy(yakin.current, '--x', nokta(kis(pikselde(g, konum), -20, en + 20)));
    degKoy(harita.current, '--x', nokta((konum / tum) * enH));
    const bl = o.bolgeOku?.() ?? null;
    if (bant.current) { if (bant.current.hidden !== (bl === null)) bant.current.hidden = bl === null; if (bl) { const a = kis(pikselde(g, bl[0]), -2, en + 2), b = kis(pikselde(g, bl[1]), -2, en + 2); degKoy(bant.current, '--a', nokta(a)); degKoy(bant.current, '--w', nokta(Math.max(0, b - a))); } }
    const w = pencere(g, q, enH);
    degKoy(pen.current, '--a', nokta(w.a)); degKoy(pen.current, '--w', nokta(w.w));
    ic.current?.classList.toggle('kayitta', kayit); yakin.current?.classList.toggle('kilitli', kayit);
    yazKoy(sure.current, sureYaz((en * g.sik) / p.oran));
    yazKoy(gecen.current, kisaZaman(Math.floor(konum / p.oran))); yazKoy(toplam.current, kisaZaman(Math.ceil(Math.max(d.uzunluk, kayit ? konum : 0) / p.oran - 1e-6)));
    const b = balon.current, m = fare.current !== null && (!suruk.current || suruk.current.tur === 'imlec' || suruk.current.tur === 'bolge') ? kis(fare.current, 0, en) : null;
    if (b) {
      if (b.hidden !== (m === null)) b.hidden = m === null;
      if (m !== null) {
        const isaret = isaretYakin(p.isaretler, g, m), t = isaret?.konum ?? secilenYer(g, m, q, hiz), r = isaret ? null : oradaki(d, t);
        yazKoy(b, sayacYaz(t, p.oran).replace(/^00:/, '') + (isaret ? ` · ${isaret.ad}` : r ? ` · ${r.no}${r.yazi ? ` · ${r.yazi}` : ''}` : ''));
        degKoy(b, '--x', `${Math.round(kis(m + 10 + b.offsetWidth > en ? m - 10 - b.offsetWidth : m + 10, 0, Math.max(0, en - b.offsetWidth)))}px`);
      }
    }
    if (!akiyor) { const y = yakin.current!, t = sayacYaz(konum, p.oran); if (y.getAttribute('aria-valuetext') !== t) { y.setAttribute('aria-valuetext', t); y.setAttribute('aria-valuenow', String(Math.round(konum / p.oran))); } }
  });

  return <section className={o.sol ? 'ss solu' : 'ss'} aria-label="Sahne şeridi" style={degisken({ '--boy': `${boy}px`, '--harita': `${kat.harita}px` })}>
    <div className="ssBoy" role="separator" aria-orientation="horizontal" aria-label="Şeridin boyu" aria-valuenow={boy} aria-valuemin={BOY_EN_AZ} aria-valuemax={boyEnCok(ekran)} tabIndex={0}
      title="Yukarı aşağı çek: boyu değişir. Çift tık: ilk boyu" onMouseDown={odaksiz} onPointerDown={boyBas} {...isaretci} onDoubleClick={() => o.boyKoy(null, true)} onKeyDown={boyTusu} />
    {o.sol && <div className="ssSol">{o.sol}</div>}
    <div className="ssIc" ref={ic} onMouseDown={odaksiz}>
      <div className="ssYakin" ref={yakin} role="slider" tabIndex={0} aria-label="Sahnedeki yer" aria-valuemin={0} aria-valuemax={Math.ceil(d.uzunluk / p.oran)} aria-valuenow={0}
        onPointerDown={yakinBas} {...isaretci} onPointerLeave={() => { if (!suruk.current) fare.current = null; }} onKeyDown={kareTusu}>
        <canvas ref={tY} aria-hidden="true" /><canvas ref={tC} aria-hidden="true" /><div className="ssBolge" ref={bant} aria-hidden="true" hidden /><i className="ssImlec" /><span className="ssBalon" ref={balon} aria-hidden="true" hidden />
      </div>
      <div className="ssHarita" ref={harita} role="group" tabIndex={0} aria-label="Bütün sahne. Sağ ve sol ok kaydırır" onPointerDown={haritaBas} {...isaretci} onDoubleClick={hepsiniGoster} onKeyDown={haritaTusu}>
        <canvas ref={tH} aria-hidden="true" /><i className="ssImlec" />
        <div className="ssPencere" ref={pen} title="Sürükle: kaydır. Çift tık: hepsini göster"><i className="sol" title="Çek: yakınlaştır, uzaklaştır" /><i className="sag" title="Çek: yakınlaştır, uzaklaştır" /></div>
      </div>
    </div>
    <div className="ssBuyutec">
      <div>
        <button className="dg duz" title="Uzaklaştır (Ctrl −)" aria-label="Uzaklaştır" onClick={() => buyut(1 / 1.6)}><Simge ad="eksi" /></button>
        <button className="dg duz" title="Yakınlaştır (Ctrl +, fare tekerleği)" aria-label="Yakınlaştır" onClick={() => buyut(1.6)}><Simge ad="arti" /></button>
        <button className="dg duz" title="Hepsini göster" aria-label="Hepsini göster" onClick={hepsiniGoster}><Simge ad="sigdir" /></button>
      </div>
      <span className="ssZaman" title="Geçen süre / sahnenin tamamı" hidden={boy < 58}><b ref={gecen} /> / <span ref={toplam} /></span>
      <output ref={sure} title="Üst katta görünen süre" hidden={boy < 84} />
    </div>
  </section>;
}
