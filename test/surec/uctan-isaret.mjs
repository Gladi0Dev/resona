import path from 'node:path';
import { bekle, bitir, denet, klasorAc, YEREL } from './ana-ortak.mjs';
import { Kullanici, O, satirlar } from './kullanici.mjs';

const k = klasorAc('uctan-isaret'), resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `isaret-${ad}.png`)) : null;
let u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 });
const imlec = () => u.js('document.querySelector("#sayac").textContent'), sn = x => { const [s, d, r] = x.split(':'); return +s * 3600 + +d * 60 + Number(r.replace(',', '.')); };
const alan = () => u.kutu('.cizAlan'), sikligi = async () => { const r = await alan(), p = await u.p(), uz = Math.max(...p.klipler.map(q => q.bas + q.uzunluk)); return { r, x: t => r.x + t / (Math.max(uz * 1.02, O * 10) / r.en), y: r.y + 39 }; };
const cift = async (x, y) => { const b = { button: 'left' }; await u.fare('mouseMoved', x, y); for (const clickCount of [1, 2]) { await u.fare('mousePressed', x, y, { ...b, clickCount, buttons: 1 }); await u.fare('mouseReleased', x, y, { ...b, clickCount }); } await bekle(120); };
const isaretler = f => u.projede(p => f(p.isaretler), 'işaretler').then(p => p.isaretler);
try {
  await u.cagir('yeniProje', 'İşaret'); await u.hazir(); await bekle(300);
  await u.tikla('.isaretK .liste'); denet('boş liste ne yapılacağını söyler', /M’ye bas/.test(await u.js('document.querySelector(".isaretL").textContent'))); await u.tus('Escape'); denet('Esc listeyi kapatır', !(await u.js('!!document.querySelector(".isaretL")')));
  await u.js('document.querySelector(".giris select").focus()'); await u.tus('m'); await bekle(150); denet('klavyeyle gelinen açılır listede M işaret koymaz', (await u.p()).isaretler.length === 0); await u.js('document.activeElement.blur()');
  await u.tikla(/^2Düzelt$/); await u.kadar('!!document.querySelector(".cizAlan")'); await bekle(200); const kose = () => u.js('document.querySelector(".mtKose").offsetHeight'), gorunen = () => u.js('[...document.querySelectorAll(".ph output")].map(e => e.textContent).join()');
  denet('işaret yokken şerit yer kaplamaz', await kose() === 28); await u.tikla('.phUst [aria-label="Yakınlaştır"]').catch(() => u.tus('+')); await bekle(150); const once0 = await gorunen(); await u.tus('m'); await isaretler(x => x.length === 1); await bekle(150);
  denet('boş projede işaret koymak yakınlaştırmayı bozmaz', once0 === await gorunen() && !/Hepsi/.test(once0), once0); await u.tus('ctrl+z'); await isaretler(x => x.length === 0); await u.tikla(/^1Kayıt yap$/);
  await u.tikla('.kayitD'); await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000);
  await bekle(900); await u.tus('m'); await bekle(900); await u.tikla('[aria-label="İşaret koy"]');
  let l = await isaretler(x => x.length === 2);
  denet('kayıt sürerken M ve düğme işaret koyar', await u.js('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"') && l[0].konum > 0.6 * O && l[1].konum - l[0].konum > 0.7 * O && l[1].konum - l[0].konum < 2 * O, l.map(x => (x.konum / O).toFixed(2)).join(' '));
  denet('kayıt sürerken başka değişiklik yine reddedilir', (await u.k_('uygula', { ad: 'x', geri: [], ileri: [{ tablo: 'izler', id: (await u.p()).izler[0].id, alan: 'ad', deger: 'Yok' }] })).kod === 'kayitta');
  await resim('kayitta'); await bekle(500); await u.tikla('.kayitD');
  let p = await u.projede(q => q.alimlar.length === 1, 'tekrar'); await u.kadar('!document.querySelector(".kayitYazi")');
  const m = p.medya.find(x => x.tur === 'kayit'), g = satirlar(path.join(u.klasoru(), 'medya/kayit', `${m.id}.gunluk.jsonl`));
  denet('kayıt işaretlerden etkilenmez', m.kayit.bosluklar.length === 0 && !m.kayit.yarim && g.length > 0 && p.klipler[0].uzunluk > 2.5 * O, `${(p.klipler[0].uzunluk / O).toFixed(2)} sn`);
  denet('işaretler kaydın içine düşer', p.isaretler.every(x => x.konum > p.klipler[0].bas && x.konum < p.klipler[0].bas + p.klipler[0].uzunluk));
  denet('geri al önce kaydı geri alır', /ayıt|ekrar/.test((await u.durum()).geriAd), (await u.durum()).geriAd);
  await u.tus('Home'); await u.tus('m'); await isaretler(x => x.length === 3); await u.tus('m'); await bekle(150);
  denet('aynı yere ikinci işaret konmaz, söylenir', (await u.p()).isaretler.length === 3 && await u.js('document.body.textContent.includes("Burada zaten bir işaret var.")'));
  await u.tus('ctrl+alt+ArrowRight'); const a = sn(await imlec()); await u.tus('ctrl+alt+ArrowRight'); const b = sn(await imlec()); await u.tus('ctrl+alt+ArrowLeft');
  denet('Ctrl+Alt+ok işaretler arasında gezer', Math.abs(a - l[0].konum / O) < 0.002 && Math.abs(b - l[1].konum / O) < 0.002 && sn(await imlec()) === a);
  await resim('kayit');

  await u.tikla(/^2Düzelt$/); await u.kadar('!!document.querySelector(".cizAlan")'); await bekle(300); await u.tikla('.phUst [aria-label="Hepsini göster"]'); await bekle(200);
  let s = await sikligi(); await u.tiklaYer(s.x(l[1].konum) + 8, s.y); await bekle(150);
  denet('bayrağa tıklayınca imleç gider, özellikleri açılır', Math.abs(sn(await imlec()) - l[1].konum / O) < 0.002 && await u.js('document.querySelector(".ozellik input[type=text]")?.value') === 'İşaret 2'); await resim('duzelt');
  await u.tikla('.renkler button:nth-child(4)'); await isaretler(x => x[1].renk === '#E0607E'); denet('renk değişir', true);
  await cift(s.x(l[1].konum) + 8, s.y); denet('çift tık adını açar', await u.js('document.activeElement.className') === 'isaretAd'); await u.yaz('Kapı çarpar'); await u.tus('Enter');
  denet('ad yazılır', (await isaretler(x => x[1].ad === 'Kapı çarpar')).length === 3);
  const once = (await u.p()).isaretler[1].konum; await u.surukle(s.x(once) + 8, s.y, s.x(once) + 98, s.y); await bekle(150);
  const yeni = (await u.p()).isaretler[1].konum, bek = 90 * (s.x(1e6) - s.x(0) ? 1e6 / (s.x(1e6) - s.x(0)) : 0); denet('sürükleyince taşınır', Math.abs(yeni - once - bek) < bek * 0.15, `${((yeni - once) / O).toFixed(2)} sn`);
  await u.tus('ctrl+z'); await isaretler(x => x[1].konum === once); denet('geri alınır', true);
  await u.surukle(s.x(once) + 8, s.y, s.x(p.klipler[0].bas + p.klipler[0].uzunluk) + 11, s.y); await bekle(150); denet('klibin ucuna yapışır', (await u.p()).isaretler[1].konum === p.klipler[0].bas + p.klipler[0].uzunluk, `${(await u.p()).isaretler[1].konum}`);
  await u.tus('Delete'); await isaretler(x => x.length === 2); denet('Delete yalnız işareti siler', (await u.p()).klipler.length === 1); await u.tus('ctrl+z'); await isaretler(x => x.length === 3);
  await cift(s.x(6 * O), s.y); denet('şeridin boşuna çift tık işaret koyar', (await isaretler(x => x.length === 4)).some(x => Math.abs(x.konum - 6 * O) < 0.1 * O)); await bekle(100);

  const klip = () => u.p().then(q => q.klipler.length), ad = n => u.p().then(q => q.isaretler[n].ad), klibeTikla = async () => { await u.tiklaYer(s.x(0.5 * O), s.y + 11 + 88 + 40); await bekle(120); };
  s = await sikligi(); await u.tiklaYer(s.x((await u.p()).isaretler[1].konum) + 8, s.y); await bekle(120); await u.tikla('.ozellik input[type=text]'); await u.tus('ctrl+a'); await u.yaz('Panelden'); await klibeTikla(); await bekle(150);
  denet('panelde yazılan ad klibe tıklayınca kaydolur', await ad(1) === 'Panelden' && await u.js('document.querySelector(".ozellik .ozB b")?.textContent') !== 'Panelden', await ad(1)); await u.tus('ctrl+z'); await isaretler(x => x[1].ad === 'Kapı çarpar');
  await u.tikla('.isaretK .liste'); await u.tikla('[aria-label="İşaret 4: adını değiştir"]'); await u.tus('ctrl+a'); await u.yaz('Listeden'); await klibeTikla(); await bekle(150);
  denet('listede yazılan ad dışarı tıklayınca kaydolur', await ad(3) === 'Listeden' && !(await u.js('!!document.querySelector(".isaretL")')), await ad(3)); await u.tus('ctrl+z'); await isaretler(x => x[3].ad === 'İşaret 4');
  await klibeTikla(); await u.tikla('.isaretK .liste'); await u.tikla('.isaretL li:nth-child(1) .git'); await u.tus('Delete'); await isaretler(x => x.length === 3); await u.tus('Delete'); await bekle(200);
  denet('listede Delete seçilen işareti siler, klibe dokunmaz', await klip() === 1 && (await u.p()).isaretler.length === 3 && !(await u.p()).isaretler.some(x => x.ad === 'İşaret 3')); await u.tus('Escape'); await u.tus('ctrl+z'); await isaretler(x => x.length === 4);
  await cift(s.x((await u.p()).isaretler[1].konum) + 8, s.y); await u.tus('ctrl+a'); await u.yaz('Yarım'); const c = await alan(); await u.fare('mouseWheel', c.x + 40, c.y + 200, { deltaX: 0, deltaY: -900 }); await bekle(200); await u.yaz(' kalan');
  denet('ad yazarken görünüm kayınca kutu ve yazı durur', await u.js('document.activeElement.className === "isaretAd" && document.activeElement.value') === 'Yarım kalan'); await u.tus('Escape'); await u.tikla('.phUst [aria-label="Hepsini göster"]'); await bekle(200);
  await u.tikla('.phUst [aria-label="Yakınlaştır"]'); await u.tikla('.phUst [aria-label="Yakınlaştır"]'); await bekle(150); await u.tikla('.sayacK button'); await u.tus('ctrl+a'); await u.yaz('5:00'); { const g = JSON.stringify(await u.js('document.querySelector(".ph output").textContent')); await u.tiklaYer(c.x + 300, c.y + 12); await bekle(200); const t = sn(await imlec());
    denet('sayaca yazıp cetvele tıklayınca imleç tıklanan yere gider, görünüm kaçmaz', t < 20 && await u.js('(() => { const e = document.querySelector(".cizAlan .imlec").getBoundingClientRect(), a = document.querySelector(".cizAlan").getBoundingClientRect(); return Math.abs(e.x - a.x - 300) < 4; })()'), `${t} ${g}`); } await u.tikla('.phUst [aria-label="Hepsini göster"]'); await bekle(200);
  { const x = s.x((await u.p()).isaretler[1].konum), y = s.y + 160; await u.tiklaYer(x + 40, y); for (let i = 0; i < 3; i++) await u.fare('mouseWheel', x, y, { deltaX: 0, deltaY: -300 }); await bekle(150); await u.fare('mouseWheel', x, y, { deltaX: 0, deltaY: x - c.x + 30, modifiers: 8 }); await bekle(250); await resim('kenar0'); const n = (await u.p()).isaretler.length; await cift(c.x + 6, s.y); await bekle(200);
    denet('ucu soldan taşan bayrağa çift tık adını açar, yeni işaret koymaz', (await u.p()).isaretler.length === n && await u.js('document.activeElement.className === "isaretAd" && document.activeElement.value') === 'Kapı çarpar'); await resim('kenar'); await u.tus('Escape'); await u.tikla('.phUst [aria-label="Hepsini göster"]'); await bekle(200); }

  await u.tikla('.isaretK .liste'); await resim('liste'); const sira = await u.js('[...document.querySelectorAll(".isaretL .git span")].map(e => e.textContent).join()');
  denet('liste zamana göre sıralı', sira === 'İşaret 3,İşaret 1,Kapı çarpar,İşaret 4', sira);
  await u.tikla('.isaretL li:nth-child(2) .git'); await bekle(80); denet('satıra tıklayınca imleç gider', Math.abs(sn(await imlec()) - l[0].konum / O) < 0.002);
  await u.tikla('[aria-label="İşaret 1: adını değiştir"]'); await u.yaz('Nefes'); await u.tus('Enter'); await isaretler(x => x[0].ad === 'Nefes'); await u.tus('Delete'); await bekle(150); denet('listeden ad değişir, ardından Delete çizelgedekini silmez', await klip() === 1 && (await u.p()).isaretler.length === 4 && await u.js('!!document.querySelector(".isaretL")'));
  await u.tikla('[aria-label="Nefes: sil"]'); await isaretler(x => x.length === 3); await u.tikla(/^Hepsini sil$/); await isaretler(x => x.length === 0);
  denet('hepsini sil geri alınır', (await u.durum()).geriAd === '3 işareti sil'); await u.tus('Escape'); denet('hepsi silinince de Esc listeyi kapatır', !(await u.js('!!document.querySelector(".isaretL")'))); await u.tus('ctrl+z'); await isaretler(x => x.length === 3);
  denet('işaret varken şerit 22 piksel', await kose() === 50);
  await u.tus('Home'); await u.tus('Space'); await bekle(700); await u.tus('m'); l = await isaretler(x => x.length === 4); await u.tus('Space'); denet('çalarken M durdurmadan koyar', l.at(-1).konum > 0.2 * O && l.at(-1).konum < 1.6 * O, (l.at(-1).konum / O).toFixed(2));
  for (const [en, boy] of [[960, 600], [1080, 700], [1240, 700], [1920, 1080]]) { await u.cdp('Emulation.setDeviceMetricsOverride', { width: en, height: boy, deviceScaleFactor: 1, mobile: false }); await bekle(300); const t = await u.js('(() => { const f = document.querySelector(".tasima"), r = [...f.querySelectorAll(".tSol,.tOrta,.tSag")].map(e => e.getBoundingClientRect()); return [f.scrollWidth <= f.clientWidth, r[0].right <= r[1].left, r[1].right <= r[2].left + 1, r[2].width >= (innerWidth === 1080 ? 240 : 128)].join(); })()'); denet(`${en} piksel ende alt çubuk taşmaz, kayıt yazısına yer kalır`, t === 'true,true,true,true', t); await resim(`en${en}`); }
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));

  await u.tikla(/^1Kayıt yap$/); await u.tikla('.kayitD'); await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000); await bekle(500); await u.tus('m'); await isaretler(x => x.length === 5);
  process.kill(u.s.pid, 'SIGKILL'); await u.cikis; u = await Kullanici.ac(k, { aygit: YEREL }); await u.tikla('.pr'); p = await u.projede(q => q.alimlar.length === 2, 'kurtarma');
  denet('kayıt sürerken program ölse de işaret kalır', p.isaretler.length === 5 && p.isaretler.some(x => x.ad === 'Kapı çarpar'));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-800)}`); await resim('hata').catch?.(() => {}); } finally { await u.kapat(); }
bitir();
