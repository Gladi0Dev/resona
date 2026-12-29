import { boyKoy, cal, canli, donguCiz, donguSimdi, dur, gorunumKoy, imleceGit, imlecSuruk, kayitta, konumSimdi, proje, projesi, suruk, tepeAdimi, useArayuz } from '../durum.ts';
import { EN_SIK } from '../mantik/gorunum.ts';
import { elleKaydi } from './Cizelge.tsx';
import { SahneSeridi } from './SahneSeridi.tsx';
import { tepeOku, tepeSurumu } from './tepeler.ts';

export const DUZELT_SERIT_BOY = 64, GUZEL_SERIT_BOY = 56;
const { getState: al, setState: koy } = useArayuz;
let birak: (() => void) | null = null;
const SERIT = {
  imlecOku: konumSimdi, imlecTasi: imlecSuruk, duzMu: () => al().hiz === 1, bolgeOku: donguSimdi, bolgeCiz: donguCiz, cal: () => void cal(), dur, caliyorMu: () => al().caliyor, kayittaMi: () => kayitta(),
  canliOku: () => { const p = proje(); return p && kayitta() && canli.kayitTepeler.length ? { tepeler: canli.kayitTepeler, bas: canli.kayitBas, kesin: canli.kayitBasKesin, adim: tepeAdimi(p.oran) } : null; },
  tepeOku, tepeSurumu, surukBildir: (f: (() => boolean) | null) => { birak?.(); birak = f && suruk.ekle(f); },
};

const SERIT_D = { ...SERIT, imlecTasi: imleceGit };

export function KayitSeridi() {
  const p = useArayuz(projesi)!, replik = useArayuz(s => s.replik), boy = useArayuz(s => s.boylar.serit);
  return <SahneSeridi {...SERIT} p={p} seciliReplik={replik} boy={boy} boyKoy={(px, yaz) => boyKoy('serit', px, yaz)} gorunumOku={() => al().seritGorunum} gorunumKoy={g => koy({ seritGorunum: g })} />;
}
export function GuzelSeridi() {
  const p = useArayuz(projesi)!, boy = useArayuz(s => s.boylar.seritG);
  return <SahneSeridi {...SERIT_D} p={p} boy={boy} boyKoy={(px, yaz) => boyKoy('seritG', px, yaz)} varsayilanBoy={GUZEL_SERIT_BOY} gorunumOku={() => al().seritGorunum} gorunumKoy={g => koy({ seritGorunum: g })} />;
}
export function DuzeltSeridi() {
  const p = useArayuz(projesi)!, en = useArayuz(s => s.en), boy = useArayuz(s => s.boylar.seritD);
  return <SahneSeridi {...SERIT_D} p={p} boy={boy} boyKoy={(px, yaz) => boyKoy('seritD', px, yaz)} varsayilanBoy={DUZELT_SERIT_BOY} gorunumOku={() => al().gorunum} gorunumKoy={gorunumKoy} gorunumEn={en} enYakin={EN_SIK} izler={false} elleDegisti={elleKaydi} />;
}
