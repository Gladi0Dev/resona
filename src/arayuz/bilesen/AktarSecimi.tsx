import { useMemo } from 'react';
import type { Kimlik, Proje } from '../../ortak/proje.ts';
import { kayitlariTasi, yerindeKalanlar } from '../../cekirdek/islemler.ts';
import { guzeleGit, islemUygula, kayipSesler, useArayuz, type AktarTuru } from '../durum.ts';
import { hamKalan, sesler } from '../mantik/guzel.ts';
import { etkinVideo } from '../mantik/replik.ts';
import { oranYaz, sayiYaz } from '../mantik/yazim.ts';
import { Simge } from './ortak.tsx';

const TURLER: [AktarTuru, string, string][] = [['video', 'Bitmiş video', 'Görüntü aynı kalır, sesi miksin olur.'], ['wav', 'Yalnız ses', 'Miksin tek WAV dosyası olur.'], ['izler', 'İzleri ayır', 'Her iz ayrı WAV dosyası olur.'], ['sesx', 'Audition projesi', 'İzler ve klipler ayrı ayrı açılır.']];

const EKIP: Record<'gidis' | 'donus', [string, string]> = { gidis: ['Oyuncuya gönder', 'Okuyacağı replikler tek dosyada gider.'], donus: ['Kayıtlarımı gönder', 'Kayıtların tek dosyada yönetmene gider.'] };
export function AktarSecimi({ tur, koy, videoVar, bagli, kapali }: { tur: AktarTuru; koy: (t: AktarTuru) => void; videoVar: boolean; bagli: boolean; kapali: boolean }) {
  const dosya = <fieldset className="secenek yan" disabled={kapali}><legend>Ne hazırlansın?</legend>{TURLER.filter(([t]) => videoVar || t !== 'video').map(([t, ad, acik]) => <label key={t} className={tur === t ? 'secili' : ''}><input type="radio" name="aktarTuru" value={t} checked={tur === t} onChange={() => koy(t)} /><b>{ad}</b><span>{acik}</span></label>)}</fieldset>;
  const ekip = <fieldset className="secenek ekip" disabled={kapali}><legend>Ekiple çalış</legend>{(bagli ? ['donus', 'gidis'] as const : ['gidis', 'donus'] as const).map(t => {
    const [ad, acik] = EKIP[t], yok = t === 'donus' && !bagli;
    return <label key={t} className={tur === t ? 'secili' : yok ? 'yok' : ''}><input type="radio" name="aktarTuru" value={t} checked={tur === t} disabled={yok} onChange={() => koy(t)} /><b>{ad}</b><span>{yok ? 'Yönetmenin yolladığı paketle açılan projede olur.' : acik}</span></label>;
  })}</fieldset>;
  return <div className="turler">{bagli ? <>{ekip}{dosya}</> : <>{dosya}{ekip}</>}</div>;
}

export function HamKalanlar({ p, izler, kapali }: { p: Proje; izler: ReadonlySet<Kimlik> | null; kapali: boolean }) {
  const kayip = useArayuz(kayipSesler), l = sesler(p).filter(z => izler ? izler.has(z.id) : !z.sustur && z.kazanc !== '-inf').flatMap(z => { const n = hamKalan(p, z, kayip); return n ? [{ z, n }] : []; });
  return l.map(({ z, n }) => <li key={z.id} className="uyari"><Simge ad="uyar" /><span>“{z.ad}” sesinde {n} kayıt güzelleştirilmedi, ham çıkar.</span><button className="dg kck" disabled={kapali} onClick={() => guzeleGit(z.id)}>Sesi güzelleştir</button></li>);
}

export function KayanKayitlar({ p, izler, kapali }: { p: Proje; izler: ReadonlySet<Kimlik> | null; kapali: boolean }) {
  const hepsi = useMemo(() => yerindeKalanlar(p), [p]);
  if (!hepsi.size) return null;
  const belgeler = izler && new Set(p.klipler.filter(k => izler.has(k.iz)).map(k => k.kaynak.tur === 'belge' ? k.kaynak.belge : null)), l = new Set(p.alimlar.filter(a => hepsi.has(a.id) && (!belgeler || belgeler.has(a.belge))).map(a => a.id)), islem = kayitlariTasi(p, l);
  return l.size > 0 && <li className="uyari"><Simge ad="uyar" /><span>{l.size} kaydın sesi, altyazı değişince eski yerinde kalmış.{!islem && ' “Düzelt”te elle taşı.'}</span>{islem && <button className="dg kck" disabled={kapali} title="Kayıtlar repliklerin yeni yerine taşınır; geri alınabilir" onClick={() => void islemUygula(islem)}>Kayıtları da taşı</button>}</li>;
}

export const tasanSes = (p: Proje): number => {
  const v = etkinVideo(p);
  return v ? Math.max(0, ...p.klipler.map(k => k.bas + k.uzunluk - v.bas - v.uzunluk)) / p.oran : 0;
};
export function VideoDenetimi({ p }: { p: Proje }) {
  const tasan = tasanSes(p), oran = p.oran % 44100 === 0 ? 44100 : 48000;
  return <>
    {tasan > 0.05 && <li className="uyari"><Simge ad="uyar" />Son {sayiYaz(tasan, 1)} sn ses videodan sonra kalıyor, dosyaya girmez.</li>}
    {oran !== p.oran && <li><Simge ad="bilgi" />Proje {oranYaz(p.oran)}, videonun sesi {oranYaz(oran)} olur.</li>}
  </>;
}
