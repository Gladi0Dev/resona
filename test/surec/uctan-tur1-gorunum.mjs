import path from 'node:path';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { ff, filmUret, Kullanici, O, srtUret } from './kullanici.mjs';

const k = klasorAc('tur1-gorunum'), y = a => path.join(k, a), BOYLAR = [[944, 561], [960, 600], [1093, 614], [1239, 700], [1280, 720], [1366, 768], [1440, 900], [1600, 900], [1920, 1080], [3440, 1440]], CUMLE = 'Bak şimdi beni iyi dinle, çünkü bunu bir daha söylemeyeceğim: o gece limanda ne gördüysen, kimi duyduysan, hangi geminin hangi rıhtımdan kalktığını unutacaksın. ';
filmUret(k); for (let i = 1; i <= 8; i++) ff('-f', 'lavfi', '-i', `sine=f=${200 + i * 40}:r=${O}:d=2`, '-c:a', 'pcm_s24le', y(`Ses ${i}.wav`));
const srt = srtUret(k, [[1, 3, 'Çağrı Işıkoğlu: Bak, Karşılaştırabileceklerinizdenmişçesine duruyorlar.'], [4, 6, 'Şükriye Hanımefendi’nin Büyük Oğlu: Gel.'], [7, 9, `Ayşe: ${CUMLE.repeat(6).trim()}`], [10, 11.5, `Ayşe: ${CUMLE.trim()}`]]);
const u = await Kullanici.ac(k, { en: 1366, boy: 768 });
const boyut = async (en, boy) => { await u.cdp('Emulation.setDeviceMetricsOverride', { width: en, height: boy, deviceScaleFactor: 1, mobile: false }); await bekle(180); };
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `${ad}.png`)) : null;
const herBoy = async (ad, f) => { const l = []; for (const b of BOYLAR) { await boyut(...b); const s = await f(b); if (s !== true) l.push(`${b.join('x')}: ${typeof s === 'string' ? s : JSON.stringify(s)}`); await resim(`${ad.replace(/[^\p{L}\d]+/gu, '-')}-${b[0]}`); } denet(ad, !l.length, l.join('; ')); await boyut(1366, 768); };
const kesik = sec => u.js(`(() => { const l = [...document.querySelectorAll(${JSON.stringify(sec)})]; if (!l.length) return 'yok'; for (const e of l) if (e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 1) return e.textContent.slice(0, 40) + ' ' + [e.scrollWidth, e.clientWidth, e.scrollHeight, e.clientHeight]; return true; })()`);
const ulasilir = sec => u.js(`(() => { const l = [...document.querySelectorAll(${JSON.stringify(sec)})]; if (!l.length) return 'yok'; for (const e of l) { const r = e.getBoundingClientRect(), ad = e.textContent || e.ariaLabel; if (!r.width) return ad + ' gizli'; for (const [x, y] of [[r.x + 3, r.y + r.height / 2], [r.right - 3, r.y + r.height / 2], [r.x + r.width / 2, r.y + 2], [r.x + r.width / 2, r.bottom - 2]]) if (!e.contains(document.elementFromPoint(x, y))) return ad + ' örtülü'; } return true; })()`);
const hepsi = async (...l) => { for (const x of l) { const s = await x(); if (s !== true) return s; } return true; };
const serbest = async sn => { await u.tus('Escape'); await u.tikla('#sayac'); await u.yaz(String(sn)); await u.tus('Enter'); await u.tus('Escape'); await u.kaydet(400); await bekle(150); };
const DUGME = () => ulasilir('dialog footer button'), KAPAT = () => ulasilir('dialog header button'), DUZGUN = () => u.js(`(() => { const l = [...document.querySelector('dialog .ic').children].map(e => e.getBoundingClientRect()); return l.every((r, i) => !i || r.top >= l[i - 1].bottom - 0.5) || 'bölümler üst üste'; })()`);
const ILETI = [() => kesik('.bilgiY>span'), () => ulasilir('.bilgiY button'), () => ulasilir('.hedef button')];
try {
  await u.cagir('yeniProje', 'Görünüm'); await u.hazir(); await u.dosyaEkle('video', y('film.mp4')); await u.projede(p => p.klipler.length === 1, 'video'); await u.dosyaEkle('srt', srt); await u.kadar('document.querySelectorAll(".replik").length === 4');

  if (!process.env.PARCA || process.env.PARCA === '1') {
    await herBoy('36 uzun sözcük listede bölünür', () => u.js(`(() => { const e = document.querySelector('.rM'), r = document.createRange(), s = e.getBoundingClientRect().right; r.selectNodeContents(e); return Math.max(...[...r.getClientRects()].map(q => q.right)) <= s + 0.5 || 'taşıyor'; })()`));
    const altyazi = () => u.js(`(() => { const a = document.querySelector('.altyazi'), v = document.querySelector('.video').getBoundingClientRect(), r = a.getBoundingClientRect(), s = getComputedStyle(a); if (!a.textContent) return 'altyazı yok'; return r.top >= v.top && r.bottom <= v.bottom && Math.abs(r.height / parseFloat(s.lineHeight) - Math.round(r.height / parseFloat(s.lineHeight))) < 0.05 || [r.top, v.top, r.height, s.lineHeight, s.webkitLineClamp].join(); })()`);
    for (const [ekran, rx] of [['Kayıt', /^1Kayıt yap$/], ['Düzelt', /^2Düzelt$/], ['Güzelleştir', /^3Sesi güzelleştir$/]]) {
      await u.tikla(/^1Kayıt yap$/); await u.tikla('.replik[data-no="3"]'); await u.tikla(rx); await bekle(200);
      await herBoy(`33 çok uzun altyazı videoya sığar ${ekran}`, altyazi);
      await u.tikla(/^1Kayıt yap$/); await u.tikla('.replik[data-no="4"]'); await u.tikla(rx); await bekle(200);
      await herBoy(`33 uzunca altyazı kısalmaz ${ekran}`, () => hepsi(altyazi, () => kesik('.altyazi')));
    }
    await u.tikla(/^1Kayıt yap$/);
  }

  if (!process.env.PARCA || process.env.PARCA === '2') {
    await u.tikla('.replik'); await u.kaydet(600); await bekle(150);
    await herBoy('35 Tekrarlar başlığında ad okunur', () => hepsi(() => kesik('.alimBas b'), () => ulasilir('.alimBas button')));
    denet('35 başlık ipucunda tam ad', /Çağrı Işıkoğlu/.test(await u.js('document.querySelector(".alimBas b").title')));
    await u.tikla('.replik'); await u.kaydet(600); await bekle(150);
    await herBoy('37 ikinci tekrardan sonra ileti ve İmleçten kaydet', () => hepsi(...ILETI));
    await serbest(13); await serbest(13); denet('29 üst üste kayıt söylenir', /eski kayıt duruyor/.test(await u.js('document.querySelector(".bilgiY").textContent')));
    await herBoy('29 üst üste kayıt iletisi tam', () => hepsi(...ILETI.slice(0, 2)));
    await u.tikla('.replik[data-no="2"]'); await u.tikla('.kayitD'); await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"', 15000);
    await herBoy('39 kayıt süresi tam', () => hepsi(() => kesik('.kayitYazi'), () => kesik('.tSag')));
    await u.tikla('.kayitD'); await u.kadar('!document.querySelector(".kayitYazi")'); await bekle(200);
  }

  if (!process.env.PARCA || process.env.PARCA === '3') {
    for (let i = 1; i <= 8; i++) await u.dosyaEkle('ses', y(`Ses ${i}.wav`));
    await u.tikla(/^2Düzelt$/); await bekle(200);
    const cek = async (dx = -2600) => { const a = await u.kutu('.duzeltE>.ayrac'); await u.surukle(a.ox, a.oy, a.ox + dx, a.oy, 6); await bekle(100); };
    const p = await u.p(), iz = p.izler.findIndex(z => z.ad === 'Ses 1'), klip = q => q.klipler.find(x => x.iz === p.izler[iz].id);
    await u.js(`document.querySelectorAll('.izB .ad')[${iz}].id = 'izAdi'`); await u.tikla('#izAdi'); await bekle(100);
    denet('iz seçilince çubuk en geniş hâlinde', /İzi sil/.test(await u.js('document.querySelector(".cubuk").textContent')));
    await cek(); await herBoy('32 sağ sütun en geniş, çubuk düğmeleri yerinde', async () => { await cek(); return hepsi(() => kesik('.cubuk'), () => ulasilir('.cubuk button')); });
    await cek(2600); await u.tikla('[aria-label="Hepsini göster"]'); await bekle(150);
    const cz = await u.kutu('.cizAlan'), bas = await u.kutu('.mtKose'), satir = await u.kutu('#izAdi');
    for (const x of [0.5, 2, 4]) { const once = klip(await u.p()); await u.surukle(cz.x + x, satir.oy, cz.x + x + 20, satir.oy, 8); await bekle(200); const s = klip(await u.p()); denet(`21 klibin sol ucundan ${x} pikselde tutunca klip kırpılır`, s.bas > once.bas && s.bas < 1.5 * O && s.icerikBas > once.icerikBas && (await u.kutu('.mtKose')).en === bas.en, `${once.bas} > ${s.bas}, başlık ${(await u.kutu('.mtKose')).en}`); await u.tus('ctrl+z'); await bekle(200); }
    await u.surukle(cz.x - 3, satir.oy, cz.x + 37, satir.oy, 8); denet('21 başlık sütunu kendi kenarından genişler', (await u.kutu('.mtKose')).en > bas.en + 30);

    await u.tikla(/^4Dışa aktar$/); await bekle(200);
    for (const tur of ['video', 'wav', 'izler', 'sesx']) { await boyut(1366, 768); await u.tikla(`dialog [value="${tur}"]`); await bekle(100); await herBoy(`31 Dışa aktar düğmesi görünür ${tur}`, () => hepsi(DUGME, KAPAT, DUZGUN)); }
    await boyut(944, 561); await u.tikla('dialog [value="izler"]'); await u.tikla(/^Ayır$/); await u.kadar('!!document.querySelector("dialog .sonuc.iyi")', 30000); await bekle(150);
    denet('31 en küçük pencerede de sonuç kendiliğinden görünür', await u.js(`(() => { const r = document.querySelector('dialog .sonuc').getBoundingClientRect(), s = document.querySelector('dialog .ic').getBoundingClientRect(); return r.bottom <= s.bottom + 0.5 && r.top >= s.top; })()`)); await resim('31-en-küçük-sonuç');
    await herBoy('31 dosyalar hazırken düğme görünür', () => hepsi(DUGME, KAPAT, DUZGUN));
    await u.tikla('dialog [aria-label="Kapat"]'); await u.tikla(/^Dosya$/); await u.tikla(/noktasına dön/); await bekle(300); await herBoy('31 Dönüş noktaları kapatılabilir', KAPAT); await u.tikla('dialog [aria-label="Kapat"]');
    await u.tikla(/^Dosya$/); await u.tikla(/hakkında/i); await bekle(300); await herBoy('31 Hakkında düğmeleri görünür', () => hepsi(DUGME, KAPAT, DUZGUN)); await u.tikla('dialog [aria-label="Kapat"]');

    await u.cagir('projeKapat'); await u.cagir('yeniProje', 'Görünüm'); await u.hazir(); await u.cagir('projeKapat'); await u.kadar('document.querySelectorAll(".prKl").length === 2');
    await herBoy('6 klasör adı ile tarih ayrı satırda', () => u.js(`[...document.querySelectorAll('.prKl')].every(e => e.nextElementSibling.getBoundingClientRect().top >= e.getBoundingClientRect().bottom - 0.5) || 'aynı satırda'`));
  }
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | ').slice(0, 300));
} catch (e) { denet('akış', false, e.stack); await resim('hata'); } finally { if (!u.oldu) await u.kapat(); bitir(); }
