import { expect, test } from 'vitest';
import { mp4Oku, sunumSn } from '../../src/ana/mp4.ts';
import { gorunenSonu, kaynakOku } from '../../src/ana/mp4-tablo.ts';
import { kutu } from '../../src/ana/mp4-yaz.ts';
import { KARE, kaynak, u32 } from './mp4-ornek.ts';

async function sure(ctts: number[], ...elst: number[]): Promise<number> {
  const k = kaynak({ boy: 100, ctts, ...(elst.length ? { elst: kutu('elst', u32(0, elst.length / 3, ...elst)) } : {}) }), b = await mp4Oku(k.oku, k.boy), t = await kaynakOku(k.oku, k.boy), sn = sunumSn(b.izler[0]!);
  expect(sn).toBeCloseTo(gorunenSonu(t.izler[0]!, t.zaman), 9); expect(b.sureSn).toBe(sn);
  return sn;
}
const DUZ = [KARE, 0], B = [1, 2, ...Array.from({ length: 33 }, () => [1, 5, 1, 2, 1, 0]).flat()], H = 0x10000;

test('başı kırpılmış videoda kesilen bölüm süreye katılmaz, B karesi olsa da olmasa da', async () => {
  expect(await sure(DUZ, 2720, 32, H)).toBeCloseTo(2.72, 9);
  expect(await sure(DUZ, 1500, 32, H)).toBeCloseTo(1.5, 9);
  expect(await sure(DUZ, 0, 32, H)).toBeCloseTo(2.72, 9);
  expect(await sure(B, 2720, 34, H)).toBeCloseTo(2.72, 9);
  expect(await sure(B, 1500, 34, H)).toBeCloseTo(1.5, 9);
  expect(await sure(DUZ, 500, -1, H, 2720, 32, H)).toBeCloseTo(3.22, 9);
});
test('kırpılmamış videonun süresi kare sayısı kadar kalır', async () => {
  for (const l of [[], [4000, 0, H], [4000, 1, H]]) expect(await sure(l[1] ? [KARE, 1] : DUZ, ...l)).toBeCloseTo(4, 9);
  expect(await sure(B, 4000, 2, H)).toBeCloseTo(4, 9);
  expect(await sure([KARE, -1], 4000, 0, H)).toBeCloseTo(3.96, 9);
});
test('görüntünün sonundan başlayan düzenleme videoyu sıfıra indirmez', async () => {
  const k = kaynak({ boy: 100, elst: kutu('elst', u32(0, 1, 0, 900, H)) });
  expect(sunumSn((await mp4Oku(k.oku, k.boy)).izler[0]!)).toBeCloseTo(4, 9);
});
