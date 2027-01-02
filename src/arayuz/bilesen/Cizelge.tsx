import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE } from 'react';
import type { Islem } from '../../ortak/sozlesme.ts';
import type { Alim, Iz, Kimlik, Klip, Proje } from '../../ortak/proje.ts';
import { bolunebilir, isaretDegistir, isaretEkle, izDegistir, izEkle, klipBol, klipFade, klipKirp, klipTasi, klipTasiYeniIze, alimGorunumu, alimSec, altindakiEskiler, replikKlipleri, uygula } from '../../cekirdek/islemler.ts';
import { alimDinle, boyKoy, cal, canli, donguCiz, donguSimdi, dur, gorunenUzunluk, gorunumKoy, imleceGit, isaretSec, imlecKoy, imlecSuruk, imleciGoster, islemBekliyor, islemUygula, izBoyKoy, izinKaydi, kayitta, klibeOdaklan, konumSimdi, odak, proje, projesi, secimiKaldir, suruk, tepeAdimi, repligiBirak, yaziKutusunuBirak, tercihKoy, useArayuz, uyar } from '../durum.ts';
import { kaydir, kis, ornekte, pikselde, sigdir, yakinlastir } from '../mantik/gorunum.ts';
import { ISARET_BOY, isaretBul } from '../mantik/isaret.ts';
import { alimlari, hedefBul, karakteri, kullanilan, replikAdi, repligiCalan, videoKaymasi } from '../mantik/replik.ts';
import { AkanImlec, CanliDalga, kayitIlki } from '../mantik/serit.ts';
import { bolmeEngeli, KENARDAN_KESILMEZ, klipBul, secimTikla, tasimaFarki, yapis, type Yer } from '../mantik/secim.ts';
import { IZ_BOY, izSirasi, izYerleri } from '../mantik/yerlesim.ts';
import { surguden, surguye } from '../mantik/seviye.ts';
import { dbYaz, saatYaz, sayiYaz, tarihYaz } from '../mantik/yazim.ts';
import { cekilenFade, FADE_ADI, FADE_ESIK, sureYaz, TUTAMAC, tutamaclar, tutulanKenar, type FadeKenari, type Tutamaclar } from '../mantik/yumusak.ts';
import { AdKutusu } from './Isaretler.tsx';
import { CETVEL, KLIP_BASLIK, ROZET_GENIS, cizelgeCiz, cizelgeIsaretleri, type CanliKlip } from './cizim.ts';
import { Ayrac, degisken, Simge, Surgu, tuvalHazirla, useBoy, useHerKare } from './ortak.tsx';
import { Pan } from './Pan.tsx';
import { MikrofonTekerlegi } from './Tekerlek.tsx';
import { tepeHabercisi } from './tepeler.ts';

const { getState: al, setState: koy } = useArayuz;
const izleme = { gorunurdu: true };
const gorunurMu = (): boolean => { const s = al(), x = pikselde(s.gorunum, konumSimdi()); return x >= 0 && x <= s.en; };
export const elleKaydi = (): void => { izleme.gorunurdu = gorunurMu(); };

const KAT_BOY = 44;
let altindaMi: ((x: number, y: number) => boolean) | null = null;
export const izlerinAltinda = (x: number, y: number): boolean => altindaMi?.(x, y) ?? false;

const IzBasligi = memo(function IzBasligi({ p, z, ust, boy, hedef }: { p: Proje; z: Iz; ust: number; boy: number; hedef: boolean }) {
  const [yaz, yazKoy] = useState(false);
  const degis = (a: Partial<Iz>, ad: string): void => void islemUygula(izDegistir(proje() ?? p, z.id, a, ad));
  const bitir = (ad: string): void => { yazKoy(false); const t = ad.trim(); if (t && t !== z.ad) degis({ ad: t.slice(0, 80) }, 'İz adı'); };
  const kayitli = useArayuz(s => s.kayitIz === z.id), secili = useArayuz(s => s.seciliIz === z.id), kapali = useArayuz(s => kayitta(s) || !!s.durum?.salt);
  const sec = (e: PE): void => { if (!(e.target as Element).closest('.harf,input,.ayrac,.pan,.tekerlek') && !kayitta()) { yaziKutusunuBirak(); koy({ seciliIz: z.id, secili: new Set(), seciliIsaret: null }); } };
  return <div className={`izB ${kayitli ? 'kayitli' : ''} ${secili ? 'secili' : ''} ${boy < 74 ? 'alcak' : ''}`} onPointerDown={sec} style={degisken({ '--ust': `${ust}px`, '--boy': `${boy}px`, '--renk': z.renk })}>
    <span className="renkSerit" />{hedef && <MikrofonTekerlegi />}
    <div className="ust">
      {yaz && !kapali ? <input type="text" autoFocus defaultValue={z.ad} maxLength={80} aria-label="İz adı" onFocus={e => e.target.select()} onBlur={e => bitir(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') bitir(e.currentTarget.value); if (e.ctrlKey && !e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); bitir(e.currentTarget.value); } if (e.key === 'Escape') { e.stopPropagation(); yazKoy(false); } }} />
        : <button className="ad kirp" disabled={kapali} title={kapali ? z.ad : `${z.ad}. Çift tık: adını değiştir`} onDoubleClick={() => yazKoy(true)} onKeyDown={e => { if (e.key === 'F2' || e.key === 'Enter') { e.preventDefault(); yazKoy(true); } }}>{z.ad}</button>}
      <button className="harf m" aria-pressed={z.sustur} disabled={kapali} title="Bu izi sustur" aria-label={`${z.ad}: sustur`} onClick={() => degis({ sustur: !z.sustur }, z.sustur ? 'İzin sesini aç' : 'İzi sustur')}><span className="uzunY">Sustur</span><span className="kisaY">M</span></button>
      <button className="harf s" aria-pressed={z.solo} disabled={kapali} title="Yalnız bunu dinle" aria-label={`${z.ad}: solo`} onClick={() => degis({ solo: !z.solo }, 'Solo')}><span className="uzunY">Solo</span><span className="kisaY">S</span></button>
      {z.rol !== 'kilavuz' && <button className="harf r" aria-pressed={kayitli} disabled={kapali} title={kayitli ? 'Kayıt bu ize gidiyor. Kapatmak için tıkla' : 'Bu ize kaydet'} aria-label={`${z.ad}: bu ize kaydet`} onClick={() => izinKaydi(z.id)}><i />R</button>}
    </div>
    <div className="alt"><Surgu kapali={kapali} etiket={`${z.ad} ses düzeyi`} deger={surguye(z.kazanc)} sifir={75} yaz={x => dbYaz(surguden(x))} bitince={x => degis({ kazanc: surguden(x) }, 'İz ses düzeyi')} />
      <Pan kapali={kapali} etiket={`${z.ad} sağ sol yeri`} deger={z.pan} bitince={pan => degis({ pan }, 'İzin sağ sol yeri')} /></div>
    <Ayrac ad={`${z.ad} izinin yüksekliği`} eksen="y" taraf="once" sinif="izA" enAz={IZ_BOY[0]} enCok={IZ_BOY[1]} istenen={al().izBoylari[z.id]} olc={() => boy} koy={(x, y) => izBoyKoy(z.id, x, y)} />
  </div>;
});

function KatBasligi({ p, a, no, kul, ust, sec }: { p: Proje; a: Alim; no: number; kul: boolean; ust: number; sec: () => void }) {
  const dinlenen = useArayuz(s => s.dinlenen === a.id), kapali = useArayuz(s => kayitta(s)), zaman = p.medya.find(m => m.id === a.hamMedya)?.kayit?.zaman;
  return <div className={kul ? 'alimKat secili' : 'alimKat'} style={degisken({ '--ust': `${ust}px`, '--boy': `${KAT_BOY}px` })}>
    <span className="alimS" title={zaman ? `${no}. tekrar, ${tarihYaz(zaman)}` : `${no}. tekrar`}><b>{no}. tekrar</b>{zaman && <small>{saatYaz(zaman)}</small>}</span>
    <button className="dg kare" disabled={kapali} aria-pressed={dinlenen} title={dinlenen ? 'Durdur' : 'Dinle. Çizelge değişmez.'} aria-label={`${no}. tekrar: ${dinlenen ? 'durdur' : 'dinle'}`} onClick={() => void alimDinle(a.id)}><Simge ad={dinlenen ? 'dur' : 'cal'} /></button>
    {kul ? <span className="kul" title="Kullanılıyor"><Simge ad="tik" /><span>Kullanılıyor</span></span> : <button className="dg kck" disabled={kapali} title={`Çizelgede ${no}. tekrarı kullan`} onClick={sec}>Kullan</button>}
  </div>;
}

type Suruk =
  | { tur: 'imlec'; caliyordu: boolean; x: number; oynadi: boolean } | { tur: 'kay'; x: number; y: number } | { tur: 'bosluk'; x: number } | { tur: 'bolge'; x: number; t0: number; oynadi: boolean }
  | { tur: 'isaret'; p0: Proje; id: Kimlik; x: number; t0: number; basladi: boolean; islem: Islem | null }
  | { tur: 'fade'; kenar: FadeKenari; p0: Proje; id: Kimlik; x: number; t0: number; ilk: number; basladi: boolean; islem: Islem | null }
  | { tur: 'klip'; yer: Yer; p0: Proje; id: Kimlik; ids: Kimlik[]; x: number; y: number; t0: number; basladi: boolean; tekSec: boolean; tavan: number; islem: Islem | null };
const onizler = (d: Suruk | null): d is Extract<Suruk, { islem: unknown }> => d?.tur === 'klip' || d?.tur === 'isaret' || d?.tur === 'fade';
const fadeBoyu = (k: Klip, kenar: FadeKenari): number => (kenar === 'giris' ? k.girisFade : k.cikisFade)?.uzunluk ?? 0;

export function alimRozetleri(p: Proje | null | undefined): Map<Kimlik, { replik: Kimlik; sayi: number }> {
  const c = new Map<Kimlik, { replik: Kimlik; sayi: number }>(), sayi = new Map<Kimlik, number>();
  for (const a of p?.alimlar ?? []) if (a.replik && !a.copte) sayi.set(a.replik, (sayi.get(a.replik) ?? 0) + 1);
  for (const [r, n] of sayi) { const l = n > 1 ? replikKlipleri(p!, r) : []; if (l.length) c.set(l.reduce((a, b) => (b.uzunluk > a.uzunluk ? b : a)).id, { replik: r, sayi: n }); }
  return c;
}
function ortenKlipler(p: Proje | null | undefined): Map<Kimlik, Kimlik[]> {
  const c = new Map<Kimlik, Kimlik[]>(), aday = new Set<Klip>();
  for (const z of p?.izler ?? []) {
    const l = p!.klipler.filter(k => k.iz === z.id && !k.sustur).sort((a, b) => a.bas - b.bas);
    l.forEach((k, i) => { for (let j = i + 1; j < l.length && l[j]!.bas < k.bas + k.uzunluk; j++) aday.add(k).add(l[j]!); });
  }
  for (const k of aday) { const alt = altindakiEskiler(p!, k).map(q => q.id); if (alt.length) c.set(k.id, alt); }
  return c;
}

export function Cizelge({ baslikEn }: { baslikEn: { enAz: number; enCok: number; istenen: number | undefined } }) {
  const p = useArayuz(projesi)!, asil = useArayuz(s => s.durum?.proje), g = useArayuz(s => s.gorunum), secili = useArayuz(s => s.secili), izBoy = useArayuz(s => s.izBoy), ozel = useArayuz(s => s.izBoylari), dikey = useArayuz(s => s.dikey), arac = useArayuz(s => s.arac), kayit = useArayuz(s => s.kayit), acik = useArayuz(s => s.acikAlimlar), dalga = useRef(new CanliDalga()), akan = useRef(new AkanImlec());
  const alan = useRef<HTMLDivElement>(null), tuval = useRef<HTMLCanvasElement>(null), imlec = useRef<HTMLDivElement>(null), kesC = useRef<HTMLDivElement>(null), kay = useRef<HTMLDivElement>(null), bant = useRef<HTMLDivElement>(null);
  const [en, boy] = useBoy(alan), kirli = useRef(true), tut = useRef<Suruk | null>(null), cizgi = useRef<number | null>(null), son = useRef({ x: 0, y: 0, ctrl: false }), [isaretci, isaretciKoy] = useState(''), [tasiniyor, tasiniyorKoy] = useState(false);
  const [ustunde, ustundeKoy] = useState<Kimlik | null>(null), [fade, fadeKoy] = useState<{ id: Kimlik; kenar: FadeKenari; cekiliyor: boolean } | null>(null), salt = useArayuz(s => !!s.durum?.salt);
  const seciliIsaret = useArayuz(s => s.seciliIsaret), [adlanan, adlananKoy] = useState<Kimlik | null>(null), tavan = CETVEL + (p.isaretler.length ? ISARET_BOY : 0);
  const adlananVar = adlanan !== null && kayit.durum === 'yok' && p.isaretler.some(q => q.id === adlanan);
  useEffect(() => { if (adlanan !== null && !adlananVar) adlananKoy(null); }, [adlanan, adlananVar]);
  const katlar = useMemo(() => {
    const r = asil?.replikler.find(q => q.id === acik), iz = asil && r && repligiCalan(asil, r)?.iz, l = asil && r ? alimlari(asil, r) : [];
    return !asil || !r || !iz || !l.length ? null : { r, iz, boy: l.length * KAT_BOY, renk: karakteri(asil, r)?.renk ?? '#7F8A8E', kul: kullanilan(asil, r), l: l.map((a, i) => ({ a, no: i + 1, klip: alimGorunumu(asil, a) })).reverse() };
  }, [asil, acik]);
  const rozetler = useMemo(() => alimRozetleri(asil), [asil]), koseler = useMemo(() => ortenKlipler(asil), [asil]);
  const yer = useMemo(() => izYerleri(p.izler, izBoy, ozel, katlar), [p.izler, izBoy, ozel, katlar]), suruyor = kayit.durum !== 'yok', yeniIzde = suruyor && !p.izler.some(z => z.id === kayit.iz);
  const icBoy = Math.max(0, boy - tavan), tumBoy = yer.toplam + 24 + (yeniIzde || tasiniyor ? izBoy : 0), enDikey = Math.max(0, tumBoy - icBoy), asilIzler = useMemo(() => new Set(asil?.izler.map(z => z.id)), [asil]);

  const replik = useArayuz(s => s.replik), kayitIz = useArayuz(s => s.kayitIz), hedefIz = useMemo(() => suruyor ? kayit.iz : hedefBul(p, replik, kayitIz).iz?.id ?? null, [p, replik, kayitIz, suruyor, kayit.iz]);
  const katIz = katlar ? p.izler.findIndex(z => z.id === katlar.iz) : -1, katKok = katIz < 0 ? 0 : yer.ust[katIz]! + yer.boy[katIz]!;
  const klipYeri = (k: Klip): { a: number; b: number; ust: number; boy: number } | null => { const i = p.izler.findIndex(z => z.id === k.iz), a = pikselde(g, k.bas), b = pikselde(g, k.bas + k.uzunluk); return i < 0 || b < 24 || a > en - 24 ? null : { a, b, ust: tavan + yer.ust[i]! - dikey + 2, boy: yer.boy[i]! - 5 }; };
  const fadeOlur = arac === 'sec' && !suruyor && !salt, tutamacli = useMemo(() => new Set(!fadeOlur ? [] : p.klipler.filter(k => k.kilit !== 'tam' && (k.id === ustunde || secili.has(k.id))).map(k => k.id)), [fadeOlur, p.klipler, ustunde, secili]);
  const tutamac = (k: Klip): Tutamaclar | null => { const i = p.izler.findIndex(z => z.id === k.iz), s = al(); return i < 0 || !fadeOlur || k.kilit === 'tam' ? null : tutamaclar(k, pikselde(s.gorunum, k.bas), pikselde(s.gorunum, k.bas + k.uzunluk), tavan + yer.ust[i]! - s.dikey + 2 + KLIP_BASLIK, yer.boy[i]! - 5 - KLIP_BASLIK, s.gorunum.sik); };
  const tutulan = (h: { klip: Klip; yer: Yer } | null | undefined, x: number, y: number): FadeKenari | null => h?.yer === 'govde' ? tutulanKenar(tutamac(h.klip), x, y) : null;
  const fadeGoster = (f: { id: Kimlik; kenar: FadeKenari; cekiliyor: boolean } | null): void => fadeKoy(e => e?.id === f?.id && e?.kenar === f?.kenar && e?.cekiliyor === f?.cekiliyor ? e : f);

  useLayoutEffect(() => { if (en) koy({ en }); }, [en]);
  useEffect(() => { if (!en) return; gorunumKoy(al().gorunum); if (odak.klip) { klibeOdaklan(odak.klip); odak.klip = null; } }, [en]);
  useEffect(() => { kirli.current = true; });
  useEffect(() => { tepeHabercisi(() => { kirli.current = true; }); return () => tepeHabercisi(null); }, []);
  useEffect(() => { if (dikey > enDikey) koy({ dikey: enDikey }); }, [dikey, enDikey]);
  useEffect(() => { const k = kay.current; if (k && Math.abs(k.scrollTop - dikey) > 1) k.scrollTop = dikey; }, [dikey, tumBoy]);
  useEffect(() => {
    if (!suruyor || !icBoy) return;
    const i = p.izler.findIndex(z => z.id === kayit.iz), ust = i < 0 ? yer.toplam : yer.ust[i]!, b = i < 0 ? izBoy : yer.boy[i]!, d = al().dikey;
    if (ust < d) koy({ dikey: ust }); else if (ust + b > d + icBoy) koy({ dikey: Math.min(enDikey, Math.max(0, ust + b - icBoy + 8)) });
  }, [suruyor, icBoy]);

  useEffect(() => {
    const i = p.izler.findIndex(z => z.id === katlar?.iz);
    if (i < 0 || !icBoy) return;
    const d = al().dikey, alt = yer.ust[i]! + yer.boy[i]! + yer.alt[i]!;
    if (alt > d + icBoy) koy({ dikey: Math.min(enDikey, yer.ust[i]!, alt - icBoy + 8) });
  }, [acik, katlar?.l.length]);
  useEffect(() => {
    altindaMi = (x, y) => { const r = alan.current?.parentElement?.getBoundingClientRect(); return !!r && x >= r.left && x <= r.right && y <= r.bottom && y - r.top - tavan + al().dikey >= yer.toplam; };
    return () => { altindaMi = null; };
  }, [yer, tavan]);

  useEffect(() => {
    const e = alan.current;
    if (!e) return;
    const teker = (o: WheelEvent): void => {
      o.preventDefault();
      const s = al(), q = proje(), kat = o.deltaMode === 1 ? 33 : o.deltaMode === 2 ? 400 : 1, dy = o.deltaY * kat, dx = o.deltaX * kat, d = dy || dx, r = e.getBoundingClientRect(), x = o.clientX - r.left, y = o.clientY - r.top - tavan, uz = gorunenUzunluk();
      if (!q) return;
      if (o.ctrlKey) {
        const yeni = Math.round(kis(s.izBoy * Math.exp(-d * 0.0015), IZ_BOY[0], IZ_BOY[1])), k = yeni / s.izBoy;
        if (yeni !== s.izBoy) {
          const izBoylari = { ...s.izBoylari };
          for (const z of q.izler) if (izBoylari[z.id] !== undefined) izBoylari[z.id] = kis(Math.round(izBoylari[z.id]! * k), IZ_BOY[0], IZ_BOY[1]);
          const yy = izYerleri(q.izler, yeni, izBoylari, katlar).toplam;
          tercihKoy({ izBoy: yeni, izBoylari }); koy({ dikey: Math.max(0, Math.round((s.dikey + y) * (yer.toplam ? yy / yer.toplam : 1) - y)) });
        }
      } else if (o.altKey) dikeyKoy(s.dikey + d);
      else if (o.shiftKey || Math.abs(dx) > Math.abs(dy)) koy({ gorunum: kaydir(s.gorunum, d, uz, s.en, q.oran) });
      else koy({ gorunum: yakinlastir(s.gorunum, x, Math.exp(-dy * 0.0022), uz, s.en, q.oran) });
      elleKaydi();
    };
    e.addEventListener('wheel', teker, { passive: false });
    return () => e.removeEventListener('wheel', teker);
  });
  const dikeyKoy = (y: number): void => koy({ dikey: kis(Math.round(y), 0, enDikey) });

  const yeri = (e: { clientX: number; clientY: number }): { x: number; y: number } => { const r = alan.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const isabet = (x: number, y: number) => {
    if (y < tavan) return null;
    const i = izSirasi(yer, y - tavan, dikey), z = p.izler[i];
    if (z && y - tavan + dikey >= yer.ust[i]! + yer.boy[i]!) return { i, kat: true, bulunan: null };
    return z ? { i, kat: false, bulunan: klipBul(p, z.id, al().gorunum, x, al().arac === 'sec' ? secili : new Set()) } : null;
  };

  const isaretteki = (x: number, y: number) => y >= CETVEL && y < tavan ? isaretBul(cizelgeIsaretleri(p.isaretler, al().gorunum, en), x) : null;
  const ciftTik = (e: { clientX: number; clientY: number; target: EventTarget }): void => {
    const { x, y } = yeri(e), i = isaretteki(x, y);
    if (e.target instanceof HTMLInputElement || kayitta() || al().durum?.salt || y < CETVEL || y >= tavan) return;
    if (i) adlananKoy(i.id); else void islemUygula(isaretEkle(p, ornekte(al().gorunum, x)));
  };

  const bas = (e: PE): void => {
    const bakilan = al().gorunum;
    yaziKutusunuBirak();
    if (al().gorunum !== bakilan && !kayitta()) koy({ gorunum: bakilan });
    const { x, y } = yeri(e), s = al(), isaret = isaretteki(x, y);
    if (tut.current) birak(true);
    son.current = { x, y, ctrl: e.ctrlKey || e.shiftKey };
    if (e.button === 1) { e.preventDefault(); tut.current = { tur: 'kay', x, y }; }
    else if (e.button !== 0 || kayitta(s)) return;
    else if (isaret) {
      isaretSec(isaret);
      tut.current = { tur: 'isaret', p0: p, id: isaret.id, x, t0: s.gorunum.bas + x * s.gorunum.sik, basladi: false, islem: null };
    }
    else if (y < tavan && e.shiftKey) tut.current = { tur: 'bolge', x, t0: ornekte(s.gorunum, x), oynadi: false };
    else if (y < tavan) {
      tut.current = { tur: 'imlec', caliyordu: s.caliyor, x, oynadi: false };
      if (s.caliyor) dur();
      imleceGit(ornekte(s.gorunum, x));
    } else {
      const h = isabet(x, y), k = h?.bulunan;
      if (!h || !k) { tut.current = { tur: 'bosluk', x }; if (!h?.kat && s.arac === 'sec' && !(e.ctrlKey || e.shiftKey)) secimiKaldir(); }
      else if (s.arac === 'kes') { const nokta = kesYeri(x, k.klip), engel = bolmeEngeli([k.klip], nokta, KENARDAN_KESILMEZ); if (engel) uyar('bilgi', engel); else void islemUygula(klipBol(p, [k.klip.id], nokta)); return; }
      else {
        const ekle = e.ctrlKey || e.shiftKey, vardi = secili.has(k.klip.id), yeni = secimTikla(secili, k.klip.id, ekle);
        koy({ secili: yeni, seciliIz: null, seciliIsaret: null, ...(replikId(k.klip.id) ? { replik: replikId(k.klip.id)! } : {}) });
        if (ekle) return;
        const kenar = tutulan(k, x, y);
        if (kenar) { tut.current = { tur: 'fade', kenar, p0: p, id: k.klip.id, x, t0: s.gorunum.bas + x * s.gorunum.sik, ilk: fadeBoyu(k.klip, kenar), basladi: false, islem: null }; fadeGoster({ id: k.klip.id, kenar, cekiliyor: true }); }
        else tut.current = { tur: 'klip', yer: k.yer, p0: p, id: k.klip.id, ids: k.yer === 'govde' ? [...yeni] : [k.klip.id], x, y, t0: s.gorunum.bas + x * s.gorunum.sik, basladi: false, tekSec: vardi, tavan, islem: null };
      }
    }
    alan.current?.setPointerCapture(e.pointerId);
  };
  const replikId = (klip: Kimlik): Kimlik | null => { const k = p.klipler.find(q => q.id === klip), kay_ = k?.kaynak; return !kay_ ? null : kay_.tur === 'comp' ? kay_.replik : p.alimlar.find(a => a.belge === kay_.belge)?.replik ?? null; };
  const kesYeri = (x: number, k: Klip): number => { const s = al(), i = Math.round(konumSimdi()); return !s.caliyor && Math.abs(pikselde(s.gorunum, i) - x) < 6 && bolunebilir(k, i) === 'evet' ? i : ornekte(s.gorunum, x); };

  const surukle = (): void => {
    const d = tut.current, { x, y, ctrl } = son.current, s = al(), taze = s.durum?.proje;
    if (!d) return;
    if (d.tur === 'imlec') { d.oynadi ||= Math.abs(x - d.x) >= 4; return imlecSuruk(ornekte(s.gorunum, x)); }
    if (d.tur === 'bolge') { d.oynadi ||= Math.abs(x - d.x) >= 4; if (d.oynadi) donguCiz(d.t0, ornekte(s.gorunum, x), false); return; }
    if (d.tur === 'kay') { gorunumKoy({ sik: s.gorunum.sik, bas: s.gorunum.bas - (x - d.x) * s.gorunum.sik }); dikeyKoy(s.dikey - (y - d.y)); d.x = x; d.y = y; elleKaydi(); return; }
    if (d.tur === 'isaret') {
      if (taze && !islemBekliyor()) d.p0 = taze;
      const i = d.p0.isaretler.find(q => q.id === d.id);
      if (s.durum?.salt || !i || (!d.basladi && Math.abs(x - d.x) < 4)) { d.islem = null; return; }
      d.basladi = true;
      const f = yapis([i.konum], Math.round(s.gorunum.bas + x * s.gorunum.sik - d.t0), ctrl ? [] : [0, ...d.p0.klipler.flatMap(q => [q.bas, q.bas + q.uzunluk]), ...d.p0.replikler.map(r => r.giris)], s.gorunum);
      cizgi.current = f.nokta; d.islem = isaretDegistir(d.p0, d.id, { konum: i.konum + f.fark }, 'İşareti taşı');
      koy({ onizleme: d.islem ? uygula(d.p0, d.islem, 'ileri') : d.p0 === s.durum?.proje ? null : d.p0 });
      kirli.current = true;
      return;
    }
    if (d.tur === 'fade') {
      if (taze && !islemBekliyor()) d.p0 = taze;
      const k = d.p0.klipler.find(q => q.id === d.id);
      if (!k || (!d.basladi && Math.abs(x - d.x) < FADE_ESIK)) { d.islem = null; return; }
      d.basladi = true;
      d.islem = klipFade(d.p0, d.id, d.kenar, cekilenFade(d.ilk, d.kenar, s.gorunum.bas + x * s.gorunum.sik - d.t0, s.gorunum.sik));
      koy({ onizleme: d.islem ? uygula(d.p0, d.islem, 'ileri') : d.p0 === s.durum?.proje ? null : d.p0 });
      kirli.current = true;
      return;
    }
    if (d.tur !== 'klip') return;
    if (taze && !islemBekliyor()) d.p0 = taze;
    const dy = d.yer === 'govde' ? y - d.y : 0;
    if (!d.basladi && Math.abs(x - d.x) < 4 && Math.abs(dy) < 6) return;
    if (!d.basladi) { d.basladi = true; if (d.yer === 'govde') tasiniyorKoy(true); }
    const k = d.p0.klipler.find(q => q.id === d.id);
    if (!k) { d.islem = null; return; }
    const ham = Math.round(s.gorunum.bas + x * s.gorunum.sik - d.t0), haric = new Set(d.ids);
    const noktalar = ctrl ? [] : [0, Math.round(konumSimdi()), ...d.p0.klipler.filter(q => !haric.has(q.id)).flatMap(q => [q.bas, q.bas + q.uzunluk]), ...d.p0.replikler.map(r => r.giris), ...d.p0.isaretler.map(q => q.konum)];
    let islem: Islem | null;
    if (d.yer === 'govde') {
      const tasinan = d.p0.klipler.filter(q => haric.has(q.id)), enBas = Math.min(...tasinan.map(q => q.bas)), ids = [d.id, ...d.ids.filter(q => q !== d.id)];
      const i = Math.max(0, izSirasi(izYerleri(d.p0.izler, s.izBoy, s.izBoylari, katlar), y - d.tavan, s.dikey)), hz = d.p0.izler[i]?.id, altta = hz === undefined;
      const f = tasimaFarki(tasinan.flatMap(q => [q.bas, q.bas + q.uzunluk]), Math.max(-enBas, ham), noktalar, s.gorunum, hz !== k.iz, ctrl), fark = Math.max(-enBas, f.fark);
      cizgi.current = f.nokta;
      islem = (altta ? klipTasiYeniIze(d.p0, ids, fark) : hz !== k.iz ? klipTasi(d.p0, ids, fark, hz) : null) ?? klipTasi(d.p0, ids, fark);
    } else {
      const kenar = d.yer === 'bas' ? k.bas : k.bas + k.uzunluk, f = yapis([kenar], ham, noktalar, s.gorunum);
      cizgi.current = f.nokta;
      islem = f.fark === 0 ? null : klipKirp(d.p0, d.id, d.yer, Math.max(0, kenar + f.fark));
    }
    d.islem = islem;
    koy({ onizleme: islem ? uygula(d.p0, islem, 'ileri') : d.p0 === s.durum?.proje ? null : d.p0 });
    kirli.current = true;
  };
  const birak = (iptal: boolean): void => {
    const d = tut.current;
    if (!iptal && onizler(d) && d.basladi && d.p0 !== al().durum?.proje) surukle();
    tut.current = null; cizgi.current = null; kirli.current = true;
    if (!d) return;
    if (d.tur === 'fade') fadeGoster(null);
    if (d.tur === 'imlec' && d.caliyordu) void cal();
    else if (d.tur === 'bolge') { if (!iptal && d.oynadi) donguCiz(d.t0, ornekte(al().gorunum, son.current.x), true); }
    else if (d.tur === 'bosluk' && !iptal && Math.abs(son.current.x - d.x) < 4 && !al().caliyor) imlecKoy(ornekte(al().gorunum, son.current.x));
    else if (d.tur === 'isaret') {
      koy({ onizleme: islemBekliyor() && d.p0 !== al().durum?.proje ? d.p0 : null });
      if (iptal) return;
      if (d.islem) void islemUygula(d.islem);
      else if (!d.basladi && !al().caliyor) { const i = d.p0.isaretler.find(q => q.id === d.id); if (i) { repligiBirak(); imlecKoy(i.konum); } }
    } else if (d.tur === 'fade') {
      koy({ onizleme: islemBekliyor() && d.p0 !== al().durum?.proje ? d.p0 : null });
      if (!iptal && d.islem) void islemUygula(d.islem);
    } else if (d.tur === 'klip') {
      tasiniyorKoy(false);
      koy({ onizleme: islemBekliyor() && d.p0 !== al().durum?.proje ? d.p0 : null });
      if (iptal) return;
      if (d.islem) void islemUygula(d.islem);
      else if (!d.basladi && d.tekSec && d.yer === 'govde') koy({ secili: new Set([d.id]) });
    }
  };
  const birakR = useRef(birak);
  useEffect(() => { birakR.current = birak; });
  useEffect(() => {
    const iptal = (): boolean => { const v = tut.current !== null; birakR.current(true); return v; };
    const cikar = suruk.ekle(iptal); addEventListener('blur', iptal);
    return () => {
      removeEventListener('blur', iptal); cikar();
      if (onizler(tut.current)) koy({ onizleme: null });
      tut.current = null;
    };
  }, []);
  const gez = (e: PE): void => {
    if (tut.current && !e.buttons) birak(false);
    const { x, y } = yeri(e);
    son.current = { x, y, ctrl: e.ctrlKey };
    if (tut.current) return surukle();
    const h = kayitta() ? undefined : isabet(x, y)?.bulunan, kenar = tutulan(h, x, y), i = y < tavan ? (kayitta() ? '' : isaretteki(x, y) ? 'tut' : 'cetvel') : !h ? '' : arac === 'kes' ? 'kes' : kenar ? 'yumusat' : h.yer === 'govde' ? 'tut' : 'kirp';
    if (i !== isaretci) isaretciKoy(i);
    ustundeKoy(h?.klip.id ?? null); fadeGoster(h && kenar ? { id: h.klip.id, kenar, cekiliyor: false } : null);
    kesC.current?.style.setProperty('--x', arac === 'kes' && h ? `${pikselde(al().gorunum, kesYeri(x, h.klip))}px` : '-10px');
  };

  useHerKare(() => {
    const s = al(), d = tut.current, q = proje();
    if (!q) return;
    if (d && ((onizler(d) && d.basladi) || (d.tur === 'imlec' && d.oynadi))) {
      const { x, y } = son.current, pay = d.tur === 'fade' ? 0 : 24, h = x < pay ? x - pay : x > s.en - pay ? x - s.en + pay : 0, v = d.tur !== 'klip' || d.yer !== 'govde' ? 0 : y < tavan + 20 ? y - tavan - 20 : y > boy - 24 ? y - boy + 24 : 0;
      const yg = h ? kaydir(s.gorunum, kis(h, -60, 60) * 0.4, gorunenUzunluk(), s.en, q.oran) : s.gorunum, yd = v ? kis(Math.round(s.dikey + kis(v, -40, 40) * 0.5), 0, enDikey) : s.dikey;
      if (yg.bas !== s.gorunum.bas || yd !== s.dikey) { koy({ gorunum: yg, dikey: yd }); surukle(); }
    } else if (s.caliyor && !d) {
      const gorunur = gorunurMu();
      if (izleme.gorunurdu && !gorunur) imleciGoster();
      izleme.gorunurdu = gorunur || izleme.gorunurdu;
    } else izleme.gorunurdu = true;
    const imlecYeri = akan.current.adim(konumSimdi(), performance.now(), (s.caliyor && s.hiz === 1) || kayitta(s), q.oran), x = pikselde(al().gorunum, imlecYeri);
    imlec.current?.style.setProperty('--x', `${Math.round(kis(x, -20, s.en + 20) * 10) / 10}px`);
    const bl = donguSimdi(s), be = bant.current;
    if (be) { if (be.hidden !== (bl === null)) be.hidden = bl === null; if (bl) { const a = kis(pikselde(al().gorunum, bl[0]), -2, s.en + 2), b = kis(pikselde(al().gorunum, bl[1]), -2, s.en + 2); be.style.setProperty('--a', `${Math.round(a)}px`); be.style.setProperty('--w', `${Math.round(Math.max(0, b - a))}px`); } }
    const kaydeden = s.kayit.durum === 'kayitta' || s.kayit.durum === 'bitiyor';
    if ((kirli.current || kaydeden) && tuval.current && en && boy) {
      kirli.current = false;
      const c = tuvalHazirla(tuval.current, en, boy), i = q.izler.findIndex(z => z.id === s.kayit.iz), ses = dalga.current;
      ses.guncelle(kaydeden ? { tepeler: canli.kayitTepeler, bas: canli.kayitBas, kesin: canli.kayitBasKesin, adim: tepeAdimi(q.oran) } : null);
      const ck: CanliKlip | null = kaydeden && ses.bas !== null ? { ust: i < 0 ? yer.toplam : yer.ust[i]!, boy: i < 0 ? s.izBoy : yer.boy[i]!, ad: 'Kaydediliyor', ilk: kayitIlki(ses.bas, s.kayit, q.oran), son: Math.max(ses.son, Math.min(imlecYeri, ses.son + q.oran * 0.3)), dalga: ses } : null;
      if (c) cizelgeCiz(c, { p: q, g: al().gorunum, en, boy, yer, kayit: ck, kayitIz: suruyor ? s.kayit.iz : s.kayitIz, dikey: s.dikey, tavan, seciliIsaret, secili: s.secili, tutamacli, cizgi: cizgi.current, rozetler, katlar: katlar && { ust: katKok, kat: KAT_BOY, renk: katlar.renk, l: katlar.l.map(k => ({ klip: k.klip, kul: k.a.id === katlar.kul })) } });
    }
  });

  return <div className="mt" style={degisken({ '--tavan': `${tavan}px` })}>
    <div className="mtKose"><span>İzler</span><button className="dg kck duz" disabled={suruyor} title="Boş iz ekle. Bir klibi en alta sürükleyince de yeni iz açılır." onClick={() => void islemUygula(izEkle(p, `İz ${p.izler.length + 1}`))}>+ İz</button></div>
    <div className="basliklar" onWheel={e => dikeyKoy(dikey + e.deltaY)}>
      {p.izler.map((z, i) => asilIzler.has(z.id) ? <IzBasligi key={z.id} p={p} z={z} ust={yer.ust[i]! - dikey} boy={yer.boy[i]!} hedef={z.id === hedefIz} />
        : <div key={`yeni${i}`} className="izB yeniIz" style={degisken({ '--ust': `${yer.ust[i]! - dikey}px`, '--boy': `${yer.boy[i]!}px`, '--renk': z.renk })}><span className="renkSerit" /><b>Yeni iz</b><span className="k s2">Bırakınca açılır</span></div>)}
      {katlar && katIz >= 0 && katlar.l.map(({ a, no }, i) => <KatBasligi key={a.id} p={p} a={a} no={no} kul={a.id === katlar.kul} ust={katKok + i * KAT_BOY - dikey} sec={() => { const q = proje(); if (q) void islemUygula(alimSec(q, katlar.r.id, a.id)); }} />)}
      {yeniIzde && <div className="izB yeniIz" style={degisken({ '--ust': `${yer.toplam - dikey}px`, '--boy': `${izBoy}px`, '--renk': '#FF5A4D' })}><span className="renkSerit" /><b className="kirp">{kayit.izAdi}</b><span className="k s2">Kayıt bitince açılır</span></div>}
    </div>
    <Ayrac ad="İz başlıklarının genişliği" eksen="x" taraf="once" sinif="baslikA" {...baslikEn} koy={(x, y) => boyKoy('baslik', x, y)} />
    <div className={`cizAlan ${isaretci} ${suruyor ? 'suruyor' : ''}`} ref={alan} role="application" aria-label="Çizelge" onPointerDown={bas} onDoubleClick={ciftTik} onPointerMove={gez} onPointerUp={() => birak(false)} onPointerCancel={() => birak(true)} onLostPointerCapture={() => birak(false)} onPointerLeave={() => { if (tut.current) return; kesC.current?.style.setProperty('--x', '-10px'); ustundeKoy(null); fadeGoster(null); }}>
      <canvas ref={tuval} />
      {!tasiniyor && !suruyor && videoKaymasi(p).map(({ klip: k, fark }) => {
        const i = p.izler.findIndex(z => z.id === k.iz), a = pikselde(g, k.bas), b = pikselde(g, k.bas + k.uzunluk);
        if (i < 0 || b < 40 || a > en - 40) return null;
        const alcak = yer.boy[i]! < 74, y = tavan + yer.ust[i]! + yer.boy[i]! - dikey - (alcak ? 21 : 34);
        return y < tavan ? null : <button key={k.id} className={alcak ? 'kayma alcak' : 'kayma'} style={degisken({ '--x': `${Math.round(kis(a, 0, Math.max(0, en - 260))) + 6}px`, '--y': `${y}px` })} title="Sesi videonun kendi yerine geri koyar" onPointerDown={e => e.stopPropagation()} onClick={() => void islemUygula(klipTasi(p, [k.id], -fark))}>Videodan {sayiYaz(Math.abs(fark) / p.oran, Math.abs(fark) < p.oran / 10 ? 3 : 1)} sn kaymış<b>Yerine koy</b></button>;
      })}
      {!tasiniyor && p.klipler.map(k => {
        const r = rozetler.get(k.id), alt = koseler.get(k.id), y = r || alt ? klipYeri(k) : null;
        if (!y || y.ust + y.boy < tavan + 20 || y.ust > boy) return null;
        const sag = Math.round(Math.min(y.b, en)), gen = sag - Math.max(0, y.a), acikMi = r?.replik === acik;
        return <Fragment key={k.id}>
          {r && gen >= 22 && y.ust >= tavan && <button className="rozet" aria-expanded={acikMi} style={degisken({ '--x': `${sag}px`, '--y': `${y.ust}px` })} aria-label={`${r.sayi} tekrar`} title={acikMi ? 'Tekrarları kapat' : `${r.sayi} tekrar var. Tıkla: hepsini altında göster`} onPointerDown={e => e.stopPropagation()}
            onClick={() => koy({ acikAlimlar: acikMi ? null : r.replik, ...(suruyor ? {} : { replik: r.replik }) })}>{gen >= ROZET_GENIS ? `${r.sayi} tekrar` : r.sayi}</button>}
          {alt && !suruyor && gen >= 22 && <button className="kose" style={degisken({ '--x': `${sag}px`, '--y': `${y.ust + y.boy}px` })} aria-label="Altında eski kayıt var, yeni ize çıkar" title={`Altında ${alt.length === 1 ? 'eski bir kayıt' : `${alt.length} eski kayıt`} duruyor. Tıkla: yeni bir ize çıkar`} onPointerDown={e => e.stopPropagation()} onClick={() => void islemUygula(klipTasiYeniIze(p, alt, 0))} />}
        </Fragment>;
      })}
      {(() => {
        const k = fade && p.klipler.find(q => q.id === fade.id), t = k && tutamac(k);
        if (!fade || !t) return null;
        const u = fadeBoyu(k, fade.kenar), sure = sureYaz(u, p.oran);
        return <output className="fadeY" style={degisken({ '--x': `${Math.round(kis(t[fade.kenar] + TUTAMAC / 2, 56, Math.max(56, en - 56)))}px`, '--y': `${t.y + TUTAMAC + 5}px` })}>{fade.cekiliyor ? sure : u ? `${FADE_ADI[fade.kenar]} ${sure}` : FADE_ADI[fade.kenar]}</output>;
      })()}
      <div className="donguB" ref={bant} aria-hidden="true" hidden /><div className="kesC" ref={kesC} /><div className="imlec" ref={imlec} />
      {(() => { const i = adlananVar ? p.isaretler.find(q => q.id === adlanan) : undefined, x = i ? pikselde(g, i.konum) : 0; return i && <AdKutusu key={i.id} sinif="isaretAd" ad={i.ad} bicim={degisken({ '--x': `${Math.round(kis(x, 0, Math.max(0, en - 160)))}px` })} bitir={ad => { adlananKoy(null); const q = proje(); if (q && ad) void islemUygula(isaretDegistir(q, i.id, { ad }, 'İşaretin adı')); }} />; })()}
      {p.klipler.length === 0 && !suruyor && <p className="cizBos">Daha kayıt yok. Kayıt’a bas, imlecin olduğu yerden başlar ve burada görünür.</p>}
    </div>
    <div className="kay" ref={kay} onScroll={e => { const t = Math.round(e.currentTarget.scrollTop); if (Math.abs(t - al().dikey) > 1) dikeyKoy(t); }}><div style={degisken({ '--boy': `${tumBoy}px` })} /></div>
  </div>;
}

export function yakinlastirDugme(carpan: number): void {
  const s = al(), p = proje();
  if (!p) return;
  const x = pikselde(s.gorunum, konumSimdi());
  koy({ gorunum: yakinlastir(s.gorunum, x >= 0 && x <= s.en ? x : s.en / 2, carpan, gorunenUzunluk(), s.en, p.oran) });
}
export function hepsiniGoster(): void { const s = al(), p = proje(); if (p) koy({ gorunum: sigdir(gorunenUzunluk(), s.en, p.oran) }); }
