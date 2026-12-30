import fs from 'node:fs';
import path from 'node:path';
import { Aygit, gunlukOku, hazirla, ORAN, ozet, paralel, say, sayacDenetle, sha, sina, uyu, wavOku, yollar } from './yerel-ortak.mjs';
const t = hazirla('kayit');
const klasor = ad => { const k = path.join(t, ad); fs.mkdirSync(k); return k; };

async function kaydet(k, ms, { ortam = {}, giris = {}, kopya = false, yedek = false } = {}) {
  const a = new Aygit(ortam), y = yollar(k, kopya, yedek); await a.girisAc(giris); await a.tamam({ k: 'kayitBasla', ...y }); await uyu(ms);
  if (!a.olaylar.some(o => o.t === 'kayitBitti')) { const r = await a.komut({ k: 'kayitDur', kayit: y.kayit }); say(r.tamam || r.kod === 'kayitYok', 'kayitDur'); }
  const b = await a.bekle(o => o.t === 'kayitBitti', 'kayitBitti', 15000); const c = await a.kapat(); say(c.kod === 0, `çıkış kodu ${c.kod}`); return { a, b, y };
}
function denetle(b, kanal = 1, oran = ORAN, bosluk = b.bosluklar, artik = false) {
  const w = wavOku(b.yol), s = sayacDenetle(w.f, kanal, bosluk); say(s.kare === b.kare, `kare ${s.kare} != ${b.kare}`); say(s.hata === 0, `${s.hata} hatalı kare`); say(w.oran === oran && w.kanal === kanal && w.bit === 32, 'biçim');
  say(sha(b.yol) === b.sha256, 'SHA tutmuyor'); say((fs.statSync(b.yol).mode & 0o200) === 0, 'salt okunur değil'); say(w.dosyaBoy === w.veriBas + w.veriBoy || (artik && w.dosyaBoy > w.veriBas + w.veriBoy), 'başlık boyu');
  if (b.kopyaYol) { say(sha(b.kopyaYol) === b.kopyaSha256 && b.kopyaSha256 === b.sha256, 'kopya farklı'); }
  return w;
}

const isler = [
  ['düz kayıt 48 kHz mono + kopya', async k => {
    const { a, b, y } = await kaydet(k, 6000, { kopya: true, yedek: true }); const w = denetle(b); say(b.kopyaYol === y.kopyaYol && b.yol === y.yol && b.neden === 'istek' && !b.yedegeGecti && !b.bosluklar.length, JSON.stringify(b));
    say(Math.abs(b.kare / ORAN - 5.55) < 0.2, `süre ${b.kare / ORAN}`); say(Math.round(w.f[0] * 8388608) >= ORAN / 2, `oturma bölümü alındı: ${w.f[0] * 8388608}`);
    const il = a.olaylar.filter(o => o.t === 'kayitIlerledi'), tp = il.flatMap(o => o.tepeler); say(il.length > 40 && il.at(-1).kare === b.kare && il.at(-1).diskte === b.kare, 'ilerleme'); say(tp.length === Math.floor(b.kare / 256) * 2, `özet sayısı ${tp.length}`);
    say(Math.abs(tp[200] - w.f[100 * 256]) < 1e-3 && Math.abs(tp[201] - w.f[100 * 256 + 255]) < 1e-3, 'özet değeri');
    const g = gunlukOku(y.gunlukYol); say(g[0].tur === 'basla' && g.at(-1).tur === 'bitti' && g.at(-1).sha256 === b.sha256 && g.filter(x => x.tur === 'blok').reduce((n, x) => n + x.bayt, 0) === b.kare * 4, 'günlük');
    const bas = a.olaylar.find(o => o.t === 'kayitBasladi'); say(bas.duyulanKonum === null, 'çalma yokken null olmalı'); const ol = a.olaylar.filter(o => o.t === 'olcer').length; say(ol > 150, `ölçer ${ol}`);
    return `${b.kare} kare, 0 hata, ölçer ${(ol / 6.5).toFixed(0)}/sn`;
  }],
  ['192 kHz 8 kanal', async k => { const { b } = await kaydet(k, 3000, { giris: { oran: 192000, kanallar: [0, 1, 2, 3, 4, 5, 6, 7] }, kopya: true }); denetle(b, 8, 192000); say(!b.bosluklar.length, 'boşluk'); return `${b.kare} kare × 8, ${(b.kare * 32 / 1e6).toFixed(0)} MB`; }],
  ['192 kHz stereo', async k => { const { b } = await kaydet(k, 3000, { giris: { oran: 192000, kanallar: [0, 1] } }); denetle(b, 2, 192000); return `${b.kare} kare`; }],
  ['RF64 geçişi (eşik 300 KB)', async k => { const { b } = await kaydet(k, 3000, { ortam: { RESONA_RF64_ESIK: '300000' }, kopya: true }); const w = denetle(b); say(w.rf64 && w.riffBoy === 0xffffffff && w.ds.kare === b.kare && w.ds.riff === w.dosyaBoy - 8, 'ds64'); return `${b.kare} kare`; }],
  ['ardışık 6 tekrar, tek açılış', async k => {
    const a = new Aygit(); await a.girisAc(); let n = 0;
    for (let i = 0; i < 6; i++) { const y = yollar(k, true); await a.tamam({ k: 'kayitBasla', ...y }); await uyu(300); await a.tamam({ k: 'kayitDur', kayit: y.kayit }); const b = await a.bekle(o => o.t === 'kayitBitti' && o.kayit === y.kayit); denetle(b); n += b.kare; }
    const y = yollar(k); fs.writeFileSync(y.yol, 'dolu'); const r = await a.komut({ k: 'kayitBasla', ...y }); say(!r.tamam && r.kod === 'dosyaVar' && fs.readFileSync(y.yol, 'utf8') === 'dolu', 'var olan dosya');
    for (const yol of ['a.wav', 'C:\\x\\..\\a.wav', '\\\\.\\pipe\\x', 'C:\\a.wav:gizli']) { const r2 = await a.komut({ k: 'kayitBasla', ...yollar(k), yol }); say(!r2.tamam && r2.kod === 'yolGecersiz', yol); }
    const z = yollar(k); await a.tamam({ k: 'kayitBasla', ...z }); await uyu(200); await a.tamam({ k: 'girisKapat' }); denetle(await a.bekle(o => o.t === 'kayitBitti' && o.kayit === z.kayit)); await a.kapat(); return `${n} kare`;
  }],
  ['aygıt boşlukları birebir bildirilir', async k => {
    const { a, b } = await kaydet(k, 3000, { giris: { id: 'bosluk=40000:1,60000:77,90000:4800,100000:5000' } }); say(b.bosluklar.map(x => x.boy).join() === '1,77,4800,5000', JSON.stringify(b.bosluklar)); denetle(b); say(a.olaylar.some(o => o.t === 'uyari' && o.kod === 'bosluk'), 'uyarı yok'); return JSON.stringify(b.bosluklar);
  }],
  ['açılış hatası doğru sınıfa konur', async () => {
    const a = new Aygit(), beklenen = { 80040154: 'sesHizmeti', '800706cc': 'sesHizmeti', '800706ba': 'sesHizmeti', '800706be': 'sesHizmeti', 88890010: 'sesHizmeti', 80010108: 'sesHizmeti', 80070005: 'izinYok', '8889000a': 'aygitMesgul', 88890004: 'aygitKoptu', 80070490: 'aygitYok', 80004005: 'aygitHatasi', '8889000f': 'aygitHatasi', 80070057: 'aygitHatasi' };
    for (const [h, kod] of Object.entries(beklenen)) { const r = await a.komut({ k: 'girisAc', id: `hata=${h}`, kip: 'sahte', oran: ORAN, kanallar: [0] }); say(!r.tamam && r.kod === kod && (kod !== 'sesHizmeti' || /yeniden başlat/.test(r.ileti)), `${h}: ${JSON.stringify(r)}`); }
    await a.kapat(); return `${Object.keys(beklenen).length} hata`;
  }],
  ['aygıt kopması', async k => { const { a, b } = await kaydet(k, 3000, { giris: { id: 'kop=2500' } }); denetle(b); say(b.neden === 'koptu', b.neden); await a.bekle(o => o.t === 'koptu' && o.yon === 'giris'); return `${b.kare} kare mühürlendi`; }],
];
for (const [tur, neden] of [['dolu', 'disk dolu'], ['kilitli', 'dosya kilitli'], ['kaybolan', 'disk kayboldu']]) {
  isler.push([`disk hatası: ${neden}, kopya + yedek`, async k => {
    const { a, b, y } = await kaydet(k, 4000, { ortam: { RESONA_DISK_HATASI: `${tur}@400000` }, kopya: true, yedek: true }); denetle(b);
    say(b.yedegeGecti && path.dirname(b.yol) === y.yedekKlasor && b.kopyaYol && !b.bosluklar.length && b.neden === 'istek', JSON.stringify(b)); say(b.kare > 3.5 * ORAN, 'kısa'); say(a.olaylar.some(o => o.t === 'uyari' && o.kod === 'diskHatasi'), 'uyarı yok'); return `${b.kare} kare, kayıp 0`;
  }]);
  isler.push([`disk hatası: ${neden}, yalnız kopya`, async k => { const { b, y } = await kaydet(k, 3500, { ortam: { RESONA_DISK_HATASI: `${tur}@400000` }, kopya: true }); denetle(b); say(b.yedegeGecti && b.yol === y.kopyaYol && !b.kopyaYol && !b.bosluklar.length, JSON.stringify(b)); return `${b.kare} kare, kayıp 0`; }]);
  isler.push([`disk hatası: ${neden}, yalnız yedek`, async k => {
    const { b } = await kaydet(k, 3500, { ortam: { RESONA_DISK_HATASI: `${tur}@400000` }, yedek: true }); denetle(b); say(b.yedegeGecti && b.kare > 3 * ORAN, 'yedek');
    if (tur !== 'kaybolan') { say(!b.bosluklar.length, 'kayıp var'); return `${b.kare} kare, kayıp 0`; }
    say(b.bosluklar.length === 1 && b.bosluklar[0].bas === 0, JSON.stringify(b.bosluklar)); return `diskle giden ilk ${(b.bosluklar[0].boy / ORAN).toFixed(1)} sn boşluk diye bildirildi, sonrası tam`;
  }]);
}
isler.push(['disk hatası: hiçbir yedek yok', async k => {
  const { a, b, y } = await kaydet(k, 19000, { ortam: { RESONA_DISK_HATASI: 'dolu@400000' } }); say(b.neden === 'disk' && b.kare > 0, JSON.stringify(b)); denetle(b); say(a.olaylar.some(o => o.t === 'uyari'), 'uyarı'); say(b.kare >= ORAN, 'boşaltılan'); return `kendiliğinden durdu, boşaltılmış ${b.kare} kare sağlam, ${fs.readdirSync(path.dirname(y.yol)).length} dosya`;
}]);
isler.push(['kopya diski bozulursa ana kayıt sürer', async k => { const { b } = await kaydet(k, 3000, { ortam: { RESONA_DISK_HATASI: 'dolu@300000', RESONA_DISK_HEDEF: 'kopya' }, kopya: true, yedek: true }); denetle(b); say(!b.yedegeGecti && !b.kopyaYol && !b.bosluklar.length, JSON.stringify(b)); return `${b.kare} kare`; }]);
isler.push(['yavaş disk (her boşaltma 1,5 sn)', async k => { const { b } = await kaydet(k, 6000, { ortam: { RESONA_DISK_HATASI: 'yavas@1' }, kopya: true }); denetle(b); say(!b.bosluklar.length, 'boşluk'); return `${b.kare} kare, kayıp 0`; }]);
isler.push(['1000 ppm hızlı mikrofon saati', async k => { const { b } = await kaydet(k, 2000, { giris: { id: 'ppm=1000' } }); denetle(b); return `${b.kare} kare`; }]);

const gunlugu = y => gunlukOku(y.replace(/\.wav$/, '.gunluk.jsonl')), boslukTopla = g => g.filter(x => x.tur === 'bosluk').map(x => [x.bas, x.boy]);
async function yaziciOldur(a, y, n) {
  const kls = path.dirname(y.yol), g = n === 1 ? y.gunlukYol : path.join(kls, `${y.kayit}.p${n}.gunluk.jsonl`), yeni = path.join(kls, `${y.kayit}.p${n + 1}.gunluk.jsonl`); process.kill(gunlukOku(g)[0].surec, 'SIGKILL');
  for (let i = 0; i < 200 && !a.olaylar.some(o => o.t === 'kayitBitti') && !(fs.existsSync(yeni) && gunlukOku(yeni).length > 3); i++) await uyu(10);
}
function parcaDenetle(b) {
  const hepsi = [b, ...b.ekParcalar]; let ilk0 = null, son = 0, bos = 0; say(b.basKare === 0, 'ilk parça başta değil');
  for (const p of hepsi) {
    denetle({ ...p, kopyaYol: null }, 1, ORAN, p.bosluklar, true); const s = sayacDenetle(wavOku(p.yol).f, 1, p.bosluklar); ilk0 ??= s.ilk; say(((s.ilk - ilk0) & 0x7fffff) === p.basKare, `yer ${s.ilk - ilk0} != ${p.basKare}`); say(p.basKare <= son && p.basKare + p.kare > son, 'parçalar arasında delik'); son = p.basKare + p.kare; bos += p.bosluklar.reduce((n, x) => n + x.boy, 0);
  } return { hepsi, son, bos };
}
isler.push(['parçalar birleştirilemezse her parça kendi yeriyle bildirilir', async k => {
  const a = new Aygit(), y = yollar(k), kls = path.dirname(y.yol); await a.girisAc({ id: 'bosluk=40000:480,140000:960' }); await a.tamam({ k: 'kayitBasla', ...y }); await uyu(1700); await yaziciOldur(a, y, 1); await uyu(1500); await yaziciOldur(a, y, 2);
  for (let i = 1; i < 50; i++) fs.writeFileSync(path.join(kls, `${y.kayit}.birlesik${i > 1 ? i : ''}.wav`), ''); await uyu(500); await a.tamam({ k: 'kayitDur', kayit: y.kayit }); const b = await a.bekle(o => o.t === 'kayitBitti', 'kayitBitti', 15000); await a.kapat();
  say(b.yol === y.yol && b.ekParcalar?.length === 2, JSON.stringify(b)); const { hepsi, son, bos } = parcaDenetle(b);
  for (const p of hepsi) { const g = gunlugu(p.yol), bit = g.at(-1); say(bit.tur === 'bitti' && bit.sha256 === p.sha256 && bit.kare === p.kare && !bit.birlesik && g[0].basKare === p.basKare, `günlük ${JSON.stringify(bit)}`); }
  say(bos === 1440, `boşluk ${bos}`); return `${hepsi.map(p => `${p.basKare}+${p.kare}`).join(', ')}; toplam ${son} kare, delik 0`;
}]);
isler.push(['birleştirirken disk dolarsa: parçalar bildirilir, yarım dosya bırakılmaz', async k => {
  const a = new Aygit({ RESONA_DISK_HATASI: 'dolu@400000' }), y = yollar(k); await a.girisAc(); await a.tamam({ k: 'kayitBasla', ...y }); await uyu(1500); await yaziciOldur(a, y, 1); await uyu(900); await a.tamam({ k: 'kayitDur', kayit: y.kayit }); const b = await a.bekle(o => o.t === 'kayitBitti', 'kayitBitti', 20000); await a.kapat();
  say(b.neden === 'istek' && b.ekParcalar?.length === 1, JSON.stringify(b)); const { son } = parcaDenetle(b), d = fs.readdirSync(path.dirname(y.yol)); say(!d.some(x => /birlesik/.test(x)), d.join()); return `2 parça, ${son} kare`;
}]);
isler.push(['boşluklar birleşik günlükte ve kopyanınkinde de var', async k => {
  const a = new Aygit(), y = yollar(k, true); await a.girisAc({ id: 'bosluk=48000:960,96000:480' }); await a.tamam({ k: 'kayitBasla', ...y }); await uyu(1300); await yaziciOldur(a, y, 1); await uyu(1500); await a.tamam({ k: 'kayitDur', kayit: y.kayit });
  const b = await a.bekle(o => o.t === 'kayitBitti', 'kayitBitti', 15000); await a.kapat(); denetle(b); const olay = JSON.stringify(b.bosluklar.map(x => [x.bas, x.boy])); say(b.bosluklar.length === 2, olay);
  for (const d of [b.yol, b.kopyaYol]) say(JSON.stringify(boslukTopla(gunlugu(d))) === olay, `${path.basename(d)}: ${JSON.stringify(boslukTopla(gunlugu(d)))}`);
  const { b: c } = await kaydet(path.join(k, 'tek'), 1800, { giris: { id: 'bosluk=48000:960' }, kopya: true }); say(JSON.stringify(boslukTopla(gunlugu(c.kopyaYol))) === JSON.stringify(c.bosluklar.map(x => [x.bas, x.boy])) && c.bosluklar.length === 1, 'düz kopya günlüğü'); return olay;
}]);
isler.push(['kopya yedek klasördeyken ana disk dolarsa kopya sürer, birleştirme gerekmez', async k => {
  const a = new Aygit({ RESONA_DISK_HATASI: 'dolu@300000' }), y = yollar(k, false, true); y.kopyaYol = path.join(y.yedekKlasor, `${y.kayit}.wav`); await a.girisAc(); await a.tamam({ k: 'kayitBasla', ...y }); await uyu(3000); await a.tamam({ k: 'kayitDur', kayit: y.kayit });
  const b = await a.bekle(o => o.t === 'kayitBitti', 'kayitBitti', 15000); await a.kapat(); denetle(b); say(b.yol === y.kopyaYol && b.yedegeGecti && !b.bosluklar.length && b.kare > 2.5 * ORAN, JSON.stringify(b)); say(fs.readdirSync(y.yedekKlasor).length === 2, 'yedekte fazla dosya'); return `${b.kare} kare, kayıp 0`;
}]);
isler.push(['yazıcı üst üste ölürse: parçalar bildirilir, sonraki kayıt başlar', async k => {
  const a = new Aygit(), y = yollar(k); await a.girisAc(); await a.tamam({ k: 'kayitBasla', ...y }); await uyu(1400); for (let n = 1; n < 10; n++) await yaziciOldur(a, y, n);
  const b = await a.bekle(o => o.t === 'kayitBitti'); say(b.neden === 'disk' && b.sha256 === '' && b.basKare === 0 && b.ekParcalar?.every(p => fs.existsSync(p.yol) && p.kare > 0), JSON.stringify(b)); const w = wavOku(b.yol); say(b.kare > 0 && w.f.length >= b.kare && sayacDenetle(w.f.subarray(0, b.kare)).hata === 0, 'ilk parçanın karesi');
  const z = yollar(k); await a.tamam({ k: 'kayitBasla', ...z }); await uyu(500); await a.tamam({ k: 'kayitDur', kayit: z.kayit }); const c = await a.bekle(o => o.t === 'kayitBitti' && o.kayit === z.kayit); denetle(c); await a.kapat(); return `ilk parça ${b.kare} kare, ${b.ekParcalar.length} ek; sonraki kayıt ${c.kare} kare`;
}]);
isler.push(['aygıt listesi değişince haber verilir', async () => {
  const a = new Aygit(); await a.girisAc({ id: 'degisti=300' }); const o = await a.bekle(x => x.t === 'aygitDegisti', 'aygitDegisti', 3000); say(o.varsayilanGiris === true && o.varsayilanCikis === false, JSON.stringify(o)); await uyu(700); say(a.olaylar.filter(x => x.t === 'aygitDegisti').length === 1, 'bir değişiklik birden çok bildirildi');
  const l = await a.tamam({ k: 'listele' }); say(l.izleniyor === true, 'Windows bildirimine kayıt olunamadı'); await a.kapat(); return 'tek olay, Windows bildirimi kayıtlı';
}]);

const sec = process.argv[2]; const kos = sec ? isler.filter(i => i[0].includes(sec)) : isler;
await paralel(kos.length, 6, i => sina(kos[i][0], () => kos[i][1](klasor(String(i)))));
ozet(); process.exit();
