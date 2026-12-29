import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, KOK, klasorAc } from './ana-ortak.mjs';
import { Kullanici, srtUret } from './kullanici.mjs';

const k = klasorAc('asio-gecis'), O = 48000, UYG = process.env.RESONA_UYG ?? KOK;
const SURUCULER = { Saglam: 'kanal=2', Takilan: 'takil=1940', GecKapanan: 'stopBekle=2500', Kapanmayan: 'stopDon', GecAcilan: 'kez=99;reset=2000;sonraBekle=1500' };
const u = await Kullanici.ac(k, { aygit: path.join(UYG, 'dist/yerel/sinama/resona-aygit.exe'), ortam: { RESONA_ASIO_LISTE: Object.entries(SURUCULER).map(([a, s]) => `${a}|ad=${a};${s}`).join('\n') } });
const S = '(__o.filter(o => o.t === "ses").at(-1).ses)', id = a => `sahte:ad=${a};${SURUCULER[a]}`, sec = a => u.k_('girisSec', id(a), 'asio');
const temiz = () => u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true'), bitti = () => u.kadar('__o.find(o => o.t === "kayit" && (o.durum === "bitti" || o.durum === "hata"))');
const uyarilar = () => u.js('__o.filter(o => o.t === "uyari").map(o => o.ileti)');
try {
  await u.cagir('yeniProje', 'Geçiş'); await u.hazir(); await u.dosyaEkle('srt', srtUret(k, [[10, 11.5, 'Ayşe: Kim o?'], [20, 21, 'Ali: Benim.']]));
  const [r1, r2] = (await u.p()).replikler;

  let y = await sec('GecKapanan'); denet('geç kapanan sürücü açılır', y.tamam, y.ileti);
  y = await sec('Saglam'); await bekle(300); let s = await u.js(S);
  denet('ondan sağlam sürücüye geçilir', y.tamam && s.hazir && s.giris === id('Saglam') && !s.hata, y.ileti ?? s.hata ?? '');
  await sec('Kapanmayan'); await temiz(); y = await sec('Saglam'); await bekle(2500); s = await u.js(S);
  denet('hiç kapanmayan sürücünün suçu yenisine yazılmaz', y.tamam && s.hazir && s.giris === id('Saglam') && !s.hata && !s.windowsOner, y.ileti ?? s.hata ?? (await uyarilar()).join(' | '));

  await sec('Takilan'); await temiz(); await u.cagir('kayitBasla', r2.id, r2.giris, 0); await bekle(4300); await u.cagir('kayitDur'); let o = await bitti();
  denet('sesi eksiltmeyen takılma kaydı kesmez', o.durum === 'bitti' && !o.ileti && o.kare > 3.5 * O, `${o.kare} kare ${o.ileti ?? ''}`);

  await sec('GecAcilan'); await temiz(); await u.cagir('kayitBasla', r2.id, r2.giris, 0); await bekle(2300); await u.cagir('kayitDur'); await bitti(); await bekle(120); await temiz();
  const t0 = Date.now(); await u.cagir('kayitBasla', r1.id, r1.giris, 0); const sure = Date.now() - t0; await bekle(1800); await u.cagir('kayitDur'); o = await bitti();
  const p = await u.p(), a = p.alimlar.at(-1), kl = p.klipler.find(x => x.kaynak.belge === a.belge);
  denet('sürücü yenilenirken istenen kayıt repliğin başını kaçırmaz', a.replik === r1.id && kl?.bas <= r1.giris && sure > 800, `klip ${(kl?.bas / O).toFixed(2)}. sn, replik ${r1.giris / O}. sn, ${sure} ms beklendi; ${(await uyarilar()).join(' | ')}`);
  denet('konsolda hata yok', !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-1500)}`); }
await u.kapat(); bitir();
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true, maxRetries: 3 });
