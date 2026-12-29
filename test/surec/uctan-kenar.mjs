import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, YEREL } from './ana-ortak.mjs';
import { filmUret, Kullanici, O } from './kullanici.mjs';

const k = klasorAc('kenar'), PR = path.join(k, 'projeler'), film = filmUret(k, { sure: 12, bipler: [1.5] }), yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), klasorler = () => fs.existsSync(PR) ? fs.readdirSync(PR) : [];
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `k-${ad}.png`)) : null;
let u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 });
try {
  u.sec(''); await u.tikla(/^Video seç$/); await bekle(500); denet('video seçmekten vazgeçince proje klasörü açılmaz', klasorler().length === 0 && await u.js('!!document.querySelector(".acAd")'), klasorler().join());
  u.sec(film.mp4); await u.tikla(/^Video seç$/); let p = await u.projede(q => q.videolar.length === 1 && q.klipler.length === 1, 'video'); await u.hazir(); denet('sonra video seçilir, tek proje açılır', klasorler().length === 1);

  const kare = async metin => { await u.tikla('#kareS'); await u.kadar('document.activeElement?.id === "kareS" && document.activeElement.tagName === "INPUT"'); await u.yaz(metin); await u.tus('Enter'); await bekle(120); };
  await kare('100'); denet('kareye 100 yazınca 4. saniye', await yazi('#sayac') === '00:00:04,000' && await yazi('#kareS') === '100', await yazi('#sayac'));
  await kare('+10'); denet('"+10" on kare ileri', await yazi('#kareS') === '110'); await bekle(400); const vt = await u.js('document.querySelector("video").currentTime'); denet('görüntü yazılan kareye gider', Math.floor(vt * 25) === 110, `${vt.toFixed(3)} sn`);
  await u.tikla('#sayac'); await u.yaz('2'); await u.tikla('[aria-label="Çal"]'); await u.kadar('__o.some(o => o.t === "saat" && o.caliyor && o.konum > 98000)'); denet('yazıp Çal’a basınca yazılan yerden çalar', (await u.olaylar('saat')).filter(o => o.caliyor)[0].konum >= 2 * O - 5000); await u.tus('Space');

  const serbest = async () => { await u.tikla('#sayac'); await u.yaz('6'); await u.tus('Enter'); await u.tus('Escape'); return u.kaydet(900); };
  let s = await serbest(); const a = s.alim; s = await serbest(); p = s.p; const kl = b => p.klipler.find(x => x.kaynak.belge === b); await bekle(150);
  denet('üst üste serbest kayıt: eskisi silinmez, söylenir', p.klipler.length === 3 && !!kl(a.belge) && /Altındaki eski kayıt duruyor/.test(await yazi('.bilgiY')), await yazi('.bilgiY'));
  await u.tikla(/^2Düzelt$/); await u.tikla('[aria-label="Hepsini göster"]'); await bekle(200); await resim('ortulu'); await u.tikla('.kose'); p = await u.projede(q => q.izler.length === 3, 'köşe');
  denet('klibin köşesine basınca alttaki yeni ize çıkar, zamanı aynı', kl(a.belge).iz === p.izler[2].id && Math.abs(kl(a.belge).bas - kl(s.alim.belge).bas) < 10 && await u.js('!document.querySelector(".kose")'));
  denet('konsol temiz', !u.konsol.length, u.konsol.join('\n')); await u.kapat();

  const V = path.join(PR, klasorler()[0], 'medya/video'), dosya = path.join(V, fs.readdirSync(V)[0]); fs.chmodSync(dosya, 0o666); const b = fs.readFileSync(dosya); b.fill(0xff, Math.floor(b.length * 0.35), Math.floor(b.length * 0.9)); fs.writeFileSync(dosya, b);
  u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 }); await u.tikla('.pr'); await u.projede(() => true, 'açılış'); await u.hazir(); await u.tikla('#sayac'); await u.yaz('8'); await u.tus('Enter'); await bekle(1500); await resim('bozuk-video');
  denet('videonun bozuk bölümünde ne olduğu yazar', /Videonun bu bölümü açılamıyor/.test(await yazi('.videoBos')), await yazi('.videoBos b')); await u.tikla(/^Yeniden göster$/);
  await u.tus('Escape'); s = await u.kaydet(600); denet('videosu bozuk projede kayıt yapılır', s.p.alimlar.length === 3); await u.kapat();

  const K = path.join(PR, klasorler()[0]), dis = path.join(k, 'disarisi'); fs.renameSync(path.join(K, 'onbellek'), dis); fs.symlinkSync(dis, path.join(K, 'onbellek'), 'junction');
  u = await Kullanici.ac(k, { aygit: YEREL, en: 1366, boy: 768 }); await u.tikla('.pr'); await u.projede(() => true, 'salt'); await bekle(300); denet('salt okunur açılan projenin nedeni yazar', /projenin dışına bağlanmış/.test(await u.js('document.body.textContent')), await yazi('.uyariS')); await resim('salt');
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-1500)}\n${u.konsol.join('\n')}`); if (!u.oldu) await u.resim(path.join(k, 'hata.png')).catch(() => {}); console.log(k); } finally { await u.kapat(); }
bitir();
