import { useEffect, useRef, useState } from 'react';
import { KAYNAK_ADRESI, UCRETSIZ_METNI, URUN_ADI } from '../../ortak/sozlesme.ts';
import { cagir, useArayuz } from '../durum.ts';
import { kopru } from '../kopru.ts';
import { Simge } from './ortak.tsx';

export function Hakkinda() {
  const d = useRef<HTMLDialogElement>(null), [surum, surumKoy] = useState('');
  useEffect(() => { d.current?.showModal(); kopru().surum().then(surumKoy, h => console.error(h)); }, []);
  const ac = (ne: 'kod' | 'lisans'): void => void cagir(kopru().kaynakAc(ne));
  return <dialog className="pencere hakkinda" ref={d} aria-label={`${URUN_ADI} hakkında`} onClose={() => useArayuz.setState({ hakkindaAcik: false })}>
    <header><h2>{URUN_ADI} {surum}</h2><button className="dg kare duz" aria-label="Kapat" title="Kapat" onClick={() => d.current?.close()}><Simge ad="kapat" /></button></header>
    <div className="ic">
      <p>{UCRETSIZ_METNI}</p>
      <p className="s2">Açık kaynaktır, GPL-3.0 lisansıyla dağıtılır. Bu sürümün kaynak kodu {surum && <><b>v{surum}</b> etiketiyle </>}şuradadır:<br /><span className="hkAdres">{KAYNAK_ADRESI}</span></p>
      <p className="s2">Efektleri Audacity 4.0.2 kodu yapar. Program Electron, Chromium, FFmpeg ve React parçaları da içerir. Hepsinin lisansı lisans klasöründedir.</p>
      <p className="s3 k">Resona, Audacity ya da Steinberg’in ürünü değildir. ASIO is a registered trademark of Steinberg Media Technologies GmbH.</p>
    </div>
    <footer><button className="dg" onClick={() => ac('lisans')}>Lisansları aç</button><button className="dg" onClick={() => ac('kod')}>Kaynak kodunu aç</button></footer>
  </dialog>;
}
