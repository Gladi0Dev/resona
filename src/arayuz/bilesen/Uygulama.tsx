import { useEffect, useState } from 'react';
import { URUN_ADI } from '../../ortak/sozlesme.ts';
import { aktarAc, calDur, donguDugmesi, dosyaEkle, dosyalariBirak, dur, ekranKoy, geriAl, guzelIzi, isaretAtla, isaretKoy, kayitDugmesi, kaydiDurdur, kayitta, noktaKoy, odaPenceresiAc, paketAc, panelKoy, proje, projeKapat, provaDugmesi, replikSec, sarCal, secimiKaldir, sesSec, suruk, tarafCevir, tercihKoy, useArayuz, uyariGecerli, uyariKapat, yerlesimiSifirla, yinele, type Ekran, type PanelAdi } from '../durum.ts';
import { komsuSes } from '../mantik/guzel.ts';
import { paketBagi } from '../../cekirdek/paket.ts';
import { gezilen, komsu, sirali } from '../mantik/replik.ts';
import { gorunenUyarilar } from '../mantik/uyari.ts';
import { Acilis } from './Acilis.tsx';
import { Aktar } from './Aktar.tsx';
import { izlerinAltinda, yakinlastirDugme } from './Cizelge.tsx';
import { DuzeltEkrani, secileniSil } from './DuzeltEkrani.tsx';
import { GuzelEkrani } from './GuzelEkrani.tsx';
import { Hakkinda } from './Hakkinda.tsx';
import { KayitEkrani } from './KayitEkrani.tsx';
import { Noktalar } from './Noktalar.tsx';
import { PaketAc } from './PaketAc.tsx';
import { OdaDugmesi, OdaPencereleri, odayiGoster } from './Oda.tsx';
import { Menu, odagiFareyle, odakIzle, PANELLER, Simge, usePaneller } from './ortak.tsx';
import { basaGit, kareAdimi, sonaGit, Tasima } from './Tasima.tsx';

const { getState: al, setState: koy } = useArayuz;

function tusIsle(e: KeyboardEvent): void {
  const h = e.target as HTMLElement, s = al();
  if (!proje() || s.aktarAcik || s.noktaAcik || s.hakkindaAcik || s.odaPencere || s.paket) return;
  const yazi = h.closest('input:not([type=range]),textarea,[contenteditable]'), ayar = h.closest('input[type=range],select'), surgu = ayar && !(odagiFareyle(ayar) && !ayar.matches(':open'));
  const ctrl = e.ctrlKey || e.metaKey, t = e.key.toLocaleLowerCase('tr');
  if (yazi) return;
  const yap = (f: () => unknown): void => { e.preventDefault(); f(); };
  if (e.code === 'Space' && !ctrl && !e.altKey) { if (!e.repeat) yap(() => (kayitta() ? kaydiDurdur() : e.shiftKey ? void kayitDugmesi() : calDur())); else e.preventDefault(); return; }
  if (t === 'm' && !ctrl && !e.altKey && !(surgu && ayar.matches('select'))) return yap(() => { if (!e.repeat) isaretKoy(); });
  if (ctrl && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return yap(() => isaretAtla(e.key === 'ArrowLeft' ? -1 : 1));
  if (ctrl) {
    const harf = /^[a-zçğıöşü]$/.test(t) ? t : e.code.replace(/^Key/, '').toLowerCase();
    if (harf === 'z') return yap(() => void (e.shiftKey ? yinele() : geriAl()));
    if (harf === 'y') return yap(() => void yinele());
    if (harf === 's') return yap(() => { if (!e.repeat) void noktaKoy(); });
    return;
  }
  if (e.key === 'Escape' && !e.altKey) return yap(() => { if (suruk.iptal()) return; if (s.kayit.durum === 'geriSayim') return kaydiDurdur(); if (s.prova) return dur(); if (ayar instanceof HTMLElement) ayar.blur(); secimiKaldir(); });
  if (e.altKey || surgu || kayitta()) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && suruk.iptal()) return yap(() => {});
  const p = proje()!, git = (yon: 1 | -1): void => { const r = komsu(gezilen(sirali(p), s.karakter, s.replik), s.replik, yon); if (r) replikSec(r); }, sesGit = (yon: 1 | -1): void => { const z = komsuSes(p, guzelIzi()?.id ?? null, yon); if (z) sesSec(z.id); };
  switch (e.key) {
    case 'ArrowLeft': return yap(() => kareAdimi(-1));
    case 'ArrowRight': return yap(() => kareAdimi(1));
    case 'ArrowUp': return s.ekran === 'kayit' ? yap(() => git(-1)) : s.ekran === 'guzel' ? yap(() => sesGit(-1)) : undefined;
    case 'ArrowDown': return s.ekran === 'kayit' ? yap(() => git(1)) : s.ekran === 'guzel' ? yap(() => sesGit(1)) : undefined;
    case 'Home': return yap(basaGit);
    case 'End': return yap(sonaGit);
    case 'Delete': case 'Backspace': return s.ekran === 'duzelt' ? yap(secileniSil) : undefined;
    case '+': return s.ekran === 'duzelt' ? yap(() => yakinlastirDugme(1.6)) : undefined;
    case '-': return s.ekran === 'duzelt' ? yap(() => yakinlastirDugme(1 / 1.6)) : undefined;
  }
  if (e.repeat) return;
  if (t === 'k') return yap(dur);
  if (t === 'l') return yap(() => void sarCal(1));
  if (t === 'j') return yap(() => void sarCal(-1));
  if (t === 'd') return yap(donguDugmesi);
  if (t === 'p') return yap(() => void provaDugmesi());
  if (s.ekran === 'guzel' && t === 'o') return yap(tarafCevir);
  if (s.ekran === 'duzelt' && t === 'v') return yap(() => koy({ arac: 'sec' }));
  if (s.ekran === 'duzelt' && t === 'r') return yap(() => koy({ arac: 'kes' }));
}

const ADIMLAR: [Ekran | 'aktar', string][] = [['kayit', 'Kayıt yap'], ['duzelt', 'Düzelt'], ['guzel', 'Sesi güzelleştir'], ['aktar', 'Dışa aktar']];

function Baslik() {
  const ad = useArayuz(s => s.durum?.proje?.ad ?? null), ekran = useArayuz(s => s.ekran), aktarAcik = useArayuz(s => s.aktarAcik), k = useArayuz(s => kayitta(s)), pn = usePaneller(), mesgul = useArayuz(s => s.mesgul), tarar = useArayuz(s => s.suruklerkenSes), sesVar = useArayuz(s => !!s.durum?.proje?.klipler.length);
  const bagli = useArayuz(s => !!s.durum?.proje && paketBagi(s.durum.proje) !== null), odada = useArayuz(s => s.oda !== null), salt = useArayuz(s => !!s.durum?.salt);
  const buEkran: PanelAdi[] = [...(ekran === 'kayit' ? ['replikler', 'giris', 'alimlar'] as const : ekran === 'duzelt' ? ['ozellikler', 'alimlar'] as const : []), ...(odada ? ['oda' as const] : [])];
  const git = (a: Ekran | 'aktar'): void => (a === 'aktar' ? aktarAc() : ekranKoy(a));
  return <header className="baslik">
    <span className="marka">{URUN_ADI}</span>
    {ad !== null && <>
      <Menu ad="Dosya" ogeler={[
        { ad: 'Video ekle…', simge: 'video', kapali: k || !!mesgul, yap: () => void dosyaEkle('video') }, { ad: 'Altyazı ekle (SRT)…', simge: 'replikler', kapali: k || !!mesgul, yap: () => void dosyaEkle('srt') }, { ad: 'Ses ekle…', simge: 'ses', kapali: k || !!mesgul, yap: () => void dosyaEkle('ses') }, '-',
        { ad: 'Paket aç…', simge: 'dosyalar', kapali: k || !!mesgul, yap: () => void paketAc() }, ...(bagli ? [{ ad: 'Kayıtlarımı gönder…', simge: 'disa', kapali: k, yap: () => aktarAc('donus') }] : [{ ad: 'Oyuncuya gönder…', simge: 'disa', kapali: k, yap: () => aktarAc('gidis') }]), '-',
        ...(odada ? [{ ad: 'Odayı göster', simge: 'kisiler', yap: odayiGoster }] : [...(bagli ? [] : [{ ad: 'Oda aç…', simge: 'kisiler', kapali: k || !!mesgul || salt, yap: () => odaPenceresiAc({ tur: 'ac' }) }]), { ad: 'Odaya katıl…', simge: 'katil', kapali: k || !!mesgul, yap: () => odaPenceresiAc({ tur: 'katil' }) }]), '-',
        { ad: 'Dönüş noktası koy', simge: 'gecmis', tus: 'Ctrl+S', yap: () => void noktaKoy() }, { ad: 'Dönüş noktasına dön…', simge: 'geriAl', kapali: k, yap: () => koy({ noktaAcik: true }) }, '-',
        { ad: 'İzleri ayır…', simge: 'disa', kapali: k || !sesVar, yap: () => aktarAc('izler') }, { ad: 'Sürüklerken ses', isaret: tarar, yap: () => tercihKoy({ suruklerkenSes: !tarar }) }, '-', { ad: 'Projeyi kapat', simge: 'kapat', kapali: k, yap: () => void projeKapat() }, '-', { ad: 'Hakkında', simge: 'bilgi', kapali: k, yap: () => koy({ hakkindaAcik: true }) }]} />
      <span className="projeAd kirp" title={ad}>{ad}</span>
      <nav className="yol" aria-label="Sırayla yapılacaklar">{ADIMLAR.map(([a, b], i) => <span key={a}>{i > 0 && <i />}<button aria-current={(a === 'aktar' ? aktarAcik : !aktarAcik && ekran === a) ? 'step' : undefined} disabled={k} onClick={() => git(a)}><b>{i + 1}</b>{b}</button></span>)}</nav>
      <Menu ad="Paneller" sag ogeler={[...buEkran.map(a => ({ ad: `${PANELLER[a][0]}${pn[a] === 'ince' ? ' (küçük)' : ''}`, isaret: pn[a] !== 'gizli', yap: () => panelKoy(a, pn[a] === 'acik' ? 'gizli' : 'acik') })), ...(buEkran.length ? ['-' as const] : []), { ad: 'Yerleşimi sıfırla', yap: yerlesimiSifirla }]} />
    </>}
  </header>;
}

function Uyarilar({ hepsi }: { hepsi: boolean }) {
  const uyarilar = useArayuz(s => s.uyarilar), durum = useArayuz(s => s.durum), l = uyarilar.filter(u => (hepsi || u.duzey !== 'bilgi') && uyariGecerli({ durum }, u)), kapali = useArayuz(s => kayitta(s)), [acik, acikKoy] = useState(false), { gorunen, gizli } = gorunenUyarilar(l);
  useEffect(() => { if (!gizli) acikKoy(false); }, [gizli]);
  return <div className="uyarilar">{gizli > 0 && <button className="uyariD" aria-expanded={acik} onClick={() => acikKoy(!acik)}><Simge ad={acik ? 'asagi' : 'sag'} />{acik ? 'Daha az göster' : `${gizli} ileti daha`}</button>}{(acik ? l : gorunen).map(u => <div key={u.no} className={`uyariS ${u.duzey}`} role={u.duzey === 'hata' ? 'alert' : 'status'}><Simge ad={u.duzey === 'bilgi' ? 'bilgi' : 'uyar'} /><span>{u.ileti}</span>
    {u.eylemler.map(e => <button key={e.ad} className="dg" disabled={kapali} title={e.ipucu} onClick={() => { uyariKapat(u.no); e.yap(); }}>{e.ad}</button>)}<button className="dg kare duz" aria-label="Kapat" title="Kapat" onClick={() => uyariKapat(u.no)}><Simge ad="kapat" /></button></div>)}</div>;
}

function DurumCubugu() {
  const ses = useArayuz(s => s.ses), diskte = useArayuz(s => s.durum?.diskte), salt = useArayuz(s => s.durum?.salt), mesgul = useArayuz(s => s.mesgul);
  const m = ses?.girisler.find(a => a.id === ses.giris && a.kip === ses.girisKip) ?? ses?.girisler.find(a => a.varsayilan);
  return <div className="durumC"><OdaDugmesi /><span className="kirp">Mikrofon: {m?.ad.replace(/^Mikrofon \((.*)\)$/i, '$1') ?? 'yok'}</span><span className="es kirp" role="status">{mesgul && `${mesgul}…`}</span><span>{salt ? 'Salt okunur' : diskte ? 'Değişiklikler kaydedildi' : 'Diske yazılıyor…'}</span></div>;
}

export function Uygulama() {
  const acik = useArayuz(s => !!s.durum?.proje), ekran = useArayuz(s => s.ekran), aktarAcik = useArayuz(s => s.aktarAcik), mesgul = useArayuz(s => s.mesgul), [ustu, ustuKoy] = useState(false);
  const noktaAcik = useArayuz(s => s.noktaAcik), hakkindaAcik = useArayuz(s => s.hakkindaAcik), paket = useArayuz(s => s.paket), suruyor = useArayuz(s => kayitta(s));
  useEffect(odakIzle, []);
  useEffect(() => { addEventListener('keydown', tusIsle); return () => removeEventListener('keydown', tusIsle); }, []);
  useEffect(() => {
    let sayac = 0;
    const dosyaMi = (e: DragEvent): boolean => !!e.dataTransfer?.types.includes('Files');
    const gir = (e: DragEvent): void => { if (dosyaMi(e) && ++sayac === 1) ustuKoy(true); }, cik = (e: DragEvent): void => { if (dosyaMi(e) && --sayac <= 0) { sayac = 0; ustuKoy(false); } };
    const ustunde = (e: DragEvent): void => e.preventDefault();
    const birak = (e: DragEvent): void => { e.preventDefault(); sayac = 0; ustuKoy(false); if (proje() && e.dataTransfer?.files.length) void dosyalariBirak([...e.dataTransfer.files], izlerinAltinda(e.clientX, e.clientY)); };
    addEventListener('dragenter', gir); addEventListener('dragleave', cik); addEventListener('dragover', ustunde); addEventListener('drop', birak);
    return () => { removeEventListener('dragenter', gir); removeEventListener('dragleave', cik); removeEventListener('dragover', ustunde); removeEventListener('drop', birak); };
  }, []);
  return <div className={acik ? 'uyg' : 'uyg acilista'}>
    <Baslik />
    {acik ? (ekran === 'kayit' ? <KayitEkrani /> : ekran === 'duzelt' ? <DuzeltEkrani /> : <GuzelEkrani />) : <Acilis ustu={ustu} />}
    <Uyarilar hepsi={!acik} />
    {acik && <><Tasima /><DurumCubugu /></>}
    {!acik && mesgul && <div className="mesgul" role="status">{mesgul}…</div>}
    {acik && ustu && <div className="birak"><b>{suruyor ? 'Önce kaydı durdur' : 'Bırak, eklensin'}</b><span>{suruyor ? 'Kayıt sürerken dosya eklenmez.' : 'MP4 video, SRT altyazı, ses (WAV, MP3, FLAC, M4A, OGG) ya da ekip paketi'}</span></div>}
    {aktarAcik && acik && <Aktar />}
    {noktaAcik && acik && <Noktalar />}
    {hakkindaAcik && <Hakkinda />}
    <OdaPencereleri />
    {paket && <PaketAc key={paket.kimlik} o={paket} />}
  </div>;
}
