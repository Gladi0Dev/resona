import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, KOK, klasorAc } from './ana-ortak.mjs';
import { Kullanici } from './kullanici.mjs';

const k = klasorAc('tekerlek'), O = 48000, AD = 'Duyar', F = `${AD} (Float) ASIO Driver`, T = `${AD} ASIO Driver`, fId = `sahte:ad=${F};kat=32`, tId = `sahte:ad=${T};tur=18`;
const u = await Kullanici.ac(k, { en: 1366, boy: 768, aygit: path.join(KOK, 'dist/yerel/sinama/resona-aygit.exe'), ortam: { RESONA_SAHTE_DUZEY: '1', RESONA_ASIO_LISTE: `${T}|ad=${T};tur=18\n${F}|ad=${F};kat=32` } });
const S = '(__o.filter(o => o.t === "ses").at(-1).ses)', ses = () => u.js(S), metin = () => u.js('document.querySelector(".panel.giris").innerText'), db = () => u.js('document.querySelector(".tekerlek span")?.textContent ?? null');
const sec = d => u.js(`(() => { const s = document.querySelectorAll('.giris select')[0]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(d)}); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `tekerlek-${ad}.png`)) : null;
const yer = () => u.js('(() => { const r = document.querySelector(".tekerlek i").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
try {
  await u.cagir('yeniProje', 'Tekerlek'); await u.hazir(); await u.kadar('!!document.querySelector(".tekerlek")');
  denet('mikrofonun düzeyi görünür', await db() === '34 dB', await db()); await resim('windows');
  const [x, y] = await yer(); await u.fare('mouseMoved', x, y);
  for (let i = 0; i < 4; i++) await u.fare('mouseWheel', x, y, { deltaX: 0, deltaY: 100 });
  await u.kadar(`${S}.girisDuzeyi.db === 30`, 3000); await bekle(150); denet('fare tekeri kısar', await db() === '30 dB', await db());
  await u.fare('mouseWheel', x, y, { deltaX: 0, deltaY: -100 }); await u.kadar(`${S}.girisDuzeyi.db === 31`, 3000);
  await u.fare('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }); for (const n of [10, 20, 40]) { await u.fare('mouseMoved', x, y + n, { button: 'left', buttons: 1 }); await bekle(20); } await u.fare('mouseReleased', x, y + 40, { button: 'left' });
  await u.kadar(`${S}.girisDuzeyi.db === 16`, 3000); denet('aşağı çekmek kısar', true);
  await u.js('document.querySelector(".tekerlek").focus(); document.querySelector(".tekerlek").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true })); true'); await u.kadar(`${S}.girisDuzeyi.db === 17`, 3000); denet('klavyeyle açılır', true);
  const l = await u.js('[...document.querySelectorAll(".giris optgroup[label=ASIO] option")].map(o => o.textContent)'); denet('Float üstte ve önerilen', l[0] === `${F} (önerilen)` && l[1] === T, JSON.stringify(l));
  await sec(`asio|${tId}`); await u.kadar(`${S}.giris === ${JSON.stringify(tId)} && ${S}.hazir`); await bekle(300);
  denet('Float olmayanda kardeşi önerilir, tekerlek durur', /Float’a geç/.test(await metin()) && await db() === '17 dB', `${await db()}`); await resim('tam-sayi');
  await u.tikla(/^Float’a geç$/); await u.kadar(`${S}.giris === ${JSON.stringify(fId)} && ${S}.hazir`);
  await u.kadar('/kayıt bozulmaz/.test(document.querySelector(".panel.giris").innerText)', 20000); await resim('float');
  let kotu = false; for (let i = 0; i < 40; i++) { kotu ||= /patlıyor/.test(await metin()); await bekle(50); }
  denet('Float tavanı aşınca patlıyor demez', !kotu && !/Float’a geç/.test(await metin()));
  await u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true'); await u.cagir('kayitBasla', null, 0, 0, null); await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta")');
  denet('kayıtta düzey değişmez', (await u.k_('girisDuzeyKoy', 40)).tamam === false && await u.js('document.querySelector(".tekerlek").getAttribute("aria-disabled")') === 'true');
  await bekle(2000); await u.cagir('kayitDur'); const p = await u.projede(q => q.alimlar.length === 1, 'kayıt'), a = p.alimlar[0];
  denet('tavanı aşan Float kaydı patlamış sayılmaz', a.kirpma === false && a.tepe > 0, JSON.stringify([a.kirpma, a.tepe])); await bekle(300);
  { const y = await u.js('document.body.innerText'); denet('tekrarda kısman yeter yazar, kırpılmış demez', /tavanı aşmış ama bozulmamış/.test(y) && !/kırpılmış|patlamış/.test(y)); } await resim('tekrar');
  denet('geçersiz düzey reddedilir', (await u.k_('girisDuzeyKoy', 'x')).tamam === false && (await u.k_('girisDuzeyKoy', 999)).tamam === false);
  await u.cdp('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 1, mobile: false }); await bekle(400); await resim('kucuk');
  denet('dar pencerede tekerlek taşmaz', await u.js('(() => { const t = document.querySelector(".tekerlek").getBoundingClientRect(), p = document.querySelector(".panel.giris").getBoundingClientRect(); return t.right <= p.right && t.left >= p.left; })()'));
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-1000)}`); await resim('hata'); } finally { await u.kapat(); }
bitir();
