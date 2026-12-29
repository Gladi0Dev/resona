import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { Efektler, efektleriAc } from '../../src/motor/efekt.ts';
import { sinamalar, tekSina } from './efekt-kopru.ts';

const URUN = path.resolve(import.meta.dirname, '../../dist/yerel/resona-efekt.node'), AGIR = new Set(['yuk', 'bellek: ac kapa']);

describe.skipIf(!fs.existsSync(URUN))('efekt köprüsü', () => {
  const e = fs.existsSync(URUN) ? new Efektler(URUN) : null!;
  for (const [ad] of sinamalar) if (!AGIR.has(ad)) test(ad, async () => { expect(await tekSina(ad, e, URUN)).toEqual([]); });
  test('liste süreçler arasında kopyalanabilir', () => {
    const { bilgi } = efektleriAc(URUN);
    expect(bilgi.hata).toBeNull();
    expect(structuredClone(bilgi)).toEqual(bilgi);
    expect(bilgi.liste.find(t => t.kimlik === 'kompresor')).toMatchObject({ ad: 'Kompresör', yetenek: expect.arrayContaining(['canli']) });
    expect(bilgi.liste.find(t => t.kimlik === 'normalize')!.yetenek).not.toContain('canli');
  });
});
test('eklenti yoksa program efektsiz sürer', () => {
  expect(efektleriAc(undefined)).toMatchObject({ e: null, bilgi: { liste: [] } });
  const y = efektleriAc(path.join(import.meta.dirname, 'yok.node'));
  expect(y.e).toBeNull(); expect(y.bilgi.liste).toEqual([]); expect(y.bilgi.hata).toBeTruthy();
});
