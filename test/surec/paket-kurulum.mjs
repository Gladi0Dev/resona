import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, KOK, YEREL } from './ana-ortak.mjs';

const onbellek = process.env.ELECTRON_BUILDER_CACHE ?? path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData/Local'), 'electron-builder/Cache');
const makensis = fs.existsSync(onbellek) ? fs.readdirSync(onbellek, { recursive: true }).map(a => path.join(onbellek, a)).find(a => /Bin[\\/]makensis\.exe$/i.test(a)) : undefined;
if (!makensis) { console.error('NSIS yok; önce npm run paket çalışmalı.'); process.exit(1); }
const k = klasorAc('paket-kurulum'), kur = path.join(k, 'kur'), DOSYA = ['LICENSE', 'uninstallerIcon.ico', 'resources/app.asar', 'resources/yerel/resona-aygit.exe', 'resources/yerel/resona-yazici.exe'];
const nsi = path.join(k, 'deney.nsi'), exe = path.join(k, 'deney.exe'), sonuc = path.join(k, 'sonuc.txt');
fs.writeFileSync(nsi, `Unicode true
RequestExecutionLevel user
SilentInstall silent
Name "Resona sinama"
OutFile "${exe}"
!define APP_EXECUTABLE_FILENAME "Resona.exe"
!define UNINSTALL_FILENAME "Uninstall Resona.exe"
!define APP_FILENAME "Resona"
!define RESONA_UCRETSIZ ""
!define RESONA_KAYNAK ""
!define BUILD_UNINSTALLER
!include "${path.join(KOK, 'paket/kurulum.nsh')}"
!macroundef resonaIliskiyiSil
!macro resonaIliskiyiSil
!macroend
!macro resonaDosyalariSil
${DOSYA.map(d => `  Delete "$INSTDIR\\${d.replaceAll('/', '\\')}"`).join('\n')}
  RMDir "$INSTDIR\\resources\\yerel"
  RMDir "$INSTDIR\\resources"
!macroend
Section
  \${GetParameters} $0
  \${GetOptions} $0 "/is=" $1
  \${GetOptions} $0 "/yer=" $INSTDIR
  \${If} $1 == "bak"
    !insertmacro customCheckAppRunning
  \${ElseIf} $1 == "sil"
    !insertmacro customRemoveFiles
  \${Else}
    !insertmacro resonaYerSec
    FileOpen $2 "${sonuc}" w
    FileWriteUTF16LE $2 "$R0|$INSTDIR|$DOCUMENTS|$LOCALAPPDATA"
    FileClose $2
  \${EndIf}
SectionEnd
`);
const d = spawnSync(makensis, ['-V2', '-WX', '-INPUTCHARSET', 'UTF8', nsi], { encoding: 'utf8', windowsHide: true, env: { ...process.env, NSISDIR: path.dirname(path.dirname(makensis)) } });
if (d.status !== 0) { console.error(d.stdout + d.stderr); process.exit(1); }
const kos = (is, yer = kur) => new Promise(c => { const t = Date.now(), s = spawn(exe, [`/is=${is} /yer=${yer}`], { windowsHide: true, stdio: 'ignore', windowsVerbatimArguments: true }), z = setTimeout(() => s.kill(), 30000); s.on('exit', kod => { clearTimeout(z); c({ kod, ms: Date.now() - t }); }); });
const hazirla = () => { fs.rmSync(kur, { recursive: true, force: true, maxRetries: 10 }); for (const a of [...DOSYA, 'Resona.exe', 'Uninstall Resona.exe']) { const y = path.join(kur, a); fs.mkdirSync(path.dirname(y), { recursive: true }); if (/(Resona|resona-\w+)\.exe$/.test(a) && !/Uninstall/.test(a)) fs.copyFileSync(YEREL, y); else fs.writeFileSync(y, 'x'); } };
const calistir = async a => { const s = spawn(path.join(kur, a), [], { windowsHide: true, detached: true, stdio: ['overlapped', 'overlapped', 'pipe'] }); s.stdout.resume(); s.stderr.resume(); s.cikis = new Promise(c => s.on('exit', () => { s.oldu = true; c(); })); await bekle(400); if (s.oldu) throw new Error(`${a} açık kalmadı`); return s; };
const tut = (a, ms = 60000) => new Promise((c, r) => {
  const s = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "$f = [IO.File]::Open($env:TUTULAN, 'Open', 'Read', 'ReadWrite'); [Console]::Out.WriteLine('tuttu'); Start-Sleep -Milliseconds $env:TUTMA; $f.Close()"], { env: { ...process.env, TUTULAN: path.join(kur, a), TUTMA: String(ms) }, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
  s.cikis = new Promise(x => s.on('exit', x)); s.birak = async () => { s.kill(); await s.cikis; }; s.stdout.once('data', () => c(s)); s.cikis.then(() => r(new Error(`${a} tutulamadı`)));
});
const varlik = () => fs.readdirSync(kur, { recursive: true }).length;
const yer = async y => { fs.rmSync(sonuc, { force: true }); await kos('yer', y); const [ne, klasor, belge, yerel] = fs.readFileSync(sonuc, 'utf16le').split('|'); return { ne, klasor, belge, yerel }; };

try {
  hazirla();
  let r = await kos('bak'); denet('program kapalıyken kurulum sürer', r.kod === 0, `${r.ms} ms`);
  for (const a of ['Resona.exe', 'resources/yerel/resona-aygit.exe', 'resources/yerel/resona-yazici.exe']) {
    hazirla(); const once = varlik(), s = await calistir(a);
    r = await kos('bak'); denet(`${path.basename(a)} çalışırken kurulum durur, süreci öldürmez`, r.kod === 2 && !s.oldu, `çıkış ${r.kod}, ${r.ms} ms`);
    r = await kos('sil'); denet(`${path.basename(a)} çalışırken kaldırma hiçbir şeyi silmez`, r.kod === 2 && !s.oldu && varlik() === once && fs.existsSync(path.join(kur, 'Resona.exe')), `çıkış ${r.kod}`);
    s.stdin.end(); if (!s.oldu) { await Promise.race([s.cikis, bekle(5000)]); if (!s.oldu) { s.kill(); await s.cikis; } }
  }
  hazirla(); { const s = await calistir('resources/yerel/resona-aygit.exe'), p = kos('bak'); await bekle(1000); s.stdin.end(); r = await p; denet('son kaydı kapatan aygıt beklenir, sonra kurulum sürer', r.kod === 0, `${r.ms} ms`); await s.cikis; }
  for (const a of ['Resona.exe', 'resources/yerel/resona-aygit.exe', 'resources/yerel/resona-yazici.exe']) {
    hazirla(); const once = varlik(), s = await tut(a);
    r = await kos('bak'); denet(`${path.basename(a)} başka programdayken kurulum durur`, r.kod === 2, `çıkış ${r.kod}, ${r.ms} ms`);
    r = await kos('sil'); denet(`${path.basename(a)} başka programdayken kaldırma hiçbir şeyi silmez`, r.kod === 2 && varlik() === once && fs.existsSync(path.join(kur, 'Resona.exe')), `çıkış ${r.kod}, ${varlik()} / ${once}`);
    await s.birak(); if (fs.existsSync(path.join(kur, 'Resona.exe'))) { r = await kos('sil'); denet(`${path.basename(a)} bırakılınca kaldırma tamamlanır`, r.kod === 0 && !fs.existsSync(kur)); }
  }
  hazirla(); { fs.writeFileSync(path.join(kur, 'kaldiriliyor.exe'), 'x'); const once = varlik(), s = await tut('kaldiriliyor.exe'); r = await kos('sil'); denet('yarım kalmış kaldırmanın dosyası tutuluyorsa hiçbir şey silinmez', r.kod === 2 && varlik() === once, `çıkış ${r.kod}, ${varlik()} / ${once}`); await s.birak(); }
  hazirla(); { const s = await tut('Resona.exe', 1500); r = await kos('sil'); denet('kısa süre tutulan dosya beklenir, sonra kaldırma sürer', r.kod === 0 && !fs.existsSync(kur), `çıkış ${r.kod}, ${r.ms} ms`); await s.cikis; }
  hazirla(); fs.rmSync(path.join(kur, 'Resona.exe')); r = await kos('sil'); denet('Resona.exe zaten yoksa kalanlar silinir', r.kod === 0 && !fs.existsSync(kur), `çıkış ${r.kod}`);
  hazirla(); fs.mkdirSync(path.join(kur, 'Projem/medya'), { recursive: true }); fs.writeFileSync(path.join(kur, 'Projem/medya/kayit.wav'), 'ses'); fs.writeFileSync(path.join(kur, 'resources/not.txt'), 'x');
  r = await kos('sil'); denet('kaldırma yalnız kendi dosyalarını siler', r.kod === 0 && fs.readdirSync(kur, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => e.name).sort().join() === 'kayit.wav,not.txt');
  hazirla(); r = await kos('sil'); denet('yabancı dosya yoksa klasör de gider', r.kod === 0 && !fs.existsSync(kur));

  let s = await yer(path.join(k, 'yeni')); denet('yeni klasör olduğu gibi kullanılır', s.ne === '' && s.klasor === path.join(k, 'yeni'));
  hazirla(); s = await yer(kur); denet('eski kurulumun klasörü olduğu gibi kullanılır', s.ne === '' && s.klasor === kur);
  fs.mkdirSync(path.join(k, 'dolu')); fs.writeFileSync(path.join(k, 'dolu/x'), ''); s = await yer(path.join(k, 'dolu')); denet('dolu klasörün içine ayrı klasör', s.ne === 'dolu' && s.klasor === path.join(k, 'dolu', 'Resona'));
  fs.mkdirSync(path.join(k, 'dolu/Resona')); fs.writeFileSync(path.join(k, 'dolu/Resona/x'), ''); s = await yer(path.join(k, 'dolu')); denet('o da doluysa kurulmaz', s.ne === 'olmaz');
  for (const alt of ['Resona', 'resona\\Alt']) { const h = await yer(path.join(s.belge, alt)); denet(`Belgeler\\${alt} içine kurulmaz`, h.ne !== '' && h.klasor.toLowerCase().startsWith(path.join(s.yerel, 'Programs', 'Resona').toLowerCase()), h.ne); }
} catch (e) { denet('akış', false, e.stack); }
fs.rmSync(k, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
bitir();
