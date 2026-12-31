import { useEffect, useState } from 'react';
import type { AyirAyari } from '../../ortak/sozlesme.ts';
import type { Kimlik, Proje } from '../../ortak/proje.ts';
import { izDurumlari, SINIRSIZ_IZ, type IzDurumu } from '../../cekirdek/ayir.ts';
import { ozgunSes } from '../../cekirdek/islemler.ts';
import { anaSinirlayici, yankiliMi, zincirKur } from '../../cekirdek/miks.ts';
import { aktarSonucuSil, cagir } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { aktarUzunlugu } from '../mantik/replik.ts';
import { kisaZaman } from '../mantik/yazim.ts';
import { HamKalanlar, KayanKayitlar } from './AktarSecimi.tsx';
import { degisken } from './ortak.tsx';

const ANAHTAR = 'resona.ayir';
type Bit = AyirAyari['bit'];
interface Secim { islenmis: boolean; bit: Bit }
function secimOku(): Secim {
  try { const v = JSON.parse(localStorage.getItem(ANAHTAR) ?? '{}') as Partial<Secim>; return { islenmis: v.islenmis !== false, bit: v.bit === 32 || (v.bit !== 24 && v.islenmis === false) ? 32 : 24 }; } catch { return { islenmis: true, bit: 24 }; }
}
const TURLER: [boolean, string, string][] = [[true, 'İşlenmiş', 'Güzelleştirme, ses düzeyi, sağ sol yeri ve yumuşatmalar içinde, iki kanallı.'], [false, 'Ham', 'Hiçbir ayar işlenmez, kayıt olduğu gibi yerinde durur.']];

export interface IzSecimi { ayar: AyirAyari; izler: IzDurumu[]; yer: string; sec: (y: Partial<Secim>) => void; isaretle: (id: Kimlik) => void; hepsi: () => void; yerSec: () => void }
export function useIzSecimi(p: Proje): IzSecimi {
  const [secim, secimKoy] = useState(secimOku), [elle, elleKoy] = useState<ReadonlySet<Kimlik> | null>(null), [yer, yerKoy] = useState('Projenin klasörü');
  const izler = izDurumlari(p), secili = elle ?? new Set(izler.filter(x => x.sec).map(x => x.iz.id)), secilenler = izler.filter(x => secili.has(x.iz.id)).map(x => x.iz.id);
  const yerAl = (sor: boolean): void => void cagir(kopru().ayirYeri(sor)).then(y => { if (y) yerKoy(y); });
  useEffect(() => yerAl(false), []);
  return {
    ayar: { ...secim, izler: secilenler }, izler, yer,
    sec: y => { const v = { ...secim, ...y }; secimKoy(v); aktarSonucuSil(); try { localStorage.setItem(ANAHTAR, JSON.stringify(v)); } catch { } },
    isaretle: id => { const y = new Set(secili); if (!y.delete(id)) y.add(id); elleKoy(y); aktarSonucuSil(); },
    hepsi: () => { elleKoy(new Set(secilenler.length === izler.length ? [] : izler.map(x => x.iz.id))); aktarSonucuSil(); },
    yerSec: () => yerAl(true),
  };
}

export function IzleriAyir({ p, s, kapali }: { p: Proje; s: IzSecimi; kapali: boolean }) {
  const { islenmis, bit, izler } = s.ayar, secili = new Set(izler), n = izler.length, toplam = s.izler.length, oz = new Set(ozgunSes(p)?.izler.map(z => z.id)), yankili = islenmis && p.izler.some(z => secili.has(z.id) && yankiliMi(zincirKur(z.efektler)));
  const sinirli = anaSinirlayici(p)?.acik === true;
  return <>
    <p className="s2">Hepsi baştan başlar ve aynı uzunluktadır ({yankili ? 'en az ' : ''}{kisaZaman(aktarUzunlugu(p) / p.oran)}); üst üste koyunca oturur.{yankili ? ' Sondaki yankı sürüyorsa dosyalar o kadar uzar.' : ''}</p>
    <fieldset className="secenek orta" disabled={kapali}><legend>Ses</legend>{TURLER.map(([v, ad, acik]) => <label key={ad} className={islenmis === v ? 'secili' : ''}><input type="radio" name="ayirTur" checked={islenmis === v} onChange={() => s.sec({ islenmis: v, bit: v ? 24 : 32 })} /><b>{ad}</b><span>{acik}{v && ` ${sinirli ? SINIRSIZ_IZ : 'Üst üste koyunca miks çıkar.'}`}</span></label>)}</fieldset>
    <label className="satirS"><span>Dosya türü</span><select disabled={kapali} value={bit} onChange={e => s.sec({ bit: Number(e.target.value) as Bit })}><option value={24}>24 bit</option><option value={32}>32 bit float</option></select>{!islenmis && bit === 24 && <span className="s2 k">Kayıtla birebir aynı kalması için 32 bit seç.</span>}</label>
    <fieldset className="izSec" disabled={kapali}><legend>İzler</legend>
      <label className="hepsiS"><input type="checkbox" checked={n === toplam && n > 0} ref={e => { if (e) e.indeterminate = n > 0 && n < toplam; }} onChange={s.hepsi} /><b>Hepsi</b><span>{n} / {toplam}</span></label>
      <ul>{s.izler.map(({ iz, klip, sustu }) => <li key={iz.id}><label><input type="checkbox" checked={secili.has(iz.id)} onChange={() => s.isaretle(iz.id)} /><i style={degisken({ '--renk': iz.renk })} /><b className="kirp" title={iz.ad}>{iz.ad}</b><span>{[oz.has(iz.id) && iz.ad !== 'Özgün ses' && 'özgün ses', klip === 0 ? 'boş' : sustu && 'susturulmuş'].filter(Boolean).join(', ')}</span></label></li>)}</ul>
    </fieldset>
    <ul className="denetim"><KayanKayitlar p={p} izler={secili} kapali={kapali} />{islenmis && <HamKalanlar p={p} izler={secili} kapali={kapali} />}</ul>
    {p.izler.some(z => z.solo) && <p className="s2 k">Solo burada sayılmaz, işaretli izlerin hepsi yazılır.</p>}
  </>;
}
