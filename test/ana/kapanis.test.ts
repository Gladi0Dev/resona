import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, expect, test, vi } from 'vitest';
import { izEkle } from '../../src/cekirdek/islemler.ts';
import { wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { AygitSureci } from '../../src/ana/aygit-sureci.ts';
import { yetis } from '../../src/ana/yetis.ts';

vi.mock('electron', () => ({ ipcMain: {}, BrowserWindow: class {}, session: {}, protocol: {}, powerSaveBlocker: {} }));
const { Oturum } = await import('../../src/ana/oturum.ts');
const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-kapanis-')), bitmez = new Promise<never>(() => {});
afterAll(() => { for (const y of fs.readdirSync(kok, { recursive: true, encoding: 'utf8' })) fs.chmodSync(path.join(kok, y), 0o666); fs.rmSync(kok, { recursive: true, force: true }); });
const ayar = { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} };
const sure = async (is: Promise<unknown>): Promise<number> => { const t0 = performance.now(); await is; return performance.now() - t0; };

test('yetis bekleyişi sınırlar, işin hatasını taşır', async () => {
  expect(await yetis(Promise.resolve(), 1000)).toBe(true);
  expect(await yetis(bitmez, 20)).toBe(false);
  await expect(yetis(Promise.reject(new Error('x')), 1000)).rejects.toThrow('x');
  const dur = new AbortController(), is = yetis(bitmez, 20, dur.signal);
  expect(await Promise.race([is, new Promise(c => setTimeout(c, 80, 'bekliyor'))])).toBe('bekliyor');
  dur.abort();
  expect(await is).toBe(false);
  expect(await yetis(bitmez, 20, dur.signal)).toBe(false);
});

test('bitmeyen iş projeyi açık tutmaz, değişiklikler yazılmış olur', async () => {
  const o = Oturum.yeni(kok, 'Takılan', ayar);
  await o.islemUygula(izEkle(o.proje, 'Yeni iz')!);
  (o as unknown as { izle(p: Promise<unknown>): void }).izle(bitmez);
  expect(await sure(o.kapat())).toBeLessThan(6000);
  const y = Oturum.oku(o.klasor, ayar);
  expect(y.proje.izler.some(z => z.ad === 'Yeni iz')).toBe(true);
  await y.kapat();
});

test('cevaplanmamış soru kapanışı bekletmez, kopya geride kalmaz', async () => {
  let soruldu = false;
  const o = Oturum.yeni(kok, 'Soru', { ...ayar, sor: () => { soruldu = true; return bitmez; } }), wav = path.join(kok, 'a.wav');
  fs.writeFileSync(wav, Buffer.concat([wavBasligiYaz({ oran: 48000, kanal: 1, kare: 4800, depo: 'f32' }), Buffer.alloc(19200)]));
  await o.ekle(wav, 'ses');
  const ikinci = o.ekle(wav, 'ses').catch((e: { kod?: string }) => e.kod);
  await vi.waitFor(() => { expect(soruldu).toBe(true); });
  expect(await sure(o.kapat())).toBeLessThan(1000);
  expect(await ikinci).toBe('vazgecildi');
  expect(fs.readdirSync(path.join(o.klasor, 'medya', 'ice-alinan'))).toHaveLength(1);
});

test('kapanmayan aygıt süreci durdurulur, bekleyen komut boşa çıkar', async () => {
  const s = new AygitSureci(process.execPath, ['-e', 'process.stdin.resume(); setInterval(() => {}, 1000)'], () => {}, () => {}), y = s.komut({ k: 'listele' }, 60_000);
  expect(await sure(s.kapat())).toBeLessThan(6500);
  expect((await y).kod).toBe('surecOldu');
  expect(s.bitti).toBe(true);
});
