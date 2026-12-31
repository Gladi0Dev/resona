import { memo, useEffect, useMemo, useRef } from 'react';
import type { OdaReplikHali } from '../../ortak/oda.ts';
import type { Replik } from '../../ortak/proje.ts';
import { metinsizMi } from '../../cekirdek/islemler.ts';
import { dosyaEkle, dosyaEkleniyor, karakterSec, kayitta, projesi, replikSec, secimiKaldir, useArayuz } from '../durum.ts';
import { odaIsareti } from '../mantik/oda.ts';
import { ilerleme, replikAdi, siradakiEksik, sirali, suzulen, tamamMi } from '../mantik/replik.ts';
import { kisaZaman } from '../mantik/yazim.ts';
import { degisken, Panel, Simge } from './ortak.tsx';

const durumu = (r: Replik): [string, string] => r.durum === 'yeniden' ? ['yeniden', r.yenidenNedeni ? `Yeniden isteniyor: ${r.yenidenNedeni}` : 'Yeniden kaydedilecek'] : tamamMi(r) ? ['tik', 'Kaydedildi'] : r.durum === 'gereksiz' ? ['eksi', 'Gerekmiyor'] : ['bos', 'Kaydedilmedi'];

const Satir = memo(function Satir({ r, hal, ad, kayitAdi, renk, oran, secili, kapali }: { r: Replik; hal: OdaReplikHali | undefined; ad: string; kayitAdi: string | null; renk: string; oran: number; secili: boolean; kapali: boolean }) {
  const [simge, durum] = durumu(r), isaret = odaIsareti(hal, simge), yazi = isaret?.[1] ?? durum;
  return <button className={`replik ${secili ? 'secili' : ''} ${simge}`} aria-current={secili} disabled={kapali && !secili} data-no={r.no} onClick={() => replikSec(r)}>
    <span className="s2">{r.no}</span><span className="serKar" style={degisken({ '--renk': renk })} />
    {kayitAdi ? <span className="rY"><span className="rM">{kayitAdi} · {kisaZaman(r.giris / oran)}</span>{ad && <span className="k s2">{ad}</span>}</span>
      : <span className="rY"><span className="k s2">{ad}{ad && ' · '}{kisaZaman(r.giris / oran, 1)}</span><span className="rM">{r.metin}</span></span>}
    <span className={isaret ? `rD ${hal}` : 'rD'} role="img" aria-label={yazi} title={yazi}><Simge ad={isaret?.[0] ?? simge} /></span>
  </button>;
});

export function ReplikListesi() {
  const p = useArayuz(projesi)!, secili = useArayuz(s => s.replik), karakter = useArayuz(s => s.karakter), kapali = useArayuz(s => kayitta(s)), mesgul = useArayuz(s => s.mesgul), ekleniyor = useArayuz(dosyaEkleniyor), haller = useArayuz(s => s.oda?.replikler);
  const liste = useRef<HTMLDivElement>(null);
  const hepsi = useMemo(() => sirali(p), [p]);
  const l = useMemo(() => suzulen(hepsi, karakter), [hepsi, karakter]);
  const kar = useMemo(() => new Map(p.karakterler.map(k => [k.id, k])), [p.karakterler]);
  const { tamam, toplam } = ilerleme(l), eksik = siradakiEksik(l, secili);
  useEffect(() => { liste.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' }); }, [secili, l.length]);

  return <Panel ad="replikler" ozet={`${tamam} / ${toplam}`} dikey>
    {hepsi.length === 0 ? <div className="bosPanel"><Simge ad="replikler" />{ekleniyor ? <><b>Dosya ekleniyor</b><p>Bitince kaydedebilirsin. Kayıtların burada sıralanır.</p></> : <><b>Hemen kaydedebilirsin</b><p>Kayıt’a bas, imlecin olduğu yerden başlar. Kayıtların burada sıralanır.</p></>}<p>Okunacak metni görmek istersen altyazı dosyası (SRT) ekle.</p>
      <button className="dg" disabled={kapali || !!mesgul} onClick={() => void dosyaEkle('srt')}>SRT ekle</button></div> : <>
      <div className="ilerle">
        <div className="say"><b>{tamam} / {toplam}</b><span className="s2">{l.some(r => !metinsizMi(r)) ? 'replik kaydedildi' : 'kayıt duruyor'}</span></div>
        <div className="cubukI" role="progressbar" aria-label="Kaydedilen replik" aria-valuemin={0} aria-valuemax={toplam} aria-valuenow={tamam}><i style={degisken({ '--oran': toplam ? tamam / toplam : 0 })} /></div>
        {eksik ? <button className="dg" disabled={kapali} title="Kaydedilmemiş ya da yeniden istenen ilk replik" onClick={() => replikSec(eksik)}>Sıradaki eksik: {eksik.no}</button>
          : !l.some(r => !metinsizMi(r)) ? <button className="dg" disabled={kapali || !!mesgul} title="Okunacak metin altyazı dosyasından gelir" onClick={() => void dosyaEkle('srt')}>SRT ekle</button>
          : !toplam ? <span className="s2">Kaydedilecek replik yok.</span> : tamam === toplam ? <span className="iyi">Hepsi kaydedildi.</span> : <span className="s2">Kalan tek eksik bu.</span>}
      </div>
      {p.karakterler.length > 1 && <div className="cubuk"><select aria-label="Karakter" value={karakter ?? ''} disabled={kapali} onChange={e => karakterSec(e.target.value || null)}>
        <option value="">Karakter: hepsi</option>{p.karakterler.map(k => <option key={k.id} value={k.id}>{k.ad}</option>)}</select></div>}
      <div className="liste" ref={liste} onClick={e => { if (e.target === e.currentTarget) secimiKaldir(); }}>{l.map(r => <Satir key={r.id} r={r} hal={haller?.[r.id]} ad={kar.get(r.karakter)?.ad ?? ''} kayitAdi={metinsizMi(r) ? replikAdi(p, r) : null} renk={kar.get(r.karakter)?.renk ?? '#7F8A8E'} oran={p.oran} secili={r.id === secili} kapali={kapali} />)}</div>
    </>}
  </Panel>;
}
