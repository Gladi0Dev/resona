import { build, Platform, Arch } from 'electron-builder';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KAYNAK_ADRESI, UCRETSIZ_METNI, URUN_ADI, UYGULAMA_KIMLIGI } from '../src/ortak/sozlesme.ts';
import { electronMetni, kaynakMetni, npmLisanslari } from './lisans.mjs';
import { anaKod, dosyalar, ozet, paketDenetle, SIGORTALAR, YEREL } from './paket-denet.mjs';

const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), y = (...p) => path.join(kok, ...p);
const sinama = process.argv.includes('--sinama'), tur = sinama ? 'sinama' : 'yayin';
const p = JSON.parse(fs.readFileSync(y('package.json'), 'utf8')), ara = y('cikti/ara', tur), cikti = sinama ? y('cikti/sinama') : y('cikti');
const kurulum = `Resona-Kur-${p.version}.exe`, zip = `Resona-${p.version}-tasinabilir.zip`, exe = sinama ? 'ResonaSinama' : URUN_ADI;
const git = (...a) => execFileSync('git', a, { cwd: kok, encoding: 'utf8', windowsHide: true }).trim();
const temizle = (...l) => { for (const d of l) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }); };
const node = (...a) => execFileSync(process.execPath, a, { cwd: kok, stdio: 'inherit', windowsHide: true });

temizle(ara, path.join(cikti, 'win-unpacked'), ...(sinama ? [] : [y('cikti', kurulum), y('cikti', zip), y('cikti/SHA256.txt')]));
fs.mkdirSync(path.join(ara, 'lisanslar'), { recursive: true });
node(y('betik/derle.mjs'), '--arayuzsuz');
node(y('betik/derle.mjs'), '--yerelsiz', `--hedef=${path.join(ara, 'uyg/dist')}`, `--moduller=${path.join(ara, 'moduller.json')}`, ...(sinama ? ['--sinama-derlemesi'] : []));

const kirli = git('status', '--porcelain') !== '', surumler = JSON.parse(execFileSync(createRequire(import.meta.url)('electron'), ['-p', 'JSON.stringify(process.versions)'], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8', windowsHide: true }));
fs.writeFileSync(path.join(ara, 'uyg/package.json'), JSON.stringify({ name: sinama ? 'resona-sinama' : p.name, productName: exe, version: p.version, description: p.description, author: p.author, license: p.license, main: p.main }, null, 2));
for (const d of fs.readdirSync(y('lisanslar'))) fs.copyFileSync(y('lisanslar', d), path.join(ara, 'lisanslar', d));
fs.writeFileSync(path.join(ara, 'lisanslar/NPM.txt'), npmLisanslari(kok, JSON.parse(fs.readFileSync(path.join(ara, 'moduller.json'), 'utf8'))));
fs.writeFileSync(path.join(ara, 'lisanslar/ELECTRON.txt'), electronMetni(surumler));
fs.writeFileSync(path.join(ara, 'lisanslar/KAYNAK.txt'), kaynakMetni({ surum: p.version, commit: git('rev-parse', 'HEAD'), kirli, adres: KAYNAK_ADRESI, ucretsiz: UCRETSIZ_METNI }));

function kurulumYaz(klasor) {
  const l = dosyalar(klasor).filter(d => d !== `${exe}.exe`).concat('uninstallerIcon.ico').map(d => d.replaceAll('/', '\\'));
  const k = [...new Set(l.flatMap(d => { const u = []; for (let x = path.win32.dirname(d); x !== '.'; x = path.win32.dirname(x)) u.push(x); return u; }))].sort((a, b) => b.split('\\').length - a.split('\\').length);
  if ([...l, ...k].some(d => /["$`]/.test(d))) throw new Error('Kaldırma listesine yazılamayan dosya adı var.');
  const sil = ['!macro resonaDosyalariSil', ...l.map(d => `  Delete "$INSTDIR\\${d}"`), ...k.map(d => `  RMDir "$INSTDIR\\${d}"`), '!macroend', ''];
  fs.writeFileSync(path.join(ara, 'kurulum.nsh'), [`!define RESONA_UCRETSIZ "${UCRETSIZ_METNI}"`, `!define RESONA_KAYNAK "${KAYNAK_ADRESI}"`, ...sil, fs.readFileSync(y('paket/kurulum.nsh'), 'utf8')].join('\n'));
}
fs.writeFileSync(path.join(ara, 'kurulum.nsh'), '');

await build({
  targets: Platform.WINDOWS.createTarget(sinama ? ['dir'] : ['nsis', 'zip'], Arch.x64), publish: 'never', projectDir: kok,
  config: {
    appId: sinama ? `${UYGULAMA_KIMLIGI}.sinama` : UYGULAMA_KIMLIGI, productName: exe, copyright: `${UCRETSIZ_METNI} ${KAYNAK_ADRESI}`,
    directories: { app: path.join(ara, 'uyg'), output: cikti, buildResources: y('paket') },
    electronVersion: surumler.electron, electronLanguages: ['tr', 'en-US'], npmRebuild: false, nodeGypRebuild: false, publish: null, asar: true, files: ['package.json', 'dist/**/*'],
    extraResources: YEREL.map(d => ({ from: y('dist/yerel', d), to: `yerel/${d}` })),
    extraFiles: [{ from: y('LICENSE'), to: 'LICENSE' }, { from: path.join(ara, 'lisanslar'), to: 'lisanslar' }],
    electronFuses: {
      runAsNode: SIGORTALAR.RunAsNode, enableNodeOptionsEnvironmentVariable: SIGORTALAR.EnableNodeOptionsEnvironmentVariable, enableNodeCliInspectArguments: SIGORTALAR.EnableNodeCliInspectArguments,
      enableEmbeddedAsarIntegrityValidation: SIGORTALAR.EnableEmbeddedAsarIntegrityValidation, onlyLoadAppFromAsar: SIGORTALAR.OnlyLoadAppFromAsar, grantFileProtocolExtraPrivileges: SIGORTALAR.GrantFileProtocolExtraPrivileges,
    },
    win: { icon: y('paket/resona.ico'), executableName: exe, artifactName: zip, requestedExecutionLevel: 'asInvoker' },
    nsis: {
      artifactName: kurulum, oneClick: false, perMachine: false, allowElevation: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: true, createStartMenuShortcut: true, shortcutName: URUN_ADI,
      installerIcon: y('paket/resona.ico'), uninstallerIcon: y('paket/resona.ico'), installerSidebar: y('paket/yan.bmp'), uninstallerSidebar: y('paket/yan.bmp'), include: path.join(ara, 'kurulum.nsh'),
      installerLanguages: ['tr_TR'], language: '1055', deleteAppDataOnUninstall: false, runAfterFinish: true, packElevateHelper: false, differentialPackage: false, uninstallDisplayName: '${productName} ${version}',
    },
    afterPack: async ({ appOutDir }) => {
      for (const d of ['LICENSE.electron.txt', 'LICENSES.chromium.html']) fs.renameSync(path.join(appOutDir, d), path.join(appOutDir, 'lisanslar', d));
      if (!anaKod(appOutDir).includes(`SINAMA_DERLEMESI = ${sinama};`)) throw new Error('Sınama bayrağı bu paketle uyuşmuyor.');
      kurulumYaz(appOutDir);
    },
  },
});

const { sonuc, kalan } = await paketDenetle(path.join(cikti, 'win-unpacked'), { sinama, exe: `${exe}.exe` });
for (const s of sonuc) console.log(`  ${s.tamam ? 'tamam' : 'HATA '}  ${s.ad}${s.ayrinti ? ` (${s.ayrinti})` : ''}`);
temizle(path.join(cikti, 'builder-debug.yml'), path.join(cikti, 'builder-effective-config.yaml'));
if (kalan.length) { if (!sinama) temizle(y('cikti', kurulum), y('cikti', zip)); console.error('Paket denetimden geçmedi.'); process.exit(1); }
if (sinama) console.log(`Sınama derlemesi: ${path.join(cikti, 'win-unpacked')}`);
else {
  const l = [kurulum, zip];
  fs.writeFileSync(y('cikti/SHA256.txt'), l.map(d => `${ozet(y('cikti', d))}  ${d}\n`).join(''));
  for (const d of l) console.log(`${d}: ${(fs.statSync(y('cikti', d)).size / 1048576).toFixed(1)} MB`);
  if (kirli) console.warn('Uyarı: commit edilmemiş değişiklik var; bu paketi yayımlama.');
}
