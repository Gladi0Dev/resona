import { boyKoy, cal, canli, donguCiz, donguSimdi, dur, imleceGit, imlecSuruk, kayitta, konumSimdi, proje, projesi, suruk, tepeAdimi, useArayuz } from '../durum.ts';
import { kayitIlki } from '../mantik/serit.ts';
import { SahneSeridi } from './SahneSeridi.tsx';
import { useMikrofonTekerlegi } from './Tekerlek.tsx';
import { tepeOku, tepeSurumu } from './tepeler.ts';

export const GUZEL_SERIT_BOY = 56;
const { getState: al, setState: koy } = useArayuz;
let birak: (() => void) | null = null;
const SERIT = {
  imlecOku: konumSimdi, imlecTasi: imlecSuruk, duzMu: () => al().hiz === 1, bolgeOku: donguSimdi, bolgeCiz: donguCiz, cal: () => void cal(), dur, caliyorMu: () => al().caliyor, kayittaMi: () => kayitta(),
  canliOku: () => { const p = proje(); return p && kayitta() && canli.kayitTepeler.length ? { tepeler: canli.kayitTepeler, bas: canli.kayitBas, kesin: canli.kayitBasKesin, adim: tepeAdimi(p.oran) } : null; },
  kayitIlkiOku: (bas: number) => { const p = proje(); return p ? kayitIlki(bas, al().kayit, p.oran) : bas; },
  tepeOku, tepeSurumu, surukBildir: (f: (() => boolean) | null) => { birak?.(); birak = f && suruk.ekle(f); },
};

const SERIT_D = { ...SERIT, imlecTasi: imleceGit };

export function KayitSeridi() {
  const p = useArayuz(projesi)!, replik = useArayuz(s => s.replik), boy = useArayuz(s => s.boylar.serit), tekerlek = useMikrofonTekerlegi();
  return <SahneSeridi {...SERIT} p={p} sol={tekerlek} seciliReplik={replik} boy={boy} boyKoy={(px, yaz) => boyKoy('serit', px, yaz)} gorunumOku={() => al().seritGorunum} gorunumKoy={g => koy({ seritGorunum: g })} />;
}
export function GuzelSeridi() {
  const p = useArayuz(projesi)!, boy = useArayuz(s => s.boylar.seritG);
  return <SahneSeridi {...SERIT_D} p={p} boy={boy} boyKoy={(px, yaz) => boyKoy('seritG', px, yaz)} varsayilanBoy={GUZEL_SERIT_BOY} gorunumOku={() => al().seritGorunum} gorunumKoy={g => koy({ seritGorunum: g })} />;
}
