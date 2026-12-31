import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as PE } from 'react';
import { suruk, yaziKutusunuBirak } from '../durum.ts';
import { PAN_ESIK, panSuruk, panTus, panYaz } from '../mantik/pan.ts';
import { degisken } from './ortak.tsx';

export function Pan({ deger, etiket, kapali, bitince }: { deger: number; etiket: string; kapali: boolean; bitince: (v: number) => void }) {
  const [gecici, koy] = useState<number | null>(null), v = gecici ?? deger, son = useRef<number | null>(null), tut = useRef<{ x: number; ilk: number; ince: boolean; basladi: boolean } | null>(null);
  const dene = (x: number | null): void => { son.current = x; koy(x); };
  const birak = (iptal: boolean): void => {
    const y = son.current;
    tut.current = null;
    if (y === null) return;
    dene(null);
    if (!iptal && y !== deger) bitince(y);
  };
  const birakR = useRef(birak);
  useEffect(() => { birakR.current = birak; });
  useEffect(() => { tut.current = null; dene(null); }, [deger, kapali]);
  useEffect(() => {
    const iptal = (): boolean => { const tutulu = tut.current !== null; if (tutulu) birakR.current(true); return tutulu; }, cikar = suruk.ekle(iptal);
    addEventListener('blur', iptal);
    return () => { removeEventListener('blur', iptal); cikar(); };
  }, []);
  const bas = (e: PE): void => {
    if (e.button || kapali) return;
    yaziKutusunuBirak(); e.currentTarget.setPointerCapture(e.pointerId);
    tut.current = { x: e.clientX, ilk: deger, ince: e.shiftKey, basladi: false };
  };
  const cek = (e: PE): void => {
    const t = tut.current;
    if (!t) return;
    if (!e.buttons) return birak(false);
    if (!t.basladi && Math.abs(e.clientX - t.x) < PAN_ESIK) return;
    if (t.ince !== e.shiftKey) { if (t.basladi) { t.x = e.clientX; t.ilk = son.current ?? t.ilk; } t.ince = e.shiftKey; }
    t.basladi = true;
    dene(panSuruk(t.ilk, e.clientX - t.x, t.ince));
  };
  const tus = (e: KeyboardEvent): void => {
    const y = kapali || e.ctrlKey || e.altKey || e.metaKey ? null : panTus(son.current ?? deger, e.key, e.shiftKey);
    if (y === null) return;
    e.preventDefault(); e.stopPropagation(); dene(y);
  };
  return <div className={v ? 'pan oynak' : 'pan'} role="slider" tabIndex={kapali ? -1 : 0} aria-label={etiket} aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-valuetext={panYaz(v)} aria-disabled={kapali} title={`${etiket}. Sürükle: sola ya da sağa al. Çift tık: orta`}
    style={degisken({ '--sol': `${50 + Math.min(0, v) * 50}%`, '--pay': `${Math.abs(v) * 50}%` })} onMouseDown={e => e.preventDefault()} onPointerDown={bas} onPointerMove={cek} onPointerUp={() => birak(false)} onPointerCancel={() => birak(true)} onLostPointerCapture={() => birak(false)}
    onDoubleClick={() => { dene(null); if (!kapali && deger !== 0) bitince(0); }} onKeyDown={tus} onKeyUp={() => { if (!tut.current) birak(false); }} onBlur={() => birak(false)}><i /><span>{panYaz(v)}</span></div>;
}
