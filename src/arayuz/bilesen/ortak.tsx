import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent as PE, type ReactNode, type RefObject } from 'react';
import { panelKoy, useArayuz, type PanelAdi, type PanelHali } from '../durum.ts';
import { kis } from '../mantik/gorunum.ts';
import { gorunenPaneller } from '../mantik/yerlesim.ts';

const D = 'dolu';
const SIMGE: Record<string, string | [string, typeof D]> = {
  cal: ['M4 2.5v11l9-5.5z', D], dur: ['M4 3h3v10H4zM9 3h3v10H9z', D],
  bas: 'M3 3v10M13 3.5v9L6 8z', geri: 'M8 4 3 8l5 4zM13.5 4l-5 4 5 4z', ileri: 'm8 4 5 4-5 4zM2.5 4l5 4-5 4z',
  kGeri: 'M9.5 4.5 5 8l4.5 3.5M12 4v8', kIleri: 'M6.5 4.5 11 8l-4.5 3.5M4 4v8',
  kapat: 'm3 3 10 10M13 3 3 13', arti: 'M8 3v10M3 8h10', eksi: 'M3 8h10', sigdir: 'M2 3v10M14 3v10M4.5 8h7M6.5 6l-2 2 2 2M9.5 6l2 2-2 2',
  sec: 'm4 2 8.5 6.2-4 .7L6.7 13z', kes: 'M4.6 10.1a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM11.4 10.1a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM5.7 10.4 11 2.5M10.3 10.4 5 2.5',
  bol: 'M8 2v12M5.5 5H2v6h3.5M10.5 5H14v6h-3.5', uyar: 'M8 2.2 14.5 13.5h-13zM8 6.3v3.6M8 11.6v.2', bilgi: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM8 7.4v3.4M8 5v.2', kilit: 'M3.5 7.5h9v6h-9zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5',
  replikler: 'M3 4h10M3 8h7M3 12h9', video: 'M2 3.5h12v9H2zM2 6h12M5 3.5v2.4M8 3.5v2.4M11 3.5v2.4', alimlar: 'M2.5 4.5h8M2.5 8h8M2.5 11.5h8M13.5 3v10', giris: 'M6 2.5h4v6H6zM3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2',
  ozellikler: 'M3 4h10M3 8h10M3 12h10M6 2.7v2.6M10.5 6.7v2.6M5 10.7v2.6', dosyalar: 'M2 4h4l1.5 1.5H14v7H2z', gecmis: 'M3 8a5 5 0 1 0 1.6-3.7M3 2.5v2.7h2.7M8 5v3.3l2.2 1.4',
  disa: 'M8 10V2M5 4.8 8 2l3 2.8M3 9v4.5h10V9', tik: 'm3 8.5 3.2 3L13 4.5', asagi: 'm4 6 4 4 4-4', sag: 'm6 4 4 4-4 4',
  geriAl: 'M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M5.8 3.5l-3 3 3 3', yinele: 'M13 6.5H6.5a3.5 3.5 0 0 0 0 7H10M10.2 3.5l3 3-3 3',
  ses: 'M2 6.2v3.6h2L6.5 12V4L4 6.2zM9 6a3 3 0 0 1 0 4M11 4a6 6 0 0 1 0 8', cop: 'M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 9h5.8l.6-9',
  kalem: 'm3 13 .7-3L10.5 3.2l2.3 2.3L6 12.3zM9 4.7 11.3 7', imlecten: 'M3 2.5v11M3 3.5h5.5L7 5.7l1.5 2.3H3M11.5 9.2a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  dongu: 'M3.7 5.5h6.8A2.5 2.5 0 0 1 13 8M12.3 10.5H5.5A2.5 2.5 0 0 1 3 8M6 3.2 3.7 5.5 6 7.8M10 8.2l2.3 2.3L10 12.8',
  bayrak: 'M4 2.5v11.5M4 3h8.5L10.3 6l2.2 3H4',
  kisiler: 'M6 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 6 3zM2 13a4 4 0 0 1 8 0M10.6 3.3a2.1 2.1 0 0 1 0 3.9M11.8 9.4a3.9 3.9 0 0 1 2.4 3.6', cikis: 'M9.5 3H3.5v10h6M7 8h7M11.5 5.5 14 8l-2.5 2.5', katil: 'M6.5 3h6v10h-6M2 8h7.5M7 5.5 9.5 8 7 10.5', kopyala: 'M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3',
  uc: ['M3.5 6.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM8 6.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zM12.5 6.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z', D],
  bos: 'M8 3.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z', yeniden: 'M12.5 8A4.5 4.5 0 1 1 11 4.6M11.3 2v3H8.4',
};
export function Simge({ ad }: { ad: string }) {
  const s = SIMGE[ad] ?? '', [d, dolu] = typeof s === 'string' ? [s, null] : s;
  return <svg className={dolu ? 'ik dolu' : 'ik'} viewBox="0 0 16 16" aria-hidden="true"><path d={d} /></svg>;
}

export const degisken = (d: Record<`--${string}`, string | number>): CSSProperties => d as CSSProperties;

export function useBoy(ref: RefObject<HTMLElement | null>): [number, number] {
  const [b, koy] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e) return;
    const olc = (): void => koy(o => (o[0] === e.clientWidth && o[1] === e.clientHeight ? o : [e.clientWidth, e.clientHeight])), g = new ResizeObserver(olc);
    olc(); g.observe(e);
    return () => g.disconnect();
  }, [ref]);
  return b;
}
export function tuvalHazirla(c: HTMLCanvasElement, en: number, boy: number): CanvasRenderingContext2D | null {
  const o = window.devicePixelRatio || 1, w = Math.max(1, Math.round(en * o)), h = Math.max(1, Math.round(boy * o));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d');
  x?.setTransform(w / en, 0, 0, h / boy, 0, 0);
  x?.clearRect(0, 0, en, boy);
  return x;
}
export function useHerKare(f: () => void): void {
  const son = useRef(f);
  useEffect(() => { son.current = f; });
  useEffect(() => {
    let no = 0;
    const tik = (): void => { son.current(); no = requestAnimationFrame(tik); };
    no = requestAnimationFrame(tik);
    return () => cancelAnimationFrame(no);
  }, []);
}

let fareyle: Element | null = null;
export const odagiFareyle = (e: Element): boolean => e === fareyle;
export function odakIzle(): () => void {
  const alan = (e: Event): HTMLElement | null => (e.target instanceof Element ? e.target.closest<HTMLElement>('input[type=range],select') : null);
  const bas = (e: Event): void => { fareyle = alan(e); }, cik = (e: Event): void => { if (e.target === fareyle) fareyle = null; };
  const bitti = (e: Event): void => { const a = alan(e); if (a && a === fareyle && (e.type === 'change') === (a.tagName === 'SELECT')) setTimeout(() => a.blur()); };
  const l: [string, (e: Event) => void][] = [['pointerdown', bas], ['focusout', cik], ['change', bitti], ['pointerup', bitti]];
  for (const [t, f] of l) document.addEventListener(t, f, true);
  return () => { for (const [t, f] of l) document.removeEventListener(t, f, true); };
}

export function Ayrac({ ad, eksen, taraf, sinif = '', enAz, enCok, istenen, koy, olc }: {
  ad: string; eksen: 'x' | 'y'; taraf: 'once' | 'sonra'; sinif?: string; enAz: number; enCok: number; istenen: number | undefined; koy: (px: number | null, yaz: boolean) => void; olc?: () => number;
}) {
  const kok = useRef<HTMLDivElement>(null), d = useRef<{ p0: number; b0: number; eski: number | undefined; son: number | null } | null>(null), [cekiliyor, cekKoy] = useState(false), yon = taraf === 'once' ? 1 : -1;
  const boyu = (): number => { if (olc) return olc(); const k = taraf === 'once' ? kok.current?.previousElementSibling : kok.current?.nextElementSibling, r = k?.getBoundingClientRect(); return r ? (eksen === 'x' ? r.width : r.height) : 0; };
  useEffect(() => { kok.current?.setAttribute('aria-valuenow', String(Math.round(boyu()))); });
  const bitir = (iptal: boolean): void => {
    const t = d.current;
    if (!t) return;
    d.current = null; cekKoy(false);
    delete document.body.dataset.cekilen;
    if (iptal) koy(t.eski ?? null, true); else if (t.son !== null) koy(t.son, true);
  };
  const son = useRef(bitir);
  useEffect(() => { son.current = bitir; });
  useEffect(() => {
    if (!cekiliyor) return;
    const esc = (e: globalThis.KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); son.current(true); } }, blur = (): void => son.current(false);
    addEventListener('keydown', esc, true); addEventListener('blur', blur);
    return () => { removeEventListener('keydown', esc, true); removeEventListener('blur', blur); };
  }, [cekiliyor]);
  useEffect(() => () => { delete document.body.dataset.cekilen; }, []);
  const bas = (e: PE): void => {
    if (e.button) return;
    e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    d.current = { p0: eksen === 'x' ? e.clientX : e.clientY, b0: boyu(), eski: istenen, son: null };
    document.body.dataset.cekilen = eksen; cekKoy(true);
  };
  const cek = (e: PE): void => {
    const t = d.current;
    if (!t) return;
    if (!e.buttons) return bitir(false);
    const f = (eksen === 'x' ? e.clientX : e.clientY) - t.p0;
    if (t.son === null && Math.abs(f) < 2) return;
    t.son = Math.round(kis(t.b0 + yon * f, enAz, enCok));
    koy(t.son, false);
  };
  const tus = (e: KeyboardEvent): void => {
    const y = eksen === 'x' ? { ArrowLeft: -1, ArrowRight: 1 }[e.key] : { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (y !== undefined) koy(Math.round(kis(boyu() + y * yon * (e.shiftKey ? 40 : 8), enAz, enCok)), true);
    else if (e.key === 'Enter') koy(null, true);
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  return <div ref={kok} className={`ayrac ${eksen} ${cekiliyor ? 'etkin' : ''} ${sinif}`} role="separator" tabIndex={0} aria-label={ad} aria-orientation={eksen === 'x' ? 'vertical' : 'horizontal'} aria-valuemin={Math.round(enAz)} aria-valuemax={Math.round(enCok)}
    title={`${ad}: çekerek ayarla. Çift tık: ilk hâli`} onMouseDown={e => e.preventDefault()} onPointerDown={bas} onPointerMove={cek} onPointerUp={() => bitir(false)} onPointerCancel={() => bitir(true)} onLostPointerCapture={() => bitir(false)}
    onDoubleClick={e => { e.stopPropagation(); koy(null, true); }} onKeyDown={tus} />;
}

export function Surgu({ deger, enAz = 0, enCok = 100, adim = 0.5, sifir, etiket, yaz, bitince, kapali }: {
  deger: number; enAz?: number; enCok?: number; adim?: number; sifir: number; etiket: string; yaz: (x: number) => string; bitince: (x: number) => void; kapali?: boolean | undefined;
}) {
  const [gecici, koy] = useState<number | null>(null), v = gecici ?? deger, yollanan = useRef<number | null>(null);
  useEffect(() => { koy(null); yollanan.current = null; }, [deger, kapali]);
  const bitir = (): void => {
    if (gecici === null || gecici === yollanan.current) return;
    if (gecici === deger) return koy(null);
    yollanan.current = gecici; bitince(gecici);
  };
  return <span className="surgu">
    <input type="range" min={enAz} max={enCok} step={adim} value={v} disabled={kapali} aria-label={etiket} aria-valuetext={yaz(v)} title={`${etiket}. Çift tık: başlangıç değeri`}
      onChange={e => koy(Number(e.target.value))} onPointerUp={bitir} onKeyUp={bitir} onBlur={bitir} onDoubleClick={() => { koy(null); if (deger !== sifir) bitince(sifir); }} />
    <output>{yaz(v)}</output>
  </span>;
}

export function Anahtar({ ad, acik, koy, kapali, ipucu }: { ad: string; acik: boolean; koy: (v: boolean) => void; kapali?: boolean | undefined; ipucu?: string }) {
  return <button type="button" className="anahtar" role="switch" aria-checked={acik} disabled={kapali} title={ipucu} onClick={() => koy(!acik)}><i />{ad}</button>;
}

export const PANELLER: Record<PanelAdi, [ad: string, simge: string]> = { replikler: ['Replikler', 'replikler'], giris: ['Giriş', 'giris'], alimlar: ['Tekrarlar', 'alimlar'], ozellikler: ['Özellikler', 'ozellikler'], oda: ['Oda', 'kisiler'] };
const pencereDinle = (f: () => void): (() => void) => { addEventListener('resize', f); return () => removeEventListener('resize', f); };
export function usePaneller(): Record<PanelAdi, PanelHali> {
  const pn = useArayuz(s => s.paneller), sira = useArayuz(s => s.panelSirasi), odada = useArayuz(s => s.oda !== null), duzelt = useArayuz(s => s.ekran === 'duzelt'), pencere = useSyncExternalStore(pencereDinle, () => innerHeight);
  return useMemo(() => gorunenPaneller(pn, { odada, duzelt, pencere, sira }), [pn, odada, duzelt, pencere, sira]);
}
export function Panel({ ad, sayi, ek, ozet, sinif = '', dikey = false, boy, children }: { ad: PanelAdi; sayi?: number; ek?: string; ozet: string; sinif?: string; dikey?: boolean; boy?: number | undefined; children: ReactNode }) {
  const hal = usePaneller()[ad], [baslik, simge] = PANELLER[ad];
  if (hal === 'gizli') return null;
  if (hal === 'ince') return <section className={`inik ${dikey ? 'dik' : ''}`} aria-label={baslik}>
    <button className="ac" title={`${baslik} panelini aç`} onClick={() => panelKoy(ad, 'acik')}><Simge ad={simge} /><span className="kirp"><b>{baslik}</b>{ozet && ` · ${ozet}`}</span></button>
    <button className="gz" title="Gizle. Üstteki “Paneller” listesinden geri gelir." aria-label={`${baslik} panelini gizle`} onClick={() => panelKoy(ad, 'gizli')}><Simge ad="kapat" /></button>
  </section>;
  return <section className={`panel ${sinif} ${boy === undefined ? '' : 'boylu'}`} style={boy === undefined ? undefined : degisken({ '--boy': `${boy}px` })} aria-label={baslik}>
    <header className="serit"><h2>{baslik}{sayi ? ` (${sayi})` : ''}</h2>{ek && <span className="seritY kirp">{ek}</span>}<button className="gz" title="Küçült" aria-label={`${baslik} panelini küçült`} onClick={() => panelKoy(ad, 'ince')}><Simge ad="eksi" /></button></header>
    {children}
  </section>;
}

export interface MenuOgesi { ad: string; tus?: string; simge?: string; isaret?: boolean; kapali?: boolean; yap: () => void }
export function Menu({ ad, ogeler, sag, simge }: { ad: string; ogeler: (MenuOgesi | '-')[]; sag?: boolean; simge?: string }) {
  const [acik, koy] = useState(false), kok = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!acik) return;
    kok.current?.querySelector<HTMLButtonElement>('.menu button:not(:disabled)')?.focus();
    const disari = (e: PointerEvent): void => { if (!kok.current?.contains(e.target as Node)) koy(false); };
    addEventListener('pointerdown', disari, true);
    return () => removeEventListener('pointerdown', disari, true);
  }, [acik]);
  const tus = (e: KeyboardEvent): void => {
    if (!acik) return;
    e.stopPropagation();
    if (e.key === 'Escape') { koy(false); kok.current?.querySelector('button')?.focus(); }
    const y = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!y) return;
    e.preventDefault();
    const l = [...(kok.current?.querySelectorAll<HTMLButtonElement>('.menu button:not(:disabled)') ?? [])];
    l[(l.indexOf(document.activeElement as HTMLButtonElement) + y + l.length) % l.length]?.focus();
  };
  return <div className="menuK" ref={kok} onKeyDown={tus}>
    <button className={simge ? 'dg kare duz' : 'mn'} aria-haspopup="menu" aria-expanded={acik} {...(simge ? { 'aria-label': ad, title: ad } : {})} onClick={() => koy(!acik)}>{simge ? <Simge ad={simge} /> : ad}</button>
    {acik && <div className={sag ? 'menu sag' : 'menu'} role="menu" aria-label={ad}>{ogeler.map((o, i) => o === '-' ? <hr key={i} /> :
      <button key={i} role="menuitem" disabled={o.kapali} onClick={() => { koy(false); o.yap(); }}>
        <span>{o.isaret ? <Simge ad="tik" /> : o.simge ? <Simge ad={o.simge} /> : null}</span><span>{o.ad}</span><span className="tus">{o.tus}</span></button>)}</div>}
  </div>;
}
