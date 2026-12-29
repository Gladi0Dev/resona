import { expect, test, vi } from 'vitest';

vi.mock('electron', () => ({ utilityProcess: {}, app: {}, MessageChannelMain: class {} }));
const { efektKapanir } = await import('../../src/ana/ses.ts');

test('motor durunca efektler ne zaman kapanır', () => {
  const o = { kod: 1, acildi: true, zincirli: true, onceki: Infinity };
  expect(efektKapanir(o)).toBe(false);
  expect(efektKapanir({ ...o, onceki: 30_000 })).toBe(true);
  expect(efektKapanir({ ...o, onceki: 61_000 })).toBe(false);
  expect(efektKapanir({ ...o, kod: 0xC0000005 })).toBe(true);
  expect(efektKapanir({ ...o, kod: -1073741819 })).toBe(true);
  expect(efektKapanir({ ...o, kod: 0xC0000005, zincirli: false })).toBe(false);
  expect(efektKapanir({ ...o, zincirli: false, onceki: 1000 })).toBe(false);
  expect(efektKapanir({ ...o, acildi: false, zincirli: false })).toBe(true);
});
