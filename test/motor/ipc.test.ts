import { beforeEach, describe, expect, test, vi } from 'vitest';
const kanallar = new Map<string, (e: unknown, ...a: unknown[]) => Promise<unknown>>();
vi.mock('electron', () => ({ ipcMain: { handle: (k: string, f: (e: unknown, ...a: unknown[]) => Promise<unknown>) => { kanallar.set(k, f); } } }));
const { kaydet, KullaniciHatasi } = await import('../../src/ana/ipc.ts');
const { dizge, islem, kimlik, ornek, tam } = await import('../../src/ana/sema.ts');

const ana = { origin: 'resona://uygulama' }, w = { id: 1, mainFrame: ana, isDestroyed: () => false };
const olay = (ek: object = {}): unknown => ({ sender: w, senderFrame: ana, ...ek });
let cagrildi = 0;
beforeEach(() => { cagrildi = 0; vi.spyOn(console, 'error').mockImplementation(() => {}); });
kaydet('a', 'resona://uygulama', () => w as never, [kimlik, ornek], () => { cagrildi++; return { tamam: true, deger: 1 }; });
kaydet('islem', 'resona://uygulama', () => w as never, [islem], () => { cagrildi++; return { tamam: true, deger: null }; });
kaydet('hata', 'resona://uygulama', () => w as never, [dizge(5)], a => { if (a === 'k') throw new KullaniciHatasi('x', 'Düz ileti.'); throw Object.assign(new Error('C:\\gizli\\yol açılamadı'), { code: 'EACCES' }); });
kaydet('kapali', 'resona://uygulama', () => null, [], () => { cagrildi++; });
kaydet('tam', 'resona://uygulama', () => w as never, [tam(1, 10)], () => { cagrildi++; return { tamam: true, deger: null }; });
const ID = '3f2b8c1e-5d4a-4c6b-9e7f-0a1b2c3d4e5f';

describe('ipc', () => {
  test('doğru gönderen geçer', async () => { expect(await kanallar.get('a')!(olay(), ID, 5)).toEqual({ tamam: true, deger: 1 }); });
  test.each([
    ['başka pencere', { sender: { ...w, id: 2 } }], ['alt çerçeve', { senderFrame: { origin: 'resona://uygulama' } }], ['çerçeve yok', { senderFrame: null }],
  ])('%s reddedilir', async (_ad, ek) => { expect(await kanallar.get('a')!(olay(ek), ID, 5)).toMatchObject({ tamam: false, kod: 'yetki' }); expect(cagrildi).toBe(0); });
  test.each(['https://kotu.example', 'resona://cozucu', 'null', 'file://'])('köken %s reddedilir', async o => {
    const f = { origin: o }; expect(await kanallar.get('a')!({ sender: { ...w, mainFrame: f }, senderFrame: f }, ID, 5)).toMatchObject({ kod: 'yetki' }); expect(cagrildi).toBe(0);
  });
  test('pencere kapalıyken reddedilir', async () => { expect(await kanallar.get('kapali')!(olay())).toMatchObject({ kod: 'yetki' }); });
  test.each([[[]], [[ID]], [[ID, 1.5]], [[ID, NaN]], [[ID, -1]], [[ID, '5']], [[ID, 2 ** 53]], [[ID, 5, 6]], [['../x', 5]], [[{ toString: () => ID }, 5]], [[null, 5]]])('şema dışı %j reddedilir', async a => {
    expect(await kanallar.get('a')!(olay(), ...a)).toMatchObject({ tamam: false, kod: 'gecersiz' }); expect(cagrildi).toBe(0);
  });
  test('işlem: yalnız arayüzün yazabileceği tablolar', async () => {
    const f = kanallar.get('islem')!, i = (ileri: unknown[]): unknown => ({ ad: 'x', ileri, geri: [] });
    for (const t of ['medya', 'belgeler', 'videolar', 'altyazilar', '__proto__', 'constructor']) expect(await f(olay(), i([{ tablo: t, id: ID, deger: null }])), t).toMatchObject({ kod: 'gecersiz' });
    for (const x of [null, 5, 'x', [], {}, i([{ tablo: 'klipler', id: ID, deger: { id: ID } }]), i(Array.from({ length: 200001 }, () => ({ tablo: 'klipler', id: ID, deger: null })))]) expect(await f(olay(), x)).toMatchObject({ kod: 'gecersiz' });
    expect(cagrildi).toBe(0);
  });
  test('hata iletisi yol sızdırmaz', async () => {
    expect(await kanallar.get('hata')!(olay(), 'k')).toEqual({ tamam: false, kod: 'x', ileti: 'Düz ileti.' });
    expect(JSON.stringify(await kanallar.get('hata')!(olay(), 'z'))).not.toContain('gizli');
  });
});
