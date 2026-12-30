import os from 'node:os';
import { diskBasvurulari } from '../cekirdek/depo.ts';
import { WavDosya } from '../cekirdek/wavDosya.ts';
import { efektleriAc } from '../motor/efekt.ts';
import type { IsciKomut, IsciOlay } from '../ortak/sozlesme.ts';
import { Iptal, iptalBak } from './akis.ts';
import { cozumle, yukseklikOlc } from './cozumle.ts';
import { isle } from './isle.ts';

const kapi = process.parentPort, yolla = (o: IsciOlay): void => kapi.postMessage(o), isler = new Map<string, AbortController>(), ARALIK_MS = 100;
try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { }
const { e, bilgi } = efektleriAc(process.argv[2]);

async function yap(k: Exclude<IsciKomut, { t: 'iptal' }>, iptal: AbortSignal): Promise<IsciOlay> {
  let son = 0;
  const ilerle = (oran: number): void => { const s = performance.now(); if (s - son > ARALIK_MS) { son = s; yolla({ t: 'ilerleme', is: k.is, oran }); } };
  if (k.t === 'isle') { if (!e) throw new Error(bilgi.hata ?? 'Efektler yok.'); return { t: 'islendi', is: k.is, dosya: await isle(e, k, iptal, ilerle) }; }
  if (k.t === 'tara') return { t: 'tarandi', is: k.is, veri: await diskBasvurulari(k.proje, () => iptalBak(iptal)) };
  const w = await WavDosya.ac(k.kaynak);
  try { if (k.t === 'olc') return { t: 'olculdu', is: k.is, lufs: await yukseklikOlc(w, k.bas, k.son, iptal) }; return { t: 'cozumlendi', is: k.is, cozum: await cozumle(w, iptal, ilerle) }; } finally { w.kapat(); }
}
kapi.on('message', m => {
  const k = m.data as IsciKomut;
  if (k.t === 'iptal') { isler.get(k.is)?.abort(); return; }
  const c = new AbortController();
  isler.set(k.is, c);
  yap(k, c.signal).then(yolla, (h: unknown) => {
    const iptal = c.signal.aborted || h instanceof Iptal, kod = iptal ? 'iptal' : String((h as NodeJS.ErrnoException)?.code ?? 'ic');
    if (!iptal) console.error('Ses işlenemedi:', kod);
    yolla({ t: 'hata', is: k.is, kod, ileti: h instanceof Error ? h.message : String(h) });
  }).finally(() => { isler.delete(k.is); });
});
yolla({ t: 'hazir', efektler: bilgi });
