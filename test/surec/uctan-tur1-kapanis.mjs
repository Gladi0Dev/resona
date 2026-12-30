import fs from 'node:fs';
import path from 'node:path';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';

const KOK = path.resolve(import.meta.dirname, '../..'), { GECICI } = await import('./ana-ortak.mjs');
fs.mkdirSync(GECICI, { recursive: true });
const uyg = fs.mkdtempSync(path.join(GECICI, 'kapanis-uyg-'));
fs.cpSync(path.join(KOK, 'dist'), path.join(uyg, 'dist'), { recursive: true }); fs.copyFileSync(path.join(KOK, 'package.json'), path.join(uyg, 'package.json'));
for (const ad of ['motor', 'isci']) { const d = path.join(uyg, 'dist/main', `${ad}.cjs`); fs.writeFileSync(d, `{ const bak = () => { if (require('fs').existsSync(require('path').join(process.env.TAKIL_YERI, '${ad}'))) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0); }; bak(); setInterval(bak, 20).unref(); }\n${fs.readFileSync(d, 'utf8')}`); }
process.env.RESONA_UYG = uyg;
const { bekle, bitir, denet, klasorAc, Uygulama } = await import(`./ana-ortak.mjs?uyg`);

const SINIR = 9000, O = 48000, istenen = process.argv.slice(2);
const wavYaz = (yol, sn) => { const x = Float32Array.from({ length: sn * O }, (_, i) => 0.2 * Math.sin(i * (0.03 + i * 1e-9))), b = new Uint8Array(x.length * 4); ornekKodla(x, 'f32', b); fs.writeFileSync(yol, Buffer.concat([wavBasligiYaz({ oran: O, kanal: 1, kare: x.length, depo: 'f32' }), b])); return yol; };
const yasar = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function dene(ad, is, sinir = SINIR) {
  if (istenen.length && !istenen.includes(ad)) return;
  const k = klasorAc(`kapanis-${ad}`), y = a => path.join(k, a);
  const ac = () => Uygulama.ac(k, { ortam: { TAKIL_YERI: k, SAHTE_TAKIL: y('takil.txt'), SAHTE_PID: y('aygit.pid') } }), u = await ac();
  let sonra = null;
  try { sonra = await is(u, y); } catch (e) { denet(`${ad}: akış`, false, `${e.stack}\n${u.cikti.slice(-1500)}`); }
  const pid = Number(fs.existsSync(y('aygit.pid')) && fs.readFileSync(y('aygit.pid'), 'utf8')), t0 = Date.now();
  await u.kapat(); const ms = Date.now() - t0; await bekle(200);
  denet(`${ad}: ${sinir / 1000} saniye dolmadan kapanır`, !u.zorla && ms < sinir, `${ms} ms`);
  if (pid) denet(`${ad}: aygıt süreci geride kalmaz`, !yasar(pid)); if (pid && yasar(pid)) process.kill(pid);
  for (const a of ['takil.txt', 'motor', 'isci']) fs.rmSync(y(a), { force: true });
  if (sonra) { const v = await ac(); try { await sonra(v, y); } catch (e) { denet(`${ad}: yeniden açılış`, false, `${e.stack}\n${v.cikti.slice(-1500)}`); } finally { await v.kapat(); } }
}
const yeniden = async v => { const l = await v.cagir('sonProjeler'); await v.cagir('projeAc', l[0].kimlik); await v.hazir(); return (await v.durum()).proje; };

await dene('bos', async u => { await u.cagir('yeniProje', 'A'); await u.hazir(); }, 5000);
await dene('mikrofon', async (u, y) => { fs.writeFileSync(y('takil.txt'), 'girisAc'); await u.cagir('yeniProje', 'A'); await u.kadar(`__o.some(o => o.t === 'ses' && o.ses.girisAciliyor && !o.ses.cikisAciliyor)`); await bekle(300); });
await dene('liste', async (u, y) => { await u.cagir('yeniProje', 'A'); await u.hazir(); fs.writeFileSync(y('takil.txt'), 'listele'); u.js(`resona.girisSec(null, 'sahte'); resona.aygitYenile(); true`).catch(() => {}); await bekle(300); });
await dene('motor', async (u, y) => { fs.writeFileSync(y('motor'), ''); await u.cagir('yeniProje', 'A'); await bekle(500); });
await dene('isci', async (u, y) => {
  await u.cagir('yeniProje', 'A'); await u.hazir(); await u.dosyaEkle('ses', wavYaz(y('a.wav'), 6)); const p = (await u.durum()).proje;
  fs.writeFileSync(y('isci'), ''); await u.cagir('guzellestir', [p.klipler[0].id], { dertler: ['gurultu'], guc: 60, duzey: false }); await bekle(600);
  return async v => { const q = await yeniden(v); denet('isci: proje olduğu gibi açılır', q.klipler.length === 1 && q.medya.length === 1); };
});
await dene('isciDon', async (u, y) => {
  await u.cagir('yeniProje', 'A'); await u.hazir(); await u.dosyaEkle('ses', wavYaz(y('a.wav'), 120)); const p = (await u.durum()).proje;
  await u.cagir('guzellestir', [p.klipler[0].id], { dertler: ['gurultu'], guc: 60, duzey: false }); await u.kadar(`__o.some(o => o.t === 'guzel')`); fs.writeFileSync(y('isci'), ''); await bekle(200);
});
await dene('aktar', async (u, y) => {
  await u.cagir('yeniProje', 'A'); await u.hazir(); await u.dosyaEkle('ses', wavYaz(y('a.wav'), 600)); fs.writeFileSync(u.kaydetKancasi, y('c.wav'));
  await u.cagir('wavAktar', 24); await u.kadar(`__o.some(o => o.t === 'aktar' && o.oran > 0)`); fs.writeFileSync(y('motor'), ''); await bekle(100); denet('aktar: motor yazarken takıldı', !(await u.olaylar('aktar')).some(o => o.bitti));
  return async (v, z) => { await yeniden(v); denet('aktar: yarım WAV kalmaz', !fs.readdirSync(path.dirname(z('c.wav'))).some(a => /yarim$|^c\.wav$/.test(a)), fs.readdirSync(path.dirname(z('c.wav'))).join()); };
});
await dene('ekle', async (u, y) => {
  await u.cagir('yeniProje', 'A'); await u.hazir(); await u.dosyaEkle('ses', wavYaz(y('a.wav'), 5)); wavYaz(y('b.wav'), 1500);
  fs.writeFileSync(u.dosyaKancasi, y('b.wav')); u.js(`resona.dosyaEkle('ses'); true`).catch(() => {}); await bekle(150);
  return async v => { const q = await yeniden(v); denet('ekle: yarıda kalan dosya projeye yarım girmez', q.medya.every(m => m.ses.ornekSayisi === 5 * O || m.ses.ornekSayisi === 1500 * O), q.medya.map(m => m.ses.ornekSayisi / O).join()); };
});
for (const [ad, takil] of [['kayit', 'kayitDur'], ['yavasKayit', 'kayitDur 5500']]) await dene(ad, async (u, y) => {
  await u.cagir('yeniProje', 'A'); await u.hazir(); await u.cagir('kayitBasla', null, 0, 0, null); await u.kadar(`__o.some(o => o.t === 'kayit' && o.durum === 'kayitta')`); await bekle(2000);
  fs.writeFileSync(y('takil.txt'), takil);
  return async v => { const q = await yeniden(v), m = q.medya[0]; denet(`${ad}: süren kayıt kaybolmaz`, q.alimlar.length === 1 && m.ses.ornekSayisi > 1.5 * O, `${q.alimlar.length} tekrar, ${(m?.ses.ornekSayisi ?? 0) / O} sn`); if (ad === 'yavasKayit') denet('yavasKayit: geç biten kayıt tam sayılır', m.kayit.yarim === false && !m.uretim); };
}, 14000);
await dene('sayfa', async u => { await u.cagir('yeniProje', 'A'); await u.hazir(); u.js('setTimeout(() => { for (;;); }, 50); true'); await bekle(500); });
bitir();
