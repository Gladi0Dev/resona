import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { bekle, bitir, denet, klasorAc, YEREL } from './ana-ortak.mjs';
import { ff, Kullanici, O, sha, srtUret } from './kullanici.mjs';

const k = klasorAc('yeni'), en = Number(process.env.EN ?? 1366), boy = Number(process.env.BOY ?? 768), kanca = path.join(k, 'kanca.txt'), ses = path.join(k, 'kapi.wav');
fs.writeFileSync(kanca, ''); ff('-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=2', ses);
const ayar = { aygit: YEREL, en, boy }, koparilan = { aygit: fileURLToPath(new URL('./ana-aygit.mjs', import.meta.url)), ortam: { ARACI_KANCA: kanca }, en, boy }, aygit = b => fs.appendFileSync(kanca, `${b}\n`);
const kayitBekle = () => u.kadar(`document.querySelector('.kayitYazi b')?.textContent === 'KAYIT'`), yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), ayrac = ad => `[aria-label="${ad}"][role=separator]`;
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `y-${en}-${ad}.png`)) : null, klibi = (p, a) => p.klipler.find(x => x.kaynak.belge === a.belge);
const sayacMs = async () => { const m = /(\d+):(\d+):(\d+),(\d+)/.exec(await yazi('#sayac')); return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4]; };
let u = await Kullanici.ac(k, ayar);
try {
  await u.tikla(/^Videosuz başla$/); let p = await u.projede(q => q.replikler.length === 0, 'proje'); await u.hazir();
  const dugme = await u.kutu('.kayitD'), sc = await u.kutu('#sayac'), git = async (metin, tus = 'Enter') => { await u.tikla('#sayac'); await u.kadar('document.activeElement?.id === "sayac"'); await u.yaz(metin); await bekle(60); if (tus) { await u.tus(tus); await bekle(120); } };
  await git('5'); denet('sayaca "5" yazıp Enter: 5. saniye', await sayacMs() === 5000, await yazi('#sayac'));
  denet('sayaç yazarken ve sonra yerinden oynamaz', isDeepStrictEqual(sc, await u.kutu('#sayac')));
  await git('1:75', 'Enter'); denet('okunamayan zaman örnekle söylenir, imleç gitmez', /17,5/.test(await yazi('.yazK em')) && await u.js('document.activeElement?.id') === 'sayac'); await resim('sayac');
  await u.tus('Escape'); await bekle(60); denet('Esc vazgeçer', await sayacMs() === 5000);
  await git('+1:02,5'); denet('"+1:02,5" bulunduğu yerden sayar', await sayacMs() === 67500, await yazi('#sayac')); await git('-1:02,5'); denet('"-1:02,5" geri döner', await sayacMs() === 5000);
  let s = await u.kaydet(1500); p = s.p; const ilk = klibi(p, s.alim);
  denet('SRT ve video olmadan kayıt, yazılan yerde', Math.abs(ilk.bas - 5 * O) < 0.05 * O && p.replikler.length === 1 && p.izler.find(z => z.id === ilk.iz).ad === 'Ses 1', `${(ilk.bas / O).toFixed(3)} sn`);

  { const y = await u.kutu('.ssYakin'), yakin = async () => (await u.kutu('.ssPencere')).en, w0 = await yakin();
    await u.surukle(y.x + y.en * 0.1, y.oy, y.x + y.en * 0.5, y.oy); const m = await sayacMs(); denet('şeritte sürüklenen imleç fareyi izler', m > 3000 && m < 9000, `${m} ms`);
    await u.fare('mouseWheel', y.ox, y.oy, { deltaX: 0, deltaY: -600 }); await bekle(150); const w1 = await yakin(); denet('şeritte tekerlek yakınlaştırır', w1 < w0 * 0.5, `${w0.toFixed()} → ${w1.toFixed()} piksel`);
    const uc = await u.kutu('.ssPencere .sag'); await u.surukle(uc.ox, uc.oy, uc.ox + 120, uc.oy); denet('pencerenin ucunu çekince uzaklaşır', await yakin() > w1 + 80, `${(await yakin()).toFixed()} piksel`);
    await u.tikla('.ssBuyutec [aria-label="Hepsini göster"]'); }

  denet('ilk kayıttan sonra soru yok', !(await yazi('.bilgiY')).includes('Eskisi duruyor'));
  for (let i = 2; i <= 4; i++) { await u.tikla('.replik'); s = await u.kaydet(700 + i * 100); if (i === 2) { await bekle(150); denet('ikinci tekrarda eskisinin durduğu söylenir', /2\. tekrar kaydedildi\. Eskisi duruyor\..*Eskisine dön.*İkisini de tut/.test(await yazi('.bilgiY')), await yazi('.bilgiY')); await resim('ikinci-alim'); denet('soru düğmeleri ekrana sığar', (await u.kutu('.bilgiY')).x + (await u.kutu('.bilgiY')).en <= en); } }
  p = s.p; const alimlar = p.alimlar; denet('dört tekrar da projede', alimlar.length === 4 && p.klipler.length === 1);
  denet('Tekrarlar paneli dördünü de saatiyle gösterir', await u.js(`document.querySelectorAll('.alimP .alim').length === 4 && [...document.querySelectorAll('.alimP .alimS small')].every(e => /^\\d\\d\\.\\d\\d$/.test(e.textContent))`), await yazi('.alimP h2'));
  await u.tikla(/^Eskisine dön$/); p = await u.projede(q => klibi(q, alimlar[2]), 'eskisine dön'); denet('"Eskisine dön" önceki tekrarı geri getirir', p.alimlar.length === 4 && p.klipler.length === 1);
  await u.tikla(/^2Düzelt$/); await bekle(200); await u.tikla('.rozet'); await bekle(250); denet('klibin rozeti tekrarları altına açar', await u.js('document.querySelectorAll(".alimKat").length') === 4, await yazi('.rozet')); await resim('alim-katlari');
  for (const [n, a] of [[1, 0], [4, 3], [2, 1]]) { await u.tikla(`[title="Çizelgede ${n}. tekrarı kullan"]`); p = await u.projede(q => klibi(q, alimlar[a]), `${n}. tekrar`); }
  denet('rozetten açılan her tekrar geri getirilir', p.alimlar.length === 4 && p.klipler.length === 1);

  { const o = JSON.stringify(p), n = (await u.durum()).surum; await u.tikla('[aria-label="3. tekrar: dinle"]'); await u.kadar('__o.some(o => o.t === "saat" && o.caliyor)'); await bekle(400); const d = await u.durum(); denet('tekrar dinlemek projeyi değiştirmez', JSON.stringify(d.proje) === o && d.surum === n); await u.kadar('__o.filter(o => o.t === "saat").at(-1).caliyor === false'); }
  await u.tikla('.rozet'); await bekle(100); denet('rozete yeniden basınca kapanır', await u.js('document.querySelectorAll(".alimKat").length') === 0);

  await u.tikla(/^1Kayıt yap$/); await bekle(100); await u.tikla('.replik'); s = await u.kaydet(800); const eski = alimlar[1]; await bekle(100); await u.tikla(/^İkisini de tut$/);
  p = await u.projede(q => klibi(q, eski) && klibi(q, s.alim), 'ikisini de tut'); denet('"İkisini de tut": ikisi de çizelgede, ayrı izlerde, aynı yerde', klibi(p, eski).iz !== klibi(p, s.alim).iz && Math.abs(klibi(p, eski).bas - klibi(p, s.alim).bas) < 10);
  await u.tus('ctrl+z'); p = await u.projede(q => !klibi(q, eski), 'geri al'); denet('bir adımda geri alınır', p.izler.length === 2 && p.alimlar.length === 5);

  await u.tikla(/^2Düzelt$/); await u.tikla(/^\+ İz$/); p = await u.projede(q => q.izler.length === 3, 'iz'); await u.tus('Escape'); await git('12');
  const hedef = p.izler.at(-1), onceki = klibi(p, s.alim); await u.tikla(`[aria-label="${hedef.ad}: bu ize kaydet"]`); await bekle(100); denet('hedef iz Kayıt’ın yanında yazar', (await yazi('.hedef')).includes(`Hedef: ${hedef.ad}`), await yazi('.hedef'));
  await u.tikla('.kayitD'); await kayitBekle(); await bekle(1300); await resim('r-kayit'); denet('kayıt sürerken Düzelt ekranında kalınır', await u.js(`!!document.querySelector('.duzeltE.suruyor')`)); await u.tikla('.kayitD');
  p = await u.projede(q => q.alimlar.length === 6 && klibi(q, q.alimlar[5]), 'R kaydı'); let y = klibi(p, p.alimlar[5]);
  denet('R açık ize kaydedildi, öteki klip durdu', y.iz === hedef.id && Math.abs(y.bas - 12 * O) < 0.05 * O && isDeepStrictEqual(klibi(p, s.alim), onceki), `${(y.bas / O).toFixed(3)} sn`); await u.kadar('!document.querySelector(".kayitYazi")');
  denet('R geri alma geçmişine girmez', !/kaydet|R /.test((await u.durum()).geriAd ?? '') || /[Kk]ay/.test((await u.durum()).geriAd), (await u.durum()).geriAd); await u.tikla(`[aria-label="${hedef.ad}: bu ize kaydet"]`);

  { const c = await u.cizelge(), a = await u.kutu('.cizAlan'), x = c.x(y.bas + y.uzunluk / 2); await u.surukle(x, c.y(y), x + 6, a.y + a.boy - 8, 14); p = await u.projede(q => q.izler.length === 4, 'yeni iz'); const t = p.klipler.find(q => q.id === y.id);
    denet('klibi en alta sürükleyince yeni iz açılır, zamanı aynı', t.iz === p.izler[3].id && t.bas === y.bas); await resim('yeni-iz'); await u.tus('ctrl+z'); p = await u.projede(q => q.izler.length === 3, 'geri'); denet('tek geri al: iz de taşıma da döner', p.klipler.find(q => q.id === y.id).iz === y.iz); }
  { const a = await u.kutu('.cizAlan'), n = p.klipler.length; await u.dosyaBirak(ses, a.ox, a.y + a.boy - 10); p = await u.projede(q => q.klipler.length === n + 1, 'ses bırakma'); await u.dosyaBirak(ses, a.ox, a.y + a.boy - 10); p = await u.projede(q => q.klipler.length === n + 2, 'ses bırakma 2');
    denet('boş alana bırakılan ses dosyası her seferinde yeni iz açar', p.izler.length === 5 && new Set(p.klipler.slice(-2).map(x => x.iz)).size === 2, p.izler.map(z => z.ad).join(', ')); }

  const srt = srtUret(k, [[20, 21, 'Ayşe: Geldin mi?'], [21.4, 22.4, 'Ayşe: Otur şöyle.'], [26, 27, 'Ali: Oturdum.']]);
  await u.tikla(/^1Kayıt yap$/); u.sec(srt); await u.tikla(/^Dosya$/); await u.tikla(/^Altyazı ekle/); p = await u.projede(q => q.replikler.length === 5, 'SRT'); denet('SRT sonradan eklenir, kayıtlar durur', p.alimlar.length === 6);
  { const o = p.replikler; u.sec(srt); await u.tikla(/^Dosya$/); await u.tikla(/^Altyazı ekle/); await u.kadar(`/zaten vardı/.test(document.body.textContent)`); p = await u.p(); denet('aynı SRT ikinci kez eklenince replikler iki kat olmaz', isDeepStrictEqual(p.replikler, o), await yazi('.bilgiY, .uyariS')); }
  const [q1, q2] = p.replikler.filter(r => r.metin).sort((a, b) => a.giris - b.giris), sec = async r => { await u.tikla(`.replik[data-no="${r.no}"]`); };
  await sec(q2); s = await u.kaydet(1200); const k2 = klibi(s.p, s.alim); await sec(q1); s = await u.kaydet(2600); p = s.p; const k1 = klibi(p, s.alim);
  denet('uzun süren kayıt sonraki repliği örtmez', k1.bas + k1.uzunluk <= q2.giris && isDeepStrictEqual(klibi(p, p.alimlar.at(-2)), k2) && k1.uzunluk < p.medya.find(m => m.id === s.alim.hamMedya).ses.ornekSayisi, `klip ${((k1.bas + k1.uzunluk) / O).toFixed(2)} sn'de biter, sonraki söz ${(q2.giris / O).toFixed(2)}`);
  denet('kısaltıldığı söylenir', /erken bitirildi/.test(await u.js('document.body.textContent')));

  const cek = async (ad, dx, dy) => { const a = await u.kutu(ayrac(ad)); await u.surukle(a.ox, a.oy, a.ox + dx, a.oy + dy); };
  const o1 = [await u.kutu('.kayitE > :first-child'), await u.kutu('.ss')]; await cek('Replik listesinin genişliği', 60, 0); await cek('Şeridin boyu', 0, -40); const o2 = [await u.kutu('.kayitE > :first-child'), await u.kutu('.ss')];
  denet('liste ve şerit çekildiği kadar büyür', Math.abs(o2[0].en - o1[0].en - 60) <= 2 && Math.abs(o2[1].boy - o1[1].boy - 40) <= 2, `${o1[0].en} → ${o2[0].en}, ${o1[1].boy} → ${o2[1].boy}`);
  await u.tikla(/^2Düzelt$/); await bekle(150); const b1 = await u.kutu('.basliklar'); await cek('İz başlıklarının genişliği', 50, 0); const b2 = await u.kutu('.basliklar'); denet('iz başlıkları çekilir', Math.abs(b2.en - b1.en - 50) <= 2, `${b1.en} → ${b2.en}`); await resim('duzelt'); await u.tikla(/^1Kayıt yap$/); await bekle(150); await resim('kayit');
  denet('Kayıt düğmesi başından beri aynı yerde', isDeepStrictEqual(dugme, await u.kutu('.kayitD')));
  const dosyalar = p.medya.filter(m => m.tur === 'kayit').map(m => path.join(u.klasoru(), m.konum.yol)), ozet = dosyalar.map(sha);
  await bekle(600); denet('arayüz konsolunda hata yok', !u.konsol.length, u.konsol.join('\n')); await u.kapat(); denet('ana süreç günlüğü temiz', !/Yakalanmayan|TypeError|ReferenceError|IPC hatası/.test(u.cikti), u.cikti.slice(-1500));
  u = await Kullanici.ac(k, koparilan); await u.tikla('.pr'); const p2 = await u.projede(() => true, 'açılış'); await bekle(400); const o3 = [await u.kutu('.kayitE > :first-child'), await u.kutu('.ss')];
  denet('kapat, aç: panel boyları duruyor', o3[0].en === o2[0].en && o3[1].boy === o2[1].boy, `liste ${o3[0].en}, şerit ${o3[1].boy} piksel`); denet('kapat, aç: kayıtlar ve klipler aynı, dosyalar değişmemiş', isDeepStrictEqual(p2.klipler, p.klipler) && isDeepStrictEqual(p2.alimlar, p.alimlar) && isDeepStrictEqual(dosyalar.map(sha), ozet), `${dosyalar.length} kayıt dosyası`);

  { const n = p2.alimlar.length; await u.hazir(); p = await u.p(); await sec(p.replikler.find(r => r.metin === 'Oturdum.')); await u.tikla('.kayitD'); await kayitBekle(); await bekle(900); aygit('girisKop'); p = await u.projede(q => q.alimlar.length === n + 1, 'kopan kayıt');
    denet('mikrofon kopunca o ana kadarki ses tekrar olur', p.medya.find(m => m.id === p.alimlar.at(-1).hamMedya).ses.ornekSayisi > 0.8 * O); await u.kadar(`/koptu/.test(document.querySelector('.giris')?.textContent ?? '')`); await resim('kopan-mikrofon');
    aygit('girisTak'); const t0 = Date.now(); await u.kadar(`!/koptu/.test(document.querySelector('.giris').textContent)`); await u.hazir(); denet('takılınca kendiliğinden geri gelir', true, `${Date.now() - t0} ms`); s = await u.kaydet(700); denet('ardından kayıt yapılır', s.p.alimlar.length === n + 2); p = s.p; }

} catch (e) { denet('akış', false, `${e.stack}\n--- ana süreç\n${u.cikti.slice(-2500)}\n--- konsol\n${u.konsol.join('\n')}`); if (!u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u.kapat(); }
bitir();
