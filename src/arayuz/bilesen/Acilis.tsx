import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { donusecekVideo, donusturIletisi, projeDosyasiMi } from '../../cekirdek/yol.ts';
import { KAYNAK_ADRESI, UCRETSIZ_METNI } from '../../ortak/sozlesme.ts';
import { dosyaUyarisiSil, odaPenceresiAc, paketleriBirak, projeAc, projeBirak, uyar, useArayuz, yeniDublaj } from '../durum.ts';
import { kesinPaketMi, paketMi } from '../mantik/paket.ts';
import { dosyadanAd, kisaYol, tarihYaz, varsayilanAd } from '../mantik/yazim.ts';
import { degisken, Simge } from './ortak.tsx';

const VIDEO = /\.(mp4|m4v|mov)$/i;
const birakilanKlasor = (e: DragEvent): File | undefined => { const i = [...e.dataTransfer?.items ?? []].filter(x => x.kind === 'file').findIndex(x => x.webkitGetAsEntry()?.isDirectory); return i < 0 ? undefined : e.dataTransfer?.files[i]; };

export function Acilis({ ustu }: { ustu: boolean }) {
  const son = useArayuz(s => s.son), mesgul = useArayuz(s => s.mesgul);
  const [ad, adKoy] = useState(() => varsayilanAd()), yazildi = useRef(false);
  const kurtarilan = son?.filter(p => p.kurtarilan > 0) ?? [], gitmeyenler = son?.filter(p => (p.gitmeyen ?? 0) > 0) ?? [];
  const yerler = useMemo(() => new Map((son ?? []).flatMap(p => { const l = son!.filter(x => x.ad === p.ad).map(x => x.yol); return l.length > 1 ? [[p.kimlik, kisaYol(p.yol, l)] as const] : []; })), [son]);
  const adi = (): string => ad.trim() || varsayilanAd();
  const birak = (e: DragEvent): void => {
    const l = [...e.dataTransfer?.files ?? []], proje = l.find(f => projeDosyasiMi(f.name)), d = l.find(f => VIDEO.test(f.name)), oteki = l.find(f => donusecekVideo(f.name)), paketler = l.filter(f => paketMi(f.name)), klasor = birakilanKlasor(e);
    if (!l.length || mesgul || useArayuz.getState().hakkindaAcik || useArayuz.getState().odaPencere) return;
    dosyaUyarisiSil();
    if (proje) void projeBirak(proje);
    else if (paketler.length && (!d || paketler.some(f => kesinPaketMi(f.name)))) void paketleriBirak(paketler);
    else if (d) void yeniDublaj(yazildi.current && ad.trim() ? ad.trim() : dosyadanAd(d.name), d, l.filter(f => f !== d));
    else if (klasor) void projeBirak(klasor);
    else if (oteki) uyar('uyari', donusturIletisi(oteki.name), undefined, 'dosya');
    else uyar('uyari', 'Buraya bir MP4 video ya da ekip paketi bırak. Altyazıyı ve sesi onunla birlikte ya da dublajı açınca eklersin.', undefined, 'dosya');
  };
  const birakR = useRef(birak);
  useEffect(() => { birakR.current = birak; });
  useEffect(() => { const f = (e: DragEvent): void => birakR.current(e); addEventListener('drop', f); return () => removeEventListener('drop', f); }, []);
  const gonder = (e: FormEvent): void => { e.preventDefault(); void yeniDublaj(adi(), 'sec'); };
  return <main className="acilis">
    <div className="acIc">
      {kurtarilan.map(p => <div className="acKart acKurtar" key={p.kimlik} role="status">
        <Simge ad="gecmis" />
        <div><b>Yarım kalan kayıt kurtarıldı: {p.ad}</b><span>{p.kurtarilan === 1 ? 'Bir kayıt' : `${p.kurtarilan} kayıt`} duruyor. Projeyi açınca tekrarların arasında görürsün.</span></div>
        <button className="dg asil" disabled={!!mesgul} onClick={() => void projeAc(p.kimlik)}>Projeyi aç</button>
      </div>)}
      {gitmeyenler.map(p => <div className="acKart acKurtar acGiden" key={p.kimlik} role="status">
        <Simge ad="disa" />
        <div><b>{p.gitmeyen} kaydın daha gitmedi: {p.ad}</b><span>Projeyi açınca kendiliğinden gider.</span></div>
        <button className="dg asil" disabled={!!mesgul} onClick={() => void projeAc(p.kimlik)}>Projeyi aç</button>
      </div>)}
      <form className={ustu ? 'acKart acYeni ustu' : 'acKart acYeni'} onSubmit={gonder}>
        <span className="buyukIk"><Simge ad="video" /></span>
        <h1>Yeni dublaj</h1>
        <p>Videoyu ya da sana gelen paketi buraya bırak.</p>
        <label className="acAd"><span>Dublajın adı</span><input type="text" value={ad} maxLength={80} onChange={e => { yazildi.current = true; adKoy(e.target.value); }} onFocus={e => e.target.select()} /></label>
        <div className="acDg"><button className="dg asil" type="submit" disabled={!!mesgul}>Video seç</button>
          <button className="dg duz" type="button" disabled={!!mesgul} onClick={() => void yeniDublaj(adi(), null)}>Videosuz başla</button></div>
      </form>
      <div className="acSag">
        <section className="acKart acSon" aria-label="Son projeler">
          <h2>Son projeler</h2>
          <div className="acListe">
            {son === null && <p className="not">Aranıyor…</p>}
            {son?.length === 0 && <p className="not">Daha proje yok. Soldan bir video seçince ilk dublajın başlar.</p>}
            {son?.map(p => <button key={p.kimlik} className="pr" disabled={!!mesgul} title={p.yol} onClick={() => void projeAc(p.kimlik)}>
              <span className="kapakR"><Simge ad="video" /></span>
              <span className="prY"><b className="kirp">{p.ad}</b>{yerler.has(p.kimlik) && <span className="s3 k kirp prKl">{yerler.get(p.kimlik)}</span>}<span className="s2">{tarihYaz(p.degisti)}{p.replik ? ` · ${p.tamam} / ${p.replik} replik` : ' · replik yok'}</span>
                <span className="cubukI"><i style={degisken({ '--oran': p.replik ? p.tamam / p.replik : 0 })} /></span></span>
            </button>)}
          </div>
        </section>
        <div className="acIki"><button className="dg acAc" disabled={!!mesgul} onClick={() => void projeAc(null)}><Simge ad="dosyalar" /><span>Proje aç<small>Gelen ekip paketini de buradan açarsın.</small></span></button>
          <button className="dg acAc acKatil" disabled={!!mesgul} onClick={() => odaPenceresiAc({ tur: 'katil' })}><Simge ad="kisiler" /><span>Odaya katıl<small>Davetin varsa</small></span></button></div>
      </div>
    </div>
    <p className="acAlt">{UCRETSIZ_METNI} {KAYNAK_ADRESI} <button className="bagD" onClick={() => useArayuz.setState({ hakkindaAcik: true })}>Hakkında</button></p>
  </main>;
}
