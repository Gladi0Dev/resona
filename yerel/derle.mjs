import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sinama = process.argv.includes('--sinama');
const cikti = path.join(kok, 'dist/yerel', sinama ? 'sinama' : '');
const ara = path.join(kok, 'dist/yerel/.onbellek');
fs.mkdirSync(cikti, { recursive: true }); fs.mkdirSync(ara, { recursive: true });
const hepsi = [
  { ad: 'resona-aygit', kaynak: 'yerel/aygit/aygit.cpp', kitap: ['ole32', 'oleaut32', 'uuid', 'avrt', 'advapi32', 'winmm', 'user32'] },
  { ad: 'resona-yazici', kaynak: 'yerel/yazici/yazici.cpp', kitap: ['bcrypt'] },
];
const hedefler = hepsi;
const son = m => { console.error(m); process.exit(1); };
const kos = (exe, arg, sec = {}) => new Promise(r => {
  const c = spawn(exe, arg, { cwd: kok, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...sec });
  let o = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d);
  c.on('error', e => r({ kod: 1, o: String(e) })); c.on('close', kod => r({ kod, o }));
});
const yeniYol = ad => path.join(ara, `yeni-${process.pid}-${ad}.exe`);
async function yerineKoy(ad) {
  const h = path.join(cikti, `${ad}.exe`);
  for (let i = 0; ; i++) try { if (fs.existsSync(h)) fs.renameSync(h, path.join(ara, `eski-${process.pid}-${i}-${ad}.exe`)); fs.renameSync(yeniYol(ad), h); return; } catch (e) { if (i >= 5) throw e; await new Promise(r => setTimeout(r, 1000)); }
}

const vsKlasor = path.join(process.env['ProgramFiles(x86)'] ?? 'C:/Program Files (x86)', 'Microsoft Visual Studio/Installer');
function vcvars() {
  const vswhere = path.join(vsKlasor, 'vswhere.exe');
  if (!fs.existsSync(vswhere)) return { neden: 'Visual Studio Build Tools kurulu değil (vswhere.exe yok)' };
  const s = spawnSync(vswhere, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8', windowsHide: true });
  const y = (s.stdout ?? '').trim().split(/\r?\n/)[0], v = y && path.join(y, 'VC/Auxiliary/Build/vcvars64.bat');
  return v && fs.existsSync(v) ? { yol: v } : { neden: 'Build Tools kurulumunda C++ araçları yok ya da kurulum bitmemiş' };
}
const vc = process.argv.includes('--zig') ? { neden: '' } : vcvars();
if (process.argv.includes('--msvc') && !vc.yol) son(`MSVC bulunamadı: ${vc.neden}. Zig ile derlemek için --zig kullanın.`);
const msvc = !!vc.yol;

const bas = performance.now();
let isler;
if (msvc) {
  isler = hedefler.map(h => {
    const klasor = path.join(ara, `msvc-${h.ad}${sinama ? '-sinama' : ''}`); fs.mkdirSync(klasor, { recursive: true });
    const cl = ['cl', '/nologo', '/std:c++20', '/utf-8', '/O2', '/MT', '/EHsc', '/W3', '/guard:cf', '/DNDEBUG', ...(sinama ? ['/DRESONA_SINAMA'] : []),
      `/Fo"${klasor}\\\\"`, `/Fe"${yeniYol(h.ad)}"`, `"${path.join(kok, h.kaynak)}"`, '/link', ...h.kitap.map(k => k + '.lib'),
      '/SUBSYSTEM:WINDOWS', '/ENTRY:mainCRTStartup', '/guard:cf', '/DYNAMICBASE', '/HIGHENTROPYVA', '/NXCOMPAT', '/DEPENDENTLOADFLAG:0x800'].join(' ');
    const bat = path.join(klasor, 'derle.bat');
    fs.writeFileSync(bat, `@echo off\r\nchcp 65001 >nul\r\nset "PATH=${vsKlasor};%PATH%"\r\ncall "${vc.yol}" >nul || exit /b 1\r\n${cl}\r\n`);
    return kos(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${bat}"`], { windowsVerbatimArguments: true });
  });
} else {
  const zig = process.env.ZIG ?? '';
  if (!fs.existsSync(zig)) son(process.argv.includes('--zig') ? "ZIG ortam değişkenine zig.exe'nin tam yolunu yaz." : `C++ derleyicisi bulunamadı: ${vc.neden}. Visual Studio Build Tools'u "C++ ile masaüstü geliştirme" seçeneğiyle kur.`);
  const env = { ...process.env, ZIG_GLOBAL_CACHE_DIR: path.join(ara, 'zig'), ZIG_LOCAL_CACHE_DIR: path.join(ara, 'zig-yerel') };
  isler = hedefler.map(h => kos(zig, ['c++', '-target', 'x86_64-windows-gnu', '-O2', '-std=c++20', '-Wall', '-Wextra', '-Wno-missing-field-initializers', '-Wno-unknown-pragmas', '-DNDEBUG',
    ...(sinama ? ['-DRESONA_SINAMA'] : []), '-static', '-s', h.kaynak, '-o', yeniYol(h.ad),
    ...h.kitap.map(k => '-l' + k), '-Wl,--subsystem,windows'], { env }));
}
const s = await Promise.all(isler);
let hata = false;
s.forEach((r, i) => { if (r.o.trim()) console.error(r.o.trim()); if (r.kod !== 0) { hata = true; console.error(`${hedefler[i].ad} derlenemedi (${r.kod}).`); } });
if (!hata) for (const h of hedefler) await yerineKoy(h.ad).catch(e => { hata = true; console.error(`${h.ad}.exe yerine konamadı: ${e.message}`); });
for (const a of fs.readdirSync(ara)) if (/^(yeni|eski)-.*\.(exe|lib|exp|pdb)$/.test(a)) try { fs.rmSync(path.join(ara, a)); } catch { }
if (hata) process.exit(1);
console.log(`${msvc ? 'MSVC' : 'zig'}${sinama ? ', sınama' : ''}: ${hedefler.map(h => `${h.ad}.exe ${(fs.statSync(path.join(cikti, h.ad + '.exe')).size / 1024).toFixed(0)} KB`).join(', ')} (${((performance.now() - bas) / 1000).toFixed(1)} sn)`);
