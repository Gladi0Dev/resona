import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent as KE, type PointerEvent as PE } from 'react';
import type { Proje } from '../../ortak/proje.ts';
import { boyKoy, cal, canli, donguCiz, donguSimdi, dur, gorunumKoy, imleceGit, kayitta, konumSimdi, projesi, suruk as surukler, useArayuz } from '../durum.ts';
import { cetvelAdimi, EN_SIK, kis, pikselde, type Gorunum } from '../mantik/gorunum.ts';
import { haritaBoyu, HARITA_CETVEL, haritaSeritleri, haritaUzunlugu, izeGore } from '../mantik/harita.ts';
import { isaretYakin, sonIsaret } from '../mantik/isaret.ts';
import { turet } from '../mantik/renk.ts';
import { AkanImlec, BOY_EN_AZ, boyEnCok, boySinirla, kayitIlki, pencere, pencereKaydir, pencereOrtala, seritDizini, sinirda, tumBoy, uctanCek, yakinlas, type Sinir } from '../mantik/serit.ts';
import { kisaZaman, sayacYaz, sayiYaz } from '../mantik/yazim.ts';
import { flamaCiz } from './cizim.ts';
import { elleKaydi } from './Cizelge.tsx';
import { degisken, Simge, tuvalHazirla, useBoy, useHerKare } from './ortak.tsx';
import { dalgaCiz } from './SahneSeridi.tsx';
import { tepeOku, tepeSurumu } from './tepeler.ts';

const { getState: al } = useArayuz;
const YAZI = '"Segoe UI Variable Text","Segoe UI Variable","Segoe UI",sans-serif';
const R = { cetvel: '#1D1F21', serit: '#1B1E20', sonrasi: '#0C0D0E', ince: '#565E61', kenar: '#8A9193', metin: '#C4C8C8', ozgun: '#3A4145', dalga: '#9AA6AB' };

function cetvelCiz(x: CanvasRenderingContext2D, p: Proje, g: Gorunum, en: number): void {
  x.fillStyle = R.cetvel; x.fillRect(0, 0, en, HARITA_CETVEL);
  const { buyuk, kucuk, basamak } = cetvelAdimi(g.sik, p.oran), kac = Math.round(buyuk / kucuk);
  x.font = `12px ${YAZI}`; x.textBaseline = 'middle';
  for (let i = 0; i * kucuk * p.oran <= en * g.sik; i++) {
    const q = Math.round(pikselde(g, i * kucuk * p.oran)), ana = i % kac === 0;
    x.fillStyle = ana ? R.kenar : R.ince; x.fillRect(q, ana ? 5 : HARITA_CETVEL - 4, 1, ana ? HARITA_CETVEL - 5 : 4);
    if (!ana) continue;
    const m = kisaZaman(i * kucuk, basamak);
    if (q + 4 + x.measureText(m).width <= en) { x.fillStyle = R.metin; x.fillText(m, q + 4, 8); }
  }
  flamaCiz(x, p.isaretler, g, en, HARITA_CETVEL, HARITA_CETVEL - 7);
}

function izleriCiz(x: CanvasRenderingContext2D, p: Proje, g: Gorunum, en: number, boy: number): boolean {
  const d = seritDizini(p), ozgun = new Set(d.ozgun), klipler = izeGore(p), son = pikselde(g, d.uzunluk);
  let eksik = false;
  for (const s of haritaSeritleri(p.izler, boy)) {
    x.fillStyle = R.serit; x.fillRect(0, s.ust, en, s.boy);
    for (const o of klipler.get(s.iz) ?? []) {
      const a = pikselde(g, o.k.bas), w = Math.max(2, o.k.uzunluk / g.sik), c = turet(o.renk), gri = ozgun.has(o), dalgali = s.boy >= 9 && w >= 6;
      x.globalAlpha = o.k.sustur ? 0.45 : 1;
      x.fillStyle = gri ? R.ozgun : dalgali ? c.baslik : c.dalga; x.fillRect(a, s.ust, w, s.boy);
      x.fillStyle = gri ? R.dalga : c.dalga;
      if (dalgali && dalgaCiz(x, o, p.oran, g, en, s.ust, s.boy, tepeOku)) eksik = true;
    }
    x.globalAlpha = 1;
  }
  if (son < en) { x.fillStyle = R.sonrasi; x.fillRect(son, 0, en - son, boy); }
  return eksik;
}

type Suruk = { no: number; el: HTMLElement; x: number; y: number; basladi: boolean } & (
  | { tur: 'imlec'; once: number; caliyordu: boolean }
  | { tur: 'bolge'; t0: number; t: number }
  | { tur: 'pencere' | 'sol' | 'sag'; g0: Gorunum }
  | { tur: 'boy'; boy0: number; once: number | null; son: number | null });

const ekranDinle = (f: () => void): (() => void) => { addEventListener('resize', f); return () => removeEventListener('resize', f); };
const yazKoy = (e: HTMLElement | null, m: string): void => { if (e && e.textContent !== m) e.textContent = m; };
const degKoy = (e: HTMLElement | null, ad: string, d: string): void => { if (e && e.style.getPropertyValue(ad) !== d) e.style.setProperty(ad, d); };
const butunu = (s: Sinir): Gorunum => sinirda({ bas: 0, sik: tumBoy(s) / Math.max(1, s.en) }, s);
const sureYaz = (sn: number): string => (sn >= 60 ? `${kisaZaman(sn)}${sn >= 3600 ? '' : ' dk'}` : `${sayiYaz(sn, sn < 10 ? 1 : 0)} sn`);
const odaksiz = (e: { preventDefault: () => void }): void => { e.preventDefault(); if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); };

export function ProjeHaritasi() {
  const p = useArayuz(projesi)!, istenen = useArayuz(s => s.boylar.seritD), en = useArayuz(s => s.en), ekran = useSyncExternalStore(ekranDinle, () => innerHeight), boy = boySinirla(istenen ?? haritaBoyu(ekran), ekran), d = seritDizini(p);
  const kok = useRef<HTMLDivElement>(null), cetvel = useRef<HTMLDivElement>(null), izler = useRef<HTMLDivElement>(null), pen = useRef<HTMLDivElement>(null), bant = useRef<HTMLDivElement>(null), tC = useRef<HTMLCanvasElement>(null), tI = useRef<HTMLCanvasElement>(null), kayitB = useRef<HTMLElement>(null);
  const gecen = useRef<HTMLElement>(null), toplam = useRef<HTMLSpanElement>(null), sure = useRef<HTMLOutputElement>(null);
  const [enH, izBoy] = useBoy(izler), tut = useRef<Suruk | null>(null), akan = useRef(new AkanImlec()), birakan = useRef<(() => void) | null>(null);
  const cizilen = useRef({ a: '', p: null as Proje | null, eksik: false, taze: 0, ms: 0, bekle: 0, surum: 0 });

  const sinir = (): Sinir => ({ uzunluk: Math.max(haritaUzunlugu(d.uzunluk, konumSimdi(), p.oran), sonIsaret(p.isaretler)), en, oran: p.oran, enYakin: EN_SIK });
  const oku = (s: Sinir): Gorunum => sinirda(al().gorunum, s);
  const elle = (f: (g: Gorunum, s: Sinir) => Gorunum): void => { if (!en || !enH) return; const s = sinir(); gorunumKoy(f(oku(s), s)); elleKaydi(); };
  const buyut = (carpan: number): void => elle((g, s) => { const x = pikselde(g, konumSimdi()); return yakinlas(g, x >= 0 && x <= en ? x : en / 2, carpan, s); });
  const yeri = (e: { clientX: number }): number => e.clientX - (izler.current?.getBoundingClientRect().left ?? 0);
  const zamani = (e: { clientX: number }): number => { const x = kis(yeri(e), 0, enH), g = { bas: 0, sik: tumBoy(sinir()) / enH }; return isaretYakin(p.isaretler, g, x)?.konum ?? Math.round(x * g.sik); };

  const basla = (e: PE<HTMLElement>, s: Suruk): void => {
    if (tut.current) bitir(false);
    tut.current = s;
    try { s.el.setPointerCapture(e.pointerId); } catch { }
    s.el.classList.add(s.tur === 'pencere' ? 'kay' : 'tutuk');
    birakan.current = surukler.ekle(() => { if (!tut.current) return false; bitir(true); return true; });
  };
  const bitir = (iptal: boolean): void => {
    const s = tut.current;
    if (!s) return;
    tut.current = null; birakan.current?.(); birakan.current = null;
    s.el.classList.remove('kay', 'tutuk');
    if (s.el.hasPointerCapture(s.no)) s.el.releasePointerCapture(s.no);
    if (s.tur === 'imlec') { if (kayitta()) return; if (iptal) git(s.once); if (s.caliyordu) void cal(); }
    else if (s.tur === 'bolge') { if (!iptal && s.basladi) donguCiz(s.t0, s.t, true); }
    else if (s.tur === 'boy') { if (iptal) boyKoy('seritD', s.once, true); else if (s.son !== null) boyKoy('seritD', s.son, true); }
    else if (iptal && s.basladi) elle(() => s.g0);
  };
  const git = (ornek: number): void => { akan.current.sifirla(); imleceGit(ornek); };
  const taban = (e: PE<HTMLElement>, el: HTMLElement): { no: number; el: HTMLElement; x: number; y: number; basladi: boolean } => ({ no: e.pointerId, el, x: e.clientX, y: e.clientY, basladi: false });

  const cetvelBas = (e: PE<HTMLDivElement>): void => {
    if (e.button !== 0 || !enH || kayitta()) return;
    const t = zamani(e);
    if (e.shiftKey) return basla(e, { ...taban(e, e.currentTarget), tur: 'bolge', t0: t, t });
    const caliyordu = al().caliyor, once = konumSimdi();
    if (caliyordu) dur();
    basla(e, { ...taban(e, e.currentTarget), tur: 'imlec', once, caliyordu });
    git(t);
  };
  const izlerBas = (e: PE<HTMLDivElement>): void => {
    if (e.button !== 0 || !enH) return;
    const h = e.target as HTMLElement, uc = h.closest<HTMLElement>('i.sol,i.sag');
    if (uc) return basla(e, { ...taban(e, uc), tur: uc.classList.contains('sol') ? 'sol' : 'sag', g0: oku(sinir()) });
    if (!h.closest('.ssPencere')) elle((g, s) => pencereOrtala(g, yeri(e), s, enH));
    basla(e, { ...taban(e, pen.current!), tur: 'pencere', g0: oku(sinir()) });
  };
  const boyBas = (e: PE<HTMLDivElement>): void => { if (e.button === 0) basla(e, { ...taban(e, e.currentTarget), tur: 'boy', boy0: boy, once: istenen ?? null, son: null }); };
  const gez = (e: PE): void => {
    const s = tut.current;
    if (!s || s.no !== e.pointerId) return;
    if (!e.buttons) return bitir(false);
    if (s.tur === 'boy') { const y = boySinirla(s.boy0 + s.y - e.clientY, ekran); if (y !== (s.son ?? s.boy0)) { s.son = y; boyKoy('seritD', y, false); } return; }
    const x = e.clientX - s.x;
    if (!s.basladi && Math.abs(x) < 3) return;
    s.basladi = true;
    if (s.tur === 'imlec') { if (!kayitta()) git(zamani(e)); }
    else if (s.tur === 'bolge') { s.t = zamani(e); donguCiz(s.t0, s.t, false); }
    else if (s.tur === 'pencere') elle((_, q) => pencereKaydir(s.g0, x, q, enH));
    else { const uc = s.tur; elle((_, q) => uctanCek(s.g0, uc, x, q, enH)); }
  };
  const birak = (e: PE): void => { if (tut.current?.no === e.pointerId) bitir(false); };
  const isaretci = { onPointerMove: gez, onPointerUp: birak, onPointerCancel: (e: PE): void => { if (tut.current?.no === e.pointerId) bitir(true); }, onLostPointerCapture: birak };

  const teker = (e: WheelEvent): void => {
    e.preventDefault();
    if (!en || !enH) return;
    const kt = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, dy = e.deltaY * kt, dx = e.deltaX * kt;
    if (!e.ctrlKey && (e.shiftKey || Math.abs(dx) > Math.abs(dy))) return elle((g, s) => sinirda({ sik: g.sik, bas: g.bas + (dy || dx) * g.sik }, s));
    elle((g, s) => { const x = pikselde(g, (yeri(e) / enH) * tumBoy(s)); return yakinlas(g, x >= 0 && x <= en ? x : en / 2, Math.exp(-dy * (e.ctrlKey ? 0.006 : 0.0022)), s); });
  };
  const tekerSon = useRef(teker);
  useEffect(() => { tekerSon.current = teker; });
  useEffect(() => { const e = kok.current!, t = (q: WheelEvent): void => tekerSon.current(q); e.addEventListener('wheel', t, { passive: false }); return () => { e.removeEventListener('wheel', t); tut.current = null; birakan.current?.(); birakan.current = null; }; }, []);
  const izlerTusu = (e: KE): void => {
    const y = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!y || e.ctrlKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); elle((g, s) => sinirda({ sik: g.sik, bas: g.bas + y * en * g.sik * 0.2 }, s));
  };
  const cetvelTusu = (e: KE): void => {
    const y = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!y || e.ctrlKey || e.altKey || kayitta()) return;
    e.preventDefault(); e.stopPropagation(); if (al().caliyor) dur(); git(Math.max(0, konumSimdi() + y * p.oran * (e.shiftKey ? 5 : 1)));
  };
  const boyTusu = (e: KE): void => { const y = e.key === 'ArrowUp' ? 8 : e.key === 'ArrowDown' ? -8 : 0; if (y) { e.preventDefault(); e.stopPropagation(); boyKoy('seritD', boySinirla(boy + y, ekran), true); } };

  useHerKare(() => {
    if (!en || !enH || !izBoy) return;
    const s = al(), ms = performance.now(), kayit = kayitta(s), c = cizilen.current, konum = akan.current.adim(konumSimdi(), ms, kayit || (s.caliyor && s.hiz === 1), p.oran), q = sinir(), g = oku(q), tum = tumBoy(q), olcek = devicePixelRatio, h = { bas: 0, sik: tum / enH };
    const nokta = (x: number): string => `${Math.round(x * olcek) / olcek}px`, surum = tepeSurumu(), a = `${tum}|${enH}|${izBoy}|${olcek}`, degisti = a !== c.a || c.p !== p, yeni = surum !== c.surum && ms - c.ms >= 120;
    if (degisti) { c.bekle = 100; c.taze = 8; }
    if (degisti || yeni || ((c.eksik || c.taze > 0) && ms - c.ms >= c.bekle)) {
      const x = tC.current && tuvalHazirla(tC.current, enH, HARITA_CETVEL), y = tI.current && tuvalHazirla(tI.current, enH, izBoy);
      if (x && y) { cetvelCiz(x, p, h, enH); c.eksik = izleriCiz(y, p, h, enH, izBoy); c.a = a; c.p = p; c.ms = ms; c.surum = surum; if (!degisti) { c.taze--; c.bekle = Math.min(2000, c.bekle * 1.7); } }
    }
    const yer = nokta(konum / h.sik), w = pencere(g, q, enH), bl = donguSimdi(), kb = kayit && canli.kayitBas !== null ? kayitIlki(canli.kayitBas, s.kayit, p.oran) : null;
    degKoy(kok.current, '--x', yer); degKoy(pen.current, '--a', nokta(w.a)); degKoy(pen.current, '--w', nokta(w.w));
    if (bant.current) { if (bant.current.hidden !== (bl === null)) bant.current.hidden = bl === null; if (bl) { degKoy(bant.current, '--a', nokta(bl[0] / h.sik)); degKoy(bant.current, '--w', nokta(Math.max(2, (bl[1] - bl[0]) / h.sik))); } }
    if (kayitB.current) { if (kayitB.current.hidden !== (kb === null)) kayitB.current.hidden = kb === null; if (kb !== null) { degKoy(kayitB.current, '--a', nokta(kb / h.sik)); degKoy(kayitB.current, '--w', nokta(Math.max(2, (konum - kb) / h.sik))); } }
    kok.current?.classList.toggle('kayitta', kayit);
    yazKoy(gecen.current, kisaZaman(Math.floor(konum / p.oran))); yazKoy(toplam.current, kisaZaman(Math.ceil(Math.max(d.uzunluk, kayit ? konum : 0) / p.oran - 1e-6)));
    yazKoy(sure.current, w.w >= enH - 1 ? 'Hepsi görünüyor' : `Yukarıda ${sureYaz((en * g.sik) / p.oran)} görünüyor`);
    if (!kayit && !s.caliyor && cetvel.current) { const t = sayacYaz(konum, p.oran); if (cetvel.current.getAttribute('aria-valuetext') !== t) { cetvel.current.setAttribute('aria-valuetext', t); cetvel.current.setAttribute('aria-valuenow', String(Math.round(konum / p.oran))); } }
  });

  return <section className="ss ph" aria-label="Bütün proje" style={degisken({ '--boy': `${boy}px` })}>
    <div className="ssBoy" role="separator" aria-orientation="horizontal" aria-label="Haritanın boyu" aria-valuenow={boy} aria-valuemin={BOY_EN_AZ} aria-valuemax={boyEnCok(ekran)} tabIndex={0}
      title="Yukarı aşağı çek: boyu değişir. Çift tık: ilk boyu" onMouseDown={odaksiz} onPointerDown={boyBas} {...isaretci} onDoubleClick={() => boyKoy('seritD', null, true)} onKeyDown={boyTusu} />
    <div className="phSol">
      <div className="phUst"><b className="kirp">Bütün proje</b>
        <span className="ssBuyutec">
          <button className="dg duz" title="Uzaklaştır (−)" aria-label="Uzaklaştır" onClick={() => buyut(1 / 1.6)}><Simge ad="eksi" /></button>
          <button className="dg duz" title="Yakınlaştır (+)" aria-label="Yakınlaştır" onClick={() => buyut(1.6)}><Simge ad="arti" /></button>
          <button className="dg duz" title="Hepsini göster" aria-label="Hepsini göster" onClick={() => elle((_, s) => butunu(s))}><Simge ad="sigdir" /></button>
        </span></div>
      <span className="phZaman" hidden={boy < 72}><b ref={gecen} /> / <span ref={toplam} /></span>
      <output className="kirp" ref={sure} hidden={boy < 94} />
    </div>
    <div className="phIc" ref={kok} onMouseDown={odaksiz}>
      <div className="phCetvel" ref={cetvel} role="slider" tabIndex={0} aria-label="Projedeki yer" aria-valuemin={0} aria-valuemax={Math.ceil(d.uzunluk / p.oran)} aria-valuenow={0} title="Tıkla: imleç oraya gider. Shift ile sürükle: döngü" onPointerDown={cetvelBas} {...isaretci} onKeyDown={cetvelTusu}><canvas ref={tC} aria-hidden="true" /></div>
      <div className="phIzler" ref={izler} role="group" tabIndex={0} aria-label="Bütün izler. Sağ ve sol ok kaydırır" onPointerDown={izlerBas} {...isaretci} onKeyDown={izlerTusu}>
        <canvas ref={tI} aria-hidden="true" /><i className="phKayit" ref={kayitB} aria-hidden="true" hidden />
        <div className="ssPencere" ref={pen} title="Yukarıda görünen bölüm. Sürükle: kaydır. Kenarını çek: yakınlaştır. Çift tık: hepsini göster" onDoubleClick={() => elle((_, s) => butunu(s))}><i className="sol" /><i className="sag" /></div>
      </div>
      <div className="ssBolge" ref={bant} aria-hidden="true" hidden /><i className="ssImlec" />
    </div>
  </section>;
}
