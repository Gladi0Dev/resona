import { useEffect, useRef, useState } from 'react';
import type { DonusNoktasi } from '../../ortak/sozlesme.ts';
import { noktayaDon, uyar, useArayuz } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { gunlereBol, saatYaz, tarihYaz } from '../mantik/yazim.ts';
import { Simge } from './ortak.tsx';

export function Noktalar() {
  const d = useRef<HTMLDialogElement>(null), [l, lKoy] = useState<DonusNoktasi[] | null>(null), [calisiyor, calKoy] = useState(false);
  useEffect(() => {
    d.current?.showModal();
    kopru().noktalar().then(lKoy, h => { console.error(h); lKoy([]); uyar('hata', 'Dönüş noktaları okunamadı.'); });
  }, []);
  const don = async (n: DonusNoktasi): Promise<void> => { calKoy(true); const oldu = await noktayaDon(n.kimlik, n.oto ? tarihYaz(n.zaman) : n.ad); calKoy(false); if (oldu) d.current?.close(); };
  return <dialog className="pencere" ref={d} aria-label="Dönüş noktasına dön" onClose={() => useArayuz.setState({ noktaAcik: false })}>
    <header><h2>Dönüş noktasına dön</h2><button className="dg kare duz" aria-label="Kapat" title="Kapat" onClick={() => d.current?.close()}><Simge ad="kapat" /></button></header>
    <div className="ic">
      {l === null && <p className="s2">Aranıyor…</p>}
      {l?.length === 0 && <p className="s2">Daha dönüş noktası yok. Çalıştıkça kendiliğinden konur, istediğin an Ctrl+S ile sen de koyarsın.</p>}
      {l && l.length > 0 && <><p className="s2">Düzenleme o andaki hâline döner. Kayıtların silinmez, Geri al ile vazgeçebilirsin. Ctrl+S ile koydukların hep kalır, kendiliğinden konanlar zamanla seyrelir.</p>
        {gunlereBol(l).map(g => <section key={g.noktalar[0]!.kimlik} className="noktaGun" aria-label={g.gun}><h3>{g.gun}</h3>
          <ul className="noktalar">{g.noktalar.map(n => <li key={n.kimlik} className={n.oto ? undefined : 'elle'}><Simge ad={n.oto ? 'gecmis' : 'tik'} /><b className="saat">{saatYaz(n.zaman)}</b><span className="kirp">{n.ad}</span><button className="dg kck" disabled={calisiyor} aria-label={`${tarihYaz(n.zaman)}, ${n.ad}: bu hâline dön`} onClick={() => void don(n)}>Dön</button></li>)}</ul></section>)}</>}
    </div>
  </dialog>;
}
