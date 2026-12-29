import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, KOK, klasorAc, wavOku } from './ana-ortak.mjs';
import { Kullanici } from './kullanici.mjs';

const k = klasorAc('asio'), O = 48000;
const SURUCULER = { Stereo: 'kanal=2;tur=18', Panelsiz: 'panelsiz', Acilmaz: 'acilmaz', Donan: 'don=3500', Coken: 'cok=3500', AciliptaCoken: 'initCok', Yeniden: 'reset=1500;sonraOneri=512' };
const u = await Kullanici.ac(k, { aygit: path.join(KOK, 'dist/yerel/sinama/resona-aygit.exe'), ortam: { RESONA_ASIO_LISTE: Object.entries(SURUCULER).map(([a, s]) => `${a}|ad=${a};${s}`).join('\n') } });
const S = '(__o.filter(o => o.t === "ses").at(-1).ses)', ses = () => u.js(S);
const id = a => `sahte:ad=${a};${SURUCULER[a]}`;
const sec = (etiket, deger) => u.js(`(() => { const s = [...document.querySelectorAll('.giris label')].find(l => l.querySelector('span')?.textContent === ${JSON.stringify(etiket)}).querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(deger)}); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
const surucu = async a => { await sec('Mikrofon', `asio|${id(a)}`); await u.kadar(`${S}.giris === ${JSON.stringify(id(a))} && !${S}.girisAciliyor`); await bekle(60); };
const metin = () => u.js('document.querySelector(".panel.giris").innerText');
const temiz = () => u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true');
const bitti = () => u.kadar('__o.find(o => o.t === "kayit" && (o.durum === "bitti" || o.durum === "hata"))');

try {
  await u.cagir('yeniProje', 'Asio'); await u.hazir(); await u.kadar('!!document.querySelector(".panel.giris select")');
  const kume = await u.js('[...document.querySelectorAll(".panel.giris optgroup")].map(g => [g.label, [...g.children].map(o => o.textContent)])');
  denet('ASIO ve Windows ayrı kümelerde', kume.length === 2 && kume[0][0] === 'ASIO' && kume[0][1].length === 7 && kume[1][0] === 'Windows' && kume[1][1].length >= 1, JSON.stringify(kume));

  await surucu('Stereo'); let s = await ses(), m = await metin();
  denet('ASIO açılır, gerçek hız, boy ve gecikme görünür', s.hazir && s.asio.arabellek === 256 && s.cikis === null && /Gerçek hız: 48 kHz, 32 bit/.test(m) && !/float/.test(m) && /Arabellek 256 örnek \(5,3 ms\)/.test(m) && /gecikme \d+,\d ms/.test(m), m.replace(/\n/g, ' ').slice(0, 300));
  denet('ASIO işareti yüklenir', await u.js('(() => { const i = document.querySelector(".asioS img"); return !!i && i.complete && i.naturalWidth > 0; })()'));
  await sec('Kanal', '0,1'); await u.kadar(`${S}.girisKanallar.join() === "0,1" && ${S}.hazir`); await bekle(700);
  if (process.env.RESONA_RESIM) await u.resim(process.env.RESONA_RESIM);
  const { p } = await u.kaydet(1500), md = p.medya.at(-1), w = wavOku(path.join(u.klasoru(), md.konum.yol));
  let ters = 0; for (let i = 0; i < w.kare; i++) if (w.v[2 * i] !== -w.v[2 * i + 1]) ters++;
  denet('stereo kayıt projeye girer', md.ses.kanal === 2 && w.kanal === 2 && w.kare > O && ters === 0, `${w.kare} kare, ${ters} hata`);
  await u.tikla(/^Sürücü paneli$/); await bekle(400); denet('sürücü paneli açılır', /sahte panel: görünür/.test(u.cikti));
  await temiz(); await u.cagir('kayitBasla', null, 5 * O, 0, null); await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta")');
  denet('kayıtta kanal, aygıt ve panel değişmez', (await u.k_('girisKanal', [0])).tamam === false && (await u.k_('surucuPaneli')).tamam === false && await u.js('[...document.querySelectorAll(".panel.giris select, .asioS button")].every(e => e.disabled)'));
  await bekle(500); await u.cagir('kayitDur'); await bitti();
  denet('geçersiz kanal listesi reddedilir', (await u.k_('girisKanal', [0, 1, 2])).tamam === false && (await u.k_('girisKanal', [-1])).tamam === false);

  await surucu('Panelsiz'); await temiz(); await u.tikla(/^Sürücü paneli$/); denet('panelsiz sürücü söylenir', !!await u.kadar('__o.some(o => o.t === "uyari" && /paneli yok/.test(o.ileti))', 4000));
  await surucu('Yeniden'); await u.kadar(`${S}.asio?.arabellek === 512`, 6000); denet('sürücü boyu değiştirince ekrana yansır', /Arabellek 512/.test(await metin()));

  await surucu('Acilmaz'); s = await ses(); m = await metin();
  denet('açılmayınca neden ve Windows önerisi', !s.hazir && s.windowsOner && !!s.hata && m.includes(s.hata) && /Windows ile aç/.test(m), s.hata);
  await u.tikla('.windowsla'); await u.kadar(`${S}.hazir && ${S}.girisKip === "sahte"`); denet('tek tıkla Windows yoluna döner', !(await ses()).windowsOner && !(await metin()).includes('Windows ile aç'));

  for (const [a, n] of [['Donan', 'donan'], ['Coken', 'çöken']]) {
    await surucu(a); const once = (await u.p()).alimlar.length; await temiz(); await u.cagir('kayitBasla', null, 20 * O, 0, null); const o = await bitti();
    const q = await u.projede(x => x.alimlar.length === once + 1, `${n} sürücüde tekrar`), g = q.medya.at(-1).ses.ornekSayisi;
    denet(`${n} sürücü: kayıt kurtulur`, g > O, `${g} kare, ${o.durum}: ${o.ileti ?? ''}`);
    await u.kadar(`${S}.windowsOner && !${S}.hazir && /kendiliğinden açılmadı/.test(${S}.hata ?? "")`, 8000); const pid = await u.js('__o.filter(o => o.t === "ses").length'); await bekle(2600);
    s = await ses(); denet(`${n} sürücü kendiliğinden yeniden açılmaz, kulaklık açık`, !s.hazir && !s.girisAciliyor && !s.cikisKoptu, `${s.hata} (${pid})`);
    const t0 = performance.now(); await u.js('document.title'); denet('arayüz yanıt verir', performance.now() - t0 < 200);
  }
  await u.cagir('aygitYenile'); denet('yeniden dene sürücüyü açar', (await ses()).hazir);
  await surucu('AciliptaCoken'); await u.kadar(`${S}.windowsOner && !${S}.hazir`); await bekle(300); s = await ses(); denet('açılırken çöken sürücü söylenir', /ASIO/.test(s.hata), s.hata);
  await u.tikla('.windowsla'); await u.kadar(`${S}.hazir && ${S}.girisKip === "sahte"`);
  const son = await u.kaydet(900); denet('sonra Windows ile kayıt yapılır', son.p.medya.at(-1).ses.ornekSayisi > O / 2);
  denet('konsolda hata yok', !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('beklenmeyen hata', false, `${e.stack}\n${u.cikti.slice(-1500)}`); }
await u.kapat(); bitir();
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true, maxRetries: 3 });
