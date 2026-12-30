import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { istenenDosya, projeYeri, tekDosyaIletisi } from '../../src/ana/acilan.ts';

let k = '';
beforeEach(() => {
  k = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-acilan-'));
  fs.mkdirSync(path.join(k, 'Ağaç & şemsiye', 'nesil'), { recursive: true }); fs.mkdirSync(path.join(k, 'yalniz'));
  fs.writeFileSync(path.join(k, 'Ağaç & şemsiye', 'Ağaç & şemsiye.resona'), '{}'); fs.writeFileSync(path.join(k, 'Ağaç & şemsiye', 'eski.DUBLOR'), '{}');
  fs.writeFileSync(path.join(k, 'yalniz', 'a.resona'), '{}'); fs.writeFileSync(path.join(k, 'yalniz', 'a.exe'), ''); fs.mkdirSync(path.join(k, 'klasor.resona'));
});
afterEach(() => fs.rmSync(k, { recursive: true, force: true, maxRetries: 5 }));
const ileti = (d: unknown): string => { const y = projeYeri(d); return 'ileti' in y ? y.ileti : ''; };

test('komut satırından dosya alınır, seçenekler atlanır', () => {
  expect(istenenDosya([], 'C:\\x')).toBeNull();
  expect(istenenDosya(['--updated', '-psn', ''], 'C:\\x')).toBeNull();
  expect(istenenDosya(['--updated', 'C:\\a b\\ş.resona', 'C:\\c.resona'], 'C:\\x')).toBe('C:\\a b\\ş.resona');
  expect(istenenDosya(['a.resona'], 'C:\\x')).toBe('C:\\x\\a.resona');
  expect(istenenDosya(['a\0b.resona'], 'C:\\x')).toBeNull();
  expect(istenenDosya(['C:\\' + 'a'.repeat(40000)], 'C:\\x')).toBeNull();
});
test('proje dosyasının klasörü bulunur', () => {
  const d = path.join(k, 'Ağaç & şemsiye');
  expect(projeYeri(path.join(d, 'Ağaç & şemsiye.resona'))).toEqual({ klasor: d, ad: 'Ağaç & şemsiye' });
  expect(projeYeri(path.join(d, 'eski.DUBLOR'))).toEqual({ klasor: d, ad: 'eski' });
});
test('yabancı yollar reddedilir', () => {
  for (const d of [null, 5, {}, '', 'a.resona', 'C:a.resona', '\\a.resona', 'file:///C:/a.resona', 'https://a/b.resona', '\\\\?\\C:\\a.resona', '\\\\.\\pipe\\a.resona', 'C:\\a.txt:b.resona', 'C:\\a\n.resona', 'C:\\a|b.resona', 'C:\\a*.resona', 'C:\\' + 'a'.repeat(40000) + '.resona']) expect(ileti(d), String(d).slice(0, 60)).toBe('Bu dosya açılamıyor.');
  expect(ileti('\\\\sunucu\\pay\\a.resona')).toMatch(/^Ağdaki proje/);
  expect(ileti(path.join(k, 'yalniz', 'a.exe'))).toMatch(/Resona projesi değil/);
  expect(ileti(path.join(k, 'yok.resona'))).toMatch(/bulunamadı/);
  expect(ileti(path.join(k, 'klasor.resona'))).toMatch(/proje dosyası değil/);
  expect(ileti(path.join(k, 'yalniz', 'a.resona'))).toMatch(/tek başına açılmaz/);
});
test('tek başına duran proje dosyası ayırt edilir, ağdaki klasör engellenmez', () => {
  expect(tekDosyaIletisi(path.join(k, 'yalniz', 'a.resona'))).toBe(ileti(path.join(k, 'yalniz', 'a.resona')));
  expect(tekDosyaIletisi(path.join(k, 'yalniz', 'a.exe'))).toBeNull(); expect(tekDosyaIletisi(path.join(k, 'Ağaç & şemsiye', 'eski.DUBLOR'))).toBeNull();
});
