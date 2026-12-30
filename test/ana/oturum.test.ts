import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
vi.mock('electron', () => ({ default: {}, app: {}, BrowserWindow: class {}, ipcMain: {}, session: {}, protocol: {}, net: {}, powerSaveBlocker: {}, utilityProcess: {}, MessageChannelMain: class {} }));
import { izEkle } from '../../src/cekirdek/islemler.ts';
import { bosProjeyiSil, Oturum } from '../../src/ana/oturum.ts';

let kok = '';
beforeEach(() => { kok = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-oturum-')); });
afterEach(() => fs.rmSync(kok, { recursive: true, force: true, maxRetries: 5 }));
const kur = (ad: string): Oturum => Oturum.yeni(kok, ad, { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} });

test('yalnız o anda kurulan ve hiç dokunulmamış proje boş sayılır', async () => {
  const a = kur('a'); expect(a.bosKuruldu).toBe(true); await a.islemUygula(izEkle(a.proje, 'İz')!); expect(a.bosKuruldu).toBe(false); await a.kapat();
  const b = kur('b'); b.nokta('Elle'); expect(b.bosKuruldu).toBe(false); await b.kapat();
  fs.mkdirSync(path.join(kok, 'c')); const c = kur('c'); expect(c.bosKuruldu).toBe(false); await c.kapat();
  const d = kur('d'), klasor = d.klasor; await d.kapat(); expect(d.bosKuruldu).toBe(false); const e = Oturum.oku(klasor, { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} }); expect(e.bosKuruldu).toBe(false); await e.kapat();
});
test('boş proje silinir; içinde kayıt, medya ya da yabancı dosya varsa dokunulmaz', async () => {
  const a = kur('a'); await a.kapat(); expect(bosProjeyiSil(a.klasor)).toBe(true); expect(fs.existsSync(a.klasor)).toBe(false);
  for (const y of ['medya/kayit/x.wav', 'medya/video/x.mp4', 'cop/x', 'not.txt', 'onbellek/alt/x']) {
    const b = kur('b'), d = path.join(b.klasor, y); await b.kapat(); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, 'x');
    expect(bosProjeyiSil(b.klasor), y).toBe(false); expect(fs.existsSync(d)).toBe(true);
  }
});
