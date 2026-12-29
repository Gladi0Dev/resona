import { useEffect, useRef } from 'react';
import type { Iz } from '../../ortak/proje.ts';
import type { EfektBilgisi, EfektParametresi } from '../../ortak/sozlesme.ts';
import { izDegistir } from '../../cekirdek/islemler.ts';
import { canli, islemUygula, projesi, useArayuz } from '../durum.ts';
import { AYRINTILAR, efektBul, efektKoy, ilkDeger, kismaSirasi, paramAdimi, paramOku, paramYaz, paramYeri, SURGU_BOYU, yerdenParam, type AyrintiTuru } from '../mantik/guzel.ts';
import { sayiYaz } from '../mantik/yazim.ts';
import { Anahtar, Simge, Surgu, useHerKare } from './ortak.tsx';

function KismaOlceri({ z, tur }: { z: Iz; tur: string }) {
  const kok = useRef<HTMLDivElement>(null), dolu = useRef<HTMLElement>(null), yazi = useRef<HTMLOutputElement>(null), son = useRef(0);
  useHerKare(() => {
    const e = kok.current, d = dolu.current, y = yazi.current, sira = kismaSirasi(z.efektler, tur), taze = canli.kisma !== null && performance.now() - canli.kismaMs < 400;
    if (!e || !d || !y) return;
    if (e.hidden !== (canli.kisma === null)) e.hidden = canli.kisma === null;
    if (canli.kisma === null) return;
    const v = taze && sira >= 0 ? Math.max(0, -(canli.kisma[z.id]?.[sira] ?? 0)) : 0;
    son.current = v >= son.current ? v : Math.max(v, son.current - 0.5);
    d.style.setProperty('--oran', String(Math.min(1, son.current / 24)));
    const m = son.current < 0.05 ? '0 dB' : `−${sayiYaz(son.current)} dB`;
    if (y.textContent !== m) y.textContent = m;
  });
  return <div className="kismaO" ref={kok} hidden={canli.kisma === null} title="Şu an ne kadar kıstığı"><span>Kısıyor</span><div><i ref={dolu} /></div><output ref={yazi} /></div>;
}

function Parametre({ x, deger, ilk, kapali, koy }: { x: EfektParametresi; deger: number; ilk: number; kapali: boolean; koy: (v: number) => void }) {
  if (x.tur === 'secim') return <label className="prm"><span>{x.ad}</span><select value={deger} disabled={kapali} onChange={e => koy(Number(e.target.value))}>{x.secenekler.map((s, i) => <option key={s} value={i}>{s}</option>)}</select></label>;
  return <div className="prm"><span>{x.ad}</span><Surgu etiket={x.ad} deger={paramYeri(x, deger)} enCok={SURGU_BOYU} adim={paramAdimi(x)} sifir={paramYeri(x, ilk)} yaz={y => paramYaz(x, yerdenParam(x, y))} bitince={y => koy(yerdenParam(x, y))} kapali={kapali} /></div>;
}

function Bolum({ z, t, b, kapali }: { z: Iz; t: AyrintiTuru; b: EfektBilgisi; kapali: boolean }) {
  const e = efektBul(z.efektler, t.efekt), acik = e?.acik === true;
  const degistir = (yeni: { acik?: boolean; param?: Record<string, number> }, ad: string): void => { const p = projesi(useArayuz.getState()), y = p?.izler.find(x => x.id === z.id); if (p && y) void islemUygula(izDegistir(p, y.id, { efektler: efektKoy(y.efektler, b, yeni, t.baslangic) }, ad)); };
  return <section className={acik ? 'ayrB acik' : 'ayrB'} aria-label={t.ad}>
    <header><Anahtar ad={t.ad} acik={acik} kapali={kapali} ipucu={t.cumle} koy={v => degistir({ acik: v }, v ? `${t.ad} aç` : `${t.ad} kapat`)} />{t.olcer && acik && <KismaOlceri z={z} tur={t.efekt} />}</header>
    <p className="s2 k">{t.cumle}</p>
    {t.gosterilen.map(k => { const x = b.parametreler.find(q => q.kimlik === k); return x && <Parametre key={k} x={x} deger={paramOku(e, x, t.baslangic)} ilk={ilkDeger(x, t.baslangic)} kapali={kapali || !acik} koy={v => degistir({ param: { [k]: v } }, `${t.ad} ayarı`)} />; })}
  </section>;
}

export function Ayrinti({ z, kapali, hazirVar }: { z: Iz; kapali: boolean; hazirVar: boolean }) {
  const efektler = useArayuz(s => s.efektler), istenen = useArayuz(s => s.ayrintiAcik), acik = istenen || !hazirVar, kok = useRef<HTMLElement>(null), onceki = useRef(acik);
  useEffect(() => { if (acik && !onceki.current) kok.current?.scrollIntoView({ block: 'start' }); onceki.current = acik; }, [acik]);
  if (!efektler) return null;
  const l = AYRINTILAR.flatMap(t => { const b = efektler.liste.find(e => e.kimlik === t.efekt); return b ? [{ t, b }] : []; }), acikOlan = l.filter(({ t }) => efektBul(z.efektler, t.efekt)?.acik).map(({ t }) => t.ad);
  if (!l.length) return efektler.hata ? <p className="uyN ayrHata"><Simge ad="uyar" />{efektler.hata}</p> : null;
  return <section className="ayr" ref={kok} aria-label="Ayrıntı">
    {hazirVar && <button className="ayrA" aria-expanded={acik} onClick={() => useArayuz.setState({ ayrintiAcik: !istenen })}><Simge ad={acik ? 'asagi' : 'sag'} /><b>Ayrıntı</b><span className="kirp">{acikOlan.length ? `Açık: ${acikOlan.join(', ')}` : 'Süzgeç, bas ve tiz, kapı, kompresör'}</span></button>}
    {acik && <div className="ayrI">{l.map(({ t, b }) => <Bolum key={t.efekt} z={z} t={t} b={b} kapali={kapali} />)}</div>}
  </section>;
}
