import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { anaKod, dosyalar, ozet, paketDenetle, yerelIzler } from '../../betik/paket-denet.mjs';
import { KAYNAK_ADRESI, UCRETSIZ_METNI, UYGULAMA_KIMLIGI } from '../../src/ortak/sozlesme.ts';
import { bitir, denet, klasorAc, KOK } from './ana-ortak.mjs';

const c = (...a) => path.join(KOK, 'cikti', ...a), { version } = JSON.parse(fs.readFileSync(path.join(KOK, 'package.json'), 'utf8'));
const kurulum = `Resona-Kur-${version}.exe`, zip = `Resona-${version}-tasinabilir.zip`;
if (!fs.existsSync(c(kurulum))) { console.error('Önce npm run paket çalışmalı.'); process.exit(1); }
const onbellek = process.env.ELECTRON_BUILDER_CACHE ?? path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'), 'electron-builder/Cache');
const yedi = fs.readdirSync(onbellek, { recursive: true }).map(a => path.join(onbellek, a)).find(a => path.basename(a) === '7za.exe');
const k = klasorAc('paket-yayin'), utf16 = s => Buffer.from(s, 'utf16le');

for (const s of (await paketDenetle(c('win-unpacked'))).sonuc) denet(s.ad, s.tamam, s.ayrinti);
const a = dosyalar(c('win-unpacked')), ozetler = new Map(a.map(d => [d, ozet(c('win-unpacked', d))]));
for (const [ad, dosya] of [['kurulum', kurulum], ['taşınabilir paket', zip]]) {
  const h = path.join(k, dosya.slice(-3)), s = spawnSync(yedi, ['x', '-y', `-o${h}`, c(dosya)], { encoding: 'utf8', windowsHide: true });
  if (!fs.existsSync(h)) { denet(`${ad} içi açılır`, false, s.stderr); continue; }
  const b = dosyalar(h);
  denet(`${ad} içindeki dosyalar denetlenenle birebir aynı`, b.join() === a.join() && b.every(d => ozet(path.join(h, d)) === ozetler.get(d)), `${b.length} dosya`);
}
{ const ev = ['D:\\Kod\\resona'], var_ = [Buffer.from('?d:\\kod\\RESONA\\a.cpp'), Buffer.from('?D:/Kod/resona/a.ts'), Buffer.from('"D:\\\\Kod\\\\resona"'), utf16('D:\\Kod\\resona')]; denet('yerel yol denetimi her yazılışı yakalar', var_.every(b => yerelIzler(b, ev).length === 1) && !yerelIzler(Buffer.from('D:\\Kod\\baska'), ev).length); }
denet('commit edilmiş koddan yapıldı', !fs.readFileSync(c('win-unpacked/lisanslar/KAYNAK.txt'), 'utf8').includes('commit edilmemiş'));
denet('SHA256.txt doğru', fs.readFileSync(c('SHA256.txt'), 'utf8') === [kurulum, zip].map(d => `${ozet(c(d))}  ${d}\n`).join(''));

const bilgi = `${UCRETSIZ_METNI} ${KAYNAK_ADRESI}`, nsh = fs.readFileSync(c('ara/yayin/kurulum.nsh'), 'utf8');
denet('ücretsiz yazısı ve adres exe bilgisinde', [c('win-unpacked/Resona.exe'), c(kurulum)].every(d => fs.readFileSync(d).includes(utf16(bilgi))));
denet('ücretsiz yazısı ve adres kurulum ekranında', nsh.includes(`!define RESONA_UCRETSIZ "${UCRETSIZ_METNI}"`) && nsh.includes(`!define RESONA_KAYNAK "${KAYNAK_ADRESI}"`) && /WELCOMEPAGE_TEXT "[^"]*\$\{RESONA_UCRETSIZ\}[^"]*\$\{RESONA_KAYNAK\}/.test(nsh));
const sil = [...nsh.matchAll(/^ {2}Delete "\$INSTDIR\\([^"$]+)"$/gm)].map(m => m[1].replaceAll('\\', '/'));
denet('kaldırma listesi paketteki dosyaların tamamı', a.filter(d => d !== 'Resona.exe').every(d => sil.includes(d)));
denet('betik süreç öldürmez, klasörü toptan silmez', !/taskkill|Stop-Process|KillProc|RMDir\s+\/r/i.test(nsh));
const manifesto = d => /requestedExecutionLevel[^>]*level="(\w+)"/.exec(fs.readFileSync(d, 'latin1'))?.[1];
denet('yönetici izni istenmez', manifesto(c(kurulum)) === 'asInvoker' && manifesto(c('win-unpacked/Resona.exe')) === 'asInvoker', `${manifesto(c(kurulum))}, ${manifesto(c('win-unpacked/Resona.exe'))}`);
const ico = fs.readFileSync(path.join(KOK, 'paket/resona.ico')), enBuyuk = ico.subarray(ico.readUInt32LE(6 + 16 * (ico.readUInt16LE(4) - 1) + 12));
denet('exe ve kurulum Resona simgesini taşır', [c('win-unpacked/Resona.exe'), c(kurulum)].every(d => fs.readFileSync(d).includes(enBuyuk)));
denet('uygulama kimliği kodda', anaKod(c('win-unpacked')).includes(UYGULAMA_KIMLIGI));
if (fs.existsSync(c('sinama/win-unpacked'))) {
  const x = anaKod(c('win-unpacked')).split('\n'), z = anaKod(c('sinama/win-unpacked')).split('\n'), fark = x.flatMap((s, i) => s === z[i] ? [] : [s.trim()]);
  denet('sınama derlemesinden tek farkı bayrak', x.length === z.length && fark.length === 1 && /^(var|const) SINAMA_DERLEMESI = false;$/.test(fark[0]), fark.slice(0, 3).join(' | '));
} else denet('sınama derlemesiyle karşılaştırma', false, 'önce npm run paket -- --sinama');
fs.rmSync(k, { recursive: true, force: true, maxRetries: 5 });
bitir();
