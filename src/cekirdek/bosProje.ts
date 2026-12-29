import type { Proje } from '../ortak/proje.ts';
import { bosIz, bosSerit } from './sema.ts';

export const RENKLER = ['#4C8DFF', '#F2A541', '#5CC98B', '#E0607E', '#9B7BFF', '#3FC1C9', '#D9C24A', '#C77DBA'] as const;

export function bosProje(ad: string, oran: Proje['oran']): Proje {
  const ana = crypto.randomUUID();
  return {
    id: crypto.randomUUID(), ad, oran, panYasasi: -3, zamanCizgisi: { id: crypto.randomUUID(), surum: 1 },
    zamanKodu: { hiz: { pay: 25, payda: 1 }, dusurmeli: false, baslangicKare: 0 },
    medya: [], belgeler: [], karakterler: [], replikler: [], alimlar: [],
    izler: [bosIz(crypto.randomUUID(), 'Özgün ses', '#8A8F98', 'kilavuz', ana)], buslar: [],
    master: { ...bosSerit(ana, 'Ana çıkış', '#C9CDD4'), hedefler: [], etkinHedef: 0 },
    klipler: [], otomasyon: [], isaretler: [], videolar: [], altyazilar: [],
  };
}
