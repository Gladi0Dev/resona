import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { RENKLER } from '../../cekirdek/bosProje.ts';
import { isaretDegistir, isaretSil } from '../../cekirdek/islemler.ts';
import type { Isaret } from '../../ortak/proje.ts';
import { isaretKoy, isaretSec, isareteGit, islemUygula, kayitta, proje, projesi, useArayuz, yaziKutusunuBirak } from '../durum.ts';
import { siraliIsaretler } from '../mantik/isaret.ts';
import { sayacYaz } from '../mantik/yazim.ts';
import { degisken, Simge } from './ortak.tsx';

const EN_COK_AD = 200;
const degistir = (i: Isaret, yeni: Partial<Pick<Isaret, 'ad' | 'renk'>>, ad: string): void => { const p = proje(); if (p) void islemUygula(isaretDegistir(p, i.id, yeni, ad)); };
const sil = (l: readonly Isaret[]): void => { const p = proje(); if (p) void islemUygula(isaretSil(p, l.map(i => i.id))); };

export function AdKutusu({ ad, bitir, sinif, bicim }: { ad: string; bitir: (ad: string | null) => void; sinif?: string; bicim?: CSSProperties }) {
  const bitti = useRef(false);
  const son = (y: string | null): void => { if (bitti.current) return; bitti.current = true; const t = y?.trim(); bitir(t && t !== ad ? t : null); };
  const tus = (e: KeyboardEvent<HTMLInputElement>): void => {
    e.stopPropagation();
    const liste = e.currentTarget.closest<HTMLElement>('.isaretL');
    if (e.key === 'Enter' || (e.ctrlKey && !e.altKey && e.key.toLowerCase() === 's')) { e.preventDefault(); son(e.currentTarget.value); liste?.focus(); } else if (e.key === 'Escape') { e.preventDefault(); son(null); liste?.focus(); }
  };
  return <input type="text" autoFocus className={sinif} style={bicim} defaultValue={ad} maxLength={EN_COK_AD} aria-label="İşaretin adı" onFocus={e => e.target.select()} onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()} onBlur={e => son(e.target.value)} onKeyDown={tus} />;
}

const satiraGit = (i: Isaret): void => { isaretSec(i); isareteGit(i.konum); };
export const silTusu = (e: KeyboardEvent, yap?: () => void): void => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); yap?.(); } };
const listedenSil = (e: { currentTarget: Element }, l: readonly Isaret[]): void => { e.currentTarget.closest<HTMLElement>('.isaretL')?.focus(); sil(l); };

const Satir = memo(function Satir({ i, oran, kapali }: { i: Isaret; oran: number; kapali: boolean }) {
  const [yaz, yazKoy] = useState(false);
  return <li style={degisken({ '--renk': i.renk })} onKeyDown={e => silTusu(e, () => { if (!kapali) listedenSil(e, [i]); })}>
    {yaz ? <AdKutusu ad={i.ad} bitir={ad => { yazKoy(false); if (ad) degistir(i, { ad }, 'İşaretin adı'); }} />
      : <button className="git" title={`${i.ad}. Tıkla: imleç oraya gider`} onClick={() => satiraGit(i)} onDoubleClick={() => { if (!kapali) yazKoy(true); }}><i /><small>{sayacYaz(i.konum, oran).replace(/^00:/, '')}</small><span className="kirp">{i.ad}</span></button>}
    {!yaz && <button className="dg kare duz" disabled={kapali} title="Adını değiştir" aria-label={`${i.ad}: adını değiştir`} onClick={() => yazKoy(true)}><Simge ad="kalem" /></button>}
    <button className="dg kare duz" disabled={kapali} title="İşareti sil" aria-label={`${i.ad}: sil`} onClick={e => listedenSil(e, [i])}><Simge ad="cop" /></button>
  </li>;
});

export function IsaretDugmesi() {
  const p = useArayuz(projesi)!, suruyor = useArayuz(s => kayitta(s)), salt = useArayuz(s => !!s.durum?.salt), [acik, acikKoy] = useState(false), kok = useRef<HTMLDivElement>(null), l = siraliIsaretler(p.isaretler);
  useEffect(() => { if (suruyor) acikKoy(false); }, [suruyor]);
  useEffect(() => {
    if (!acik) return;
    const disari = (e: PointerEvent): void => { if (kok.current?.contains(e.target as Node)) return; if (kok.current?.contains(document.activeElement)) yaziKutusunuBirak(); acikKoy(false); };
    const esc = (e: globalThis.KeyboardEvent): void => { if (e.key !== 'Escape' || e.target instanceof HTMLInputElement) return; e.preventDefault(); e.stopPropagation(); acikKoy(false); kok.current?.querySelector<HTMLElement>('.liste')?.focus(); };
    addEventListener('pointerdown', disari, true); addEventListener('keydown', esc, true);
    return () => { removeEventListener('pointerdown', disari, true); removeEventListener('keydown', esc, true); };
  }, [acik]);
  return <div className="kume isaretK" ref={kok}>
    <button className="dg kare" disabled={salt} title="İşaret koy (M). Çalarken ve kaydederken de olur" aria-label="İşaret koy" onClick={isaretKoy}><Simge ad="bayrak" /></button>
    <button className="dg kare liste" disabled={suruyor} aria-expanded={acik} title="İşaretler" aria-label="İşaretler" onClick={() => acikKoy(!acik)}><Simge ad="asagi" /></button>
    {acik && <section className="isaretL" aria-label="İşaretler" tabIndex={-1} onKeyDown={e => silTusu(e)}>
      <header><b>İşaretler{l.length > 0 && ` (${l.length})`}</b>{l.length > 1 && <button className="dg kck duz" disabled={salt} title="Geri alınabilir" onClick={e => listedenSil(e, l)}>Hepsini sil</button>}</header>
      {l.length ? <ul>{l.map(i => <Satir key={i.id} i={i} oran={p.oran} kapali={salt} />)}</ul> : <p>Daha işaret yok. M’ye bas, imlecin olduğu yere konur. Çalarken ve kaydederken de olur.</p>}
    </section>}
  </div>;
}

export function IsaretOzellikleri({ i, oran, kapali }: { i: Isaret; oran: number; kapali: boolean }) {
  return <div className="bolum">
    <div className="ozB"><span className="renkK" style={degisken({ '--renk': i.renk })} /><b className="kirp">{i.ad}</b><span className="k s2">{sayacYaz(i.konum, oran).replace(/^00:/, '')}</span></div>
    <label className="alan"><span>Ad</span><input key={i.ad} type="text" defaultValue={i.ad} maxLength={EN_COK_AD} disabled={kapali} onBlur={e => { const ad = e.target.value.trim(); if (!ad) e.target.value = i.ad; else if (ad !== i.ad) degistir(i, { ad }, 'İşaretin adı'); }}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = i.ad; e.currentTarget.blur(); } }} /></label>
    <div className="alan"><span>Renk</span><div className="renkler" role="radiogroup" aria-label="İşaretin rengi">{RENKLER.map((r, n) => <button key={r} role="radio" aria-checked={i.renk === r} aria-label={`Renk ${n + 1}`} disabled={kapali} style={degisken({ '--renk': r })} onClick={() => degistir(i, { renk: r }, 'İşaretin rengi')} />)}</div></div>
    <div className="dugmeler"><button className="dg" disabled={kapali} title="Seçili işareti sil (Delete)" onClick={() => sil([i])}><Simge ad="cop" />Sil</button></div>
  </div>;
}
