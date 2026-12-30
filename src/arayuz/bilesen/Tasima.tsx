import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Proje } from '../../ortak/proje.ts';
import { karedenOrnek, kareyeCevir } from '../../cekirdek/zamanKodu.ts';
import { cal, calDur, canli, donguDugmesi, dur, geriAl, imlecKoy, imleciGoster, kayitDugmesi, kayitta, konumSimdi, proje, projesi, provaDugmesi, sesiniTara, useArayuz, uyariGecerli, uyariKapat, yinele } from '../durum.ts';
import { etkinVideo, hedefBul, imlectenHedef, projeUzunlugu, replikAdi } from '../mantik/replik.ts';
import { kareOku, kisaZaman, sayacYaz, zamanOku } from '../mantik/yazim.ts';
import { IsaretDugmesi } from './Isaretler.tsx';
import { Simge, useHerKare } from './ortak.tsx';

const VIDEOSUZ_ADIM_SN = 0.01;
const hizi = (p: Proje) => { const v = etkinVideo(p); return v ? p.medya.find(m => m.id === v.medya)?.video?.hiz ?? p.zamanKodu.hiz : null; };

export function kareAdimi(yon: 1 | -1): void {
  const p = proje();
  if (!p || kayitta()) return;
  if (useArayuz.getState().caliyor) dur();
  const h = hizi(p), i = useArayuz.getState().imlec;
  imlecKoy(sondaDur(p, h ? karedenOrnek(Math.max(0, kareyeCevir(i, p.oran, h) + yon), p.oran, h) : i + yon * Math.round(VIDEOSUZ_ADIM_SN * p.oran)));
  sesiniTara(i);
  imleciGoster();
}
const sondaDur = (p: Proje, hedef: number): number => Math.min(hedef, Math.max(projeUzunlugu(p), konumSimdi()));
export const basaGit = (): void => { imlecKoy(0); imleciGoster(); };
export const sonaGit = (): void => { const p = proje(); if (p) { imlecKoy(projeUzunlugu(p)); imleciGoster(); } };

function Tutmali({ sinif, ad, baslik, kapali, bir, surekli, bitince, children }: { sinif: string; ad: string; baslik: string; kapali: boolean; bir: () => void; surekli: (gecenSn: number) => void; bitince?: (() => void) | undefined; children: ReactNode }) {
  const d = useRef({ zaman: 0, kare: 0, son: 0, tutuldu: false });
  const birak = (): void => { const t = d.current; clearTimeout(t.zaman); cancelAnimationFrame(t.kare); if (t.tutuldu) { t.tutuldu = false; bitince?.(); } };
  const durdur = (): void => { clearTimeout(d.current.zaman); cancelAnimationFrame(d.current.kare); };
  useEffect(() => durdur, []);
  useEffect(() => { if (kapali) { durdur(); d.current.tutuldu = false; } }, [kapali]);
  const bas = (e: PointerEvent<HTMLButtonElement>): void => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    bir();
    const t = d.current;
    t.zaman = window.setTimeout(() => {
      t.tutuldu = true; t.son = performance.now();
      const tik = (): void => { const s = performance.now(); surekli((s - t.son) / 1000); t.son = s; t.kare = requestAnimationFrame(tik); };
      t.kare = requestAnimationFrame(tik);
    }, 350);
  };
  return <button className={sinif} aria-label={ad} title={baslik} disabled={kapali} onPointerDown={bas} onPointerUp={birak} onPointerCancel={birak} onLostPointerCapture={birak} onClick={e => { if (e.detail === 0) bir(); }}>{children}</button>;
}

function Yazilir({ id, sinif, ad, ipucu, hata, goster, coz, artir }: { id: string; sinif: string; ad: string; ipucu: string; hata: string; goster: () => string; coz: (yazi: string) => number | null; artir: (yazi: string, yon: 1 | -1) => string }) {
  const kapali = useArayuz(s => kayitta(s)), [ilk, ilkKoy] = useState<string | null>(null), [yanlis, yanlisKoy] = useState(false), b = useRef<HTMLButtonElement>(null), kutu = useRef<HTMLInputElement>(null), acik = useRef(false);
  useHerKare(() => { const y = goster(); if (b.current && b.current.textContent !== y) b.current.textContent = y; });
  useEffect(() => { if (kapali) kapat(); }, [kapali]);
  const kapat = (): void => { acik.current = false; ilkKoy(null); yanlisKoy(false); };
  const git = (): void => { if (!acik.current) return; const t = coz(kutu.current?.value ?? ''); if (t === null) return yanlisKoy(true); kapat(); imlecKoy(t); imleciGoster(); };
  const tus = (e: KeyboardEvent<HTMLInputElement>): void => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); git(); } else if (e.key === 'Escape') { e.preventDefault(); kapat(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.currentTarget.value = artir(e.currentTarget.value, e.key === 'ArrowUp' ? 1 : -1); yanlisKoy(false); }
  };
  return <div className={`yazK ${sinif}`}>{ilk === null ? <button id={id} ref={b} aria-label={ad} title={ipucu} disabled={kapali} onClick={() => { acik.current = true; ilkKoy(goster()); }} />
    : <><input id={id} ref={kutu} type="text" autoFocus spellCheck={false} defaultValue={ilk} maxLength={24} aria-label={ad} aria-invalid={yanlis} onFocus={e => e.target.select()} onChange={() => yanlisKoy(false)} onKeyDown={tus}
      onBlur={e => { if (e.target.value === ilk) kapat(); else git(); }} />{yanlis && <em role="alert">{hata}</em>}</>}</div>;
}
function Sayac() {
  const p = useArayuz(projesi)!, h = hizi(p), kare = (): number => h ? kareyeCevir(konumSimdi(), p.oran, h) : 0;
  const artir = (yazi: string, yon: 1 | -1): string => { const t = zamanOku(yazi, konumSimdi() / p.oran); return t === null ? yazi : sayacYaz((t + yon) * p.oran, p.oran); };
  return <><Yazilir id="sayac" sinif="sayacK" ad="Zaman" ipucu="Tıkla, zaman yaz" hata="Şöyle yaz: 17,5 ya da 1:23" goster={() => sayacYaz(konumSimdi(), p.oran)} artir={artir} coz={y => { const t = zamanOku(y, konumSimdi() / p.oran); return t === null ? null : Math.round(t * p.oran); }} />
    <div id="kareNo" className={h ? '' : 'yok'}>kare{h && <Yazilir id="kareS" sinif="kareK" ad="Kare numarası" ipucu="Tıkla, kare numarası yaz" hata="Şöyle yaz: 422 ya da +10" goster={() => String(kare())}
      artir={(y, yon) => { const n = kareOku(y, kare()); return n === null ? y : String(Math.max(0, n + yon)); }} coz={y => { const n = kareOku(y, kare()); return n === null ? null : karedenOrnek(Math.max(0, n), p.oran, h); }} />}</div></>;
}

function KayitYazisi() {
  const kayit = useArayuz(s => s.kayit), olu = useArayuz(s => s.girisOlu), gorunur = useArayuz(s => s.ekran === 'kayit' && s.paneller.giris === 'acik'), prova = useArayuz(s => s.prova), hiz = useArayuz(s => s.hiz), caliyor = useArayuz(s => s.caliyor), b = useRef<HTMLElement>(null);
  useHerKare(() => {
    const s = useArayuz.getState(), y = kisaZaman(canli.kayitKare / (s.ses?.girisOran ?? s.durum?.proje?.oran ?? 48000), 1);
    if (b.current && b.current.textContent !== y) b.current.textContent = y;
  });
  const bilgi = useArayuz(s => s.uyarilar.findLast(u => u.duzey === 'bilgi' && uyariGecerli(s, u)));
  if (prova) return <div className="kayitYazi" role="status"><b>{prova.kalanSn > 0 ? 'Hazırlan' : 'PROVA'}</b><span className="s2">Kaydedilmez</span></div>;
  if (caliyor && hiz !== 1) return <div className="kayitYazi hizY" role="status"><b>{hiz < 0 ? 'Geri' : 'İleri'} {Math.abs(hiz)}x</b></div>;
  if (kayit.durum === 'yok') return bilgi ? <div className="bilgiY" role="status" key={bilgi.no}><Simge ad="bilgi" /><span title={bilgi.ileti}>{bilgi.ileti}</span>{bilgi.eylemler.map(e => <button key={e.ad} className="dg kck cizgili" title={e.ipucu} onClick={() => { uyariKapat(bilgi.no); e.yap(); }}>{e.ad}</button>)}<button className="dg kare duz" aria-label="Kapat" title="Kapat" onClick={() => uyariKapat(bilgi.no)}><Simge ad="kapat" /></button></div> : olu && !gorunur ? <div className="bilgiY oluY" role="status"><Simge ad="uyar" /><span>Mikrofondan hiç ses gelmiyor.</span></div> : null;
  return <div className="kayitYazi" role="status">{kayit.durum === 'geriSayim' ? <b>Hazırlan</b> : kayit.durum === 'bitiyor' ? <b>Kaydediliyor…</b> : <><b>KAYIT</b><small ref={b} />{olu && <span className="s2 oluY">Ses gelmiyor!</span>}</>}</div>;
}

function useHedef() {
  const p = useArayuz(projesi)!, replik = useArayuz(s => s.replik), kayitIz = useArayuz(s => s.kayitIz);
  return hedefBul(p, replik, kayitIz);
}
function HedefSatiri() {
  const p = useArayuz(projesi)!, h = useHedef(), im = imlectenHedef(p, useArayuz(s => s.replik), useArayuz(s => s.kayitIz)).izAdi, kayit = useArayuz(s => s.kayit), armali = useArayuz(s => s.kayitIz !== null), salt = useArayuz(s => !!s.durum?.salt), suruyor = kayit.durum !== 'yok';
  const r = suruyor ? p.replikler.find(x => x.id === kayit.replik) ?? null : h.replik, iz = suruyor ? kayit.izAdi : h.izAdi, ne = r ? replikAdi(p, r) : 'imleçten';
  return <div className="hedef"><span className={armali ? 'kirp armali' : 'kirp'} title={`Kayıt “${iz}” izine gider. Başka iz için Düzelt’te o izin R düğmesine bas.`}><i /><b>Hedef: {iz}</b> · {ne}</span>
    {!suruyor && h.replik && !salt && <button className="dg kck cizgili" title={`Seçili repliği değil, imlecin olduğu yerden kaydeder. Yeni bir kayıt açılır. İz: ${im}`} onClick={() => void kayitDugmesi({ imlecten: true })}><Simge ad="imlecten" /><span>İmleçten kaydet{im !== h.izAdi && ':'}</span>{im !== h.izAdi && <b className="kirp">{im}</b>}</button>}</div>;
}

let adimBirikimi = 0, sarBas: number | null = null;
export function Tasima() {
  const caliyor = useArayuz(s => s.caliyor), kayit = useArayuz(s => s.kayit.durum), geriAd = useArayuz(s => s.durum?.geriAd ?? null), yineleAd = useArayuz(s => s.durum?.yineleAd ?? null), dongu = useArayuz(s => s.dongu.acik), prova = useArayuz(s => s.prova !== null), k = kayit !== 'yok';
  const p = useArayuz(projesi)!, hiz = hizi(p), h = useHedef(), adimAdi = hiz ? 'bir kare' : '10 ms';
  const akit = (yon: 1 | -1) => (sn: number): void => {
    adimBirikimi += sn;
    const adim = hiz ? hiz.payda / hiz.pay : 0.04;
    if (adimBirikimi >= adim) { adimBirikimi %= adim; kareAdimi(yon); }
  };
  const sar = (yon: 1 | -1) => (sn: number): void => {
    if (kayitta()) return;
    if (useArayuz.getState().caliyor) { sarBas = 1; dur(); }
    const once = useArayuz.getState().imlec;
    imlecKoy(sondaDur(p, once + yon * sn * 8 * p.oran)); sesiniTara(once); imleciGoster();
  };
  const atla = (yon: 1 | -1) => (): void => { imlecKoy(sondaDur(p, konumSimdi() + yon * p.oran)); imleciGoster(); };
  const sarBitti = (): void => { if (sarBas !== null) { sarBas = null; void cal(); } };
  return <footer className={k ? 'tasima kayitta' : 'tasima'} aria-label="Çalma ve kayıt">
    <div className="tSol">
      <Sayac />
      <div className="kume"><Tutmali sinif="dg kare" ad="Bir adım geri" baslik={`${adimAdi === '10 ms' ? '10 ms' : 'Bir kare'} geri (sol ok). Basılı tut: akar`} kapali={k} bir={() => { adimBirikimi = 0; kareAdimi(-1); }} surekli={akit(-1)}><Simge ad="kGeri" /></Tutmali>
        <Tutmali sinif="dg kare" ad="Bir adım ileri" baslik={`${adimAdi === '10 ms' ? '10 ms' : 'Bir kare'} ileri (sağ ok). Basılı tut: akar`} kapali={k} bir={() => { adimBirikimi = 0; kareAdimi(1); }} surekli={akit(1)}><Simge ad="kIleri" /></Tutmali></div>
      <IsaretDugmesi />
      <div className="kume geriK"><button className="dg duz cizgili" disabled={k || !geriAd} title={geriAd ? `Geri al: ${geriAd} (Ctrl+Z)` : 'Geri alınacak bir şey yok'} onClick={() => void geriAl()}><Simge ad="geriAl" /><span>Geri al</span></button>
        <button className="dg duz cizgili" disabled={k || !yineleAd} title={yineleAd ? `Yinele: ${yineleAd} (Ctrl+Y)` : 'Yinelenecek bir şey yok'} onClick={() => void yinele()}><Simge ad="yinele" /><span>Yinele</span></button></div>
    </div>
    <div className="tOrta">
      <button className="tb" disabled={k} title="Başa git (Home)" aria-label="Başa git" onClick={basaGit}><Simge ad="bas" /></button>
      <Tutmali sinif="tb" ad="Geri sar" baslik="1 saniye geri. Basılı tut: sarar" kapali={k} bir={atla(-1)} surekli={sar(-1)} bitince={sarBitti}><Simge ad="geri" /></Tutmali>
      <button className="tb" disabled={k} aria-pressed={caliyor && !k} title={caliyor ? 'Durdur (Boşluk)' : 'Çal (Boşluk). J geri, K dur, L ileri; yeniden basınca hızlanır'} aria-label={caliyor && !k ? 'Durdur' : 'Çal'} onClick={calDur}><Simge ad={caliyor && !k ? 'dur' : 'cal'} /></button>
      <Tutmali sinif="tb" ad="İleri sar" baslik="1 saniye ileri. Basılı tut: sarar" kapali={k} bir={atla(1)} surekli={sar(1)} bitince={sarBitti}><Simge ad="ileri" /></Tutmali>
      <button className="tb" disabled={k} aria-pressed={dongu} title={`Döngü: ${dongu ? 'kapat' : 'seçili repliği ya da klibi sürekli çal'} (D). Shift ile şeritte sürükle: bölüm çiz`} aria-label="Döngü" onClick={donguDugmesi}><Simge ad="dongu" /></button>
      <button className="tb provaD" disabled={k} aria-pressed={prova} title={prova ? 'Provayı bitir (Boşluk)' : 'Kayıt gibi başlar ama kaydetmez (P)'} onClick={() => void provaDugmesi()}>Prova</button>
      <button className="kayitD" disabled={kayit === 'bitiyor'} title={kayit === 'geriSayim' ? 'Kayıttan vazgeç (Esc)' : k ? 'Kaydı durdur (Boşluk)' : `${h.replik ? `${replikAdi(p, h.replik)} kaydedilir` : 'İmlecin olduğu yerden kaydedilir'}. İz: ${h.izAdi} (Shift+Boşluk)`} onClick={() => void kayitDugmesi()}><i />{kayit === 'geriSayim' ? 'Vazgeç' : k ? 'Durdur' : 'Kayıt'}<kbd>{k ? 'Boşluk' : 'Shift+Boşluk'}</kbd></button>
    </div>
    <div className="tSag"><HedefSatiri /><KayitYazisi /></div>
  </footer>;
}
