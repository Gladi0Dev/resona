import { useState, type KeyboardEvent, type ReactNode } from 'react';
import type { PaketBagi } from '../../ortak/paket.ts';
import type { Kimlik, Proje } from '../../ortak/proje.ts';
import { aktarSonucuSil, donusAl, gidisAl } from '../durum.ts';
import { boyYaz, donusOzeti, gidisOzeti, okunacaklar, videoBoyu } from '../mantik/paket.ts';
import { etkinVideo } from '../mantik/replik.ts';
import { Anahtar, degisken, Simge } from './ortak.tsx';

export const EKIP_IPUCU = {
  gidis: 'Dosyayı WhatsApp’tan “belge” olarak ya da Drive’dan yolla. Oyuncu Resona’da açınca projesi hazır olur.',
  donus: 'Dosyayı WhatsApp’tan “belge” olarak ya da Drive’dan yönetmene yolla. Resona’da açınca kayıtların yerine konur.',
};
const AD_EN_COK = 80;

interface Paketci { hazir: boolean; al: () => Promise<void> | undefined; kisi: string; kisiKoy: (v: string) => void }
export interface GidisDurumu extends Paketci { secili: ReadonlySet<Kimlik>; seciliKoy: (l: ReadonlySet<Kimlik>) => void; video: boolean; videoKoy: (v: boolean) => void }
export interface DonusDurumu extends Paketci { hepsi: boolean; hepsiKoy: (v: boolean) => void; ozet: ReturnType<typeof donusOzeti> }

export function useGidis(p: Proje): GidisDurumu {
  const [kisi, kisiKoy] = useState(''), [elle, elleKoy] = useState<ReadonlySet<Kimlik>>(new Set()), [video, videoKoy] = useState(true), l = okunacaklar(p).map(x => x.karakter.id);
  const secili = new Set(l.length === 1 ? l : l.filter(id => elle.has(id))), hazir = kisi.trim() !== '' && secili.size > 0;
  const degis = <T,>(koy: (v: T) => void) => (v: T): void => { koy(v); aktarSonucuSil(); };
  return {
    kisi, kisiKoy: degis(kisiKoy), secili, video, videoKoy: degis(videoKoy), hazir,
    seciliKoy: degis(elleKoy),
    al: () => hazir ? gidisAl({ kisi: kisi.trim(), karakterler: [...secili], video: video && etkinVideo(p) !== null }) : undefined,
  };
}
export function useDonus(p: Proje, bag: PaketBagi | null): DonusDurumu {
  const [kisi, kisiKoy] = useState(bag?.kisi ?? ''), [hepsi, hepsiKoy] = useState(false), ozet = donusOzeti(p, hepsi), hazir = kisi.trim() !== '' && ozet.kayit > 0;
  return { kisi, hepsi, ozet, hazir, kisiKoy: v => { kisiKoy(v); aktarSonucuSil(); }, hepsiKoy: v => { hepsiKoy(v); aktarSonucuSil(); }, al: () => hazir ? donusAl({ kisi: kisi.trim(), hepsi }) : undefined };
}

function Kisi({ ad, ipucu, s, kapali, children }: { ad: string; ipucu: string; s: Paketci; kapali: boolean; children?: ReactNode }) {
  const tus = (e: KeyboardEvent): void => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); void s.al(); } };
  return <div className="kisiS"><label className="satirS"><span>{ad}</span><input type="text" value={s.kisi} maxLength={AD_EN_COK} placeholder={ipucu} disabled={kapali} spellCheck={false} onChange={e => s.kisiKoy(e.target.value)} onKeyDown={tus} /></label>{children}</div>;
}

export function KarakterKutusu({ baslik, l, secili, koy, kapali, odak }: { baslik?: string; l: readonly { id: Kimlik; ad: string; renk?: string; replik: number }[]; secili: ReadonlySet<Kimlik>; koy: (l: ReadonlySet<Kimlik>) => void; kapali: boolean; odak?: boolean }) {
  const n = secili.size, tek = l.length === 1, isaretle = (id: Kimlik): void => { const y = new Set(secili); if (!y.delete(id)) y.add(id); koy(y); };
  return <fieldset className={tek ? 'izSec karakterS tek' : 'izSec karakterS'} disabled={kapali}>{baslik && <legend>{baslik}</legend>}
    {!tek && <label className="hepsiS"><input type="checkbox" checked={n === l.length} data-odak={odak} ref={e => { if (e) e.indeterminate = n > 0 && n < l.length; }} onChange={() => koy(new Set(n === l.length ? [] : l.map(k => k.id)))} /><b>Hepsi</b><span>{n} / {l.length}</span></label>}
    <ul>{l.map(k => <li key={k.id}><label><input type="checkbox" checked={secili.has(k.id)} disabled={tek} onChange={() => isaretle(k.id)} />{k.renk && <i style={degisken({ '--renk': k.renk })} />}<b className="kirp" title={k.ad}>{k.ad}</b><span>{k.replik} replik</span></label></li>)}</ul>
  </fieldset>;
}

export function GidisSecimi({ p, s, kapali }: { p: Proje; s: GidisDurumu; kapali: boolean }) {
  const l = okunacaklar(p), o = gidisOzeti(p, s.secili), n = s.secili.size, video = etkinVideo(p) !== null;
  if (!l.length) return <ul className="denetim"><li className="uyari"><Simge ad="uyar" /><span>Gönderilecek replik yok. Önce altyazı (SRT) ekle.</span></li></ul>;
  return <>
    <Kisi ad="Kime?" ipucu="Oyuncunun adı" s={s} kapali={kapali}>{video && <Anahtar ad="Videoyu da koy" acik={s.video} kapali={kapali} ipucu="Oyuncu görüntüye bakarak okur" koy={s.videoKoy} />}</Kisi>
    <KarakterKutusu baslik="Hangi karakterleri okuyacak?" l={l.map(({ karakter: { id, ad, renk }, replik }) => ({ id, ad, renk, replik }))} secili={s.secili} koy={s.seciliKoy} kapali={kapali} />
    <p className="s2">{o.replik} replik gidecek{n ? `, ${o.onun === o.replik ? 'hepsi' : `${o.onun} tanesi`} onun` : ''}. {o.yeniden > 0 && `${o.yeniden} replik yeniden isteniyor. `}{n > 0 && n < l.length && 'Ötekileri soluk görür. '}{video && (s.video ? `Video ${boyYaz(videoBoyu(p))}.` : 'Video gitmez, oyuncu görüntüyü görmez.')}</p>
  </>;
}

export function DonusSecimi({ s, kapali }: { s: DonusDurumu; kapali: boolean }) {
  const { kayit, boy, eksik, yeniden } = s.ozet;
  return <>
    <Kisi ad="Adın" ipucu="Yönetmen kayıtları bu adla görür" s={s} kapali={kapali}><Anahtar ad="Bütün tekrarları gönder" acik={s.hepsi} kapali={kapali} ipucu="Kullanmadığın tekrarlar da gider" koy={s.hepsiKoy} /></Kisi>
    <ul className="denetim">
      {kayit ? <li className="iyi"><Simge ad="tik" /><span>{kayit} kayıt gidecek ({boyYaz(boy)}). {s.hepsi ? 'Kullanmadığın tekrarlar da içinde.' : 'Yalnız kullandığın tekrarlar gider.'}</span></li> : <li className="uyari"><Simge ad="uyar" /><span>Gönderilecek kayıt yok. Önce bir replik kaydet.</span></li>}
      {eksik > 0 && <li className="uyari"><Simge ad="uyar" /><span>{eksik} replik daha kaydedilmedi. Sonra yeni bir paketle gönderebilirsin.</span></li>}
      {yeniden > 0 && <li className="uyari"><Simge ad="yeniden" /><span>{yeniden} replik yeniden isteniyor, daha kaydetmedin.</span></li>}
    </ul>
  </>;
}
