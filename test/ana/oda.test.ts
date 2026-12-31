import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import path from 'node:path';
import { gecici, temizle } from '../cekirdek/uretec.ts';
import { duyulan, kadar, Kisi, KURMA, sunucuKodu } from './odaOrtak.ts';
import { odaSahteAc, type OdaSahte } from './odaSahte.ts';

vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => '' }, ipcMain: { handle: () => {} }, BrowserWindow: class {}, session: {}, protocol: {}, net: {}, utilityProcess: {}, MessageChannelMain: class {} }));
let k = '', s: OdaSahte;
const kisiler: Kisi[] = [], kisi = (ad: string, a?: ConstructorParameters<typeof Kisi>[1]): Kisi => { const x = new Kisi(path.join(k, ad), a); kisiler.push(x); return x; };
beforeEach(async () => { k = gecici('oda'); s = await odaSahteAc(KURMA); });
afterEach(async () => { for (const x of kisiler.splice(0)) await x.kapat(); await s.dur(); temizle(k); });
async function kur(replik: [string, string][] = [['Bir', 'Ayşe'], ['İki', 'Ayşe'], ['Üç', 'Mehmet']]): Promise<[Kisi, Kisi]> {
  const y = kisi('yonetmen'), o = kisi('oyuncu');
  await y.yeniProje('Bölüm 1'); await y.replikler(replik);
  await y.oda.ac({ ad: 'Yönetmen', video: false, sunucuKodu: sunucuKodu(s.sunucu) });
  await y.oda.davetKopyala();
  await o.katil(y.pano, 'Ayşe', ['Ayşe']);
  await kadar('iki bağ', () => y.durum?.kisiler.filter(x => x.bagli).length === 2 && o.durum?.kisiler.filter(x => x.bagli).length === 2);
  return [y, o];
}

test('oda açılır, oyuncu katılır, kaydı yönetmene bir kez ve bit bit aynı gelir', async () => {
  const [y, o] = await kur();
  expect(o.p.replikler.map(r => [r.metin, r.durum])).toEqual([['Bir', 'bos'], ['İki', 'bos'], ['Üç', 'gereksiz']]);
  await o.kaydet(o.replik(0).id);
  await kadar('gelen kayıt', () => duyulan(y.p, y.replik(0).id).length === 1);
  expect(y.ses(y.p.alimlar[0]!)).toEqual(o.ses(o.p.alimlar[0]!)); expect(y.p.alimlar[0]!.etiket).toBe('Ayşe');
  await kadar('yönetmende', () => o.durum?.replikler[o.replik(0).id] === 'yonetmende');
  expect(y.o!.depo.geriAd).not.toBe('Paket'); expect(y.p.alimlar.length).toBe(1);
  await y.metin(1, 'İki değişti'); await kadar('metin', () => o.replik(1).metin === 'İki değişti');
});
