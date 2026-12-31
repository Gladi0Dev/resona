import { expect, test } from 'vitest';
import { adGecerli, sunucuKodu, yerelMi } from '../betik/kod.ts';

test('OS10 sunucu kodu sınama değeri', () => {
  const kod = sunucuKodu(Uint8Array.from({ length: 32 }, (_, i) => 32 + i), 'oda.ornek.test');
  expect(kod).toBe('RESONAS1 04G228H34GJJC9S854N2PB1D5RQK0C9J6CT3ADHQ70WKMESW7MZ3Y3KFCHGJWVVJDSJPPBKMCNSQ87R5H2GG');
});
test('sunucu adı', () => {
  for (const ad of ['oda.ornek.test', 'a-b.workers.dev', 'localhost:8787', '127.0.0.1:1']) expect([ad, adGecerli(ad)]).toEqual([ad, true]);
  for (const ad of ['', 'oda', 'Oda.ornek.test', 'https://oda.ornek.test', 'oda.ornek.test/', 'oda.ornek.test:443', 'localhost', 'localhost:0', 'localhost:99999', '-a.test', 'ödâ.test', '1.2.3.4', `${'a.'.repeat(50)}test`]) expect([ad, adGecerli(ad)]).toEqual([ad, false]);
  expect([yerelMi('localhost:8787'), yerelMi('oda.ornek.test')]).toEqual([true, false]);
});
