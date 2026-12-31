import { useEffect, useRef } from 'react';
import type { Iz, Proje } from '../../ortak/proje.ts';
import { DERTLER, type Dert } from '../../ortak/sozlesme.ts';
import { klipGuzeli } from '../../cekirdek/guzellestir.ts';
import { boyKoy, guzelAyarla, guzelUygula, guzelVazgec, hamaCevir, hepsineUygula, karsilastirDinle, kayipSesler, kayitta, notlariKapat, oneriKapat, projesi, sesimiDinle, sesSec, useArayuz, type Taraf } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { kis } from '../mantik/gorunum.ts';
import { ayarBos, DERT_CUMLESI, dertAdi, dertCevir, guzelIpucu, hamMi, izAyari, oyuncuSesleri, seciliSes, sesHali, sesler, sesYazisi, type SesHali } from '../mantik/guzel.ts';
import { boySinirla } from '../mantik/serit.ts';
import { odaBoyu, ODA_EN_AZ, panelYeri, paylastir } from '../mantik/yerlesim.ts';
import { Ayrinti } from './Ayrinti.tsx';
import { GUZEL_SERIT_BOY, GuzelSeridi } from './EkranSeridi.tsx';
import { VideoCubugu } from './KayitEkrani.tsx';
import { Anahtar, Ayrac, degisken, Simge, Surgu, useBoy, usePaneller } from './ortak.tsx';
import { OdaPaneli } from './Oda.tsx';
import { VideoAlani } from './VideoAlani.tsx';
import '../stil/guzel.css';

function SesSatiri({ p, z, secili }: { p: Proje; z: Iz; secili: boolean }) {
  const isleniyor = useArayuz(s => { const g = s.guzelIsi; return g !== null && p.klipler.some(k => k.iz === z.id && g.klipler.has(k.id)); }), kapali = useArayuz(s => kayitta(s)), kok = useRef<HTMLButtonElement>(null);
  const h = sesHali(p, z, useArayuz(kayipSesler)), alt = isleniyor ? 'İşleniyor…' : `${z.sustur ? 'Susturulmuş. ' : ''}${sesYazisi(h, izAyari(p, z), z.efektler.some(e => e.acik))}`;
  useEffect(() => { if (secili) kok.current?.scrollIntoView({ block: 'nearest' }); }, [secili]);
  return <button ref={kok} className={`sesS ${secili ? 'secili' : ''} ${h.hal}`} aria-current={secili || undefined} disabled={kapali} style={degisken({ '--renk': z.renk })} title={`${z.ad}: ${alt}`} onClick={() => sesSec(z.id)}>
    <i className="serKar" /><span className="sesY"><b className="kirp">{z.ad}</b><small className="kirp">{alt}</small></span><span className="sesI">{h.hal === 'hazir' ? <Simge ad="tik" /> : h.hal === 'degisti' ? <Simge ad="yeniden" /> : null}</span>
  </button>;
}

function Oneri({ z, dertler, kapali }: { z: Iz; dertler: readonly Dert[]; kapali: boolean }) {
  const o = useArayuz(s => s.oneri), benim = o?.iz === z.id ? o : null, var_ = kopru().sesimiDinle !== undefined;
  if (!var_) return <p className="oneriS s2">Uyanların hepsini seç, sonra Uygula’ya bas.</p>;
  const dinleniyor = benim !== null && benim.sonuc === null, sonuc = benim?.sonuc, l = sonuc?.dertler.filter(d => (dertler as readonly string[]).includes(d)) ?? [];
  return <div className="oneriS">
    <button className="dg" disabled={dinleniyor || kapali} title="Bu sesin kayıtlarını dinler, derdini tahmin eder. Sormadan bir şey değiştirmez." onClick={() => void sesimiDinle()}><Simge ad="ses" />{dinleniyor ? 'Dinliyorum…' : 'Sesimi dinle'}</button>
    <p role="status" className={sonuc ? 'oneriV' : undefined} title={sonuc?.ileti || undefined}>{sonuc ? l.length ? <>{sonuc.emin ? 'Önerim: ' : 'Emin değilim, şunlar olabilir: '}<b>{l.map(dertAdi).join(', ')}.</b> {sonuc.ileti.replace(/^Emin değilim\. /, '')}</> : sonuc.ileti || 'Belirgin bir sorun bulamadım.' : <span className="s2 oneriI">Derdini bilmiyorsan bas, sana önereyim. Biliyorsan aşağıdan seç.</span>}</p>
    {l.length > 0 && <button className="dg vurgulu" disabled={kapali} onClick={() => { guzelAyarla({ dertler: DERTLER.map(d => d.kimlik).filter(d => l.includes(d)) }); oneriKapat(); }}>Bunları seç</button>}
    {sonuc && <button className="dg kare duz" aria-label="Öneriyi kapat" title="Öneriyi kapat" onClick={oneriKapat}><Simge ad="kapat" /></button>}
  </div>;
}

function Kartlar({ p, z, dertler, kapali }: { p: Proje; z: Iz; dertler: readonly Dert[]; kapali: boolean }) {
  const a = izAyari(p, z), l = DERTLER.filter(d => dertler.includes(d.kimlik));
  const kume = (ad: string, k: typeof l) => k.length > 0 && <section className="kartK" aria-label={ad}><h3>{ad}</h3><div className="kartlar">{k.map(d => { const secili = a.dertler.includes(d.kimlik); return <button key={d.kimlik} className="kart" role="checkbox" aria-label={d.ad} aria-describedby={`dert-${d.kimlik}`} aria-checked={secili} disabled={kapali} onClick={() => guzelAyarla(dertCevir(a, d.kimlik))}>
    <i className="kutucuk">{secili && <Simge ad="tik" />}</i><b>{d.ad}</b><span id={`dert-${d.kimlik}`}>{DERT_CUMLESI[d.kimlik]}</span></button>; })}</div></section>;
  return <>{kume('Mikrofonun nasıl?', l.filter(d => d.mikrofon))}{kume('Başka derdi var mı?', l.filter(d => !d.mikrofon))}</>;
}

function Notlar({ p }: { p: Proje }) {
  const son = useArayuz(s => s.guzelNotlar), n = son && p.klipler.some(k => son.klipler.has(k.id) && klipGuzeli(k)) ? son : null, kok = useRef<HTMLElement>(null);
  useEffect(() => { if (n) kok.current?.scrollIntoView({ block: 'nearest' }); }, [n]);
  return n && <section ref={kok} className="guzelN" role="status" aria-label="Notlar"><Simge ad="bilgi" /><div><b>{n.ad}</b><ul>{n.l.map(x => <li key={x}>{x}</li>)}</ul></div><button className="dg kare duz" aria-label="Notları kapat" title="Notları kapat" onClick={notlariKapat}><Simge ad="kapat" /></button></section>;
}

const TARAFLAR: [Taraf, string, string][] = [['once', 'Önce', 'Ham hâlini çalar'], ['sonra', 'Sonra', 'İşlenmiş hâlini çalar']];
function Alt({ p, z, h, kapali }: { p: Proje; z: Iz; h: SesHali; kapali: boolean }) {
  const a = izAyari(p, z), is = useArayuz(s => s.guzelIsi), taraf = useArayuz(s => s.karsi?.iz === z.id ? s.karsi.taraf : null), bos = ayarBos(a), oteki = oyuncuSesleri(p).filter(x => x.id !== z.id);
  const ipucu = z.sustur ? 'Bu ses susturulmuş, duyulmaz. “Düzelt”te sesini aç.' : taraf ? `Eşit yükseklikte dinliyorsun.${z.efektler.some(e => e.acik) ? ' Ayrıntı ikisinde de duyulur.' : ''}` : guzelIpucu(h, a, oteki.some(x => !izAyari(p, x).duzey));
  return <div className="guzelF"><div className="guzelA">
    <div className="gucS">
      <label className="guc" title="Seçtiklerinin ne kadar uygulanacağı"><span>Güç</span><small>Az</small><Surgu etiket="Güç" deger={a.guc} adim={1} sifir={50} yaz={x => String(Math.round(x))} bitince={guc => guzelAyarla({ guc: Math.round(guc) })} kapali={kapali || !a.dertler.length} /><small className="cok">Çok</small></label>
      <Anahtar ad="Düzeyi topla" acik={a.duzey} kapali={kapali} ipucu="Sesi sabit bir konuşma düzeyine getirir. Bütün seslerde açarsan hepsi eşit duyulur. Güçten bağımsızdır." koy={duzey => guzelAyarla({ duzey })} />
    </div>
    <div className="eylemS">
      <div className="onceS" role="group" aria-label="Önce ve sonra">{TARAFLAR.map(([t, ad, ipucu]) => <button key={t} aria-pressed={taraf === t} disabled={kapali || z.sustur || !h.islenmis.length} title={`${ipucu}, ikisi eşit yükseklikte (O tuşu değiştirir)`} onClick={() => void karsilastirDinle(t)}><Simge ad="cal" />{ad}</button>)}</div>
      {is ? <><div className="islemS" role="status">{is.vazgeciliyor ? <span>Vazgeçiliyor…</span> : <span className="islemY"><span className="kirp" title={is.ad}>{is.ad}</span>{' '}<span>işleniyor, yüzde <b>{Math.round(is.oran * 100)}</b></span></span>}<div className="cubukI" role="progressbar" aria-label="Ses işleniyor" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(is.oran * 100)}><i style={degisken({ '--oran': is.oran })} /></div></div>
        <button className="dg" disabled={is.vazgeciliyor} onClick={e => { if (e.detail < 2) guzelVazgec(); }}>Vazgeç</button></>
        : <><p className="ipucu" role="status">{ipucu}</p>
          <button className="dg duz cizgili" disabled={kapali || hamMi(p, z)} title="Bu sesin bütün işlemlerini kaldırır. Kaydın hiç değişmedi, olduğu gibi çalar." onClick={() => void hamaCevir()}>Ham hâline dön</button>
          {oteki.length > 0 && <button className="dg" disabled={kapali || (bos && h.hal === 'ham')} title={`Bu ayarı şunlara da uygular: ${oteki.map(x => x.ad).join(', ')}`} onClick={() => void hepsineUygula()}>Hepsine uygula</button>}
          <button className="dg asil" disabled={kapali || !h.bekleyen.length} onClick={e => { if (e.detail < 2) void guzelUygula(); }}>Uygula</button></>}
    </div>
  </div></div>;
}

const ORTA_EN_AZ = 640, SESLER_EN_AZ = 250, VIDEO_EN_AZ = 90, LISTE_EN_AZ = 150, ODALI_LISTE = 96;
export function GuzelEkrani() {
  const p = useArayuz(projesi)!, istenen = useArayuz(s => s.guzelIz), suruyor = useArayuz(s => kayitta(s)), isVar = useArayuz(s => s.guzelIsi !== null), boylar = useArayuz(s => s.boylar), efektYok = useArayuz(s => !!s.efektler?.hata && !s.efektler.liste.length), hazirlar = useArayuz(s => s.dertler), dertler = efektYok ? [] : hazirlar, kok = useRef<HTMLElement>(null), [en, boy] = useBoy(kok);
  const l = sesler(p), z = seciliSes(p, istenen), [sol] = paylastir(en - 1, ORTA_EN_AZ, [{ enAz: SESLER_EN_AZ, varsayilan: kis(en * 0.21, 262, 480), istenen: boylar.sesler }]), kayip = useArayuz(kayipSesler), h = z && sesHali(p, z, kayip), kapali = suruyor || isVar;
  const pn = usePaneller(), odali = pn.oda === 'acik', listeYeri = (odali ? ODALI_LISTE : LISTE_EN_AZ) + 36, videoCok = Math.max(VIDEO_EN_AZ, boy - 48 - listeYeri - panelYeri(pn.oda, ODA_EN_AZ)), video = kis(boylar.videoG ?? Math.min((sol!.boy * 9) / 16, boy * 0.36), VIDEO_EN_AZ, videoCok), odaCok = Math.max(ODA_EN_AZ, boy - 48 - video - listeYeri - 1), govde = boy - boySinirla(boylar.seritG ?? GUZEL_SERIT_BOY, innerHeight);
  return <main ref={kok} className={suruyor ? 'guzelE suruyor' : 'guzelE'} style={degisken({ '--sol': `${sol!.boy}px`, '--video': `${Math.round(video)}px` })}>
    <div className="sutun sol"><VideoAlani kucuk /><VideoCubugu p={p} />
      <Ayrac ad="Videonun yüksekliği" eksen="y" taraf="once" enAz={VIDEO_EN_AZ} enCok={videoCok} istenen={boylar.videoG} olc={() => video} koy={(x, y) => boyKoy('videoG', x, y)} />
      <section className="panel" aria-label="Sesler"><header className="serit"><h2>Sesler{l.length ? ` (${l.length})` : ''}</h2></header>
        <div className="liste">{l.map(x => <SesSatiri key={x.id} p={p} z={x} secili={x.id === z?.id} />)}{!l.length && <p className="not">Ses kaydedince burada görünür.</p>}</div></section>
      {odali && <Ayrac ad="Oda panelinin yüksekliği" eksen="y" taraf="sonra" enAz={ODA_EN_AZ} enCok={odaCok} istenen={boylar.oda} koy={(x, y) => boyKoy('oda', x, y)} />}<OdaPaneli boy={odali ? odaBoyu(boylar.oda, innerHeight, odaCok) : undefined} /></div>
    <Ayrac ad="Ses listesinin genişliği" eksen="x" taraf="once" enAz={SESLER_EN_AZ} enCok={sol!.enCok} istenen={boylar.sesler} koy={(x, y) => boyKoy('sesler', x, y)} />
    <div className={govde < 540 ? 'guzelO alcak' : 'guzelO'}>
      {z && h ? <><div className="guzelK" key={z.id}><div className="guzelI" style={degisken({ '--renk': z.renk })}>
        <Notlar p={p} />
        <div className="guzelU"><h2 className="guzelB"><i className="renkK" /><span className="kirp" title={z.ad}>{dertler.length ? <>{z.ad}<span className="s2">: sesin derdi ne?</span></> : z.ad}</span></h2>
          {dertler.length > 0 && <Oneri z={z} dertler={dertler} kapali={kapali} />}</div>
        {dertler.length > 0 ? <Kartlar p={p} z={z} dertler={dertler} kapali={kapali} /> : <div className="oneriS"><p className="s2">{efektYok ? 'Kaydın duruyor, ses ayarları şimdilik kapalı.' : 'Kaydın ham kalır. Aşağıdaki ayarlar çalarken uygulanır, istediğin zaman kapatırsın.'}</p><button className="dg duz cizgili" disabled={kapali || hamMi(p, z)} onClick={() => void hamaCevir()}>Ham hâline dön</button></div>}
        <Ayrinti z={z} kapali={suruyor} hazirVar={dertler.length > 0} /></div></div>
        {dertler.length > 0 && <Alt p={p} z={z} h={h} kapali={kapali} />}</>
        : <div className="bosPanel"><Simge ad="giris" /><b>Daha kaydedilmiş ses yok</b><span>Önce “Kayıt yap” adımında bir replik kaydet.</span></div>}
      <GuzelSeridi />
    </div>
  </main>;
}
