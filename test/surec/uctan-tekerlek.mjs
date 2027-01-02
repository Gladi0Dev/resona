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
  denet('tekerlek şeridin solunda, sağ panelde değil', await u.js('!!document.querySelector(".ssSol .tekerlek") && !document.querySelector(".panel.giris .tekerlek") && document.querySelector(".tekerlek").getBoundingClientRect().right <= document.querySelector(".ssIc").getBoundingClientRect().left'));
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
  denet('dar pencerede tekerlek taşmaz', await u.js('(() => { const t = document.querySelector(".tekerlek").getBoundingClientRect(), p = document.querySelector(".ssSol").getBoundingClientRect(); return t.right <= p.right && t.left >= p.left && t.top >= p.top && t.bottom <= p.bottom; })()'));
  await u.js('document.querySelector(".ssBoy").focus(); true'); { const r = await u.kutu('.ssBoy'); await u.surukle(r.ox, r.y + 8, r.ox, r.y + 200); } await bekle(300); await resim('serit-alcak');
  denet('en alçak şeritte tekerlek sığar', await u.js('(() => { const t = document.querySelector(".tekerlek").getBoundingClientRect(), p = document.querySelector(".ssSol").getBoundingClientRect(); return p.height < 50 && t.top >= p.top && t.bottom <= p.bottom && t.right <= p.right; })()'), JSON.stringify(await u.kutu('.ssSol')));
  await u.cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await u.tikla(/^2Düzelt$/); await u.kadar('!!document.querySelector(".izB .tekerlek")'); await bekle(300); await resim('iz');
  const izdeki = () => u.js('[...document.querySelectorAll(".izB")].map(e => e.querySelector(".tekerlek") ? 1 : 0).join("")'), ic = () => u.js('(() => { const e = document.querySelector(".izB:has(.tekerlek)"), z = e.getBoundingClientRect(), t = e.querySelector(".tekerlek").getBoundingClientRect(), a = e.querySelector(".ad").getBoundingClientRect(), s = e.querySelector(".surgu input").getBoundingClientRect(), p = e.querySelector(".pan").getBoundingClientRect(); return [t.top >= z.top, t.bottom <= z.bottom, t.right <= a.left, a.width >= 20, t.right <= s.left, s.width >= 34, p.right <= z.right].join(); })()'), TAM = Array(7).fill('true').join();
  denet('iz başlığına sığar', await ic() === TAM, await ic());
  const d0 = (await ses()).girisDuzeyi.db, b0 = (await u.kutu('.izB')).boy, [ix, iy] = await yer(); await u.fare('mouseMoved', ix, iy); for (let i = 0; i < 3; i++) await u.fare('mouseWheel', ix, iy, { deltaX: 0, deltaY: -100 });
  await u.kadar(`${S}.girisDuzeyi.db === ${d0 + 3}`, 3000); await bekle(150); denet('izin üstünde fare tekeri açar, iz boyu değişmez', await db() === `${d0 + 3} dB` && (await u.kutu('.izB')).boy === b0, await db());
  await u.tikla('.mtKose button'); await u.kadar('document.querySelectorAll(".izB").length === 3'); await u.js('[...document.querySelectorAll(".izB .harf.r")].at(-1).click(); true'); await bekle(200);
  denet('tekerlek R açılan ize geçer, tek kalır', await izdeki() === '001', await izdeki()); await resim('iz-iki');
  { const r = await u.kutu('.izB:last-of-type .izA'); await u.surukle(r.ox, r.oy, r.ox, r.oy - 120); await bekle(200); await resim('iz-alcak'); denet('alçak izde sığar', await ic() === TAM, await ic()); }
  await u.cdp('Emulation.setDeviceMetricsOverride', { width: 1100, height: 700, deviceScaleFactor: 1, mobile: false }); await bekle(400); await resim('iz-dar'); denet('dar başlıkta sığar', (await u.kutu('.izB')).en < 240 && await ic() === TAM, await ic());
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-1000)}`); await resim('hata'); } finally { await u.kapat(); }
bitir();
