import { registerHooks } from 'node:module';

registerHooks({
  resolve: (ad, c, sonra) => ad === 'electron' ? { url: 'sinama:electron', shortCircuit: true } : sonra(ad, c),
  load: (url, c, sonra) => url === 'sinama:electron' ? { format: 'module', shortCircuit: true, source: `export const app = { isPackaged: false, getPath: () => '' }, ipcMain = { handle() {} }, session = {}, protocol = {}, net = {}, utilityProcess = {}, powerSaveBlocker = {}, dialog = {}, shell = {}, Menu = {}, powerMonitor = {}, screen = {}; export class BrowserWindow {} export class MessageChannelMain {}` } : sonra(url, c),
});
export const { Kisi, bekle, duyulan, kadar, KURMA, sunucuKodu } = await import('../ana/odaOrtak.ts');
const { Defter } = await import('../../src/ana/oda-dosya.ts');

if (process.argv[2]) {
  const { kok, hiz, is, oldur } = JSON.parse(process.argv[2]), k = new Kisi(kok, { hiz }), yaz = Defter.prototype.yaz;
  let n = 0;
  Defter.prototype.yaz = async function (s) {
    const bu = ++n === oldur?.n;
    if (bu && oldur.once) process.kill(process.pid, 'SIGKILL');
    await yaz.call(this, s);
    if (bu) process.kill(process.pid, 'SIGKILL');
  };
  await k.projeAc();
  const soyle = x => new Promise(c => process.stdout.write(JSON.stringify(x) + '\n', c));
  await soyle({ hazir: true });
  if (is?.kaydet !== undefined) await soyle({ alim: await k.kaydet(k.replik(is.kaydet).id, is.tohum) });
  if (is?.metin !== undefined) { await k.metin(is.metin, is.yazi); await soyle({ metin: true }); }
  process.stdin.on('data', async () => { await k.kapat(); await soyle({ bitti: true, n }); process.exit(0); });
}
