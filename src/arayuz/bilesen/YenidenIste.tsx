import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { yenidenIste, yenidenVazgec } from '../../cekirdek/islemler.ts';
import type { Proje, Replik } from '../../ortak/proje.ts';
import { islemUygula, proje } from '../durum.ts';
import { yenidenIstenir } from '../mantik/paket.ts';
import { Simge } from './ortak.tsx';

const NOT_EN_COK = 500;
export function YenidenNedeni({ r }: { r: Replik }) {
  if (r.durum !== 'yeniden') return null;
  const neden = r.yenidenNedeni?.trim();
  return <p className="yenidenY" title={neden}><Simge ad="yeniden" /><span><b>Yeniden isteniyor{neden && ':'}</b>{neden && ` ${neden}`}</span></p>;
}
export function YenidenNotu({ r, kapat }: { r: Replik; kapat: () => void }) {
  const istendi = r.durum === 'yeniden', [not, notKoy] = useState(istendi ? r.yenidenNedeni ?? '' : '');
  const gonder = (e: FormEvent): void => { e.preventDefault(); e.stopPropagation(); const p = proje(); kapat(); if (p && !(istendi && not.trim() === r.yenidenNedeni)) void islemUygula(yenidenIste(p, r.id, not)); };
  const vazgec = (): void => { const p = proje(); kapat(); if (p) void islemUygula(yenidenVazgec(p, r.id)); };
  const tus = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); kapat(); } };
  return <form className="yenidenF" onSubmit={gonder} onKeyDown={tus} aria-label="Yeniden iste">
    <input type="text" autoFocus value={not} maxLength={NOT_EN_COK} aria-label="Oyuncuya not" placeholder="Not: daha kızgın oku" onChange={e => notKoy(e.target.value)} />
    <button className="dg kck" type="submit" title="Enter">{istendi ? 'Kaydet' : 'İste'}</button>
    {istendi && <button className="dg kck duz cizgili" type="button" title="Yeniden istemekten vazgeç" onClick={vazgec}>Vazgeç</button>}
    <button className="dg kare duz kc" type="button" aria-label="Notu kapat" title="Kapat (Esc)" onClick={kapat}><Simge ad="kapat" /></button>
  </form>;
}
export function YenidenDugmesi({ r, ac }: { r: Replik; ac: () => void }) {
  const istendi = r.durum === 'yeniden';
  return <button className="dg kck duz yenidenD" aria-label={istendi ? 'Yeniden isteme notunu düzelt' : 'Yeniden iste'} title={istendi ? 'Notu düzelt ya da vazgeç' : 'Oyuncudan bu repliği yeniden iste. Not, ona göndereceğin pakette gider.'} onClick={ac}><Simge ad="yeniden" /><span>{istendi ? 'Notu düzelt' : 'Yeniden iste…'}</span></button>;
}
export function YenidenBolumu({ p, r, kapali }: { p: Proje; r: Replik; kapali: boolean }) {
  const [acik, koy] = useState(false), olur = yenidenIstenir(p, r) && !kapali;
  if (!olur && r.durum !== 'yeniden') return null;
  return <div className="yenidenB">{acik && olur ? <YenidenNotu r={r} kapat={() => koy(false)} /> : <><YenidenNedeni r={r} />{olur && <YenidenDugmesi r={r} ac={() => koy(true)} />}</>}</div>;
}
