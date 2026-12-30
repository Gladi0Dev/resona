import path from 'node:path';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { ekranAc } from './ekran-ortak.mjs';
import { guzelIpucu } from '../../src/arayuz/mantik/guzel.ts';

const RESIM = process.env.RESONA_RESIM ?? null, k = klasorAc('ekran-guzel'), u = await ekranAc(k, { en: 1366, boy: 768 });
const IPUCLARI = [...new Set(['ham', 'hazir', 'degisti'].flatMap(hal => ['ayar', 'yeni', 'kayip'].flatMap(neden => [0, 50].flatMap(guc => [true, false].flatMap(duzey => [[], ['roket']].map(dertler => guzelIpucu({ klipler: [], islenmis: [], bekleyen: [], hal, neden }, { dertler, guc, duzey }, true)))))))];
const D = '__durum.useArayuz.getState()', P = '__sahte.proje()';
const izi = ad => `${P}.izler.find(z => z.ad === ${JSON.stringify(ad)})`, ayar = ad => u.js(`${izi(ad)}.ekler?.["resona.guzellestir"] ?? null`), klipler = ad => u.js(`${P}.klipler.filter(k => k.iz === ${izi(ad)}.id).map(k => k.ekler?.["resona.guzellestir"] ?? null)`);
const dugme = ad => u.js(`(() => { const b = [...document.querySelectorAll('.guzelF button')].find(b => b.textContent === ${JSON.stringify(ad)}); return b ? !b.disabled : null; })()`);
const yer = sec => u.js(`(() => { const r = document.querySelector(${JSON.stringify(sec)}).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); })()`);
const bitsin = () => u.kadar(`!${D}.guzelIsi`, 8000);
const tasan = () => u.js(`(() => { const s = [], g = document.querySelector('.guzelE').getBoundingClientRect();
  if (document.documentElement.scrollWidth > innerWidth) s.push('sayfa');
  for (const e of document.querySelectorAll('.guzelO *, .sesS *, .yol button')) { if (e.closest('.ss')) continue; const r = e.getBoundingClientRect(); if (!r.width) continue; if (r.right > innerWidth + 1) s.push('sağdan ' + (e.className || e.tagName)); if (!e.matches('.kirp') && e.matches('button, p, span, b, h2, h3, small') && (e.scrollWidth > e.clientWidth + 1 && e.clientWidth || e.scrollHeight > e.clientHeight + 2 && e.clientHeight && getComputedStyle(e).display !== 'inline')) s.push('kesik ' + (e.className || e.tagName) + ': ' + e.textContent.slice(0, 40)); }
  const k = document.querySelector('.guzelK'); if (k.scrollWidth > k.clientWidth) s.push('orta yana kayıyor'); return [...new Set(s)]; })()`);
const resim = ad => RESIM ? u.resim(path.join(RESIM, `${ad}.png`)) : null;

try {
  await u.tikla('.pr'); await u.kadar('!!document.querySelector(".kayitE")');
  await u.tikla(/^3Sesi güzelleştir$/); await u.kadar('!!document.querySelector(".guzelE")');
  denet('dört adım sırayla', await u.js('[...document.querySelectorAll(".yol button")].map(b => b.textContent.slice(1)).join()') === 'Kayıt yap,Düzelt,Sesi güzelleştir,Dışa aktar');
  denet('ses listesinde özgün ses yok', await u.js('[...document.querySelectorAll(".sesS b")].map(b => b.textContent).join()') === 'Nehir,Rıza Kaptan,Sarp,Telsiz,Mualla');
  denet('işlenmeden Önce ve Ham kapalı', await dugme('Önce') === false && await dugme('Ham hâline dön') === false && await dugme('Uygula') === false);
  denet('ayrıntı kapalı durur', !(await u.js('!!document.querySelector(".ayrI")')));

  await u.tikla('.sesS:nth-child(1)'); await u.tikla(/^Teneke/); await u.tikla(/^Banyoda/); await u.tikla(/^İdare/);
  await bekle(60);
  denet('ilk tıklama tutar, mikrofonlar birbirini dışlar', (await ayar('Nehir')).dertler.join() === 'idare,banyo');
  await u.tus('ctrl+z'); await bekle(60);
  denet('geri al seçimi geri alır', (await ayar('Nehir')).dertler.join() === 'teneke,banyo');
  await u.js('[...document.querySelectorAll(".kart")].find(b => b.textContent.startsWith("İdare")).focus()'); await u.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await u.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await bekle(60);
  denet('kart klavyeyle seçilir', (await ayar('Nehir')).dertler.join() === 'idare,banyo');

  await u.cdp('Accessibility.enable'); const agac = (await u.cdp('Accessibility.getFullAXTree')).nodes.filter(n => n.role?.value === 'checkbox').map(n => [n.name.value, n.description?.value ?? '', n.properties.find(p => p.name === 'checked')?.value.value]); await u.cdp('Accessibility.disable');
  denet('ekran okuyucu her derdin adını, cümlesini ve seçili olduğunu söyler', agac.length === 10 && agac.every(([ad, cumle]) => ad.length > 2 && cumle.length > 10 && !cumle.includes(ad)) && agac.filter(x => x[2] === 'true').map(x => x[0]).join() === 'İdare Eder,Banyoda mı Kaydettin?', JSON.stringify(agac.slice(0, 2)));
  await u.js('[...document.querySelectorAll(".kart")][0].focus()'); const gezilen = []; for (let i = 0; i < 10; i++) { gezilen.push(await u.js('document.activeElement.getAttribute("aria-label")')); await u.tus('Tab'); }
  denet('Tab on dertten sırayla geçer', gezilen.join() === agac.map(x => x[0]).join(), gezilen.join());
  const g = await u.kutu('.guc input'); await u.surukle(g.ox, g.oy, g.x + g.en * 0.8, g.oy); await bekle(60);
  const guc = (await ayar('Nehir')).guc;
  denet('güç sürgüsü çekilir', guc > 74 && guc < 86, String(guc));
  await u.fare('mouseWheel', g.ox, g.oy, { deltaX: 0, deltaY: 240 }); await bekle(80);
  denet('tekerlek gücü değiştirmez', (await ayar('Nehir')).guc === guc);
  await u.tikla(/^Düzeyi topla$/); await bekle(60);
  denet('düzey anahtarı', (await ayar('Nehir')).duzey === true);

  const once = await yer('.onceS'), listeOnce = await yer('.sesS:nth-child(2)');
  await u.tikla(/^Uygula$/); await u.kadar(`${D}.guzelIsi?.oran > 0.1`); await bekle(60);
  denet('ilerleme yazıyor', /Nehir işleniyor, yüzde \d+/.test(await u.js('document.querySelector(".islemS")?.textContent ?? ""')));
  denet('işlerken yerler oynamıyor', await yer('.onceS') === once && await yer('.sesS:nth-child(2)') === listeOnce);
  await resim('isleniyor');
  await u.tikla(/^Vazgeç$/); await bitsin();
  denet('vazgeçince ses ham kalır', (await klipler('Nehir')).every(x => x === null));
  await u.js('__sahte.guzelHata = true'); await u.tikla(/^Uygula$/); await bekle(100); await bitsin();
  denet('hata söylenir, ses ham kalır', await u.js('!!document.querySelector(".uyariS.hata")') && (await klipler('Nehir')).every(x => x === null));
  const NOTLAR = ['Nehir (12 kayıttan 3): Kayıtta sessiz yer yok, gürültü azaltılamadı.', 'Nehir, Rıza Kaptan, Sarp ve 2 ses daha: Ses zaten temiz, gürültü azaltma atlandı.', 'Sarp: Patlama bulunamadı, o adım atlandı.', 'Telsiz: Bazı yerler çok uzun patlamış, onlar düzelmez. En iyisi yeniden kaydet.', 'Mualla: Ses çok kısık, düzeyi ayarlanamadı.', 'Mualla: Bu oyuncunun öteki klipleri eski düzeyde. Hepsini seçip yeniden uygula.'];
  await u.js(`__sahte.guzelHata = false; __sahte.guzelNotlar = ${JSON.stringify(NOTLAR)}; true`); await u.tikla('.uyariS.hata [aria-label="Kapat"]');
  await u.tikla(/^Uygula$/); await bekle(100); await bitsin();
  denet('notlar listede bütün, alt satır kısa', await u.js('[...document.querySelectorAll(".guzelN li")].map(e => e.textContent).join("|")') === NOTLAR.join('|') && await u.js('document.querySelector(".bilgiY span").textContent') === 'Nehir hazır. Notlar yukarıda.' && await u.js('(() => { const r = document.querySelector(".guzelN").getBoundingClientRect(), k = document.querySelector(".guzelK").getBoundingClientRect(); return r.top >= k.top - 1 && r.bottom <= k.bottom + 1; })()')); await resim('notlar');
  await u.boyut(1100, 700); const notT = await tasan(); denet('dar pencerede notlar sığar', notT.length === 0, notT.join(' | ')); await resim('notlar-1100'); await u.boyut(1366, 768);
  await u.tikla('[aria-label="Notları kapat"]'); await bekle(60); denet('notlar kapanır', !(await u.js('!!document.querySelector(".guzelN")'))); await u.js('__sahte.guzelNotlar = []; true');
  denet('işlenince bütün klipler işaretli', (await klipler('Nehir')).every(x => x?.belge && x.guc === guc));
  denet('ham kaynak yerinde', await u.js(`${P}.klipler.filter(k => k.iz === ${izi('Nehir')}.id).every(k => ${P}.belgeler.find(b => b.id === k.kaynak.belge).onceki === null)`));
  denet('yeniden uygulanacak bir şey yok', await dugme('Uygula') === false);

  await u.tikla(/^Önce$/); await bekle(150);
  denet('Önce hamı çalar', await u.js(`__sahte.karsi?.taraf === 'once' && ${D}.caliyor && __sahte.karsi.klipler.length === 3`) && /Eşit yükseklikte/.test(await u.js('document.querySelector(".ipucu").textContent')));
  await u.tikla(/^Sonra$/); await bekle(80);
  denet('Sonra işlenmişe geçer, çalma sürer', await u.js(`__sahte.karsi?.taraf === 'sonra' && ${D}.caliyor`));
  await u.tus('o'); denet('O tuşu değiştirir', await u.js('__sahte.karsi?.taraf') === 'once');
  await u.tus('Space'); await bekle(60);
  denet('durunca karşılaştırma kapanır', await u.js(`__sahte.karsi === null && !${D}.caliyor`));
  await u.tikla(/^Önce$/); await bekle(100); await u.tikla(/^2Düzelt$/); await bekle(80);
  denet('adım değişince karşılaştırma kapanır', await u.js('__sahte.karsi === null'));
  await u.js(`${D}.caliyor && __durum.dur()`); await u.tikla(/^3Sesi güzelleştir$/); await bekle(100);

  await u.tus('ArrowDown'); await bekle(40);
  denet('aşağı ok öteki sese geçer', await u.js('document.querySelector(".sesS.secili b").textContent') === 'Rıza Kaptan');
  await u.tikla(/^Sesimi dinle$/); await u.kadar(`!!${D}.oneri?.sonuc`); await bekle(40);
  denet('öneri sormadan uygulanmaz', await ayar('Rıza Kaptan') === null);
  await u.tikla(/^Bunları seç$/); await bekle(60);
  denet('öneri seçilir', (await ayar('Rıza Kaptan')).dertler.length > 0);
  await u.tikla(/^Hepsine uygula$/); await bekle(150); await bitsin();
  denet('hepsine uygulandı', (await Promise.all(['Nehir', 'Rıza Kaptan', 'Sarp', 'Telsiz', 'Mualla'].map(klipler))).flat().every(x => x?.belge && x.dertler.length > 0));

  await u.tikla('.ayrA'); await u.tikla('.ayrB[aria-label="Kompresör"] .anahtar'); await bekle(60);
  const komp = () => u.js(`${izi('Rıza Kaptan')}.efektler.find(e => e.tur === 'kompresor')`);
  denet('kompresör açılır, sesi kendiliğinden yükseltmez', (await komp())?.acik === true && (await komp()).param.makyaj === 0);
  const s = await u.kutu('.ayrB[aria-label="Kompresör"] input'); await u.surukle(s.x + s.en * 0.8, s.oy, s.x + s.en * 0.4, s.oy); await bekle(60);
  denet('sürgü çekilir', (await komp()).param.esik < -30 && (await komp()).param.esik > -42, String((await komp()).param.esik));
  await u.js(`__durum.imlecKoy(${P}.klipler.find(k => k.iz === ${izi('Rıza Kaptan')}.id).bas)`); await u.tus('Space'); await bekle(1200);
  denet('ne kadar kıstığı görünür', await u.js('!document.querySelector(".kismaO").hidden && /dB/.test(document.querySelector(".kismaO output").textContent)'));
  await u.tus('Space');
  await u.tikla('[role=switch][title*="Seçtiğin"]'); await bekle(60);
  denet('sıra: süzgeç kompresörden önce', await u.js(`${izi('Rıza Kaptan')}.efektler.map(e => e.tur).join()`) === 'klasik-suzgec,kompresor');
  denet('her bölümde en çok 3 ayar', await u.js('[...document.querySelectorAll(".ayrB")].length === 4 && [...document.querySelectorAll(".ayrB")].every(b => b.querySelectorAll(".prm").length <= 3)'));

  for (const [en, boy] of [[1024, 700], [1100, 700], [1366, 768], [1600, 900], [1920, 1080], [2560, 1080]]) {
    await u.boyut(en, boy);
    for (const ad of ['acik', 'kapali']) { if ((ad === 'acik') !== await u.js('!!document.querySelector(".ayrI")')) await u.tikla('.ayrA'); await u.js('document.querySelector(".guzelK").scrollTop = 0'); await bekle(80); const l = await tasan(); denet(`${en}x${boy} taşma ve kesik yazı yok, ayrıntı ${ad === 'acik' ? 'açık' : 'kapalı'}`, l.length === 0, l.join(' | ')); await resim(`${ad}-${en}`); }
    await u.tikla('.ayrA');
    const duzen = await u.js(`[...document.querySelectorAll('.kartK')].map(k => { const l = [...k.querySelectorAll('.kart')].map(e => e.getBoundingClientRect()), r = k.getBoundingClientRect(); return { sayi: l.length, tasan: l.some(x => x.left < r.left - 1 || x.right > r.right + 1), en: new Set(l.map(x => Math.round(x.width))).size, ust: l.some((a, i) => l.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)) }; })`);
    denet(`${en}x${boy} on dert iki soruda düzgün durur`, duzen.map(x => x.sayi).join() === '3,7' && duzen.every(x => !x.tasan && x.en === 1 && !x.ust), JSON.stringify(duzen));
    const kesik = await u.js(`(() => { const e = document.querySelector('.ipucu'), asil = e.textContent, l = []; for (const y of ${JSON.stringify(IPUCLARI)}) { e.firstChild.data = y; if (e.scrollHeight > e.clientHeight + 2) l.push(y); } e.firstChild.data = asil; return l; })()`);
    denet(`${en}x${boy} ipuçlarının hepsi sığar`, kesik.length === 0, kesik.join(' | '));
  }
  const SONUCLAR = [{ dertler: ['teneke', 'banyo', 'roket', 'vizilti'], emin: true, ileti: 'Mikrofonun sesi epey bozuyor. Odada yankı var. Arkada sürekli bir gürültü var. Arkada hep aynı tonda öten bir ses var. Bazı yerler çok patlak, orayı yeniden kaydet.' }, { dertler: ['idare', 'banyo', 'ufleme', 'vizilti', 'yilan'], emin: false, ileti: 'Emin değilim. Mikrofon sesi biraz bozuyor olabilir. Odada yankı olabilir. Yer yer hafif patlama olabilir. Arkada hafif bir ötme olabilir. S ve Ş harfleri keskin olabilir.' }];
  for (const [en, boy] of [[1024, 700], [1100, 700], [1366, 768], [1600, 900]]) for (const [i, s] of SONUCLAR.entries()) {
    await u.boyut(en, boy); await u.js(`__durum.useArayuz.setState({ oneri: { iz: ${izi('Rıza Kaptan')}.id, sonuc: ${JSON.stringify(s)} } })`); await u.js('document.querySelector(".guzelK").scrollTop = 0'); await bekle(80);
    const uzun = await tasan(); denet(`${en}x${boy} ${s.emin ? 'dört dertli' : 'emin olunmayan'} öneri sığar`, uzun.length === 0, uzun.join(' | ')); await resim(`oneri-${en}-${i}`);
  }
  await u.boyut(1100, 700);
  await u.js('__durum.oneriKapat()');
  await u.js(`__durum.guzelAyarla({ duzey: true, guc: 0 })`); await bekle(80); const ip = await tasan(); denet('dar pencerede güç 0 ipucu sığar', ip.length === 0 && /^Güç 0, yalnız düzey/.test(await u.js('document.querySelector(".ipucu").textContent')), ip.join(' | ')); await u.tus('ctrl+z'); await bekle(80);
  await u.boyut(1366, 768);

  await u.tikla(/^Ham hâline dön$/); await bekle(80);
  denet('ham hâline döner, canlı ayar da kapanır', (await klipler('Rıza Kaptan')).every(x => x === null) && await u.js(`${izi('Rıza Kaptan')}.efektler.every(e => !e.acik)`) && await dugme('Ham hâline dön') === false);
  denet('öteki sesler işli kalır', (await klipler('Nehir')).every(x => x?.belge));
  await u.tus('ctrl+z'); await bekle(80);
  denet('geri al işlenmişi geri getirir', (await klipler('Rıza Kaptan')).every(x => x?.belge));

  const a = await u.kutu('.guzelE > .ayrac'); await u.surukle(a.ox, a.oy, a.ox + 90, a.oy);
  denet('sütun çekilir', (await u.kutu('.guzelE > .sutun')).en > a.x + 80);
  await u.js('localStorage.clear()');
  const r = await u.kutu('.ssYakin'), sik = await u.js(`${D}.seritGorunum?.sik ?? 0`); await u.fare('mouseWheel', r.ox, r.oy, { deltaX: 0, deltaY: -240 }); await bekle(80);
  denet('şeritte tekerlek yakınlaştırır', await u.js(`${D}.seritGorunum?.sik ?? 0`) !== sik);

  await u.tikla(/^4Dışa aktar$/); await u.tikla('.pencere .anahtar'); await bekle(60);
  denet('sınırlayıcı −1 dB’de açılır', await u.js(`(() => { const e = ${P}.master.efektler[0]; return e?.tur === 'limiter' && e.acik && e.param.esik === -1 && e.param.tavan === -1; })()`));
  await u.tikla(/^Videoyu al$/); await u.kadar('!!document.querySelector(".sonuc")', 8000); await bekle(60);
  denet('ses yüksekliği düz dille', await u.js('document.querySelector(".aktarAlt").textContent.includes("YouTube için uygun. Ölçülen: −14,3 LUFS")')); await resim('aktar');
  await u.tikla('.pencere [aria-label="Kapat"]');

  await u.js('__durum.tercihKoy({ geriSayim: 0 })'); await u.tikla('.kayitD'); await u.kadar(`${D}.kayit.durum === 'kayitta'`, 8000); await bekle(700);
  denet('bu adımda kayıt açılır, ayarlar kilitlenir', await u.js('[...document.querySelectorAll(".kart, .onceS button, .anahtar")].every(b => b.disabled)'));
  await u.tikla('.kayitD'); await u.kadar(`${D}.kayit.durum === 'yok'`); await bekle(100);
  denet('konsolda hata yok', u.konsol.length === 0, u.konsol.join(' | '));
} catch (h) { denet('beklenmeyen hata', false, h.stack); if (RESIM) await resim('hata'); } finally { await u.bitir(); }
bitir();
