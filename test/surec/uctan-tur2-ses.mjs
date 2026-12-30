import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';
import { ff, filmUret, Kullanici, O, srtUret } from './kullanici.mjs';

const resimde = process.env.RESIM;
let k, u;
const y = a => path.join(k, a), yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), resim = async ad => { if (resimde) { await bekle(200); await u.resim(path.join(resimde, `${ad}.png`)); } };
const ac = ek => Kullanici.ac(k, { en: 1366, boy: 768, ...ek }).then(x => { u = x; });
const kapat = async () => { await u.tikla(/^Dosya$/); await u.tikla(/^Projeyi kapat$/); await u.kadar('!!document.querySelector(".acAd")'); await bekle(300); };
const yeni = async ad => { await u.cagir('yeniProje', ad); await u.hazir(); await bekle(150); };
const miks = async ad => { await u.wavAl(32, y(ad)); return wavOku(y(ad)); };
const bipler = v => { const l = []; for (let i = 0; i < v.length; i++) if (Math.abs(v[i]) > 0.1) { l.push(i / O); i += O; } return l; };
const temiz = () => denet('konsol temiz', !u.konsol.length, u.konsol.join('\n'));
const izi = (p, ad) => p.izler.find(z => z.ad === ad);
const seciliNo = async () => { const s = await u.js('document.querySelector(".replik[aria-current=true]")?.dataset.no ?? null'); return s === null ? null : Number(s); };

async function mp4Bolumu() {
  const film = filmUret(k, { sure: 16, bipler: [1, 5, 9, 13] }), kes = (ad, ...a) => ff(...a, '-c', 'copy', y(ad));
  ff('-i', film.mp4, '-c:v', 'libx264', '-bf', '0', '-preset', 'veryfast', '-c:a', 'copy', y('b0.mp4')); kes('kirpik.mp4', '-ss', '7.32', '-i', y('b0.mp4')); kes('kirpik-b.mp4', '-ss', '7.32', '-i', film.mp4); kes('kirpik-son.mp4', '-ss', '7.32', '-i', y('b0.mp4'), '-t', '4');
  ff('-i', film.mp4, '-c:v', 'copy', '-c:a', 'libopus', '-b:a', '160k', y('opus.mp4')); ff('-i', film.wav, '-c:a', 'libopus', '-b:a', '160k', y('ses-opus.mp4'));
  await ac();
  for (const [ad, sure, bip] of [['film.mp4', 16, [1, 5, 9, 13]], ['b0.mp4', 16, [1, 5, 9, 13]], ['kirpik.mp4', 8.68, [1.68, 5.68]], ['kirpik-b.mp4', 8.68, [1.68, 5.68]], ['kirpik-son.mp4', 4, [1.68]], ['opus.mp4', 16, [1, 5, 9, 13]]]) {
    await yeni(ad); await u.dosyaEkle('video', y(ad)); const p = await u.p(), v = p.videolar[0].uzunluk / O, w = await miks('v.wav'), l = bipler(w.kanalAl(0)); await u.kadar('document.querySelector("video")?.readyState >= 1'); const oyn = await u.js('document.querySelector("video").duration');
    denet(`${ad}: proje ${sure} sn, sesi yerinde`, Math.abs(v - sure) < 0.041 && Math.abs(v - oyn) < 0.041 && Math.abs(w.kare / O - sure) < 0.041 && l.length === bip.length && l.every((x, i) => Math.abs(x - bip[i]) < 0.0005), `proje ${v}, oynatıcı ${oyn}, WAV ${w.kare / O}, bip ${l.map(x => x.toFixed(4))}`);
  }
  await yeni('ses'); await u.dosyaEkle('ses', y('ses-opus.mp4')); const l = bipler((await miks('s.wav')).kanalAl(0)); denet('Ses ekle ile gelen Opus’lu MP4 yerinde', l.length === 4 && l.every((x, i) => Math.abs(x - [1, 5, 9, 13][i]) < 0.0005), l.map(x => x.toFixed(4)).join());
  temiz();
}

const yalniz = async ad => {
  await u.tikla(/^4Dışa aktar$/); await u.tikla('dialog .yan [value="izler"]'); await bekle(150);
  await u.js(`for (const l of document.querySelectorAll('dialog .izSec li label')) { const c = l.querySelector('input'); if (c.checked !== (l.querySelector('b').textContent === ${JSON.stringify(ad)})) c.click(); }`); await bekle(100); await resim(`10-ayir-${ad}`);
  const secili = await u.js('[...document.querySelectorAll("dialog .izSec li")].filter(e => e.querySelector("input").checked).map(e => e.querySelector("b").textContent)');
  await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); await u.tikla(/^Ayır$/); const o = await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000), kl = path.join(await etkin(), o.klasorAdi), d = fs.readdirSync(kl);
  await u.tikla('dialog [aria-label="Kapat"]'); return { secili, dosya: path.join(kl, d[0]), adet: d.length };
};
let acikKlasor; const etkin = async () => acikKlasor;
const enFark = (a, b) => { let n = 0; for (let i = 0; i < Math.max(a.v.length, b.v.length); i++) n = Math.max(n, Math.abs((a.v[i] ?? 0) - (b.v[i] ?? 0))); return n; }, tepe = w => 20 * Math.log10(w.v.reduce((n, x) => Math.max(n, Math.abs(x)), 0));

async function ekipBolumu() {
  const srt = srtUret(k, [[1, 2.4, 'Ayşe: Geldin demek.'], [4, 5.4, 'Can: Yol uzundu.']]), ses = y('ses.f32'), film = filmUret(k, { sure: 8, bipler: [6] }); ff('-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=60', '-f', 'f32le', ses);
  await ac({ ortam: { SAHTE_SES: ses } }); await yeni('Bölüm 1'); acikKlasor = u.klasoru();
  await u.dosyaEkle('video', film.mp4); await u.dosyaEkle('srt', srt); await u.projede(p => p.replikler.length === 2, 'srt');
  await u.tikla('.replik[data-no="1"]'); await u.kaydet(1100); await u.tikla('.replik[data-no="2"]'); await u.kaydet(1100);
  const m0 = await miks('m0.wav'), a = await yalniz('Ayşe'), w0 = wavOku(a.dosya);
  denet('yalnız işaretli iz, iki kanallı yazılır', a.adet === 1 && a.secili.join() === 'Ayşe' && w0.kanal === 2 && tepe(w0) > -60, `${a.adet} dosya, ${w0.kanal} kanal, ${tepe(w0).toFixed(2)} dB`);
  await kapat(); const gelen = path.join(k, 'gelen', 'Ayşe’den', 'Bölüm 1'); fs.cpSync(acikKlasor, gelen, { recursive: true }); denet('proje kapanınca klasör bütünüyle kopyalanır', fs.readdirSync(gelen, { recursive: true }).length === fs.readdirSync(acikKlasor, { recursive: true }).length);
  fs.writeFileSync(u.dosyaKancasi, path.join(gelen, fs.readdirSync(gelen).find(x => x.endsWith('.resona')))); await u.tikla('.acAc'); await u.projede(p => p.alimlar.length === 2, 'kopya'); await u.hazir(); acikKlasor = gelen; denet('kopya hiç uyarısız, tam açılır', !await u.js('document.querySelector(".uyariS")') && !(await u.durum()).kayipSes?.length && enFark(await miks('kopya.wav'), m0) === 0);
  let dosya = a.dosya, eski = 'Ayşe';
  await u.tikla(/^2Düzelt$/); await bekle(200);
  for (let tur = 1; tur <= 3; tur++) {
    const n = (await u.p()).klipler.length, c = await u.kutu('.cizAlan'), izler = new Set((await u.p()).izler.map(z => z.id)); await u.dosyaBirak(dosya, c.ox, c.y + c.boy - 12); const p = await u.projede(q => q.klipler.length === n + 1, `${tur}. iz`); await bekle(300);
    await u.tikla(`[aria-label="${eski}: sustur"]`); await u.projede(q => izi(q, eski).sustur, 'sustur'); if (tur === 1) await resim('12-gelen-iz');
    const yeniIz = p.izler.find(z => !izler.has(z.id)).ad, m = await miks('m.wav'); denet(`${tur}. tur: gelen iz eskisinin yerine geçince miks aynı kalır`, enFark(m, m0) < 1e-6, `miks ${tepe(m0).toFixed(2)} -> ${tepe(m).toFixed(2)} dB, en büyük fark ${enFark(m, m0).toExponential(1)}`);
    const b = await yalniz(yeniIz), w = wavOku(b.dosya); denet(`${tur}. tur: yeniden ayrılan dosyanın düzeyi aynı`, Math.abs(tepe(w) - tepe(w0)) < 0.001, `${tepe(w0).toFixed(3)} -> ${tepe(w).toFixed(3)} dB`); eski = yeniIz;
    if (tur < 3) { dosya = path.join(k, `tur${tur}.wav`); fs.copyFileSync(b.dosya, dosya); }
  }
  await kapat(); await resim('11-son-projeler');
  const l = await u.js('[...document.querySelectorAll(".pr")].map(e => [e.querySelector("b").textContent, e.querySelector(".prKl")?.textContent ?? "", e.title])'); denet('aynı adlı iki kopya klasörüyle ayrılır, ipucunda yolun tamamı yazar', l.length === 2 && l.some(x => x[1] === 'Ayşe’den\\Bölüm 1' && x[2] === gelen) && l.some(x => x[1] === 'projeler\\Bölüm 1'), JSON.stringify(l));
  temiz();
}

async function eksikBolumu() {
  const srt = srtUret(k, Array.from({ length: 10 }, (_, i) => [i * 3 + 1, i * 3 + 2.5, `${i % 2 ? 'Can' : 'Ayşe'}: Replik ${i + 1}.`]));
  ff('-f', 'lavfi', '-i', 'anoisesrc=r=48000:a=0.2:d=32:seed=2', '-ac', '2', y('muzik.mp3')); ff('-f', 'lavfi', '-i', `aevalsrc='0.4*sin(2*PI*300*t)*(between(t,1,2.4)+between(t,7,8.4))':s=${O}:d=32`, '-ac', '2', '-c:a', 'pcm_s24le', y('02 Ayşe.wav'));
  await ac(); await yeni('Eksik'); await u.dosyaEkle('srt', srt);
  const uyarilar = async ad => { await u.tikla(/^4Dışa aktar$/); await bekle(500); const l = await u.js('[...document.querySelectorAll("dialog .denetim li.uyari")].map(e => e.textContent)'); await resim(ad); await u.tikla('dialog [aria-label="Kapat"]'); return l; };
  await u.dosyaEkle('ses', y('muzik.mp3')); let l = await uyarilar('9-muzik'); denet('yalnız müzik varken eksik replikler sarı uyarıyla söylenir', l.includes('10 replik kaydedilmedi. Yerlerinde başka ses var, dinleyip denetle.'), l.join(' | '));
  await u.tikla(/^Geri al$/); await u.projede(p => !p.klipler.length, 'geri al'); await u.dosyaEkle('ses', y('02 Ayşe.wav')); l = await uyarilar('9-iz'); denet('gelen izin sessiz yerleri sessiz sayılır', l.includes('8 replik kaydedilmedi. O yerler sessiz kalır.') && l.includes('2 replik kaydedilmedi. Yerlerinde başka ses var, dinleyip denetle.'), l.join(' | '));
  await u.dosyaEkle('ses', y('muzik.mp3')); l = await uyarilar('9-ikisi'); denet('sessiz izle müzik birlikteyken müzik duyulur sayılır', l.includes('10 replik kaydedilmedi. Yerlerinde başka ses var, dinleyip denetle.') && !l.some(x => /sessiz/.test(x)), l.join(' | '));
  temiz();
}

async function suzgecBolumu() {
  const srt = srtUret(k, [[1, 2.4, 'Ayşe: Bir.'], [4, 5.4, 'Can: İki.'], [7, 8.4, 'Ayşe: Üç.'], [10, 11.4, 'Can: Dört.'], [13, 14.4, 'Ali: Beş.']]), suz = () => u.js('document.querySelector("[aria-label=Karakter]")?.selectedOptions[0].textContent ?? ""'), sec = async ad => { await u.js(`(() => { const e = document.querySelector('[aria-label=Karakter]'); e.value = [...e.options].find(o => o.textContent === ${JSON.stringify(ad)}).value; e.dispatchEvent(new Event('change', { bubbles: true })); return 1; })()`); await bekle(150); };
  const geriAc = async () => { await u.tikla('.pr'); await u.projede(p => p.replikler.length === 5, 'aç'); await u.kadar('!!document.querySelector(".replik")'); await bekle(200); };
  await ac(); await yeni('Süzgeç'); await u.dosyaEkle('srt', srt); await u.projede(p => p.replikler.length === 5, 'srt'); await bekle(150);
  const surum = (await u.durum()).surum; await sec('Can'); denet('süzünce o karakterin repliği seçilir', await seciliNo() === 2); denet('süzgeç projeyi değiştirmez', (await u.durum()).surum === surum);
  await kapat(); await geriAc(); denet('proje yeniden açılınca süzgeç hatırlanır, seçili replik o karakterden', await suz() === 'Can' && await seciliNo() === 2, `${await suz()} ${await seciliNo()}`); await resim('ek-suzgec');
  await u.kaydet(700); await u.kapat(); await ac(); await geriAc(); await u.hazir(); denet('program yeniden açılınca da; kaydedilen atlanır', await suz() === 'Can' && await seciliNo() === 4, `${await suz()} ${await seciliNo()}`);
  await sec('Karakter: hepsi'); await u.tikla('.replik[data-no="1"]'); await u.kaydet(700); await sec('Can'); await u.tikla(/^2Düzelt$/); await bekle(150); { const c = await u.cizelge(), p = await u.p(), q = p.klipler.find(x => x.bas < 3 * O); await u.tiklaYer(c.x(q.bas + q.uzunluk / 2), c.y(q)); await bekle(150); denet('Düzelt’te başkasının klibi seçilebilir', /Ayşe/.test(await yazi('.alimP .alimBas b'))); }
  await u.tikla(/^1Kayıt yap$/); await bekle(150); denet('Kayıt yap’a dönünce seçim süzülen karaktere geçer', await suz() === 'Can' && await seciliNo() === 2, `${await suz()} ${await seciliNo()}`);
  await u.tikla('.replik[data-no="4"]'); await u.tikla('[aria-label="Metni ve kişiyi düzenle"]'); await u.kadar('document.activeElement?.tagName === "TEXTAREA"'); await u.js('(() => { const e = document.querySelector(".metinK input"); e.focus(); e.select(); })()'); await u.yaz('Ali');
  const { p, alim } = await u.kaydet(700), r = p.replikler.find(x => x.id === alim.replik); denet('kişisi değişen replikte Kayıt’a basınca ekranda duran repliğe kaydeder', r?.no === 4 && p.karakterler.find(x => x.id === r.karakter).ad === 'Ali', `${r?.no}`); await bekle(200); denet('sonra seçim süzülen karakterde', await seciliNo() === 2 && await suz() === 'Can', `${await seciliNo()} ${await suz()}`);
  await u.tikla(/^Geri al$/); await bekle(150); await u.tikla(/^Geri al$/); await u.projede(q => q.karakterler.find(x => x.id === q.replikler.find(z => z.no === 4).karakter).ad === 'Can', 'geri al'); await bekle(150); denet('geri alınca replik listeye döner, süzgeç durur', await suz() === 'Can' && await u.js('[...document.querySelectorAll(".replik")].map(e => e.dataset.no).join()') === '2,4');
  await sec('Karakter: hepsi'); await kapat(); await geriAc(); denet('süzgeç kaldırılınca o da hatırlanır', await suz() === 'Karakter: hepsi' && await u.js('document.querySelectorAll(".replik").length') === 5, await suz());
  temiz();
}

async function eklemeBolumu() {
  const film = filmUret(k, { sure: 60, boy: '480x270' }); ff('-stream_loop', '14', '-i', film.mp4, '-c', 'copy', y('uzun.mp4')); await ac();
  await u.js('window.__y = new Set(); setInterval(() => { const v = document.querySelector(".videoBos"); if (v) __y.add(v.innerText.replace(/\\s+/g, " ") + "|" + (document.querySelector(".bosPanel b")?.textContent ?? "") + "|" + (document.querySelector(".metinO b")?.textContent ?? "")); }, 15); 1');
  u.sec(y('uzun.mp4')); await u.tikla(/^Video seç$/); await u.kadar('/Video ekleniyor/.test(document.querySelector(".videoBos")?.textContent ?? "")', 10000).catch(() => {}); await resim('14-ekleniyor'); await u.projede(p => p.videolar.length === 1, 'video', 60000); await bekle(200);
  const l = await u.js('[...__y]'); denet('video eklenirken “Daha video yok” ve “Hemen kaydedebilirsin” yazmaz', l.length > 0 && l.every(x => /^Video ekleniyor… Uzun videoda biraz sürer\.\|Dosya ekleniyor\|Dosya ekleniyor\. Bitince/.test(x)), JSON.stringify(l)); denet('video gelince yazı gider', !await yazi('.videoBos') && /Hemen kaydedebilirsin/.test(await yazi('.bosPanel')));
  await kapat(); await u.tikla(/^Videosuz başla$/); await u.projede(p => !p.videolar.length, 'videosuz'); await bekle(300); denet('videosuz projede eski yazı durur', /Daha video yok/.test(await yazi('.videoBos')) && /Hemen kaydedebilirsin/.test(await yazi('.bosPanel')));
  temiz();
}

const BOLUM = { mp4: mp4Bolumu, ekip: ekipBolumu, eksik: eksikBolumu, suzgec: suzgecBolumu, ekleme: eklemeBolumu };
for (const ad of (process.env.BOLUM ?? Object.keys(BOLUM).join()).split(',')) {
  k = klasorAc(`tur2-${ad}`); console.log(ad);
  try { await BOLUM[ad](); } catch (e) { denet('akış', false, `${e.stack}\n${u?.cikti.slice(-1500)}\n${u?.konsol.join('\n')}`); if (u && !u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u?.kapat(); }
}
bitir();
