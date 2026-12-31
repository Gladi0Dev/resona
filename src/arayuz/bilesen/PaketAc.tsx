import { useEffect, useRef } from 'react';
import type { PaketOnizleme } from '../../ortak/paket.ts';
import { paketiAl, paketKapat, useArayuz } from '../durum.ts';
import { boyYaz, paketMetni } from '../mantik/paket.ts';
import { degisken, Simge } from './ortak.tsx';

export function PaketAc({ o }: { o: PaketOnizleme }) {
  const d = useRef<HTMLDialogElement>(null), dugme = useRef<HTMLButtonElement>(null), aliniyor = useArayuz(s => s.paketAliniyor), hata = useArayuz(s => s.paketHatasi), sirada = useArayuz(s => s.paketSirada), aktar = useArayuz(s => s.aktar), acik = useArayuz(s => s.durum?.proje?.ad ?? null);
  const metin = useRef(paketMetni(o, acik)), m = metin.current;
  useEffect(() => { d.current?.showModal(); dugme.current?.focus(); }, []);
  useEffect(() => { d.current?.setAttribute('closedby', aliniyor ? 'none' : 'closerequest'); if (!aliniyor) dugme.current?.focus(); }, [aliniyor]);
  const kapat = (): void => d.current?.close();
  return <dialog className="pencere paketP" ref={d} aria-label="Ekip paketi" onClose={() => { if (useArayuz.getState().paketAliniyor) d.current?.showModal(); else paketKapat(); }} onCancel={e => { if (aliniyor) e.preventDefault(); }}>
    <header><h2>{m.baslik}</h2><button className="dg kare duz" aria-label="Kapat" title="Kapat" disabled={aliniyor} onClick={kapat}><Simge ad="kapat" /></button></header>
    <div className="ic">
      {m.proje && <p className="paketAd">{m.proje}</p>}
      <ul className="denetim">{m.satirlar.map(s => <li key={s.yazi} className={s.uyari ? 'uyari' : undefined}><Simge ad={s.simge} /><span>{s.yazi}</span></li>)}</ul>
      {m.not && <p className="s2">{m.not}</p>}
      <p className="s3 k dosyaA">{o.dosyaAdi} · {boyYaz(o.boy)}{sirada > 0 && ` · Sırada ${sirada} paket daha var`}</p>
      {aliniyor && <div className={aktar.calisiyor ? 'cubukI' : 'cubukI belirsiz'} role="progressbar" aria-label={m.suruyor} {...(aktar.calisiyor ? { 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(aktar.oran * 100) } : {})}><i style={degisken({ '--oran': aktar.calisiyor ? aktar.oran : 0.3 })} /></div>}
      {hata && <p className="sonuc hata" role="alert"><Simge ad="uyar" /><span className="es">{hata}</span></p>}
    </div>
    <footer onKeyDown={e => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }}>
      <span className="es s2 k" role="status">{aliniyor && `${m.suruyor}…`}</span>
      {m.dugme ? <><button className="dg" ref={m.odakVazgecte ? dugme : undefined} disabled={aliniyor} onClick={kapat}>Vazgeç</button><button className="dg asil" ref={m.odakVazgecte ? undefined : dugme} disabled={aliniyor} onClick={e => { if (e.detail < 2) void paketiAl(); }}>{m.dugme}</button></> : <button className="dg asil" ref={dugme} onClick={kapat}>Kapat</button>}
    </footer>
  </dialog>;
}
