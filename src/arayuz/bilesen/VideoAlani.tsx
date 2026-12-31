import { useEffect, useRef, useState } from 'react';
import type { VideoBilgisi } from '../../ortak/sozlesme.ts';
import { cagir, canli, dosyaEkle, kayitta, konumSimdi, projesi, simdiMs, useArayuz, videoEkleniyor } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { anlikKonum, Esleyici, hamKonum, kareOrtasi, videoSaniyesi } from '../mantik/esleme.ts';
import { videoYaz } from '../mantik/oda.ts';
import { altyazisi, etkinVideo } from '../mantik/replik.ts';
import { Simge, useHerKare } from './ortak.tsx';

const esleyici = new Esleyici();

export function VideoAlani({ kucuk = false }: { kucuk?: boolean }) {
  const p = useArayuz(projesi), v = p ? etkinVideo(p) : null, id = v?.id ?? null;
  const altyazi = useArayuz(s => s.altyazi), sayim = useArayuz(s => s.kayit.durum === 'geriSayim' ? s.kayit.kalanSn : s.prova?.kalanSn ?? 0), mesgul = useArayuz(s => s.mesgul), ekleniyor = useArayuz(videoEkleniyor), gelen = useArayuz(s => s.oda?.video?.yon === 'gelen' ? videoYaz(s.oda.video) : null);
  const el = useRef<HTMLVideoElement>(null), [bilgi, bilgiKoy] = useState<VideoBilgisi | null>(null), [bozuk, bozukKoy] = useState<false | 'yok' | 'cozum'>(false), [deneme, denemeKoy] = useState(0), [disinda, disindaKoy] = useState(false);
  const altY = useRef<HTMLDivElement>(null), istenen = useRef(-1), oncekiSn = useRef(-1);
  const gorunen = useRef(NaN), donukBas = useRef(0), yer = useRef({ v, oran: p?.oran ?? 48000 });

  useEffect(() => {
    let iptal = false;
    bilgiKoy(null); bozukKoy(false); istenen.current = -1;
    if (id) void cagir(kopru().videoAdresi(id)).then(b => { if (!iptal) { if (b) bilgiKoy(b); else bozukKoy('yok'); } });
    return () => { iptal = true; };
  }, [id, deneme]);

  useEffect(() => { yer.current = { v, oran: p?.oran ?? 48000 }; });
  useEffect(() => {
    const e = el.current;
    gorunen.current = NaN; donukBas.current = 0;
    if (!e || !bilgi) return;
    let no = 0;
    const olc = (_: number, m: VideoFrameCallbackMetadata): void => {
      no = e.requestVideoFrameCallback(olc);
      gorunen.current = m.mediaTime;
      const an = performance.timeOrigin + m.expectedDisplayTime, { v, oran } = yer.current;
      if (!v || !canli.saat.caliyor || e.paused || e.seeking || an < canli.saat.anMs) return;
      const sn = videoSaniyesi(v, anlikKonum(canli.saat, an, oran), oran, bilgi.hiz);
      if (sn !== null) esleyici.kare(performance.now(), sn - m.mediaTime);
    };
    no = e.requestVideoFrameCallback(olc);
    return () => e.cancelVideoFrameCallback(no);
  }, [bilgi, bozuk]);

  useHerKare(() => {
    if (!p) return;
    const konum = konumSimdi(), a = altY.current;
    if (a) {
      const m = altyazi ? altyazisi(p, konum) : '';
      if (a.textContent !== m) a.textContent = m;
    }
    const e = el.current;
    if (!e || !v || !bilgi || e.readyState < 1) return;
    const hiz = bilgi.hiz, sn = videoSaniyesi(v, konum, p.oran, hiz);
    if ((sn === null) !== disinda) disindaKoy(sn === null);
    if (sn === null) { if (!e.paused) e.pause(); return; }
    if (canli.saat.caliyor && sn >= bilgi.basSn && (canli.saat.hiz ?? 1) === 1 && hamKonum(canli.saat, simdiMs(), p.oran) >= 0) {
      const sardi = sn < oncekiSn.current - 0.1;
      istenen.current = -1;
      if ((e.ended && !sardi) || e.seeking) return;
      oncekiSn.current = sn;
      const h = e.paused || sardi ? 'atla' : esleyici.adim(performance.now(), hiz ? hiz.payda / hiz.pay : 0.04);
      if (h === 'atla') {
        esleyici.basla(performance.now());
        if (e.playbackRate !== 1) e.playbackRate = 1;
        e.currentTime = Math.min(sn + esleyici.baslamaPayi, Math.max(0, (e.duration || Infinity) - 0.001));
        if (e.paused) void e.play().catch(() => { });
      } else if (e.playbackRate !== h) e.playbackRate = h;
      return;
    }
    oncekiSn.current = -1;
    if (!e.paused) e.pause();
    if (e.playbackRate !== 1) e.playbackRate = 1;
    const hedef = Math.min(kareOrtasi(Math.max(sn, bilgi.basSn), hiz), Math.max(0, (e.duration || Infinity) - 0.001));
    if (!e.seeking && Math.abs(istenen.current - hedef) > 1e-4) { istenen.current = hedef; e.currentTime = hedef; }
    if (e.seeking || bilgi.durgunSn === null || Math.abs(gorunen.current - hedef) <= 1 + bilgi.durgunSn) donukBas.current = 0;
    else if (!donukBas.current) donukBas.current = performance.now();
    else if (performance.now() - donukBas.current > (Number.isNaN(gorunen.current) ? 2000 : 700)) bozukKoy('cozum');
  });

  return <div className={kucuk ? 'video kucuk' : 'video'}>
    {bilgi && !bozuk && <video ref={el} className={disinda ? 'disinda' : ''} src={bilgi.adres} muted playsInline preload="auto" disablePictureInPicture tabIndex={-1} aria-label="Video" onError={e => bozukKoy(e.currentTarget.error?.code === MediaError.MEDIA_ERR_DECODE ? 'cozum' : 'yok')} />}
    {bilgi && !bozuk && disinda && <p className="videoBos">Burada video yok.</p>}
    {bozuk === 'cozum' && <div className="videoBos"><b>Videonun bu bölümü açılamıyor</b><span>Dosya burada bozuk ya da eksik. Baştaki sağlam bölüme gidip yeniden gösterebilirsin. Kayıt ve ses çalışmaya devam eder.</span><button className="dg" onClick={() => denemeKoy(deneme + 1)}>Yeniden göster</button></div>}
    {bozuk === 'yok' && <div className="videoBos"><b>Bu video gösterilemiyor</b><span>Dosya yerinde değil ya da programın açamadığı bir türde. Kayıt ve ses çalışmaya devam eder.</span></div>}
    {!v && ekleniyor && <div className="videoBos">{!kucuk && <span className="buyukIk"><Simge ad="video" /></span>}<b>Video ekleniyor…</b>{!kucuk && <span className="acikla">Uzun videoda biraz sürer.</span>}</div>}
    {!v && !ekleniyor && gelen !== null && <div className="videoBos">{!kucuk && <span className="buyukIk"><Simge ad="video" /></span>}<b>{gelen}</b><span>Beklemeden kaydedebilirsin.</span></div>}
    {!v && !ekleniyor && gelen === null && <div className="videoBos">{!kucuk && <><span className="buyukIk"><Simge ad="video" /></span><b>Daha video yok</b><span className="acikla">Videosuz da kaydedebilirsin. MP4 dosyasını buraya bırak ya da seç.</span></>}<button className={kucuk ? 'dg' : 'dg asil'} disabled={!!mesgul || kayitta()} onClick={() => void dosyaEkle('video')}>Video ekle</button></div>}
    {v && <div className="altyazi" ref={altY} aria-hidden="true" />}
    {sayim > 0 && <div className="geriSayim" role="timer" aria-live="assertive"><b key={Math.ceil(sayim)}>{Math.ceil(sayim)}</b><span>Hazır ol</span></div>}
  </div>;
}
