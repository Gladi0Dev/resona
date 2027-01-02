import { useEffect, useRef, useState } from 'react';
import type { AygitBilgisi, SesDurumu, SesKipi } from '../../ortak/sozlesme.ts';
import { aygitAnahtari, aygitYenile, canli, girisKanalSec, kayitta, kulaklikSec, mikrofonSec, sesAciliyor, surucuPaneli, tercihKoy, useArayuz } from '../durum.ts';
import { floatKardesi, floatMi, windowsKarsiligi } from '../../ortak/aygitAdi.ts';
import { TAVAN_USTU } from '../../ortak/proje.ts';
import { asioOzeti, bicimYaz, kanalSecenekleri } from '../mantik/giris.ts';
import { bolge, dbye, olcekYeri, type Bolge } from '../mantik/seviye.ts';
import { oranYaz } from '../mantik/yazim.ts';
import { Panel, Simge, useHerKare } from './ortak.tsx';
import { Tekerlek } from './Tekerlek.tsx';
import asioUyumlu from '../gorsel/asio-uyumlu.svg';

const OLU = 'Mikrofon açık ama hiç ses gelmiyor. Sessizden çıkar ya da başkasını seç.';
const SOZ: Record<Bolge | 'kapali', string> = {
  kapali: 'Mikrofondan ses gelmiyor.', sessiz: 'Mikrofon açık. Konuşunca çubuk yükselir.', az: 'Sesin az geliyor. Mikrofona yaklaş ya da mikrofonun ayarını aç.',
  karar: 'Ses iyi.', yuksek: 'Biraz yüksek. Mikrofondan az uzaklaş.', patladi: 'Ses patlıyor. Mikrofonun ayarını kıs, bu kayıt bozuk çıkar.',
  tasti: 'Ses tavanı aşıyor ama kayıt bozulmaz. Sonradan kısman yeter.',
};

function useUzunAcilis(): boolean {
  const aciliyor = useArayuz(s => sesAciliyor(s.ses)), [uzun, uzunKoy] = useState(false);
  useEffect(() => { if (!aciliyor) return; const z = setTimeout(() => uzunKoy(true), 600); return () => { clearTimeout(z); uzunKoy(false); }; }, [aciliyor]);
  return aciliyor && uzun;
}
function useSecim(): [string | null, (deger: string, is: Promise<unknown>) => void] {
  const [istenen, koy] = useState<string | null>(null), no = useRef(0);
  return [istenen, (deger, is) => { const n = ++no.current; koy(deger); void is.finally(() => { if (n === no.current) koy(null); }); }];
}

function Olcer() {
  const aciliyor = useUzunAcilis(), olu = useArayuz(s => s.girisOlu), yuzer = useArayuz(s => !!s.ses?.asio?.bicim.startsWith('Float')), duzey = useArayuz(s => s.ses?.girisDuzeyi ?? null), kayitli = useArayuz(s => kayitta(s)), acilirken = useArayuz(s => sesAciliyor(s.ses)), sonDuzey = useRef(duzey);
  if (!acilirken) sonDuzey.current = duzey;
  const gosterilen = acilirken ? sonDuzey.current : duzey;
  const dolgu = useRef<HTMLDivElement>(null), [b, bKoy] = useState<Bolge | 'kapali'>('kapali'), tut = useRef({ tepe: 0, ms: 0, patladiMs: -1e9, tastiMs: -1e9, bolgeTepe: 0, bolgeMs: 0 });
  useHerKare(() => {
    const e = dolgu.current, t = tut.current, simdi = performance.now(), o = canli.olcer, var_ = o.anMs > 0 && simdi - o.anMs < 800;
    if (!e) return;
    const tepe = var_ ? o.tepe : 0;
    if (tepe >= t.tepe || simdi - t.ms > 1200) { t.tepe = tepe; t.ms = simdi; }
    if (tepe >= t.bolgeTepe || simdi - t.bolgeMs > 900) { t.bolgeTepe = tepe; t.bolgeMs = simdi; }
    if (var_ && tepe > TAVAN_USTU) t.tastiMs = simdi; else if (var_ && o.kirpma) t.patladiMs = simdi;
    e.style.setProperty('--dolu', String(olcekYeri(dbye(tepe))));
    e.style.setProperty('--tepe', String(olcekYeri(dbye(t.tepe))));
    const y = !var_ ? 'kapali' : simdi - t.tastiMs < 2500 ? 'tasti' : bolge(t.bolgeTepe, simdi - t.patladiMs < 2500, yuzer);
    if (y !== b) bKoy(y);
  });
  return <><div className={`olcer ${b}`}><div className="olcC" ref={dolgu}><i /><b /></div>
    <ul aria-hidden="true"><li className={b === 'yuksek' || b === 'tasti' || b === 'patladi' ? 'acik' : ''}>Çok yüksek</li><li className={b === 'karar' ? 'acik' : ''}>Tam kararında</li><li className={b === 'az' ? 'acik' : ''}>Az</li></ul>{gosterilen && <Tekerlek duzey={gosterilen} kapali={kayitli || acilirken} />}</div>
    <p className={b === 'patladi' || b === 'yuksek' || (olu && b === 'sessiz') ? 'not uyari' : 'not'} role="status">{aciliyor ? 'Mikrofon açılıyor…' : olu && b === 'sessiz' ? OLU : SOZ[b]}</p></>;
}

const kipEki = (a: AygitBilgisi): string => (a.kip === 'ozel' ? ' (yalnız Resona kullanır)' : a.kip === 'sahte' ? ' (deneme aygıtı)' : '');

export function GirisPaneli({ boy }: { boy?: number | undefined }) {
  const [yenileniyor, yenileKoy] = useState(false), yenile = (): void => { yenileKoy(true); void aygitYenile().finally(() => yenileKoy(false)); };
  const ses = useArayuz(s => s.ses), kapali = useArayuz(s => kayitta(s)), geriSayim = useArayuz(s => s.geriSayim), bip = useArayuz(s => s.bip);
  const uzun = useUzunAcilis(), [mikrofonI, mikrofonKoy] = useSecim(), [kanalI, kanalKoy] = useSecim(), [kulaklikI, kulaklikKoy] = useSecim(), son = useRef<SesDurumu | null>(null);
  if (ses && !sesAciliyor(ses)) son.current = ses;
  const bilgi = ses?.girisAciliyor ? son.current ?? ses : ses, hata = sesAciliyor(ses) && !uzun ? son.current?.hata ?? ses?.hata : ses?.hata;
  const girisler = ses?.girisler ?? [], cikislar = ses?.cikislar.filter(a => a.kip !== 'asio') ?? [];
  const secilen = girisler.find(a => a.id === ses?.giris && a.kip === ses.girisKip) ?? (ses?.giris === null ? girisler.find(a => a.varsayilan) : undefined);
  const cikis = cikislar.find(a => a.id === ses?.cikis) ?? (ses?.cikis === null ? cikislar.find(a => a.varsayilan) : undefined);
  const asiolar = girisler.filter(a => a.kip === 'asio').sort((a, b) => Number(floatMi(b)) - Number(floatMi(a))), kardes = secilen ? floatKardesi(secilen, girisler) : null, pencereler = girisler.filter(a => a.kip !== 'asio'), asio = bilgi?.asio ?? null, asioSecili = secilen?.kip === 'asio', karsilik = ses?.windowsOner && secilen ? windowsKarsiligi(secilen.ad, girisler) : null;
  const secenek = (a: AygitBilgisi) => <option key={aygitAnahtari(a)} value={aygitAnahtari(a)}>{a.ad}{kipEki(a)}{floatMi(a) ? ' (önerilen)' : ''}</option>;
  const kanallar = ses && bilgi?.girisKanalSayisi ? kanalSecenekleri(bilgi.girisKanalSayisi, asio?.kanalAdlari ?? [], ses.girisKanallar) : [];
  const kopuk = !!ses && (ses.girisKoptu || ses.cikisKoptu), sorun = !!ses && !sesAciliyor(ses) && (kopuk || !!ses.hata || !girisler.length || !cikislar.length);
  return <Panel ad="giris" ozet={ses?.girisKoptu ? 'mikrofon koptu' : secilen?.ad ?? 'mikrofon yok'} sinif="giris" boy={boy}>
    <div className="kaydirilir">
    <div className="bolum"><Olcer /></div>
    <div className="bolum alanlar">
      {ses && (hata || kopuk) && <p className="uyN"><Simge ad="uyar" />{hata ?? (ses.girisKoptu ? 'Mikrofonun bağlantısı koptu.' : 'Kulaklığın bağlantısı koptu.')}</p>}
      {secilen?.bluetooth && <p className="uyN"><Simge ad="uyar" />Bluetooth mikrofon telefon sesi gibi kaydeder ve geç kalır. Kablolu mikrofon seç; kulaklığın Bluetooth kalabilir.</p>}
      <label><span>Mikrofon</span>
        <select disabled={kapali || !girisler.length} value={mikrofonI ?? (secilen && !ses?.girisKoptu ? aygitAnahtari(secilen) : '')} onChange={e => { const d = e.target.value, i = d.indexOf('|'); mikrofonKoy(d, mikrofonSec(d.slice(i + 1), d.slice(0, i) as SesKipi)); }}>
          {(!secilen || ses?.girisKoptu) && <option value="" disabled>{ses?.girisKoptu ? 'Bağlantı koptu' : girisler.length ? 'Mikrofon seç' : 'Mikrofon bulunamadı'}</option>}
          {asiolar.length ? <><optgroup label="ASIO">{asiolar.map(secenek)}</optgroup><optgroup label="Windows">{pencereler.map(secenek)}</optgroup></> : pencereler.map(secenek)}
        </select></label>
      {kardes && !kopuk && <><p className="uyN"><Simge ad="uyar" />Bu sürücüde patlayan ses sonradan düzelmez. Float olanı önerilir.</p><div className="yenileS"><button className="dg kck vurgulu" disabled={kapali || sesAciliyor(ses)} title={kardes.ad} onClick={() => void mikrofonSec(kardes.id, kardes.kip)}>Float’a geç</button></div></>}
      {karsilik && <div className="yenileS"><button className="dg kck vurgulu windowsla" disabled={kapali} title={`Mikrofonu ASIO olmadan açar: ${karsilik.ad}`} onClick={() => void mikrofonSec(karsilik.id, karsilik.kip)}>Windows ile aç</button></div>}
      {bilgi?.aygitOrani ? <p className="k s2 oran">Gerçek hız: <b>{oranYaz(bilgi.aygitOrani)}</b>{asio ? `, ${bicimYaz(asio.bicim)}` : ''}{bilgi.girisOran && bilgi.girisOran !== bilgi.aygitOrani ? `. Windows ${oranYaz(bilgi.girisOran)} olarak çeviriyor.` : bilgi.aygitOrani !== bilgi.projeOrani ? `. Proje ${oranYaz(bilgi.projeOrani)}.` : ''}{asio ? <><br />{asioOzeti(asio)}</> : null}</p> : null}
      {kanallar.length > 0 && ses && <label><span>Kanal</span>
        <select disabled={kapali || (ses.girisAciliyor && kanalI === null)} value={kanalI ?? ses.girisKanallar.join()} onChange={e => { const k = kanallar.find(x => x.deger === e.target.value); if (k) kanalKoy(k.deger, girisKanalSec(k.kanallar)); }}>
          {kanallar.map(k => <option key={k.deger} value={k.deger}>{k.ad}</option>)}
        </select></label>}
      {asioSecili && <div className="asioS">{asio && <button className="dg kck cizgili" disabled={kapali || ses?.girisAciliyor} title="Mikrofon sürücüsünün kendi ayar penceresini açar" onClick={() => void surucuPaneli()}>Sürücü paneli</button>}<img src={asioUyumlu} alt="ASIO uyumlu" title="ASIO is a registered trademark of Steinberg Media Technologies GmbH." /></div>}
      <label><span>Kulaklık</span>
        <select disabled={kapali || !cikislar.length} value={kulaklikI ?? (cikis && !ses?.cikisKoptu ? cikis.id : '')} onChange={e => kulaklikKoy(e.target.value, kulaklikSec(e.target.value))}>
          {(!cikis || ses?.cikisKoptu) && <option value="" disabled>{ses?.cikisKoptu ? 'Bağlantı koptu' : cikislar.length ? 'Kulaklık seç' : 'Kulaklık bulunamadı'}</option>}
          {cikislar.map(a => <option key={aygitAnahtari(a)} value={a.id}>{a.ad}{kipEki(a)}</option>)}
        </select></label>
      <div className="yenileS"><button className={sorun ? 'dg kck vurgulu' : 'dg kck duz'} disabled={kapali || yenileniyor} title="Yeni takılan mikrofonu ve kulaklığı bulur, kopanı yeniden açar" onClick={yenile}><Simge ad="yeniden" />{yenileniyor ? 'Aranıyor…' : sorun ? 'Yeniden bağlan' : 'Listeyi yenile'}</button></div>
      <label><span>Geri sayım</span>
        <select disabled={kapali} value={geriSayim} onChange={e => tercihKoy({ geriSayim: Number(e.target.value) })}><option value={0}>Kapalı</option><option value={3}>3 saniye</option><option value={5}>5 saniye</option></select></label>
      {geriSayim > 0 && <label className="bipS" title="Replik başlamadan 3, 2, 1 diye üç kısa bip. Kayda girmez."><span /><span><input type="checkbox" disabled={kapali} checked={bip} onChange={e => tercihKoy({ bip: e.target.checked })} />Üç bip çal</span></label>}
    </div></div>
  </Panel>;
}
