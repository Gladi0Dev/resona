import { useEffect, useMemo, useRef, useState } from 'react';
import type { Proje } from '../../ortak/proje.ts';
import { izDegistir, klipTasi, ozgunDegistir, ozgunSes } from '../../cekirdek/islemler.ts';
import { anaSinirlayici, anaSinirlayiciKoy, SINIRLAYICI, yankiliMi, zincirKur } from '../../cekirdek/miks.ts';
import { aktarSonucuSil, aktarVazgec, cagir, islemUygula, izleriAl, projesi, sesxAl, useArayuz, videoAl, wavAl, type AktarTuru } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { yukseklikCumlesi } from '../mantik/guzel.ts';
import { paketBagi } from '../../cekirdek/paket.ts';
import { aktarUzunlugu, eksikler, eksikReplikler, etkinVideo, ilerleme, OLCU_SUTUN, sesPayi, videoKaymasi, type SesYeri } from '../mantik/replik.ts';
import { kisaZaman, oranYaz, sayiYaz } from '../mantik/yazim.ts';
import { AktarSecimi, HamKalanlar, KayanKayitlar, VideoDenetimi } from './AktarSecimi.tsx';
import { DonusSecimi, EKIP_IPUCU, GidisSecimi, useDonus, useGidis } from './EkipPaketi.tsx';
import { IzleriAyir, useIzSecimi } from './IzleriAyir.tsx';
import { Anahtar, degisken, Simge } from './ortak.tsx';
import '../stil/guzel.css';

const TURLER: [16 | 24 | 32, string, string][] = [[24, '24 bit', 'Çoğu iş için doğru seçim.'], [16, '16 bit', 'Daha küçük dosya. Eski programlar da açar.'], [32, '32 bit', 'Mikse başka programda devam edilecekse.']];
const DUGME: Record<AktarTuru, string> = { video: 'Videoyu al', wav: 'WAV al', izler: 'Ayır', sesx: 'Hazırla', gidis: 'Paketi hazırla', donus: 'Paketi hazırla' };

const yerAdi = (y: SesYeri): string => `${y.belge}/${y.bas}/${y.son}/${y.kazanc}`;
async function yerPayi(y: SesYeri): Promise<number> {
  const l = await Promise.all(Array.from({ length: Math.min(2, y.kanal) }, (_, i) => kopru().tepeler(y.belge, i, y.bas, y.son, OLCU_SUTUN).catch(() => null)));
  return Math.max(...l.map(x => x?.tamam ? sesPayi(x.deger, y.kazanc) : 1));
}
function useEksikler(p: Proje): { sessiz: number; sesli: number } {
  const e = useMemo(() => eksikler(p), [p]), [paylar, paylarKoy] = useState<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    let iptal = false;
    void (async () => {
      const m = new Map<string, number>();
      for (const y of e.adaylar.flatMap(a => a.yerler)) { if (iptal) return; const ad = yerAdi(y); if (!m.has(ad)) m.set(ad, await yerPayi(y)); }
      if (!iptal && m.size) paylarKoy(m);
    })();
    return () => { iptal = true; };
  }, [e]);
  return useMemo(() => eksikReplikler(e, y => paylar.get(yerAdi(y)) ?? 1), [e, paylar]);
}

function MiksDenetimi({ p, video, kapali }: { p: Proje; video: boolean; kapali: boolean }) {
  const { tamam, toplam } = ilerleme(p.replikler), eksik = useEksikler(p), solo = p.izler.filter(z => z.solo);
  const kayan = videoKaymasi(p), calan = new Set(p.klipler.map(k => k.iz)), oz = ozgunSes(p), sessiz = p.izler.filter(z => z.rol !== 'kilavuz' && !oz?.izler.includes(z) && calan.has(z.id) && (z.sustur || z.kazanc === '-inf'));
  const ozDuyulur = !!oz?.acik && (!solo.length || oz.klipler.some(k => solo.some(z => z.id === k.iz)));
  return <ul className="denetim">
    {toplam > 0 && tamam === toplam && <li className="iyi"><Simge ad="tik" />Bütün replikler kaydedildi.</li>}
    {eksik.sessiz > 0 && <li className="uyari"><Simge ad="uyar" />{eksik.sessiz} replik kaydedilmedi. O yerler sessiz kalır.</li>}
    {eksik.sesli > 0 && <li className="uyari"><Simge ad="uyar" />{eksik.sesli} replik kaydedilmedi. {eksik.sesli === 1 ? 'Yerinde' : 'Yerlerinde'} başka ses var, dinleyip denetle.</li>}
    {ozDuyulur && <li className="uyari"><Simge ad="uyar" /><span>Özgün ses açık, dosyada o da duyulur.</span><button className="dg kck" disabled={kapali} onClick={() => void islemUygula(ozgunDegistir(p, { sustur: true }, 'Özgün sesi sustur'))}>Sustur</button></li>}
    {ozDuyulur && kayan.map(({ klip: k, fark }) => <li key={k.id} className="uyari"><Simge ad="uyar" /><span>Özgün ses videodan {sayiYaz(Math.abs(fark) / p.oran, Math.abs(fark) < p.oran / 10 ? 3 : 1)} sn kaymış.</span><button className="dg kck" disabled={kapali} onClick={() => void islemUygula(klipTasi(p, [k.id], -fark))}>Yerine koy</button></li>)}
    {sessiz.map(z => <li key={z.id} className="uyari"><Simge ad="uyar" /><span>“{z.ad}” izi {z.sustur ? 'susturulmuş' : 'sonuna kadar kısılmış'}, dosyada duyulmaz.</span><button className="dg kck" disabled={kapali} onClick={() => void islemUygula(izDegistir(p, z.id, z.sustur ? { sustur: false } : { kazanc: 0 }, 'İzin sesini aç'))}>Aç</button></li>)}
    <KayanKayitlar p={p} izler={null} kapali={kapali} />
    <HamKalanlar p={p} izler={null} kapali={kapali} />
    {solo.length > 0 && <li className="uyari"><Simge ad="uyar" />Solo açık: yalnız {solo.map(z => z.ad).join(', ')} duyulur.</li>}
    {video && <VideoDenetimi p={p} />}
  </ul>;
}

function SinirlayiciAnahtari({ p, kapali }: { p: Proje; kapali: boolean }) {
  const b = useArayuz(s => s.efektler?.liste.find(e => e.kimlik === SINIRLAYICI));
  return b && <div className="sinirS"><Anahtar ad={b.ad} acik={anaSinirlayici(p)?.acik === true} kapali={kapali} ipucu="Çalarken de dosyada da geçerlidir" koy={v => { aktarSonucuSil(); void islemUygula(anaSinirlayiciKoy(p, v)); }} /><span className="s2 k">Ses −1 dB’yi geçmez, patlamaz.</span></div>;
}

const YOUTUBE = 'resona.youtube';
const youtubeOku = (): boolean => { try { return localStorage.getItem(YOUTUBE) === '1'; } catch { return false; } };

export function Aktar() {
  const p = useArayuz(projesi)!, { calisiyor, oran, sira, sonuc } = useArayuz(s => s.aktar), istenen = useArayuz(s => s.aktarTuru), d = useRef<HTMLDialogElement>(null), alt = useRef<HTMLDivElement>(null), [bit, bitKoy] = useState<16 | 24 | 32>(24), [youtube, youtubeKoy] = useState(youtubeOku), iz = useIzSecimi(p), bag = paketBagi(p), gidis = useGidis(p), donus = useDonus(p, bag);
  const videoVar = etkinVideo(p) !== null, tur: AktarTuru = istenen && (istenen !== 'video' || videoVar) && (istenen !== 'donus' || bag) ? istenen : bag ? 'donus' : videoVar ? 'video' : 'wav', ekip = tur === 'gidis' ? gidis : tur === 'donus' ? donus : null, bos = !ekip && p.klipler.length === 0, yukseklik = sonuc?.tamam && (tur === 'video' || tur === 'wav') ? yukseklikCumlesi(sonuc.lufs, sonuc.tepeDb, youtube || anaSinirlayici(p)?.acik === true, youtube) : null;
  useEffect(() => { d.current?.showModal(); aktarSonucuSil(); }, []);
  useEffect(() => { const e = d.current; if (e) e.setAttribute('closedby', calisiyor ? 'none' : 'closerequest'); }, [calisiyor]);
  useEffect(() => { if (calisiyor || sonuc) alt.current?.scrollIntoView({ block: 'nearest' }); }, [calisiyor, sonuc]);
  const yankili = [p.master, ...p.izler].some(z => yankiliMi(zincirKur(z.efektler)));
  const turKoy = (t: AktarTuru): void => { useArayuz.setState({ aktarTuru: t }); aktarSonucuSil(); };
  const al = (): void => void (tur === 'video' ? videoAl(youtube) : tur === 'wav' ? wavAl(bit, youtube) : tur === 'sesx' ? sesxAl() : ekip ? ekip.al() : izleriAl(iz.ayar));
  return <dialog className="pencere aktarP" ref={d} aria-label="Dışa aktar" onClose={() => { if (useArayuz.getState().aktar.calisiyor) d.current?.showModal(); else useArayuz.setState({ aktarAcik: false }); }} onCancel={e => { if (calisiyor) e.preventDefault(); }}>
    <header><h2>Dışa aktar</h2><button className="dg kare duz" aria-label="Kapat" title="Kapat" disabled={calisiyor} onClick={() => d.current?.close()}><Simge ad="kapat" /></button></header>
    <div className="ic">
      <AktarSecimi tur={tur} koy={turKoy} videoVar={videoVar} bagli={bag !== null} kapali={calisiyor} />
      {tur === 'wav' && <>
        <p className="s2">Uzunluğu {yankili ? 'en az ' : ''}{kisaZaman(aktarUzunlugu(p) / p.oran)}, stereo, {oranYaz(p.oran)}.{videoVar ? ' Videonun başıyla aynı anda başlar.' : ''}{yankili ? ' Sondaki yankı sürüyorsa dosya o kadar uzar.' : ''}</p>
        <fieldset className="secenek" disabled={calisiyor}><legend>Dosya türü</legend>{TURLER.map(([b, ad, acik]) => <label key={b} className={bit === b ? 'secili' : ''}><input type="radio" name="bit" checked={bit === b} onChange={() => { bitKoy(b); aktarSonucuSil(); }} /><b>{ad}</b><span>{acik}</span></label>)}</fieldset>
      </>}
      {tur === 'gidis' ? <GidisSecimi p={p} s={gidis} kapali={calisiyor} /> : tur === 'donus' ? <DonusSecimi s={donus} kapali={calisiyor} /> : tur === 'sesx' ? <p className="s2">Adobe Audition’da çift tıklayınca açılan bir .sesx dosyası. Video, izler, klipler, ses düzeyleri, replikler ve işaretler yerli yerinde gelir. Kayıtların kopyalanmaz, projenin klasöründeki dosyalar kullanılır; o klasörü taşırsan bütün hâlde taşı.</p> : tur === 'izler' ? <IzleriAyir p={p} s={iz} kapali={calisiyor} /> : <><MiksDenetimi p={p} video={tur === 'video'} kapali={calisiyor} />{!bos && <SinirlayiciAnahtari p={p} kapali={calisiyor} />}{!bos && <div className="sinirS"><Anahtar ad="YouTube yüksekliğine getir" acik={youtube} kapali={calisiyor} ipucu="Hedef −14 LUFS. Yalnız alınan dosyaya uygulanır" koy={v => { youtubeKoy(v); aktarSonucuSil(); try { localStorage.setItem(YOUTUBE, v ? '1' : '0'); } catch { } }} /><span className="s2 k">Yalnız dosyanın sesi ayarlanır, projen değişmez.</span></div>}</>}
      {bos && <ul className="denetim"><li className="uyari"><Simge ad="uyar" />Çizelgede ses yok. Önce bir kayıt yap.</li></ul>}
      {(calisiyor || sonuc) && <div className="aktarAlt" ref={alt}>
        {calisiyor && <div className="cubukI" role="progressbar" aria-label="Yazılıyor" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(oran * 100)}><i style={degisken({ '--oran': oran })} /></div>}
        {sonuc && <p className={sonuc.tamam ? 'sonuc iyi' : sonuc.vazgecildi ? 'sonuc' : 'sonuc hata'} role="status"><Simge ad={sonuc.tamam ? 'tik' : sonuc.vazgecildi ? 'bilgi' : 'uyar'} /><span className="es">{sonuc.ileti}</span>{sonuc.klasor && <button className="dg kck cizgili" onClick={() => void cagir(kopru().ayirAc())}>Klasörü aç</button>}</p>}
        {yukseklik && <ul className="denetim"><li className={yukseklik.iyi ? 'iyi' : ''}><Simge ad={yukseklik.iyi ? 'tik' : 'bilgi'} /><span>{yukseklik.yazi}</span></li></ul>}
        {sonuc?.tamam && ekip && <ul className="denetim"><li><Simge ad="bilgi" /><span>{EKIP_IPUCU[tur === 'gidis' ? 'gidis' : 'donus']}</span></li></ul>}
        {!!sonuc?.notlar.length && <ul className="denetim">{sonuc.notlar.map(n => <li key={n}><Simge ad="bilgi" /><span>{n}</span></li>)}</ul>}
      </div>}
    </div>
    <footer onKeyDown={e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }}>
      {calisiyor ? <span className="es s2 k">{sira ? `Yazılıyor: ${sira[0]} / ${sira[1]}` : `Yazılıyor, yüzde ${Math.round(oran * 100)}`}</span>
        : tur === 'izler' ? <><span className="es s2 k kirp" title={iz.yer}>Yer: {iz.yer}, yeni klasör</span><button className="dg duz cizgili" onClick={iz.yerSec}>Değiştir</button></>
        : tur === 'sesx' ? <span className="es s2 k">Projenin içindeki Audition klasörüne yazılır.</span>
        : <span className="es s2 k">Yeri bir sonraki pencerede seçersin.</span>}
      {calisiyor ? <button className="dg" onClick={e => { if (e.detail < 2) aktarVazgec(); }}>Vazgeç</button> : <button className="dg asil" disabled={bos || (tur === 'izler' && !iz.ayar.izler.length) || ekip?.hazir === false} onClick={e => { if (e.detail < 2) al(); }}>{DUGME[tur]}</button>}
    </footer>
  </dialog>;
}
