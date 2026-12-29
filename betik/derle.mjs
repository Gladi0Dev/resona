import { build as esbuild } from 'esbuild';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const kok = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const y = (...p) => path.join(kok, ...p);
const bas = performance.now();

function enYeni(klasor, uzanti, atla = /^(node_modules|\.zig-cache|zig-out|cikti)$/) {
  let t = 0;
  if (!fs.existsSync(klasor)) return t;
  for (const e of fs.readdirSync(klasor, { withFileTypes: true })) {
    const p = path.join(klasor, e.name);
    if (e.isDirectory()) { if (!atla.test(e.name)) t = Math.max(t, enYeni(p, uzanti, atla)); }
    else if (uzanti.test(e.name)) t = Math.max(t, fs.statSync(p).mtimeMs);
  }
  return t;
}

function yerel() {
  if (process.argv.includes('--yerelsiz') || !fs.existsSync(y('yerel/derle.mjs'))) return;
  const kaynak = enYeni(y('yerel'), /\.(cpp|h|hpp|mjs)$/, /^(node_modules|\.zig-cache|zig-out|cikti|efekt)$/);
  const eski = ['resona-aygit.exe', 'resona-yazici.exe'].some(a => { const p = y('dist/yerel', a); return !fs.existsSync(p) || fs.statSync(p).mtimeMs < kaynak; });
  if (!eski) return;
  const s = spawnSync(process.execPath, [y('yerel/derle.mjs')], { cwd: kok, stdio: 'inherit', windowsHide: true });
  if (s.status !== 0) throw new Error('Yerel programlar derlenemedi.');
}

function efekt() {
  if (process.argv.includes('--yerelsiz')) return;
  const urun = y('dist/yerel/resona-efekt.node'), damga = y('dist/efekt/ara/damga');
  const kaynak = enYeni(y('yerel/efekt'), /\.(cpp|h|mjs|json)$/, /^sinama$/);
  if (fs.existsSync(urun) && fs.existsSync(damga) && fs.statSync(damga).mtimeMs >= kaynak) return;
  const t = new Date(), s = spawnSync(process.execPath, [y('yerel/efekt/derle.mjs'), '--urun'], { cwd: kok, stdio: 'inherit', windowsHide: true });
  if (s.status === 3) { console.warn('Efektler derlenmedi: MSVC yok. Program efektsiz çalışır.'); return; }
  if (s.status !== 0) throw new Error('Efektler derlenemedi.');
  fs.writeFileSync(damga, '');
  fs.utimesSync(damga, t, t);
}

async function ana() {
  fs.mkdirSync(y('dist/main'), { recursive: true });
  const ortak = { bundle: true, platform: 'node', format: 'cjs', target: 'node24', external: ['electron'], sourcemap: 'linked', logLevel: 'warning', absWorkingDir: kok };
  await Promise.all([
    esbuild({ ...ortak, entryPoints: { main: 'src/ana/main.ts', motor: 'src/motor/giris.ts', isci: 'src/isci/giris.ts' }, outdir: 'dist/main', outExtension: { '.js': '.cjs' } }),
    esbuild({ ...ortak, entryPoints: { preload: 'src/onyukleme/preload.ts', 'cozucu-preload': 'src/onyukleme/cozucu-preload.ts', 'kodlayici-preload': 'src/onyukleme/kodlayici-preload.ts' }, outdir: 'dist/main', outExtension: { '.js': '.cjs' }, sourcemap: false }),
    esbuild({ entryPoints: { cozucu: 'src/ana/cozucu-sayfa.ts', kodlayici: 'src/ana/kodlayici-sayfa.ts' }, bundle: true, platform: 'browser', format: 'iife', target: 'chrome156', outdir: 'dist/main', logLevel: 'warning', absWorkingDir: kok }),
  ]);
}

async function arayuz() {
  if (process.argv.includes('--arayuzsuz')) return;
  const { build } = await import('vite');
  await build({ configFile: y('vite.config.ts'), logLevel: 'warn' });
}

function tablo() {
  const kokA = y('dist/arayuz'), liste = {};
  const gez = (k, on) => { for (const e of fs.readdirSync(k, { withFileTypes: true })) e.isDirectory() ? gez(path.join(k, e.name), `${on}${e.name}/`) : (liste[`${on}${e.name}`] = `${on}${e.name}`); };
  if (fs.existsSync(kokA)) gez(kokA, '');
  fs.writeFileSync(y('dist/main/arayuz-tablosu.json'), JSON.stringify(liste, null, 1));
}

yerel();
efekt();
await Promise.all([ana(), arayuz()]);
tablo();
console.log(`Derlendi (${((performance.now() - bas) / 1000).toFixed(1)} sn)`);
