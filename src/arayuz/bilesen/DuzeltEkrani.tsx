import { useRef } from 'react';
import type { Klip } from '../../ortak/proje.ts';
import { enYuksekKazanc, isaretSil, izSil, klipBol, klipFade, klipKazanc, klipSil } from '../../cekirdek/islemler.ts';
import { aktarAc, boyKoy, geriAl, islemUygula, kayitta, konumSimdi, proje, projesi, useArayuz, uyar } from '../durum.ts';
import { kis } from '../mantik/gorunum.ts';
import { klipAlimi, replikAdi } from '../mantik/replik.ts';
import { bolmeEngeli } from '../mantik/secim.ts';
import { surguden, surguye } from '../mantik/seviye.ts';
import { odaBoyu, ODA_EN_AZ, panelYeri, paylastir } from '../mantik/yerlesim.ts';
import { dbYaz, sayiYaz } from '../mantik/yazim.ts';
import { FADE_ADI, sureKutusu, sureOku, type FadeKenari } from '../mantik/yumusak.ts';
import { AlimPaneli } from './AlimPaneli.tsx';
import { Cizelge, hepsiniGoster, yakinlastirDugme } from './Cizelge.tsx';
import { IsaretOzellikleri } from './Isaretler.tsx';
import { VideoCubugu } from './KayitEkrani.tsx';
import { Ayrac, degisken, Panel, Simge, Surgu, useBoy, usePaneller } from './ortak.tsx';
import { OdaPaneli } from './Oda.tsx';
import { ProjeHaritasi } from './ProjeHaritasi.tsx';
import { VideoAlani } from './VideoAlani.tsx';
import { YenidenBolumu } from './YenidenIste.tsx';

export const secileniSil = (): void => {
  const p = proje(), { secili, seciliIz, seciliIsaret } = useArayuz.getState();
  if (!p || kayitta()) return;
  if (seciliIsaret !== null) return void islemUygula(isaretSil(p, [seciliIsaret]));
  if (secili.size) return void islemUygula(klipSil(p, [...secili]));
  const z = p.izler.find(x => x.id === seciliIz), n = p.klipler.filter(k => k.iz === seciliIz).length;
  if (!z) return;
  void islemUygula(izSil(p, z.id));
  if (n) uyar('bilgi', `“${z.ad}” izi ve ${n} klibi silindi. Kayıtların duruyor.`, { ad: 'Geri al', yap: () => void geriAl() });
};
export const imlectenBol = (): void => {
  const p = proje(), s = useArayuz.getState().secili;
  if (!p || !s.size || kayitta()) return;
  const konum = Math.round(konumSimdi()), engel = bolmeEngeli(p.klipler.filter(k => s.has(k.id)), konum);
  if (engel) uyar('bilgi', engel); else void islemUygula(klipBol(p, [...s], konum));
};

function FadeAlani({ k, kenar, oran, kapali }: { k: Klip; kenar: FadeKenari; oran: number; kapali: boolean }) {
  const yazan = sureKutusu((kenar === 'giris' ? k.girisFade : k.cikisFade)?.uzunluk ?? 0, oran);
  const bitir = (e: HTMLInputElement): void => {
    const sn = e.value === yazan ? null : sureOku(e.value), p = proje(), i = p && sn !== null ? klipFade(p, k.id, kenar, sn * oran) : null;
    if (i) void islemUygula(i); else e.value = yazan;
  };
  return <label className="alan fadeA"><span>{FADE_ADI[kenar]}</span><input key={`${k.id}${yazan}`} type="text" inputMode="decimal" defaultValue={yazan} maxLength={12} disabled={kapali || k.kilit === 'tam'} aria-label={`${FADE_ADI[kenar]}, saniye`} title={kenar === 'giris' ? 'Sesin başta kaç saniyede açılacağı. 0 yazınca kalkar' : 'Sesin sonda kaç saniyede kısılacağı. 0 yazınca kalkar'}
    onFocus={e => e.target.select()} onBlur={e => bitir(e.target)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = yazan; e.currentTarget.blur(); } }} /><span className="s2 k">sn</span></label>;
}

function Ozellikler({ boy }: { boy: number | undefined }) {
  const p = useArayuz(projesi)!, secili = useArayuz(s => s.secili), kapali = useArayuz(s => kayitta(s) || !!s.durum?.salt), l = p.klipler.filter(k => secili.has(k.id)), k = l[0], isaretNo = useArayuz(s => s.seciliIsaret), isaret = p.isaretler.find(x => x.id === isaretNo);
  if (isaret) return <Panel ad="ozellikler" ozet={isaret.ad} sinif="ozellik" boy={boy}><IsaretOzellikleri key={isaret.id} i={isaret} oran={p.oran} kapali={kapali} /></Panel>;
  if (!k) return <Panel ad="ozellikler" ozet="seçili klip yok" sinif="ozellik" boy={boy}><p className="not">Bir klibe tıkla: ses düzeyi ve tekrarları burada açılır.</p></Panel>;
  const { replik } = klipAlimi(p, k), iz = p.izler.find(z => z.id === k.iz), ad = l.length > 1 ? `${l.length} klip` : replik ? replikAdi(p, replik) : k.ad, duzey = enYuksekKazanc(l);
  return <Panel ad="ozellikler" ozet={ad} sinif="ozellik" boy={boy}>
    <div className="bolum">
      <div className="ozB"><span className="renkK" style={degisken({ '--renk': k.renk ?? iz?.renk ?? '#7F8A8E' })} /><b className="kirp">{ad}</b><span className="k s2">{l.length === 1 && `${sayiYaz(k.uzunluk / p.oran)} sn`}</span></div>
      {l.length === 1 && replik?.metin && <p className="s2">{replik.metin}</p>}
      {l.length === 1 && replik && <YenidenBolumu key={replik.id} p={p} r={replik} kapali={kapali} />}
      <div className="alan"><span>Ses düzeyi</span><Surgu kapali={kapali} etiket="Klibin ses düzeyi" deger={surguye(duzey)} sifir={75} yaz={x => dbYaz(surguden(x))} bitince={x => void islemUygula(klipKazanc(p, l.map(q => q.id), surguden(x)))} /></div>
      {l.some(q => q.kazanc !== duzey) && <p className="s2">Düzeyleri farklı, en yükseği yazıyor. Kaydırınca aralarındaki fark korunur.</p>}
      {l.length === 1 && <div className="fadeler">{(['giris', 'cikis'] as const).map(x => <FadeAlani key={x} k={k} kenar={x} oran={p.oran} kapali={kapali} />)}</div>}
      <div className="dugmeler"><button className="dg" disabled={kapali} title="Seçili klibi imlecin olduğu yerden ikiye böler" onClick={imlectenBol}><Simge ad="bol" />İmleçten böl</button><button className="dg" disabled={kapali} title="Seçili klibi çizelgeden kaldırır (Delete)" onClick={secileniSil}><Simge ad="cop" />Sil</button></div>
    </div>
    <div className="bolum"><span className="iyi"><Simge ad="kilit" />Ham ses korunuyor</span><p className="s2 koru">Kesmek, kısmak ve silmek kaydı değiştirmez.</p></div>
  </Panel>;
}

const CIZELGE_EN_AZ = 560, SAG_EN_AZ = 250, BASLIK_EN_AZ = 180, VIDEO_EN_AZ = 90, CUBUKLAR = 48, OZELLIK_EN_AZ = 110, ALIM_EN_AZ = 150, INCE = 37;
export function DuzeltEkrani() {
  const p = useArayuz(projesi)!, arac = useArayuz(s => s.arac), silinir = useArayuz(s => s.secili.size > 0 || s.seciliIz !== null || s.seciliIsaret !== null), isaretSecili = useArayuz(s => s.seciliIsaret !== null), izSecili = useArayuz(s => s.secili.size === 0 && s.seciliIz !== null), suruyor = useArayuz(s => kayitta(s)), pn = usePaneller(), boylar = useArayuz(s => s.boylar);
  const kok = useRef<HTMLElement>(null), [en, boy] = useBoy(kok), aracKoy = (a: 'sec' | 'kes') => () => useArayuz.setState({ arac: a });
  const [sag] = paylastir(en - 1, CIZELGE_EN_AZ, [{ enAz: SAG_EN_AZ, varsayilan: kis(en * 0.21, 280, 520), istenen: boylar.sagD }]), cizEn = en - 1 - sag!.boy;
  const baslikCok = Math.max(BASLIK_EN_AZ, Math.min(480, cizEn - 260)), baslik = kis(boylar.baslik ?? (en < 1240 ? 232 : en < 2400 ? 296 : 340), BASLIK_EN_AZ, baslikCok);
  const alt = (pn.ozellikler === 'acik' ? OZELLIK_EN_AZ + 1 : pn.ozellikler === 'ince' ? INCE : 0) + (pn.alimlar === 'acik' ? ALIM_EN_AZ : pn.alimlar === 'ince' ? INCE : 0), odaYeri = panelYeri(pn.oda, ODA_EN_AZ);
  const videoCok = Math.max(VIDEO_EN_AZ, boy - CUBUKLAR - alt - odaYeri), video = kis(boylar.videoD ?? Math.min((sag!.boy * 9) / 16, boy * 0.42), VIDEO_EN_AZ, videoCok);
  const odali = pn.oda === 'acik' && pn.alimlar === 'acik', odaCok = Math.max(ODA_EN_AZ, boy - CUBUKLAR - video - alt - 1), oda = odaBoyu(boylar.oda, innerHeight, odaCok);
  const ikisi = pn.ozellikler === 'acik' && (pn.alimlar === 'acik' || pn.oda === 'acik'), ozCok = Math.max(OZELLIK_EN_AZ, boy - CUBUKLAR - video - ALIM_EN_AZ - 1 - (odali ? oda + 1 : panelYeri(pn.oda, 0)));
  return <main ref={kok} className={suruyor ? 'duzeltE suruyor' : 'duzeltE'} style={degisken({ '--sag': `${sag!.boy}px`, '--baslik': `${Math.round(baslik)}px`, '--video': `${Math.round(video)}px` })}>
    <section className="cizelgeP" aria-label="Çizelge">
      <div className="cubuk">
        <button className="dg" disabled={suruyor} aria-pressed={arac === 'sec'} title="Seç, taşı, kenarından kırp" onClick={aracKoy('sec')}><Simge ad="sec" />Seç<kbd>V</kbd></button>
        <button className="dg" disabled={suruyor} aria-pressed={arac === 'kes'} title="Tıkladığın yerden kes" onClick={aracKoy('kes')}><Simge ad="kes" />Kes<kbd>R</kbd></button>
        <span className="dikey" />
        <button className="dg" disabled={!silinir || suruyor} title={isaretSecili ? 'Seçili işareti sil (Delete)' : izSecili ? 'Seçili izi sil (Delete)' : 'Seçili klibi sil (Delete)'} onClick={secileniSil}><Simge ad="cop" />{izSecili ? 'İzi sil' : 'Sil'}</button>
        <button className="dg" disabled={suruyor || !p.klipler.length} title="Her izi ayrı WAV dosyası yapar" onClick={() => aktarAc('izler')}><Simge ad="disa" />İzleri ayır</button>
        <span className="es" />
        <button className="dg kare duz" title="Uzaklaştır (−)" aria-label="Uzaklaştır" onClick={() => yakinlastirDugme(1 / 1.6)}><Simge ad="eksi" /></button>
        <button className="dg kare duz" title="Yakınlaştır (+)" aria-label="Yakınlaştır" onClick={() => yakinlastirDugme(1.6)}><Simge ad="arti" /></button>
        <button className="dg kare duz" title="Hepsini göster" aria-label="Hepsini göster" onClick={hepsiniGoster}><Simge ad="sigdir" /></button>
      </div>
      {en > 0 && <><Cizelge baslikEn={{ enAz: BASLIK_EN_AZ, enCok: baslikCok, istenen: boylar.baslik }} />
        <ProjeHaritasi /></>}
    </section>
    <Ayrac ad="Sağ sütunun genişliği" eksen="x" taraf="sonra" sinif="sola" enAz={SAG_EN_AZ} enCok={sag!.enCok} istenen={boylar.sagD} koy={(x, y) => boyKoy('sagD', x, y)} />
    <div className="sutun sagS"><VideoAlani kucuk /><VideoCubugu p={p} />
      <Ayrac ad="Videonun yüksekliği" eksen="y" taraf="once" enAz={VIDEO_EN_AZ} enCok={videoCok} istenen={boylar.videoD} olc={() => video} koy={(x, y) => boyKoy('videoD', x, y)} />
      {pn.ozellikler !== 'gizli' && <Ozellikler boy={ikisi && boylar.ozellik !== undefined && boy ? kis(boylar.ozellik, OZELLIK_EN_AZ, ozCok) : undefined} />}
      {ikisi && <Ayrac ad="Özellikler panelinin yüksekliği" eksen="y" taraf="once" enAz={OZELLIK_EN_AZ} enCok={ozCok} istenen={boylar.ozellik} koy={(x, y) => boyKoy('ozellik', x, y)} />}
      <AlimPaneli />
      {odali && <Ayrac ad="Oda panelinin yüksekliği" eksen="y" taraf="sonra" enAz={ODA_EN_AZ} enCok={odaCok} istenen={boylar.oda} koy={(x, y) => boyKoy('oda', x, y)} />}<OdaPaneli boy={odali ? oda : undefined} /></div>
  </main>;
}
