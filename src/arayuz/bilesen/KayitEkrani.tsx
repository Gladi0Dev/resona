import { useLayoutEffect, useMemo, useRef, type FormEvent, type KeyboardEvent } from 'react';
import { metinsizMi, ozgunDegistir, ozgunSes, replikSil } from '../../cekirdek/islemler.ts';
import type { Proje, Replik } from '../../ortak/proje.ts';
import { boyKoy, canli, dosyaEkleniyor, duzenlemeAc, duzenlemeBirak, islemUygula, kayitta, konumSimdi, projesi, replikSec, secimiKaldir, taslagiYaz, taslakKoy, tepeAdimi, tercihKoy, useArayuz, type Taslak } from '../durum.ts';
import { kis, type Gorunum } from '../mantik/gorunum.ts';
import { yenidenIstenir } from '../mantik/paket.ts';
import { gezilen, karakteri, komsu, replikAdi, sayilir, sirali } from '../mantik/replik.ts';
import { turet } from '../mantik/renk.ts';
import { AkanImlec, BOY_VARSAYILAN, boySinirla, CanliDalga, canliSutunlar } from '../mantik/serit.ts';
import { surguden, surguye } from '../mantik/seviye.ts';
import { odaBoyu, ODA_EN_AZ, panelYeri, paylastir } from '../mantik/yerlesim.ts';
import { dbYaz, kisaZaman } from '../mantik/yazim.ts';
import { AlimPaneli } from './AlimPaneli.tsx';
import { KayitSeridi } from './EkranSeridi.tsx';
import { GirisPaneli } from './GirisPaneli.tsx';
import { Ayrac, degisken, Simge, Surgu, tuvalHazirla, useBoy, useHerKare, usePaneller } from './ortak.tsx';
import { OdaPaneli } from './Oda.tsx';
import { ReplikListesi } from './ReplikListesi.tsx';
import { VideoAlani } from './VideoAlani.tsx';
import { useNotAcik, YenidenDugmesi, YenidenNedeni, YenidenNotu } from './YenidenIste.tsx';

export function VideoCubugu({ p }: { p: Proje }) {
  const altyazi = useArayuz(s => s.altyazi), kapali = useArayuz(s => kayitta(s)), oz = useMemo(() => ozgunSes(p), [p]), video = p.videolar.some(v => v.goster);
  if (!video && !oz) return null;
  return <div className="vidC">
    {video && <button className="dg kck" aria-pressed={altyazi} title="Altyazıyı videonun üstünde göster" onClick={() => tercihKoy({ altyazi: !altyazi })}><Simge ad="replikler" />Altyazı</button>}
    {oz && <>{video && <span className="dikey" />}
      <button className="dg kck" disabled={kapali} aria-pressed={oz.acik} title={oz.acik ? 'Özgün sesi sustur' : 'Özgün sesi aç'} onClick={() => void islemUygula(ozgunDegistir(p, { sustur: oz.acik }, oz.acik ? 'Özgün sesi sustur' : 'Özgün sesi aç'))}><Simge ad="ses" />Özgün ses</button>
      <Surgu kapali={kapali} etiket="Özgün sesin düzeyi" deger={surguye(oz.kazanc)} sifir={75} yaz={x => dbYaz(surguden(x))} bitince={x => void islemUygula(ozgunDegistir(p, { kazanc: surguden(x) }, 'Özgün ses düzeyi'))} /></>}
  </div>;
}

const KENAR_SN = 1, SERBEST_SN = 10;
function ReplikSeridi({ p, r, renk }: { p: Proje; r: Replik | null; renk: string }) {
  const kutu = useRef<HTMLDivElement>(null), c = useRef<HTMLCanvasElement>(null), [en, boy] = useBoy(kutu), dalga = useRef(new CanliDalga()), akan = useRef(new AkanImlec()), degisti = useArayuz(s => r !== null && s.metniDegisen === r.id);
  useHerKare(() => {
    const x = c.current && en && boy ? tuvalHazirla(c.current, en, boy) : null;
    if (!x) return;
    const s = useArayuz.getState(), rk = turet(renk), kayit = s.kayit.durum === 'kayitta' || s.kayit.durum === 'bitiyor', konum = akan.current.adim(konumSimdi(), performance.now(), s.caliyor || kayitta(s), p.oran);
    const pay = KENAR_SN * p.oran, uz = r ? r.cikis - r.giris + 2 * pay : SERBEST_SN * p.oran, ilk = r ? r.giris - pay : s.kayit.bas - pay, sayfa = kayit ? Math.max(0, Math.ceil((konum - ilk - uz * 0.95) / (uz * 0.8))) : 0;
    const g: Gorunum = { bas: ilk + sayfa * uz * 0.8, sik: uz / en }, px = (t: number): number => (t - g.bas) / g.sik;
    if (r) { x.fillStyle = rk.govde; x.fillRect(px(r.giris), 0, px(r.cikis) - px(r.giris), boy); x.fillStyle = rk.renk; x.fillRect(px(r.giris), 0, px(r.cikis) - px(r.giris), 3); }
    dalga.current.guncelle(kayit ? { tepeler: canli.kayitTepeler, bas: canli.kayitBas, kesin: canli.kayitBasKesin, adim: tepeAdimi(p.oran) } : null);
    x.fillStyle = '#FF8A80';
    canliSutunlar(dalga.current, g, 0, en, (i, enAz, enCok) => x.fillRect(i, boy / 2 - enCok * (boy / 2 - 3), 1, Math.max(1, (enCok - enAz) * (boy / 2 - 3))));
    const y = px(konum);
    if (y >= -1 && y <= en + 1) { x.fillStyle = kayit ? '#FF5A4D' : '#fff'; x.fillRect(Math.round(y) - 1, 0, 2, boy); }
  });
  return <div className="replikS" ref={kutu}><canvas ref={c} aria-hidden="true" />{degisti && <span className="metinY" role="status">Bu repliğin metni değişti.</span>}</div>;
}

const PUNTO_EN_AZ = 13;
function SiganMetin({ metin }: { metin: string }) {
  const kutu = useRef<HTMLDivElement>(null), yazi = useRef<HTMLParagraphElement>(null), [en, boy] = useBoy(kutu);
  useLayoutEffect(() => {
    const y = yazi.current, k = kutu.current;
    if (!y || !k || !en || !boy) return;
    k.classList.remove('tasan');
    const enCok = k.clientWidth, sigar = (): boolean => y.scrollHeight < boy && y.scrollWidth <= enCok;
    let a = PUNTO_EN_AZ, b = Math.min(120, Math.max(15, Math.floor(boy * 0.62)));
    while (a < b) { const o = (a + b + 1) >> 1; y.style.setProperty('--punto', `${o}px`); if (sigar()) a = o; else b = o - 1; }
    y.style.setProperty('--punto', `${a}px`);
    k.classList.toggle('tasan', !sigar());
  }, [metin, en, boy]);
  return <div className="metinA" ref={kutu}><p ref={yazi}>{metin}</p></div>;
}

const METIN_EN_COK = 4096;
function MetinDuzenle({ p, t }: { p: Proje; t: Taslak }) {
  const gonder = (e: FormEvent | KeyboardEvent): void => { e.preventDefault(); e.stopPropagation(); void taslagiYaz(); };
  const tus = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.stopPropagation(); duzenlemeBirak(); }
    else if (e.ctrlKey && !e.altKey && (e.key === 'Enter' || e.key.toLowerCase() === 's')) gonder(e);
  };
  return <form className="metinD" onSubmit={gonder} onKeyDown={tus}>
    <label><span>Kişi</span><input type="text" defaultValue={t.kisi} onChange={e => taslakKoy({ kisi: e.target.value })} maxLength={80} list="kisiler" placeholder="Kim söylüyor?" /></label><datalist id="kisiler">{p.karakterler.map(k => <option key={k.id} value={k.ad} />)}</datalist>
    <textarea autoFocus defaultValue={t.metin} onChange={e => taslakKoy({ metin: e.target.value })} maxLength={METIN_EN_COK} aria-label="Repliğin metni" placeholder="Okunacak metin" />
    <div className="dugmeler"><button className="dg" type="submit" title="Kaydet (Ctrl+Enter ya da Ctrl+S)">Kaydet</button><button className="dg duz" type="button" title="Yazdıklarını bırak (Esc)" onClick={duzenlemeBirak}>Vazgeç</button></div>
  </form>;
}

function ReplikMetni({ p, boy }: { p: Proje; boy: number | undefined }) {
  const id = useArayuz(s => s.replik), karakter = useArayuz(s => s.karakter), kayit = useArayuz(s => s.kayit), olu = useArayuz(s => s.girisOlu), salt = useArayuz(s => !!s.durum?.salt), kapali = kayit.durum !== 'yok', taslak = useArayuz(s => s.duzenlenen), ekleniyor = useArayuz(dosyaEkleniyor);
  const r = p.replikler.find(x => x.id === (kapali ? kayit.replik : id)) ?? null, l = gezilen(sirali(p), karakter, r?.id ?? null), notlu = useNotAcik(r);
  const sinif = `metinK ${boy === undefined ? '' : 'boylu'}`, bicim = degisken({ '--renk': '#7F8A8E', ...(boy === undefined ? {} : { '--boy': `${boy}px` }) });
  if (!r) return <div className={`${sinif} bos`} style={bicim}>
    {kapali ? <><ReplikSeridi p={p} r={null} renk="#7F8A8E" /><div className="metinO"><b>{kayit.durum === 'geriSayim' ? 'Hazır ol' : 'Kayıt sürüyor'}</b>{olu ? <p className="oluY">Mikrofondan hiç ses gelmiyor. Durdur, mikrofona bak.</p> : <p>Durdurana kadar sürer. İz: {kayit.izAdi}</p>}</div></>
      : <div className="metinO"><p><b>{ekleniyor ? 'Dosya ekleniyor. Bitince kaydedebilirsin.' : 'Kayıt’a bas, imlecin olduğu yerden başlar.'}</b></p><p>{p.replikler.length ? 'Bir repliği kaydetmek için soldan seç.' : 'Metin görmek istersen SRT ekle.'}</p></div>}
  </div>;
  const k = karakteri(p, r), renk = k?.renk ?? '#7F8A8E', once = komsu(l, r.id, -1), sonra = komsu(l, r.id, 1), yazisiz = metinsizMi(r), istenir = !kapali && !salt && yenidenIstenir(p, r), notAcik = istenir && notlu;
  if (taslak?.replik === r.id && !kapali) return <div className={sinif} style={bicim}><MetinDuzenle key={JSON.stringify([r.id, taslak.ilk])} p={p} t={taslak} /></div>;
  return <div className={sinif} style={{ ...bicim, ...degisken({ '--renk': renk }) }}>
    <ReplikSeridi p={p} r={r} renk={renk} />
    <div className="metinB" onClick={e => { if (e.target === e.currentTarget) secimiKaldir(); }}>
      <button className="dg yonD" disabled={kapali || !once} title="Önceki replik (yukarı ok)" aria-label="Önceki replik" onClick={() => once && replikSec(once)}><Simge ad="geri" /></button>
      <div className="metin">{notAcik ? <YenidenNotu key={r.id} r={r} /> : <div className="metinU">{kapali && olu ? <span className="k s2 kirp oluY">Mikrofondan hiç ses gelmiyor. Durdur, mikrofona bak.</span> : <span className="k s2 kirp"><i />{replikAdi(p, r)}{yazisiz && k && ` · ${k.ad}`} · {kisaZaman(r.giris / p.oran, 1)}{!sayilir(r) && ' · senin değil'}</span>}
        {istenir && <YenidenDugmesi r={r} />}
        {!kapali && !salt && <><button className="dg kare duz kc" aria-label="Metni ve kişiyi düzenle" title="Metni ve kişiyi düzenle" onClick={() => duzenlemeAc(r)}><Simge ad="kalem" /></button>
          <button className="dg kare duz kc" aria-label="Repliği sil" title="Repliği listeden sil. Kayıtların silinmez, “Sahipsiz kayıtlar”da durur." onClick={() => void islemUygula(replikSil(p, [r.id]))}><Simge ad="cop" /></button></>}</div>}
        {!notAcik && <YenidenNedeni r={r} />}
        {yazisiz ? <div className="metinA yazisiz"><p className="s2">Bu kaydın metni yok.</p></div> : <SiganMetin metin={r.metin} />}
        {sonra && <span className="k s3 kirp">Sonraki: {metinsizMi(sonra) ? replikAdi(p, sonra) : <>{karakteri(p, sonra) && `${karakteri(p, sonra)!.ad}: `}{sonra.metin}</>}</span>}</div>
      <button className="dg yonD ileri" disabled={kapali || !sonra} title="Sonraki replik (aşağı ok)" onClick={() => sonra && replikSec(sonra)}><span>Sonraki replik</span><Simge ad="ileri" /></button>
    </div>
  </div>;
}

const ORTA_EN_AZ = 400, VIDEO_EN_AZ = 150, VIDEO_CUBUGU = 47, METIN_EN_AZ = 124, PANEL_EN_AZ = 150, GIRIS_EN_AZ = 110;
export function KayitEkrani() {
  const p = useArayuz(projesi)!, pn = usePaneller(), suruyor = useArayuz(s => kayitta(s)), boylar = useArayuz(s => s.boylar);
  const kok = useRef<HTMLElement>(null), [en, boy] = useBoy(kok);
  const solAcik = pn.replikler === 'acik', sagVar = pn.giris !== 'gizli' || pn.alimlar !== 'gizli' || pn.oda !== 'gizli', sagAcik = pn.giris === 'acik' || pn.alimlar === 'acik' || pn.oda === 'acik';
  const sabit = (pn.replikler === 'ince' ? 37 : 0) + (sagVar && !sagAcik ? 231 : 0) + 2;
  const l = paylastir(en - sabit, ORTA_EN_AZ, [...(solAcik ? [{ enAz: 210, varsayilan: kis(en * 0.2, 270, 520), istenen: boylar.sol }] : []), ...(sagAcik ? [{ enAz: 250, varsayilan: kis(en * 0.185, 280, 500), istenen: boylar.sag }] : [])]);
  const sol = solAcik ? l[0] : undefined, sag = sagAcik ? l.at(-1) : undefined;
  const odali = pn.oda === 'acik' && pn.alimlar === 'acik', odaCok = Math.max(ODA_EN_AZ, boy - panelYeri(pn.giris, GIRIS_EN_AZ) - PANEL_EN_AZ - 1), oda = odaBoyu(boylar.oda, innerHeight, odaCok);
  const girisCok = Math.max(GIRIS_EN_AZ, boy - PANEL_EN_AZ - 1 - (odali ? oda + 1 : panelYeri(pn.oda, 0))), metinCok = Math.max(METIN_EN_AZ, boy - VIDEO_CUBUGU - boySinirla(boylar.serit ?? BOY_VARSAYILAN, innerHeight) - VIDEO_EN_AZ), ikisi = pn.giris === 'acik' && (pn.alimlar === 'acik' || pn.oda === 'acik');
  return <main ref={kok} className={suruyor ? 'kayitE suruyor' : 'kayitE'} style={degisken({ ...(sol ? { '--sol': `${sol.boy}px` } : {}), ...(sag ? { '--sag': `${sag.boy}px` } : {}) })}>
    {pn.replikler !== 'gizli' && <div className={pn.replikler === 'ince' ? 'sutun dik' : 'sutun sol'}><ReplikListesi /></div>}
    {sol && <Ayrac ad="Replik listesinin genişliği" eksen="x" taraf="once" enAz={210} enCok={sol.enCok} istenen={boylar.sol} koy={(x, y) => boyKoy('sol', x, y)} />}
    <div className="orta"><VideoAlani /><KayitSeridi /><VideoCubugu p={p} />
      <Ayrac ad="Metin alanının yüksekliği" eksen="y" taraf="sonra" enAz={METIN_EN_AZ} enCok={metinCok} istenen={boylar.metin} koy={(x, y) => boyKoy('metin', x, y)} />
      <ReplikMetni p={p} boy={boylar.metin === undefined || !boy ? undefined : kis(boylar.metin, METIN_EN_AZ, metinCok)} /></div>
    {sag && <Ayrac ad="Sağ sütunun genişliği" eksen="x" taraf="sonra" sinif="sola" enAz={250} enCok={sag.enCok} istenen={boylar.sag} koy={(x, y) => boyKoy('sag', x, y)} />}
    {sagVar && <div className={sagAcik ? 'sutun sagS' : 'sutun sagS ince'}><GirisPaneli boy={ikisi && boylar.giris !== undefined && boy ? kis(boylar.giris, GIRIS_EN_AZ, girisCok) : undefined} />
      {ikisi && <Ayrac ad="Giriş panelinin yüksekliği" eksen="y" taraf="once" enAz={GIRIS_EN_AZ} enCok={girisCok} istenen={boylar.giris} koy={(x, y) => boyKoy('giris', x, y)} />}<AlimPaneli />
      {odali && <Ayrac ad="Oda panelinin yüksekliği" eksen="y" taraf="sonra" enAz={ODA_EN_AZ} enCok={odaCok} istenen={boylar.oda} koy={(x, y) => boyKoy('oda', x, y)} />}<OdaPaneli boy={odali ? oda : undefined} /></div>}
  </main>;
}
