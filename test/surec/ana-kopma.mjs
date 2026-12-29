import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { izEkle, klipSil, ortulenler } from '../../src/cekirdek/islemler.ts';
import { bekle, bitir, denet, klasorAc, Uygulama, wavOku } from './ana-ortak.mjs';

const k = klasorAc('kopma'), y = a => path.join(k, a), O = 48000, P = path.join(k, 'projeler', 'Serbest');
const ff = (...a) => { const s = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { encoding: 'utf8', windowsHide: true }); if (s.status !== 0) throw new Error(s.stderr); };
fs.writeFileSync(y('kanca.txt'), '');
const aygit = b => fs.appendFileSync(y('kanca.txt'), `${b}\n`);
const ayar = { aygit: fileURLToPath(new URL('./ana-aygit.mjs', import.meta.url)), ortam: { ARACI_KANCA: y('kanca.txt') } };
let u = await Uygulama.ac(k, ayar);
const temizle = () => u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true');
const proje = async () => (await u.durum()).proje;
const bitti = (ms = 8000) => u.kadar('__o.find(o => o.t === "kayit" && (o.durum === "bitti" || o.durum === "hata"))', ms);
const kayitta = () => u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta")');
async function kaydet(r, konum, gs, ms, iz) { await temizle(); await u.cagir('kayitBasla', r, konum, gs, iz); await kayitta(); await bekle(ms); await u.cagir('kayitDur'); return bitti(); }
const ses = alan => `(() => { const l = __o.filter(o => o.t === "ses"); return l.length && l.at(-1).ses.${alan}; })()`;
const kl = (p, a) => p.klipler.find(x => x.kaynak.belge === a.belge);

try {
  await u.cagir('yeniProje', 'Serbest'); await u.hazir();
  const s1 = await kaydet(null, 0, 0, 1500);
  let p = await proje(), r = p.replikler[0], a = p.alimlar[0];
  denet('B79: boş projede kayıt', s1.durum === 'bitti' && p.replikler.length === 1 && r.metin === '' && a.replik === r.id && r.durum === 'kaydedildi', s1.ileti ?? '');
  denet('B79: "Ses 1" izine, basılan yere konur', p.izler.find(z => z.id === kl(p, a).iz).ad === 'Ses 1' && kl(p, a).bas < O * 0.1 && r.giris === kl(p, a).bas && r.cikis === kl(p, a).bas + kl(p, a).uzunluk, `klip ${kl(p, a).bas}, ${(kl(p, a).uzunluk / O).toFixed(2)} sn`);
  const ol = (await u.olaylar('kayit')).filter(o => o.durum === 'kayitta');
  denet('kayıt olayları ilk örneğin yerini taşır', ol.every(o => Number.isSafeInteger(o.bas) && o.bas === ol[0].bas) && ol[0].bas + p.medya[0].ses.ornekSayisi === kl(p, a).bas - kl(p, a).icerikBas + p.medya[0].ses.ornekSayisi, String(ol[0].bas));
  await u.cagir('geriAl'); p = await proje();
  denet('B79: tek geri al her şeyi kaldırır, tekrar durur', !p.replikler.length && !p.klipler.length && p.alimlar.length === 1);
  await u.cagir('yinele');
  await kaydet(null, 5 * O, 3, 900); p = await proje();
  denet('B79: ikinci serbest kayıt aynı izde, geri sayım sonrası yerinde', p.replikler.length === 2 && kl(p, p.alimlar[1]).iz === kl(p, p.alimlar[0]).iz && Math.abs(kl(p, p.alimlar[1]).bas - 5 * O) < 10, `${kl(p, p.alimlar[1]).bas}, ${p.replikler.length} replik, izler: ${p.izler.map(z => z.ad).join()}`);

  await u.cagir('uygula', izEkle(p, 'Yedek ses')); p = await proje();
  const iz2 = p.izler.at(-1).id, r1 = p.replikler[0];
  await temizle();
  await u.cagir('kayitBasla', null, 5 * O, 0, iz2); await kayitta(); await bekle(1000); await u.cagir('dur'); await bekle(300);
  denet('B16: dur kaydı bitirmez', !(await u.olaylar('kayit')).some(o => o.durum === 'bitti'));
  await u.cagir('kayitDur'); await bitti(); p = await proje();
  denet('B81: kayıt seçilen ize gider', kl(p, p.alimlar.at(-1)).iz === iz2 && p.klipler.length === 3 && (await u.olaylar('kayit')).every(o => o.iz === iz2));
  await kaydet(null, 5 * O + 9600, 0, 800, iz2); await bekle(50); p = await proje();
  denet('B81: aynı yerdeki eski kayıt silinmez, altta kaldığı bilinir', p.klipler.length === 4 && ortulenler(p, kl(p, p.alimlar.at(-1))).length === 1);
  denet('olmayan ize kayıt reddedilir', (await u.k_('kayitBasla', null, 0, 0, 'c0000000-0000-4000-8000-000000000000')).kod === 'izYok');

  const surum = (await u.durum()).surum; await temizle();
  const d = await u.cagir('alimDinle', p.alimlar[1].id);
  await u.kadar('__o.some(o => o.t === "saat" && o.caliyor)'); await u.kadar('__o.some(o => o.t === "saat" && !o.caliyor)', 10000);
  const sonSaat = (await u.olaylar('saat')).at(-1);
  denet('tekrar dinlenir, kendi sonunda durur, proje değişmez', d.bas === kl(p, p.alimlar[1]).bas && Math.abs(sonSaat.konum - d.son) < O * 0.2 && (await u.durum()).surum === surum, `${d.bas}..${d.son}, durdu ${sonSaat.konum}`);
  await temizle(); await u.cagir('cal', 3600 * O); denet('B72: sondan sonra çalma hemen biter', (await u.olaylar('saat')).at(-1)?.caliyor === false);
  await u.cagir('noktaKoy', 'Önce'); await u.cagir('uygula', klipSil(p, p.klipler.map(x => x.id)));
  const silindi = (await proje()).klipler.length === 0;
  const nk = await u.cagir('noktalar'); await u.cagir('noktayaDon', nk[0].kimlik);
  denet('B25: dönüş noktası listelenir, dönülür', silindi && nk.length === 1 && nk[0].ad === 'Önce' && (await proje()).klipler.length === 4 && !JSON.stringify(nk).includes(':\\\\'));

  p = await proje(); const alim = p.alimlar.length, klip = kl(p, p.alimlar[0]).id, ayni = async () => { const q = await proje(); return q.alimlar.length === alim && q.klipler.some(x => x.id === klip); };
  await temizle(); await u.cagir('kayitBasla', r1.id, 0, 3); await u.kadar('__o.some(o => o.t === "kayit" && o.kalanSn === 1)'); await bekle(880); await u.cagir('kayitDur'); let s = await bitti();
  denet('B47: geri sayımın son anında vazgeçince tekrar eklenmez', s.kare === 0 && s.durum === 'bitti' && await ayni(), s.ileti ?? '');
  await temizle(); await u.js(`(() => { window.__b = resona.kayitBasla(null, 0, 0, null); return resona.kayitDur(); })()`); await u.js('__b'); s = await bitti();
  denet('B54: hemen ardından gelen durdurma kaybolmaz', s.durum === 'bitti' && await ayni());
  await temizle(); await u.cagir('kayitBasla', r1.id, 0, 3); await bekle(1000); aygit('girisKop'); s = await bitti();
  denet('B14: geri sayımda mikrofon koparsa tekrar eklenmez', s.durum === 'hata' && /mikrofon/i.test(s.ileti) && await ayni(), s.ileti);
  denet('B10: mikrofon koptu diye görünür', await u.js(ses('girisKoptu')) === true && await u.js(ses('hazir')) === false);
  aygit('girisTak'); const t0 = Date.now(); await u.kadar(ses('hazir'), 9000);
  denet('B10, B13: takılınca kendiliğinden geri gelir', await u.js(ses('girisKoptu')) === false, `${Date.now() - t0} ms`);
  await temizle(); await u.cagir('kayitBasla', r1.id, 0, 3); await bekle(1000); aygit('cikisKop'); const t1 = Date.now(); s = await bitti(5000);
  denet('B30, B40, B48: geri sayımda kulaklık koparsa kayıt söylenerek iptal olur', s.durum === 'hata' && /Kulaklık/.test(s.ileti) && await ayni(), `${s.ileti} (${Date.now() - t1} ms)`);
  denet('kulaklık yokken yenile düz dille söyler', /Kulaklık/.test((await u.k_('aygitYenile')).ileti)); aygit('cikisTak'); await bekle(60);
  denet('B10: aygitYenile bağlanan kulaklığı açar', (await u.k_('aygitYenile')).tamam && await u.js(ses('cikisKoptu')) === false);
  s = await kaydet(r1.id, 0, 3, 900); denet('kopmalardan sonra kayıt yapılır', s.durum === 'bitti' && s.kare > 0 && (await proje()).alimlar.length === alim + 1, s.ileti ?? '');

  aygit('yavas'); await bekle(60); await temizle(); await u.js('window.__g = resona.girisSec("sahte-giris", "sahte"); true'); await bekle(250);
  const ara = await u.js('__o.filter(o => o.t === "ses").at(-1).ses'), red = await u.k_('kayitBasla', null, 0, 0, null);
  denet('B41: açılırken yeni mikrofon seçili ve "açılıyor" görünür, kayıt başlamaz', ara.giris === 'sahte-giris' && ara.girisAciliyor && !ara.hazir && red.kod === 'aciliyor', red.ileti);
  await u.js('__g'); aygit('hizli'); denet('B41: açılınca hazır', await u.js(ses('hazir')) && !await u.js(ses('girisAciliyor')));

  ff('-f', 'lavfi', '-i', 'anoisesrc=r=48000:d=900:a=0.2', '-c:a', 'libmp3lame', '-b:a', '128k', y('uzun.mp3'));
  fs.writeFileSync(u.dosyaKancasi, y('uzun.mp3')); await u.js('window.__e = resona.dosyaEkle("ses"); true'); await bekle(300);
  denet('B69: dosya eklenirken kayıt başlamaz', (await u.k_('kayitBasla', null, 0, 0, null)).kod === 'mesgul'); await u.js('__e');

  const wav = async ad => { fs.writeFileSync(u.kaydetKancasi, y(ad)); await temizle(); await u.cagir('wavAktar', 32); }, yarim = () => fs.readdirSync(k).filter(x => x.endsWith('.yarim'));
  fs.writeFileSync(u.soruKancasi, '2'); await wav('a.wav');
  denet('B46: "Geri dön" projeyi açık bırakır, WAV sürer', (await u.k_('projeKapat')).kod === 'vazgecildi' && (await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000)).dosyaAdi === 'a.wav' && wavOku(y('a.wav')).kare > 0);
  fs.writeFileSync(u.soruKancasi, '1'); await wav('b.wav'); await u.cagir('projeKapat'); await bekle(100);
  denet('B46: vazgeçilince yarım dosya kalmaz', !fs.existsSync(y('b.wav')) && !yarim().length, yarim().join());
  await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir(); s = await kaydet(null, 20 * O, 0, 800);
  denet('B06, B15, B55: ardından kayıt yapılabilir', s.durum === 'bitti' && s.kare > 0, s.ileti ?? '');
  fs.writeFileSync(u.soruKancasi, '0'); await wav('c.wav'); await u.kapat();
  denet('B46: "Bitsin" seçilince WAV tamamlanır, sonra kapanır', fs.existsSync(y('c.wav')) && wavOku(y('c.wav')).kare === wavOku(y('a.wav')).kare && !yarim().length);

  u = await Uygulama.ac(k, ayar); await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik); await u.hazir();
  aygit('kayitRed'); denet('başlatılamayan kayıt söylenir', (await u.k_('kayitBasla', null, 0, 0, null)).kod === 'deneme');
  { const DZ = path.join(P, 'medya', 'kayit'), YD = y('veri/yedek'), yetim = () => [DZ, YD].flatMap(d => fs.existsSync(d) ? fs.readdirSync(d).filter(x => x.endsWith('.niyet.jsonl') && !fs.readdirSync(d).some(z => z.startsWith(x.slice(0, 36)) && z !== x)) : []), n = yetim().length;
    await u.kadar(ses('hazir')); await bekle(3400); const m = yetim().length; aygit('kayitAc'); await bekle(60); const sy = u.js('resona.kayitBasla(null, 0, 3, null)').catch(() => {}); await bekle(700); await u.cagir('kayitDur'); await sy; await bekle(300);
    denet('Y4: başlayamayan ve geri sayımda bırakılan kayıttan dosya kalmaz', m === 0 && yetim().length === 0, `hemen ${n}, sonra ${m}, geri sayımdan sonra ${yetim().length}`); }
  aygit('kayitSus'); await bekle(60); u.js('resona.kayitBasla(null, 0, 0, null)').catch(() => {}); await bekle(700);
  await u.kapat(); denet('B12, B29: kayıt başlayamazken kapanır', u.oldu && !u.zorla);
  const wavlar = fs.readdirSync(path.join(P, 'medya', 'kayit')).filter(x => x.endsWith('.wav')).length, baslayan = fs.readdirSync(path.join(P, 'medya', 'kayit')).filter(x => x.endsWith('.gunluk.jsonl')).length;
  denet('başlayan her kaydın dosyası durur', wavlar === baslayan && wavlar >= 9, `${wavlar} wav, ${baslayan} günlük`);
} catch (e) { denet('akış', false, `${e.stack}\n--- ana süreç\n${u.cikti.slice(-3000)}`); } finally { await u.kapat(); }
if (/Yakalanmayan|TypeError|ReferenceError|IPC hatası/.test(u.cikti)) denet('ana süreç günlüğü temiz', false, u.cikti.slice(-3000));
bitir();
