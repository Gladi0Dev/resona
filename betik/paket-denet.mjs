import asar from '@electron/asar';
import { FuseV1Options, getCurrentFuseWire } from '@electron/fuses';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AC = 49, KAPALI = 48;
export const SIGORTALAR = { RunAsNode: false, EnableNodeOptionsEnvironmentVariable: false, EnableNodeCliInspectArguments: false, EnableEmbeddedAsarIntegrityValidation: true, OnlyLoadAppFromAsar: true, GrantFileProtocolExtraPrivileges: false };
export const YEREL = ['resona-aygit.exe', 'resona-efekt.node', 'resona-yazici.exe'];
const ELEKTRON = /^(chrome_(100|200)_percent\.pak|(d3dcompiler_47|dxcompiler|dxil|electron_wer|ffmpeg|libEGL|libGLESv2|vk_swiftshader|vulkan-1)\.dll|icudtl\.dat|resources\.pak|(snapshot_blob|v8_context_snapshot)\.bin|vk_swiftshader_icd\.json|locales\/(tr|en-US)\.pak)$/;
const UYGULAMA = /^(package\.json|dist\/arayuz\/index\.html|dist\/arayuz\/assets\/[\w.-]+\.(js|css|svg|png|woff2)|dist\/main\/(main|motor|isci|preload|cozucu-preload|kodlayici-preload)\.cjs|dist\/main\/(cozucu|kodlayici)\.js|dist\/main\/arayuz-tablosu\.json)$/;
const LISANS = ['AUDACITY.txt', 'ELECTRON.txt', 'GPL-2.0.txt', 'KAYNAK.txt', 'KAYNAKLAR.txt', 'LGPL-2.1.txt', 'LICENSE.electron.txt', 'LICENSES.chromium.html', 'NPM.txt', 'Nyquist.txt', 'wxWindows.txt'];

export const dosyalar = k => fs.readdirSync(k, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(k, path.join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
export const ozet = y => createHash('sha256').update(fs.readFileSync(y)).digest('hex');
export const anaKod = klasor => asar.extractFile(path.join(klasor, 'resources/app.asar'), path.join('dist', 'main', 'main.cjs')).toString('utf8');

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function yerelIzler(veri, kokler = [KOK, os.homedir()]) {
  const l = veri.toString('latin1').toLowerCase();
  return kokler.filter(k => [k, k.replaceAll('\\', '/'), k.replaceAll('\\', '\\\\')].some(b => ['utf8', 'utf16le'].some(t => l.includes(Buffer.from(b, t).toString('latin1').toLowerCase()))));
}

export async function paketDenetle(klasor, { sinama = false, exe = 'Resona.exe' } = {}) {
  const kalan = [], say = (ad, kosul, ayrinti = '') => { sonuc.push({ ad, tamam: !!kosul, ayrinti }); if (!kosul) kalan.push(`${ad} ${ayrinti}`.trim()); }, sonuc = [];
  const l = dosyalar(klasor), yabanci = l.filter(d => d !== exe && d !== 'LICENSE' && d !== 'resources/app.asar' && !ELEKTRON.test(d) && !YEREL.some(y => d === `resources/yerel/${y}`) && !LISANS.some(y => d === `lisanslar/${y}`));
  say('paket yalnız gereken dosyaları taşır', !yabanci.length, yabanci.join(', '));
  const eksik = [exe, 'LICENSE', 'ffmpeg.dll', 'resources/app.asar', ...YEREL.map(y => `resources/yerel/${y}`), ...LISANS.map(y => `lisanslar/${y}`)].filter(d => !l.includes(d));
  say('gereken dosyaların hepsi var', !eksik.length, eksik.join(', '));
  const ic = asar.listPackage(path.join(klasor, 'resources/app.asar')).map(d => d.replaceAll('\\', '/').slice(1)).filter(d => /\.\w+$/.test(d)), fazla = ic.filter(d => !UYGULAMA.test(d));
  say('uygulama arşivi yalnız derlenmiş kod taşır', !fazla.length && ic.length > 10, fazla.join(', ') || `${ic.length} dosya`);
  const kod = anaKod(klasor), bayrak = [...kod.matchAll(/SINAMA_DERLEMESI = (true|false);/g)].map(m => m[1]);
  say(sinama ? 'sınama bayrağı gömülü' : 'yayın paketinde sınama bayrağı yok', bayrak.length === 1 && bayrak[0] === String(sinama), bayrak.join());
  const tel = await getCurrentFuseWire(path.join(klasor, exe)), acik = Object.entries(SIGORTALAR).filter(([ad, v]) => tel[FuseV1Options[ad]] !== (v ? AC : KAPALI)).map(([ad]) => ad);
  say('Electron sigortaları', !acik.length, acik.join(', '));
  const izli = l.filter(d => !ELEKTRON.test(d) && yerelIzler(fs.readFileSync(path.join(klasor, d))).length);
  say('dosyalarda derleme klasörünün ya da kullanıcının yolu yok', !izli.length, izli.join(', '));
  const npm = fs.readFileSync(path.join(klasor, 'lisanslar/NPM.txt'), 'utf8');
  say('npm lisansları', ['react', 'react-dom', 'scheduler', 'zustand'].every(p => new RegExp(`^${p} \\d`, 'm').test(npm)));
  const chromium = fs.readFileSync(path.join(klasor, 'lisanslar/LICENSES.chromium.html'), 'utf8');
  say('FFmpeg bildirimi', /<span class="title">ffmpeg<\/span>[\s\S]{0,600}Lesser General Public License version 2\.1/.test(chromium) && fs.readFileSync(path.join(klasor, 'lisanslar/ELECTRON.txt'), 'utf8').includes('ffmpeg.dll'));
  return { sonuc, kalan };
}
