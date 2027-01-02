import { useEffect, useRef, useState } from 'react';
import type { Alim, Proje, Replik } from '../../ortak/proje.ts';
import { alimBagla, alimKonumu, alimSec, metinsizMi, sahipsizAlimlar } from '../../cekirdek/islemler.ts';
import { alimDinle, duzenlemeAc, ekranKoy, islemUygula, kayitDugmesi, kayitta, proje, projesi, replikSec, useArayuz } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { panelRepligi } from '../mantik/dongu.ts';
import { alimlari, hedefBul, karakteri, kullanilan, repligiCalan, replikAdi, sayilir } from '../mantik/replik.ts';
import { turet } from '../mantik/renk.ts';
import { kisaZaman, saatYaz, sayiYaz, tarihYaz } from '../mantik/yazim.ts';
import { belgeBoyu } from './tepeler.ts';
import { degisken, Panel, Simge, tuvalHazirla, useBoy } from './ortak.tsx';

async function alimKullan(p: Proje, r: Replik, a: Alim): Promise<void> {
  const once = repligiCalan(p, r)?.id, secili = once !== undefined && useArayuz.getState().secili.has(once);
  if (!await islemUygula(alimSec(p, r.id, a.id)) || !secili) return;
  const q = proje(), yeni = q && repligiCalan(q, r)?.id;
  if (yeni) useArayuz.setState({ secili: new Set([yeni]) });
}

function KucukDalga({ belge, boy, renk }: { belge: string; boy: number; renk: string }) {
  const c = useRef<HTMLCanvasElement>(null), kutu = useRef<HTMLSpanElement>(null), [en, yuk] = useBoy(kutu), [t, tKoy] = useState<Float32Array | null>(null);
  const sutun = Math.max(0, Math.floor(en));
  useEffect(() => {
    let iptal = false;
    if (sutun && boy) void kopru().tepeler(belge, 0, 0, boy, sutun).then(y => { if (!iptal && y.tamam) tKoy(y.deger); }, () => { });
    return () => { iptal = true; };
  }, [belge, boy, sutun]);
  useEffect(() => {
    const x = c.current && en && yuk ? tuvalHazirla(c.current, en, yuk) : null;
    if (!x) return;
    x.fillStyle = renk; x.globalAlpha = 0.35; x.fillRect(0, yuk / 2 - 0.5, en, 1); x.globalAlpha = 1;
    if (t) { let k = 0.05; for (const v of t) k = Math.max(k, Math.abs(v)); const g = (yuk / 2 - 1) / k;
      for (let i = 0; i * 2 < t.length; i++) { const a = yuk / 2 - (t[i * 2 + 1] ?? 0) * g, b = yuk / 2 - (t[i * 2] ?? 0) * g; x.fillRect(i, a, 1, Math.max(1, b - a)); } }
  }, [t, en, yuk, renk]);
  return <span className="dl" ref={kutu}><canvas ref={c} /></span>;
}

function Satir({ p, r, a, no, kullaniliyor, renk }: { p: Proje; r: Replik; a: Alim; no: number; kullaniliyor: boolean; renk: string }) {
  const dinlenen = useArayuz(s => s.dinlenen === a.id), kapali = useArayuz(s => kayitta(s));
  const boy = belgeBoyu(p, a.belge), ham = p.medya.find(m => m.id === a.hamMedya)?.kayit;
  const notlar = [a.kirpma && 'Ses patlamış, yeniden kaydetmek daha iyi.', !a.kirpma && a.tepe !== '-inf' && a.tepe > 0 && 'Ses tavanı aşmış ama bozulmamış, sesini kısman yeter.', ham?.bosluklar.length ? 'Kayıtta kısa bir boşluk var.' : false, ham?.yarim && 'Yarım kalmıştı, kurtarıldı.', a.kisa && 'Replikten kısa.'].filter(Boolean);
  return <li className={kullaniliyor ? 'alim secili' : 'alim'}>
    <span className="alimS" title={ham ? `${no}. tekrar, ${tarihYaz(ham.zaman)}` : `${no}. tekrar`}><b>{no}</b>{ham && <small>{saatYaz(ham.zaman)}</small>}</span>
    <button className="dg kare" disabled={kapali} aria-pressed={dinlenen} title={dinlenen ? 'Durdur' : 'Baştan sona dinle. Çizelge değişmez.'} aria-label={`Tekrar ${no}: ${dinlenen ? 'durdur' : 'dinle'}`} onClick={() => void alimDinle(a.id)}><Simge ad={dinlenen ? 'dur' : 'cal'} /></button>
    <KucukDalga belge={a.belge} boy={boy} renk={kullaniliyor ? turet(renk).dalga : '#9FA5A6'} />
    {kullaniliyor ? <span className="kul"><Simge ad="tik" />Kullanılıyor</span> : <button className="dg kck" disabled={kapali} title={`Tekrar ${no}: çizelgede bunu kullan`} onClick={() => void alimKullan(p, r, a)}>Kullan</button>}
    {notlar.length > 0 && <span className="alimNot"><Simge ad="uyar" />{notlar.join(' ')}</span>}
  </li>;
}

function Sahipsizler({ p, r }: { p: Proje; r: Replik | null }) {
  const l = sahipsizAlimlar(p), kapali = useArayuz(s => kayitta(s)), dinlenen = useArayuz(s => s.dinlenen);
  if (!l.length) return null;
  return <section className="sahipsiz" aria-label="Sahipsiz kayıtlar"><h3>Sahipsiz kayıtlar · {l.length}</h3>
    <p className="not">{r ? `Repliği silinmiş kayıtlar. “Bağla” seçili repliğe (${replikAdi(p, r)}) ekler.` : 'Repliği silinmiş kayıtlar. Bağlamak için önce bir replik seç.'}</p>
    <ul>{l.map(a => <li key={a.id} className="alim"><span />
      <button className="dg kare" disabled={kapali} aria-pressed={dinlenen === a.id} title={dinlenen === a.id ? 'Durdur' : 'Dinle'} aria-label={`Sahipsiz kayıt, ${kisaZaman(Math.max(0, alimKonumu(p, a)) / p.oran)}: ${dinlenen === a.id ? 'durdur' : 'dinle'}`} onClick={() => void alimDinle(a.id)}><Simge ad={dinlenen === a.id ? 'dur' : 'cal'} /></button>
      <KucukDalga belge={a.belge} boy={belgeBoyu(p, a.belge)} renk="#9FA5A6" />
      <button className="dg kck" disabled={kapali || !r} title={r ? `Bu kaydı ${replikAdi(p, r)} repliğine bağla` : 'Önce bir replik seç'} onClick={() => r && void islemUygula(alimBagla(p, a.id, r.id))}>Bağla</button>
      <span className="alimAd k s2 kirp">{p.medya.find(m => m.id === a.hamMedya)?.ad ?? 'Kayıt'} · {kisaZaman(Math.max(0, alimKonumu(p, a)) / p.oran, 1)}</span></li>)}</ul></section>;
}

export function AlimPaneli() {
  const p = useArayuz(projesi)!, replik = useArayuz(s => s.replik), sonKayit = useArayuz(s => s.sonKayit), secili = useArayuz(s => s.secili), ekran = useArayuz(s => s.ekran), kapali = useArayuz(s => kayitta(s)), kayitIz = useArayuz(s => s.kayitIz);
  const h = panelRepligi(p, { ekran, secili, replik, sonKayit });
  if (h.tur === 'coklu' || h.tur === 'tekrarsiz') return <Panel ad="alimlar" ozet="" sinif="alimP"><div className="liste"><p className="not">{h.tur === 'coklu' ? 'Birden çok klip seçili. Tekrarlarını görmek için tek klip seç.' : `“${h.ad}” bir replik kaydı değil, tekrarı yok.`}</p><Sahipsizler p={p} r={null} /></div></Panel>;
  const r = h.tur === 'replik' ? h.replik : null, son = h.tur === 'replik' && h.son;
  if (!r) return <Panel ad="alimlar" ozet="" sinif="alimP"><div className="liste"><p className="not">Kayıt yapınca ya da bir replik seçince tekrarları burada görünür.</p><Sahipsizler p={p} r={null} /></div></Panel>;
  const l = alimlari(p, r), kul = kullanilan(p, r), renk = karakteri(p, r)?.renk ?? '#7F8A8E', ad = replikAdi(p, r), sure = `${sayiYaz((r.cikis - r.giris) / p.oran)} sn`;
  return <Panel ad="alimlar" sayi={l.length} ozet={`${metinsizMi(r) ? ad : `replik ${r.no}`}, ${l.length} tekrar`} sinif="alimP">
    <div className="alimBas"><div><span className="renkK" style={degisken({ '--renk': renk })} /><b className="kirp" title={`${ad} · ${sure}`}>{son && 'Son kayıt: '}{ad}</b><span className="k s2">{sure}</span></div>
      {l.length > 0 && <button className="dg" disabled={kapali} title={`${ad}: aynı yerden bir daha kaydeder. Eski tekrarlar silinmez. İz: ${hedefBul(p, r.id, kayitIz).izAdi}`} onClick={() => void kayitDugmesi({ replik: r.id })}><Simge ad="yeniden" /><span>Yeniden<span className="uzunY"> kaydet</span></span></button>}</div>
    <div className="liste">{l.length === 0 ? <p className="not buyuk">{kapali ? 'Kaydedince tekrarı burada görünür.' : !sayilir(r) ? 'Bu replik senin değil, kaydetmen gerekmez.' : 'Bu replik daha kaydedilmedi. Alttaki kırmızı Kayıt düğmesine bas.'}</p>
      : <ul>{l.map((a, i) => <Satir key={a.id} p={p} r={r} a={a} no={i + 1} kullaniliyor={a.id === kul} renk={renk} />).reverse()}
        {l.length > 1 && <li className="not">Dinle, en beğendiğinde “Kullan”a bas.</li>}
        {son && <li className="not"><button className="dg kck" disabled={kapali} onClick={() => { replikSec(r); ekranKoy('kayit'); duzenlemeAc(r); }}>Bu kaydı seç, metin yaz</button></li>}</ul>}
      <Sahipsizler p={p} r={son ? null : r} /></div>
  </Panel>;
}
