import { useEffect, useRef, useState } from 'react';
import type { DonusNoktasi } from '../../ortak/sozlesme.ts';
import { noktayaDon, uyar, useArayuz } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { tarihYaz } from '../mantik/yazim.ts';
import { Simge } from './ortak.tsx';

export function Noktalar() {
  const d = useRef<HTMLDialogElement>(null), [l, lKoy] = useState<DonusNoktasi[] | null>(null), [calisiyor, calKoy] = useState(false);
  useEffect(() => {
    d.current?.showModal();
    kopru().noktalar().then(lKoy, h => { console.error(h); lKoy([]); uyar('hata', 'Dönüş noktaları okunamadı.'); });
  }, []);
  const don = async (n: DonusNoktasi): Promise<void> => { calKoy(true); const oldu = await noktayaDon(n.kimlik, n.ad); calKoy(false); if (oldu) d.current?.close(); };
  return <dialog className="pencere" ref={d} aria-label="Dönüş noktasına dön" onClose={() => useArayuz.setState({ noktaAcik: false })}>
    <header><h2>Dönüş noktasına dön</h2><button className="dg kare duz" aria-label="Kapat" title="Kapat" onClick={() => d.current?.close()}><Simge ad="kapat" /></button></header>
    <div className="ic">
      {l === null && <p className="s2">Aranıyor…</p>}
      {l?.length === 0 && <p className="s2">Daha dönüş noktası yok. Ctrl+S ile koyarsın; sonra buradan o ana dönersin.</p>}
      {l && l.length > 0 && <><p className="s2">Düzenleme o andaki hâline döner. Kayıtların silinmez, Geri al ile vazgeçebilirsin.</p>
        <ul className="noktalar">{l.map(n => <li key={n.kimlik}><Simge ad="gecmis" /><span className="kirp"><b>{n.ad}</b><small>{tarihYaz(n.zaman)}</small></span><button className="dg kck" disabled={calisiyor} aria-label={`${n.ad} noktasına dön`} onClick={() => void don(n)}>Dön</button></li>)}</ul></>}
    </div>
  </dialog>;
}
