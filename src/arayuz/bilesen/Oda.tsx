import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type ReactNode } from 'react';
import { paketBagi } from '../../cekirdek/paket.ts';
import { ODA_SINIR, type DavetBilgisi, type OdaDurumu, type OdaKatilimi, type OdaKisisi, type OdaKurulumu } from '../../ortak/oda.ts';
import type { Kimlik, Proje } from '../../ortak/proje.ts';
import type { Sonuc } from '../../ortak/sozlesme.ts';
import { aktarAc, cagir, kayitta, odaIsi, odaKarakterleri, odaPenceresiAc, odaPenceresiKapat, odayaBasla, odayiAc, projesi, useArayuz, type OdaPenceresi } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { baglantiSozu, davetKirp, gelmeyen, gitmeyen, kisiHali, odaBasligi, odaDugmesi, odaNotlari, type OdaIsi } from '../mantik/oda.ts';
import { okunacaklar } from '../mantik/paket.ts';
import { KarakterKutusu } from './EkipPaketi.tsx';
import { silTusu } from './Isaretler.tsx';
import { Anahtar, Menu, Simge } from './ortak.tsx';
import '../stil/oda.css';

const { setState: koy } = useArayuz;
const odagiDondur = (): void => { if (!document.activeElement || document.activeElement === document.body) (document.querySelector<HTMLElement>('.odaD') ?? document.querySelector<HTMLElement>('.baslik .mn') ?? document.querySelector<HTMLElement>('.acKatil'))?.focus(); };

const KOPYA_MS = 2500;
function DavetDugmesi({ asil, bitti }: { asil?: boolean; bitti?: (y: Sonuc) => void }) {
  const [hal, halKoy] = useState<'' | 'surer' | 'oldu'>('');
  useEffect(() => { if (hal !== 'oldu') return; const n = setTimeout(() => halKoy(''), KOPYA_MS); return () => clearTimeout(n); }, [hal]);
  const kopyala = async (): Promise<void> => {
    if (hal === 'surer') return;
    halKoy('surer');
    const y = await odaIsi(() => kopru().odaDavetKopyala());
    halKoy(y.tamam ? 'oldu' : '');
    if (bitti) bitti(y); else await cagir(Promise.resolve(y));
  };
  return <button className={asil ? 'dg asil davetD' : 'dg davetD'} data-odak={asil} aria-live="polite" onClick={() => void kopyala()}><Simge ad={hal === 'oldu' ? 'tik' : 'kopyala'} />{hal === 'oldu' ? 'Kopyalandı' : 'Daveti kopyala'}</button>;
}

function Kisi({ k, bagliyim, cikarilir }: { k: OdaKisisi; bagliyim: boolean; cikarilir: boolean }) {
  const bagli = bagliyim && k.bagli;
  return <li>
    <span className={!bagli ? 'nokta' : k.kayitta ? 'nokta kayitta' : 'nokta iyi'} />
    <span className="kisiY"><b className="kirp" title={k.ad}>{k.ad}</b><small className="kirp">{kisiHali(k, bagliyim)}</small></span>
    {!k.yonetmen && k.toplam > 0 && <span className="kisiN">{k.tamam} / {k.toplam}</span>}
    {cikarilir && <Menu ad={`${k.ad}: seçenekler`} simge="uc" sag ogeler={[{ ad: 'Odadan çıkar…', simge: 'cikis', yap: () => odaPenceresiAc({ tur: 'cikar', uye: k.uye, ad: k.ad }) }]} />}
  </li>;
}

const IS_ADI: Record<OdaIsi, string> = { dene: 'Şimdi dene', gonder: 'Kayıtlarımı gönder…', kaldir: 'Odayı kaldır' };
function OdaListesi({ o, p }: { o: OdaDurumu; p: Proje }) {
  const suruyor = useArayuz(s => kayitta(s)), bitti = o.baglanti === 'bitti', bagliyim = o.baglanti === 'bagli', kalan = gitmeyen(o);
  const simdi = (): void => void cagir(kopru().odaSimdi());
  const yap: Record<OdaIsi, () => void> = { dene: simdi, gonder: () => { koy({ odaAcik: false }); aktarAc('donus'); }, kaldir: () => void cagir(kopru().odaAyril()).then(() => requestAnimationFrame(odagiDondur)) };
  return <>
    <header><b>{odaBasligi(o)}</b></header>
    {odaNotlari(o).map(n => <div className={n.uyari ? 'odaN uyari' : 'odaN'} key={n.yazi}><Simge ad={n.uyari ? 'uyar' : 'bilgi'} /><div><p>{n.yazi}</p>
      {n.isler.length > 0 && <div className="dugmeler">{n.isler.filter(i => i !== 'gonder' || paketBagi(p)).map(i => <button key={i} className="dg kck" disabled={suruyor && i === 'gonder'} onClick={yap[i]}>{IS_ADI[i]}</button>)}</div>}</div></div>)}
    {!bitti && <>
      {o.yonetmen && (o.degisiklik > 0 || o.videoDegisti) && <div className="odaI">
        {o.degisiklik > 0 && <button className="dg vurgulu" onClick={simdi}>Oyunculara gönder ({o.degisiklik} replik)</button>}
        {o.videoDegisti && <button className="dg" onClick={() => void cagir(kopru().odaVideoGonder())}>Yeni videoyu gönder</button>}</div>}
      <ul aria-label="Odadakiler">{o.kisiler.map(k => <Kisi key={k.uye} k={k} bagliyim={bagliyim} cikarilir={o.yonetmen && !k.yonetmen && !k.ben && !suruyor} />)}</ul>
      {o.yonetmen ? <footer><DavetDugmesi /><button className="dg duz" disabled={suruyor} onClick={() => odaPenceresiAc({ tur: 'kapat' })}>Odayı kapat…</button></footer>
        : <>{!o.kendiliginden && <div className="odaI"><button className="dg" disabled={!kalan} onClick={simdi}>Kayıtlarımı gönder{kalan > 0 && ` (${kalan})`}</button></div>}
          <div className="odaA"><Anahtar ad="Kayıtlarım kendiliğinden gitsin" acik={o.kendiliginden} koy={v => void cagir(kopru().odaKendiliginden(v))} /></div>
          <footer><button className="dg" disabled={suruyor} onClick={() => odaPenceresiAc({ tur: 'karakterler' })}>Karakterlerim…</button><button className="dg duz" disabled={suruyor} onClick={() => odaPenceresiAc({ tur: 'ayril' })}>Odadan ayrıl…</button></footer></>}
    </>}
  </>;
}

export function OdaDugmesi() {
  const o = useArayuz(s => s.oda), p = useArayuz(projesi), acik = useArayuz(s => s.odaAcik), suruyor = useArayuz(s => kayitta(s)), kok = useRef<HTMLDivElement>(null), liste = useRef<HTMLElement>(null);
  useEffect(() => { if (suruyor) koy({ odaAcik: false }); }, [suruyor]);
  useEffect(() => {
    if (!acik) return;
    liste.current?.focus();
    const disari = (e: PointerEvent): void => { if (!kok.current?.contains(e.target as Node)) koy({ odaAcik: false }); };
    const esc = (e: KeyboardEvent): void => { if (e.key !== 'Escape' || kok.current?.querySelector('.menu')) return; e.preventDefault(); e.stopPropagation(); koy({ odaAcik: false }); kok.current?.querySelector<HTMLElement>('.odaD')?.focus(); };
    addEventListener('pointerdown', disari, true); addEventListener('keydown', esc, true);
    return () => { removeEventListener('pointerdown', disari, true); removeEventListener('keydown', esc, true); };
  }, [acik]);
  if (!o || !p) return null;
  const { yazi, renk } = odaDugmesi(o);
  return <div className="odaK" ref={kok}>
    <button className="odaD" aria-haspopup="dialog" aria-expanded={acik} title={yazi} onClick={() => koy({ odaAcik: !acik })}><span className={`nokta ${renk}`} /><span className="kirp">{yazi}</span></button>
    <span className="yalnizSes" role="status">{baglantiSozu(o)}</span>
    {acik && <section className="isaretL odaL" ref={liste} role="dialog" aria-label="Oda" tabIndex={-1} onKeyDown={e => silTusu(e)}><OdaListesi o={o} p={p} /></section>}
  </div>;
}

function Pencere({ baslik, sinif = '', surer, hata, children, alt }: { baslik: string; sinif?: string; surer: string | null; hata: string | null; children: ReactNode; alt: ReactNode }) {
  const d = useRef<HTMLDialogElement>(null), surerR = useRef(surer);
  useEffect(() => { d.current?.showModal(); }, []);
  useEffect(() => { d.current?.querySelector<HTMLElement>('[data-odak=true]')?.focus(); }, [baslik]);
  useEffect(() => { if (surerR.current && !surer && document.activeElement === document.body) d.current?.querySelector<HTMLElement>('[data-odak=true]')?.focus(); surerR.current = surer; }, [surer]);
  useEffect(() => { d.current?.setAttribute('closedby', surer ? 'none' : 'closerequest'); }, [surer]);
  return <dialog className={`pencere odaP ${sinif}`} ref={d} aria-label={baslik} onClose={() => { if (surerR.current) d.current?.showModal(); else odaPenceresiKapat(); }} onCancel={e => { if (surer) e.preventDefault(); }}>
    <header><h2>{baslik}</h2><button className="dg kare duz" type="button" aria-label="Kapat" title="Kapat" disabled={!!surer} onClick={() => d.current?.close()}><Simge ad="kapat" /></button></header>
    <div className="ic">{children}</div>
    <footer onKeyDown={e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }}>{hata && !surer ? <p className="es odaH" role="alert"><Simge ad="uyar" /><span>{hata}</span></p> : <span className="es s2 k" role="status">{surer}</span>}{alt}</footer>
  </dialog>;
}
const Vazgec = ({ kapali, odak }: { kapali: boolean; odak?: boolean }) => <button className="dg" type="button" data-odak={odak} disabled={kapali} onClick={odaPenceresiKapat}>Vazgeç</button>;

function useIs(): { surer: string | null; hata: string | null; hataKoy: (h: string | null) => void; yap: <T>(yazi: string, is: () => Promise<Sonuc<T>>) => Promise<Sonuc<T>> } {
  const [surer, surerKoy] = useState<string | null>(null), [hata, hataKoy] = useState<string | null>(null);
  return { surer, hata, hataKoy, yap: async (yazi, is) => { hataKoy(null); surerKoy(yazi); const y = await odaIsi(is); surerKoy(null); if (!y.tamam) hataKoy(y.ileti || null); return y; } };
}

const AdKutusu = ({ ad, koy, kapali, odak }: { ad: string; koy: (v: string) => void; kapali: boolean; odak: boolean }) => <label className="odaS"><span>Adın</span><input type="text" value={ad} maxLength={ODA_SINIR.ad} disabled={kapali} spellCheck={false} data-odak={odak} onChange={e => koy(e.target.value)} /></label>;

function OdaAc() {
  const s = useIs(), [k, kKoy] = useState<OdaKurulumu | null>(null), [ad, adKoy] = useState(''), [video, videoKoy] = useState(true), [kod, kodKoy] = useState(''), [kodSor, kodSorKoy] = useState<'' | 'gerek' | 'olur'>(''), [acildi, acildiKoy] = useState(false);
  useEffect(() => { let iptal = false; void cagir(kopru().odaKurulumu()).then(y => { if (iptal) return; if (!y) return odaPenceresiKapat(); kKoy(y); adKoy(y.ad); if (y.sunucu === null) kodSorKoy('gerek'); }); return () => { iptal = true; }; }, []);
  if (!k) return null;
  const hazir = ad.trim() !== '' && (kodSor !== 'gerek' || kod.trim() !== ''), kapali = s.surer !== null;
  const ac = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!hazir || kapali) return;
    const y = await s.yap('Oda açılıyor…', () => odayiAc({ ad: ad.trim(), video: k.video && video, sunucuKodu: kodSor && kod.trim() || null }));
    if (y.tamam) acildiKoy(true); else if (y.kod === 'yetki' || y.kod === 'kodBozuk') kodSorKoy('gerek'); else if (y.kod === 'ulasilamadi' && !kodSor) kodSorKoy('olur');
  };
  if (acildi) return <Pencere baslik="Oda açık" surer={null} hata={s.hata} alt={<button className="dg" onClick={odaPenceresiKapat}>Kapat</button>}>
    <div className="odaO"><DavetDugmesi asil bitti={y => s.hataKoy(y.tamam ? null : y.ileti)} /><p>WhatsApp grubuna yapıştır. Herkes aynı davetle girer.</p></div>
    <p className="s2">Bu odayı yalnız bu bilgisayardan yönetebilirsin.</p>
  </Pencere>;
  return <Pencere baslik="Oda aç" surer={s.surer} hata={s.hata} alt={<><Vazgec kapali={kapali} /><button className="dg asil" form="odaAc" disabled={!hazir || kapali}>Odayı aç</button></>}>
    <p>Ekibin kayıtları sana kendiliğinden gelir. Yaptığın değişiklikler onlara gider.</p>
    <form id="odaAc" className="odaF" onSubmit={e => void ac(e)}>
      <AdKutusu ad={ad} koy={adKoy} kapali={kapali} odak />
      {kodSor && <label className="odaS"><span>Sunucu kodu</span><input type="text" value={kod} maxLength={ODA_SINIR.sunucuKodu} disabled={kapali} spellCheck={false} onChange={e => kodKoy(e.target.value)} /><small>{kodSor === 'olur' ? 'Sunucu değiştiyse yeni kodu yapıştır, değişmediyse boş bırak.' : 'Sunucuyu kurunca çıkan metni bir kez yapıştır.'}</small></label>}
      {k.video && <div><Anahtar ad="Videoyu da gönder" acik={video} kapali={kapali} koy={videoKoy} />
        {k.videoUyarisi && <p className={video ? 'odaU' : 'odaU soluk'}><Simge ad="uyar" /><span>Videonun içinde bir klasör yolu yazılı, bilgisayarındaki kullanıcı adın görünebilir.</span></p>}</div>}
    </form>
  </Pencere>;
}

const DAVET_EKSIK = 'Davet eksik kopyalanmış. İletinin tamamını kopyalayıp yeniden yapıştır.', YENI_DAVET = new Set(['katilimKapali', 'yok', 'davetBozuk', 'benim']);
function Katil() {
  const s = useIs(), [ad, adKoy] = useState(''), [davet, davetKoy] = useState<DavetBilgisi | null>(null), [panodan, panodanKoy] = useState(false), [metin, metinKoy] = useState(''), [hazir, hazirKoy] = useState(false), [oda, odaKoy] = useState<OdaKatilimi | null>(null), [secili, seciliKoy] = useState<ReadonlySet<Kimlik>>(new Set()), okuma = useRef(0), kapali = s.surer !== null;
  const oku = async (m: string | null, soyle: boolean): Promise<DavetBilgisi | null> => {
    const no = ++okuma.current, y = await odaIsi(() => kopru().odaDavetOku(m));
    if (no !== okuma.current) return null;
    davetKoy(y.tamam ? y.deger : null);
    if (y.tamam) panodanKoy(m === null);
    s.hataKoy(y.tamam ? null : y.kod === 'davetYok' ? (soyle ? DAVET_EKSIK : null) : soyle || m === null ? y.ileti : null);
    return y.tamam ? y.deger : null;
  };
  useEffect(() => { let iptal = false; void Promise.all([oku(null, false), odaIsi(() => kopru().odaKurulumu())]).then(([, k]) => { if (iptal) return; if (k.tamam) adKoy(k.deger.ad); hazirKoy(true); }); return () => { iptal = true; }; }, []);
  if (!hazir) return null;
  const katil = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (kapali || !ad.trim()) return;
    const d = davet ?? await oku(metin, true);
    if (!d) return;
    const y = await s.yap('Bağlanılıyor…', () => kopru().odaKatil(d.davet, ad.trim()));
    if (y.tamam) { odaKoy(y.deger); seciliKoy(new Set(y.deger.karakterler.length === 1 ? y.deger.karakterler.map(k => k.id) : y.deger.secili.filter(id => y.deger.karakterler.some(k => k.id === id)))); }
    else if (YENI_DAVET.has(y.kod)) { davetKoy(null); panodanKoy(false); metinKoy(''); }
  };
  const basla = async (): Promise<void> => { const y = await s.yap('Proje açılıyor…', () => odayaBasla([...secili])); if (y.tamam) odaPenceresiKapat(); };
  if (oda) return <Pencere baslik="Hangi karakterleri okuyorsun?" surer={s.surer} hata={s.hata} alt={<button className="dg asil" data-odak={oda.karakterler.length === 1} disabled={kapali || !secili.size} onClick={() => void basla()}>Başla</button>}>
    <p className="paketAd">{oda.proje}</p>
    <KarakterKutusu l={oda.karakterler} secili={secili} koy={seciliKoy} kapali={kapali} odak />
  </Pencere>;
  const yapistir = (e: ClipboardEvent<HTMLTextAreaElement>): void => { const m = e.clipboardData.getData('text'); if (!m || (metin.trim() && metin.length + m.length <= ODA_SINIR.davet)) return; e.preventDefault(); const y = davetKirp(m); metinKoy(y); void oku(y, true); };
  return <Pencere baslik="Odaya katıl" surer={s.surer} hata={s.hata} alt={<><Vazgec kapali={kapali} /><button className="dg asil" form="odaKatil" disabled={kapali || !ad.trim() || !(davet || metin.trim())}>Katıl</button></>}>
    <form id="odaKatil" className="odaF" onSubmit={e => void katil(e)}>
      <div className="odaE">{davet && panodan ? <p className="iyi"><Simge ad="tik" /><span>Kopyaladığın davet bulundu.</span></p>
        : <><label className="odaS"><span>Daveti yapıştır</span><textarea rows={3} value={metin} maxLength={ODA_SINIR.davet} disabled={kapali} spellCheck={false} data-odak={!davet} onPaste={yapistir} onChange={e => { metinKoy(e.target.value); void oku(e.target.value, false); }} /></label><button className="dg" type="button" disabled={kapali} onClick={() => void oku(null, true)}>Yapıştır</button></>}</div>
      <AdKutusu ad={ad} koy={adKoy} kapali={kapali} odak={!!davet} />
      <p className={davet ? 's2 odaB' : 's2 odaB yok'}><b>Sunucu: {davet?.sunucu}</b><br />Kayıtların bu sunucudan geçer. Yalnız tanıdığın birinin davetiyle katıl.</p>
    </form>
  </Pencere>;
}

function Karakterlerim({ o, p }: { o: OdaDurumu; p: Proje }) {
  const s = useIs(), l = okunacaklar(p).map(({ karakter: { id, ad, renk }, replik }) => ({ id, ad, renk, replik })), [secili, seciliKoy] = useState<ReadonlySet<Kimlik>>(() => new Set(l.length === 1 ? [l[0]!.id] : (o.kisiler.find(k => k.ben)?.karakterler ?? []).filter(id => l.some(k => k.id === id)))), kapali = s.surer !== null;
  const kaydet = async (): Promise<void> => { const y = await s.yap('Proje güncelleniyor…', () => odaKarakterleri([...secili])); if (y.tamam) odaPenceresiKapat(); };
  return <Pencere baslik="Hangi karakterleri okuyorsun?" surer={s.surer} hata={s.hata} alt={<><Vazgec kapali={kapali} /><button className="dg asil" data-odak={l.length === 1} disabled={kapali || !secili.size} onClick={() => void kaydet()}>Kaydet</button></>}>
    <KarakterKutusu l={l} secili={secili} koy={seciliKoy} kapali={kapali} odak />
  </Pencere>;
}

function soru(w: OdaPenceresi, o: OdaDurumu): { baslik: string; yazi: string; ek: string | null; dugme: string; is: () => Promise<Sonuc> } | null {
  switch (w.tur) {
    case 'cikar': return { baslik: `${w.ad} odadan çıkarılsın mı?`, yazi: 'Yeni değişiklikler ona gitmez, eski davet çalışmaz olur. Gelen kayıtları sende kalır. Bilgisayarındaki video ve metinler silinmez.', ek: null, dugme: 'Çıkar', is: () => kopru().odaCikar(w.uye) };
    case 'kapat': { const n = gelmeyen(o); return { baslik: 'Oda kapansın mı?', yazi: 'Sunucudaki dosyalar silinir. Projen ve gelen kayıtlar olduğu gibi durur.', ek: n ? `${n} kayıt daha gelmedi; oyuncularda kalır, paketle gönderebilirler.` : null, dugme: 'Odayı kapat', is: () => kopru().odaKapat() }; }
    case 'ayril': { const n = gitmeyen(o); return { baslik: 'Odadan ayrılınsın mı?', yazi: 'Projen ve kayıtların duruyor. Yeni değişiklikler gelmez.', ek: n ? `${n} kaydın daha gitmedi.` : null, dugme: 'Ayrıl', is: () => kopru().odaAyril() }; }
    default: return null;
  }
}
function OdaSorusu({ w, o }: { w: OdaPenceresi; o: OdaDurumu }) {
  const s = useIs(), m = soru(w, o), kapali = s.surer !== null;
  if (!m) return null;
  const yap = async (): Promise<void> => { const y = await s.yap('Bağlanılıyor…', m.is); if (y.tamam) odaPenceresiKapat(); };
  return <Pencere baslik={m.baslik} sinif="odaSoru" surer={s.surer} hata={s.hata} alt={<><Vazgec kapali={kapali} odak /><button className="dg asil" disabled={kapali} onClick={e => { if (e.detail < 2) void yap(); }}>{m.dugme}</button></>}>
    <p>{m.yazi}</p>{m.ek && <p className="odaU"><Simge ad="uyar" /><span>{m.ek}</span></p>}
  </Pencere>;
}

export function OdaPencereleri() {
  const w = useArayuz(s => s.odaPencere), o = useArayuz(s => s.oda), p = useArayuz(projesi), once = useRef(false);
  useEffect(() => { if (once.current && !w) requestAnimationFrame(odagiDondur); once.current = w !== null; }, [w]);
  if (!w) return null;
  if (w.tur === 'katil') return <Katil />;
  if (w.tur === 'ac') return p && <OdaAc />;
  if (!o || !p) return null;
  return w.tur === 'karakterler' ? <Karakterlerim o={o} p={p} /> : <OdaSorusu w={w} o={o} />;
}
