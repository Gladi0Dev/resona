import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as PE, type ReactNode } from 'react';
import type { GirisDuzeyi } from '../../ortak/sozlesme.ts';
import { girisDuzeyKoy, kayitta, sesAciliyor, suruk, useArayuz, yaziKutusunuBirak } from '../durum.ts';
import { duzeyAdimi, duzeySinirla, duzeyYaz } from '../mantik/giris.ts';
import { degisken, Simge } from './ortak.tsx';

const ACI = 270, YOL = 160;
function Tekerlek({ duzey, kapali }: { duzey: GirisDuzeyi; kapali: boolean }) {
  const [gecici, koy] = useState<number | null>(null), son = useRef<number | null>(null), tut = useRef<{ y: number; ilk: number } | null>(null), kok = useRef<HTMLDivElement>(null);
  const v = gecici ?? duzey.db, oran = (v - duzey.enAz) / (duzey.enCok - duzey.enAz), adim = duzeyAdimi(duzey);
  const yolla = (x: number): void => {
    const y = duzeySinirla(duzey, x);
    if (kapali || y === (son.current ?? duzey.db)) return;
    son.current = y; koy(y);
    void girisDuzeyKoy(y).finally(() => { if (son.current === y && !tut.current) { son.current = null; koy(null); } });
  };
  const birak = (): void => { if (tut.current) { tut.current = null; son.current = null; koy(null); } };
  const teker = useRef<(e: WheelEvent) => void>(() => { });
  useEffect(() => { teker.current = e => { e.preventDefault(); e.stopPropagation(); if (e.deltaY) yolla((son.current ?? duzey.db) - Math.sign(e.deltaY) * adim); }; });
  useEffect(() => { const e = kok.current!, t = (q: WheelEvent): void => teker.current(q); e.addEventListener('wheel', t, { passive: false }); return () => e.removeEventListener('wheel', t); }, []);
  useEffect(() => suruk.ekle(() => { const tutulu = tut.current !== null; birak(); return tutulu; }), []);
  useEffect(() => { if (kapali) birak(); }, [kapali]);
  const bas = (e: PE): void => { if (e.button || kapali) return; yaziKutusunuBirak(); e.currentTarget.setPointerCapture(e.pointerId); tut.current = { y: e.clientY, ilk: v }; };
  const cek = (e: PE): void => { const t = tut.current; if (t) { if (e.buttons) yolla(t.ilk + (t.y - e.clientY) / YOL * (duzey.enCok - duzey.enAz)); else birak(); } };
  const tus = (e: KeyboardEvent): void => {
    const y = e.ctrlKey || e.altKey || e.metaKey ? null : ({ ArrowUp: v + adim, ArrowRight: v + adim, ArrowDown: v - adim, ArrowLeft: v - adim, PageUp: v + 5 * adim, PageDown: v - 5 * adim, Home: duzey.enAz, End: duzey.enCok } as Record<string, number>)[e.key] ?? null;
    if (y !== null) { e.preventDefault(); e.stopPropagation(); yolla(y); }
  };
  return <div className="tekerlek" ref={kok} role="slider" tabIndex={kapali ? -1 : 0} aria-label="Mikrofonun sesi" aria-orientation="vertical" aria-valuemin={duzey.enAz} aria-valuemax={duzey.enCok} aria-valuenow={v} aria-valuetext={duzeyYaz(v)} aria-disabled={kapali}
    title={kapali ? 'Kayıt sürerken mikrofonun sesi değişmez.' : 'Mikrofonun kendi ses ayarı. Fare tekerleğini çevir ya da yukarı aşağı çek.'} style={degisken({ '--aci': `${oran * ACI - ACI / 2}deg`, '--dolu': `${oran * ACI}deg` })}
    onMouseDown={e => e.preventDefault()} onPointerDown={bas} onPointerMove={cek} onPointerUp={birak} onPointerCancel={birak} onLostPointerCapture={birak} onKeyDown={tus}><i><b /><Simge ad="giris" /></i><span>{duzeyYaz(v)}</span></div>;
}

export function useMikrofonTekerlegi(): ReactNode {
  const duzey = useArayuz(s => s.ses?.girisDuzeyi ?? null), kayitli = useArayuz(s => kayitta(s)), acilirken = useArayuz(s => sesAciliyor(s.ses)), son = useRef(duzey);
  if (!acilirken) son.current = duzey;
  const d = acilirken ? son.current : duzey;
  return d && <Tekerlek duzey={d} kapali={kayitli || acilirken} />;
}
export const MikrofonTekerlegi = (): ReactNode => useMikrofonTekerlegi();
