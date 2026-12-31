import type { FormEvent, KeyboardEvent } from 'react';
import { yenidenVazgec } from '../../cekirdek/islemler.ts';
import type { Proje, Replik } from '../../ortak/proje.ts';
import { islemUygula, istekNotuAc, istekNotuBirak, istekNotuKoy, proje, taslagiYaz, useArayuz } from '../durum.ts';
import { yenidenIstenir } from '../mantik/paket.ts';
import { Simge } from './ortak.tsx';

const NOT_EN_COK = 500;
export function YenidenNedeni({ r }: { r: Replik }) {
  if (r.durum !== 'yeniden') return null;
  const neden = r.yenidenNedeni?.trim();
  return <p className="yenidenY" title={neden}><Simge ad="yeniden" /><span><b>Yeniden isteniyor{neden && ':'}</b>{neden && ` ${neden}`}</span></p>;
}
export const useNotAcik = (r: Replik | null): boolean => useArayuz(s => r !== null && s.istekNotu?.replik === r.id);
export function YenidenNotu({ r }: { r: Replik }) {
  const istendi = r.durum === 'yeniden', not = useArayuz(s => s.istekNotu?.not ?? '');
  const gonder = (e: FormEvent): void => { e.preventDefault(); e.stopPropagation(); void taslagiYaz(true); };
  const vazgec = (): void => { const p = proje(); istekNotuBirak(); if (p) void islemUygula(yenidenVazgec(p, r.id)); };
  const tus = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); istekNotuBirak(); } };
  return <form className="yenidenF" onSubmit={gonder} onKeyDown={tus} aria-label="Yeniden iste">
    <input type="text" autoFocus value={not} maxLength={NOT_EN_COK} aria-label="Oyuncuya not" placeholder="Not: daha kızgın oku" onChange={e => istekNotuKoy(e.target.value)} />
    <button className="dg kck" type="submit" title="Enter">{istendi ? 'Kaydet' : 'İste'}</button>
    {istendi && <button className="dg kck duz cizgili" type="button" title="Yeniden istemekten vazgeç" onClick={vazgec}>Vazgeç</button>}
    <button className="dg kare duz kc" type="button" aria-label="Notu kapat" title="Kapat (Esc)" onClick={istekNotuBirak}><Simge ad="kapat" /></button>
  </form>;
}
export function YenidenDugmesi({ r }: { r: Replik }) {
  const istendi = r.durum === 'yeniden';
  return <button className="dg kck duz yenidenD" aria-label={istendi ? 'Yeniden isteme notunu düzelt' : 'Yeniden iste'} title={istendi ? 'Notu düzelt ya da vazgeç' : 'Oyuncudan bu repliği yeniden iste. Not, ona göndereceğin pakette gider.'} onClick={() => istekNotuAc(r)}><Simge ad="yeniden" /><span>{istendi ? 'Notu düzelt' : 'Yeniden iste…'}</span></button>;
}
export function YenidenBolumu({ p, r, kapali }: { p: Proje; r: Replik; kapali: boolean }) {
  const acik = useNotAcik(r), olur = yenidenIstenir(p, r) && !kapali;
  if (!olur && r.durum !== 'yeniden') return null;
  return <div className="yenidenB">{acik && olur ? <YenidenNotu r={r} /> : <><YenidenNedeni r={r} />{olur && <YenidenDugmesi r={r} />}</>}</div>;
}
