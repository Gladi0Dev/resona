import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Aygit, coz, hazirla, kodla, kok, Motor, ORAN, ozet, paralel, say, sha, sina, uyu, wavOku, yasiyor, yollar } from './yerel-ortak.mjs';

const t = hazirla('asio', true);
const klasor = ad => { const k = path.join(t, ad); fs.mkdirSync(k); return k; };
const ac = (a, ayar, ek = {}) => a.komut({ k: 'girisAc', id: `sahte:${ayar}`, kip: 'asio', oran: ORAN, kanallar: [0], ...ek });
const acik = async (ayar, ek = {}, ortam = {}) => { const a = new Aygit(ortam), y = await ac(a, ayar, ek); say(y.tamam, `${y.kod} ${y.ileti}`); return { a, y }; };
const mod = v => ((v % 0x800000) + 0x800000) % 0x800000;

function sayacla(f, kanal, bosluk = [], bit = 24, isaret = () => 1) {
  const kare = f.length / kanal, bos = new Uint8Array(kare), kay = 24 - bit; for (const { bas, boy } of bosluk) bos.fill(1, bas, bas + boy);
  let hata = 0, n0 = null;
  if (bit === 24) { const i = bos.indexOf(0); n0 = mod(Math.round(f[i * kanal] * isaret(0) * 8388608) - i); }
  else { const i0 = f.findIndex((v, i) => i % kanal === 0 && i >= kanal && Math.round(v * 2 ** (bit - 1)) !== Math.round(f[i - kanal] * 2 ** (bit - 1))) / kanal; n0 = mod(Math.round(f[i0 * kanal] * 2 ** (bit - 1)) * 2 ** kay - i0); }
  for (let i = 0; i < kare; i++) for (let c = 0; c < kanal; c++) {
    const s = mod(n0 + i) * isaret(c), beklenen = bos[i] ? 0 : (s >> kay) / 2 ** (bit - 1);
    if (Math.abs(f[i * kanal + c] - beklenen) > 1e-9) hata++;
  }
  return { kare, hata, n0 };
}
async function kaydet(k, ayar, ms, { ek = {}, dur = true } = {}) {
  const { a, y } = await acik(ayar, ek), z = yollar(k, true); await a.tamam({ k: 'kayitBasla', ...z }); await uyu(ms);
  if (dur && !a.olaylar.some(o => o.t === 'kayitBitti')) await a.komut({ k: 'kayitDur', kayit: z.kayit });
  const b = await a.bekle(o => o.t === 'kayitBitti', 'kayitBitti', 12000); say(sha(b.yol) === b.sha256 && b.sha256 === b.kopyaSha256, 'mühür'); return { a, y, b, w: wavOku(b.yol) };
}

const TURLER = [['Int16LSB', 16, 16], ['Int24LSB', 17, 24], ['Int32LSB', 18, 24], ['Float32LSB', 19, 24], ['Float64LSB', 20, 24], ['Int32LSB16', 24, 16], ['Int32LSB18', 25, 18], ['Int32LSB20', 26, 20], ['Int32LSB24', 27, 24]];
const isler = [
  ...TURLER.map(([ad, tur, bit]) => [`tür ${ad}, stereo`, async k => {
    const { a, y, b, w } = await kaydet(k, `tur=${tur}`, 1400, { ek: { kanallar: [0, 1] } }); await a.kapat();
    say(y.asio.bicim === ad && y.asio.kanalSayisi === 2 && y.asio.kanalAdlari.length === 2 && y.arabellek === 256, JSON.stringify(y)); say(w.kanal === 2 && w.oran === ORAN && w.bit === 32 && !b.bosluklar.length, 'biçim');
    const s = sayacla(w.f, 2, [], bit, c => (c ? -1 : 1)); say(s.hata === 0 && s.kare > 0.7 * ORAN, `${s.hata} hata, ${s.kare} kare`); return `${s.kare} kare, 0 hata`;
  }]),
  ['MSB ve DSD açık iletiyle reddedilir', async () => { const a = new Aygit(), l = []; for (const tur of [0, 1, 2, 3, 4, 8, 9, 10, 11, 32, 33, 40]) { const y = await ac(a, `tur=${tur}`); say(!y.tamam && y.kod === 'bicimYok' && /\((\w+MSB\d*|DSD)\)/.test(y.ileti), JSON.stringify(y)); l.push(y.ileti.match(/\((.+)\)/)[1]); } await a.kapat(); return [...new Set(l)].join(' '); }],
  ['açılmama nedenleri', async () => {
    const a = new Aygit(); const l = [['acilmaz', {}, 'asioAcilmadi'], ['', { oran: 44100 }, 'oranYok'], ['hizSabit', { oran: 96000 }, 'oranYok'], ['kanal=0', {}, 'girisYok'], ['kanal=1', { kanallar: [0, 1] }, 'kanalYok']], c = [];
    for (const [ayar, ek, kod] of l) { const y = await ac(a, ayar, ek); say(!y.tamam && y.kod === kod && y.ileti, `${ayar}: ${JSON.stringify(y)}`); c.push(y.ileti); }
    say(/44,1 kHz vermiyor.*48, 96, 192/.test(c[1]) && /48 kHz’te kaldı/.test(c[2]), c.join(' | ')); const y = await a.komut({ k: 'girisAc', id: 'baska', kip: 'asio', oran: ORAN, kanallar: [0] }); say(y.kod === 'surucuYok', JSON.stringify(y)); const z = await ac(a, ''); say(z.tamam, 'sonra açılmadı'); await a.kapat(); return c[1];
  }],
  ['arabellek boyu denenerek bulunur', async () => {
    const a = new Aygit(), l = [];
    for (const [ayar, ek, boy] of [['', {}, 256], ['baslamaz=300', {}, 512], ['adim=-1;enAz=64;oneri=64', {}, 256], ['adim=0;enAz=480;enCok=480;oneri=480', {}, 480], ['oneri=576', {}, 576], ['', { arabellek: 288, oneri: 144 }, 288], ['', { arabellek: 288, oneri: 999 }, 256], ['', { oran: 192000 }, 1024]]) { const y = await ac(a, ayar, ek); say(y.tamam && y.arabellek === boy && y.asio.aygitOrani === (ek.oran ?? ORAN), `${ayar}: ${JSON.stringify(y)}`); l.push(boy); }
    const y = await ac(a, 'baslamaz=9999'); say(y.kod === 'asioBaslamadi', JSON.stringify(y)); await a.kapat(); return l.join(', ');
  }],
  ['sessiz kalan sürücü 10 sn içinde bildirilir', async () => { const a = new Aygit(), y = await ac(a, 'sessiz;enAz=256;enCok=256;oneri=256;adim=0'); say(y.kod === 'asioBaslamadi', JSON.stringify(y)); await a.kapat(); }],
  ['eski sürücü, 1 kanaldan stereo, 192 kHz', async k => { const { a, w } = await kaydet(k, 'eski;kanal=1', 1500, { ek: { kanallar: [0, 0], oran: 192000 } }); await a.kapat(); const s = sayacla(w.f, 2); say(w.kanal === 2 && w.oran === 192000 && s.hata === 0, `${s.hata} hata`); return `${s.kare} kare`; }],
  ['sürücünün atladığı örnekler işaretlenir', async k => { const { a, b, w } = await kaydet(k, 'bosluk=80000:512', 2200); await a.kapat(); say(b.bosluklar.length === 1 && b.bosluklar[0].boy === 512, JSON.stringify(b.bosluklar)); say(sayacla(w.f, 1, b.bosluklar).hata === 0, 'yer'); return JSON.stringify(b.bosluklar); }],
  ['konum bildirmeyen sürücüde kayıp saatten bulunur', async k => { const { a, b, w } = await kaydet(k, 'konumsuz;bosluk=80000:2560', 2300); await a.kapat(); say(b.bosluklar.length === 1 && b.bosluklar[0].boy === 2560, JSON.stringify(b.bosluklar)); return `${JSON.stringify(b.bosluklar)}, ${w.f.length} kare`; }],
  ['120 ms takılan sürücü boşluk saydırmaz', async k => { const { a, b, w } = await kaydet(k, 'takil=1200', 2200); await a.kapat(); say(!b.bosluklar.length && sayacla(w.f, 1).hata === 0, JSON.stringify(b.bosluklar)); }],
  ['hız ölçümünün sınırına gelen takılma kaydı kesmez', async k => {
    const l = await Promise.all([1880, 1940, 2000].map(async x => { const y = path.join(k, String(x)); fs.mkdirSync(y); const { a, b, w } = await kaydet(y, `takil=${x}`, 4200); await a.kapat(); return [x, b.neden, b.bosluklar.length, sayacla(w.f, 1).hata, w.f.length]; }));
    say(l.every(([, neden, bosluk, hata, kare]) => neden === 'istek' && !bosluk && !hata && kare > 3.4 * ORAN), JSON.stringify(l)); return JSON.stringify(l);
  }],
  ['her saniye 40 ms yitiren sürücü: kayıt sürer, kayıp işaretlenir', async k => {
    const { a, b, w } = await kaydet(k, 'yitir=40', 5200); await a.kapat(); say(b.neden === 'istek' && b.bosluklar.length >= 4 && b.bosluklar.every(x => x.boy === 1920) && sayacla(w.f, 1, b.bosluklar).hata === 0, JSON.stringify([b.neden, b.bosluklar]));
    const { a: c, b: d } = await kaydet(klasor('yitir-konumsuz'), 'konumsuz;yitir=40', 5200); await c.kapat(); say(d.neden === 'istek' && d.bosluklar.length >= 3, JSON.stringify([d.neden, d.bosluklar])); return `${b.bosluklar.length} boşluk`;
  }],
  ['0,9 sn susup süren sürücü kaydı bitirmez', async k => {
    const { a, b, w } = await kaydet(k, 'takil=1500;takilMs=900', 2800); await a.kapat();
    say(b.neden === 'istek' && !b.bosluklar.length && sayacla(w.f, 1).hata === 0, JSON.stringify([b.neden, b.kare, b.bosluklar]));
    const { a: c, b: d, w: v } = await kaydet(klasor('sustu-yitirdi'), 'bosluk=80000:43200', 2800); await c.kapat(); say(d.neden === 'istek' && d.bosluklar.length === 1 && d.bosluklar[0].boy === 43200 && sayacla(v.f, 1, d.bosluklar).hata === 0, JSON.stringify([d.neden, d.kare, d.bosluklar])); return `${b.kare} kare; yitirince ${JSON.stringify(d.bosluklar)}`;
  }],
  ['sürücü yenilenirken kayıt isteği hazır olunca başlar', async k => {
    const { a } = await acik('reset=1300;sonraBekle=1500'), z = yollar(path.join(k, 'a')); await a.tamam({ k: 'kayitBasla', ...z }); await uyu(1700); await a.tamam({ k: 'kayitDur', kayit: z.kayit }); await a.bekle(o => o.t === 'kayitBitti' && o.kayit === z.kayit);
    await uyu(120); const t0 = performance.now(), e = yollar(path.join(k, 'e')), r = await a.komut({ k: 'kayitBasla', ...e }); say(!r.tamam && r.kod === 'girisYok', `yenilenirken kayıt: ${JSON.stringify(r)}`);
    await a.tamam({ k: 'kayitHazirla' }); const hazir = performance.now() - t0; say(hazir > 1000 && hazir < 3500, `hazır ${hazir}`);
    const y = yollar(path.join(k, 'b')), t1 = performance.now(); await a.tamam({ k: 'kayitBasla', ...y }); const o = await a.bekle(x => x.t === 'kayitBasladi' && x.kayit === y.kayit, 'kayitBasladi'); say(o.geldi - t1 < 300, `ses ${o.geldi - t1} ms sonra`);
    await uyu(400); await a.tamam({ k: 'kayitDur', kayit: y.kayit }); await a.bekle(x => x.t === 'kayitBitti' && x.kayit === y.kayit); await a.kapat(); return `${hazir.toFixed(0)} ms beklendi, ses ${(o.geldi - t1).toFixed(0)} ms sonra`;
  }],
  ['hazırlanan mikrofonu yenileme isteği bölmez', async k => {
    const { a } = await acik('reset=1000;sonraBekle=1500;sonraOneri=512'); await uyu(700); await a.tamam({ k: 'kayitHazirla' }); await uyu(900); say(!a.olaylar.some(x => x.t === 'girisBilgi'), 'hazırken yenilendi');
    const z = yollar(k), t1 = performance.now(); await a.tamam({ k: 'kayitBasla', ...z }); const o = await a.bekle(x => x.t === 'kayitBasladi', 'kayitBasladi'); say(o.geldi - t1 < 300, `ses ${o.geldi - t1} ms sonra`); await uyu(300);
    await a.tamam({ k: 'kayitDur', kayit: z.kayit }); await a.bekle(x => x.t === 'girisBilgi' && x.asio.arabellek === 512, 'sonra yenileme'); await a.kapat();
  }],
  ['geç kapanan sürücünün ardından yenisi açılır', async () => {
    const { a } = await acik('stopBekle=2500'), t0 = performance.now(); await a.tamam({ k: 'girisKapat' }); const s = performance.now() - t0; const y = await ac(a, ''); say(y.tamam, JSON.stringify(y)); say(s > 2300 && s < 3000, `kapanma ${s}`); await uyu(1700); say(!a.oldu, 'süreç öldü'); await a.kapat(); return `${s.toFixed(0)} ms`;
  }],
  ['kayıtta donma: ses kalır, süreç kapanır', async k => {
    const { a, b, w } = await kaydet(k, 'don=2000', 2100, { dur: false }); say(b.neden === 'koptu' && sayacla(w.f, 1).hata === 0 && w.f.length > 1.2 * ORAN, JSON.stringify(b)); const son = a.olaylar.filter(o => o.t === 'olcer').at(-1).geldi, m = b.geldi - son; say(m > 1900 && m < 2500, `mühür ${m} ms`);
    const o = await a.bekle(x => x.t === 'koptu', 'koptu'); say(o.kod === 'yanitYok', o.kod); const c = await a.cikti; say(c.kod === 5, `çıkış ${c.kod}`); const s = performance.now() - son; say(s < 4700, `kapanma ${s}`); return `mühür ${m.toFixed(0)} ms, süreç ${s.toFixed(0)} ms sonra kapalı`;
  }],
  ['açılırken donma', async () => { const a = new Aygit(), y = await new Promise(r => { ac(a, 'initDon').then(r, () => r(null)); setTimeout(async () => r(await a.bekle(o => o.t === 'yanit' && o.no === 1, 'yanıt', 9000).catch(() => null)), 3000); }); say(y?.kod === 'surucuDondu', JSON.stringify(y)); say((await a.cikti).kod === 5, 'kod'); return y.ileti; }],
  ['kapatırken donma: süreç kapanır', async () => { const { a } = await acik('stopDon'), z = performance.now(); const y = await a.komut({ k: 'girisKapat' }).then(() => 'yanıt', () => 'öldü'); say(y === 'öldü', 'kapanmamış sürücü kapandı sanıldı'); say((await a.cikti).kod === 5, 'kod'); say(performance.now() - z < 3500, 'uzun'); return `kapanma ${(performance.now() - z).toFixed(0)} ms`; }],
  ['yavaş kapanan sürücü süreci düşürmez', async () => { const { a } = await acik('stopBekle=600'); await a.tamam({ k: 'girisKapat' }); await uyu(2200); say(!a.oldu, 'süreç öldü'); say((await ac(a, '')).tamam, 'yeniden açılmadı'); await a.kapat(); }],
  ['ses kesilir ama sürücü ayaktadır: süreç yaşar', async k => { const { a, b } = await kaydet(k, 'sus=1800', 1900, { dur: false }); say(b.neden === 'koptu', b.neden); await uyu(2200); say(!a.oldu, 'süreç öldü'); say((await ac(a, '')).tamam, 'yeniden açılmadı'); await a.kapat(); return `${b.kare} kare`; }],
  ['kayıtta çökme: yazıcı dosyayı kendisi mühürler', async k => {
    const { a } = await acik('cok=2200'), z = yollar(k); await a.tamam({ k: 'kayitBasla', ...z }); const c = await a.cikti; say(c.kod !== 0, `kod ${c.kod}`);
    for (let i = 0; i < 100 && !/"tur":"bitti"/.test(fs.readFileSync(z.gunlukYol, 'utf8')); i++) await uyu(50);
    say(/"tur":"bitti"/.test(fs.readFileSync(z.gunlukYol, 'utf8')), 'mühür yok'); const w = wavOku(z.yol), s = sayacla(w.f, 1); say(s.hata === 0 && s.kare > 1.2 * ORAN, `${s.kare} kare, ${s.hata} hata`); return `${s.kare} kare, çıkış 0x${(c.kod >>> 0).toString(16)}`;
  }],
  ['açılırken çökme', async () => { const a = new Aygit(); ac(a, 'initCok').catch(() => {}); const c = await a.cikti; say((c.kod >>> 0) === 0xc0000005, `kod ${c.kod}`); }],
  ['yeniden başlatma isteği: yeni öneriyle açılır', async () => { const { a, y } = await acik('reset=700;sonraOneri=512'); say(y.arabellek === 256, 'ilk'); const o = await a.bekle(x => x.t === 'girisBilgi', 'girisBilgi'); say(o.asio.arabellek === 512, JSON.stringify(o)); const n = a.olaylar.length; await uyu(500); say(a.olaylar.slice(n).some(x => x.t === 'olcer') && !a.olaylar.some(x => x.t === 'koptu'), 'akmıyor'); await a.kapat(); }],
  ['boyut değiştirme isteği', async () => { const { a } = await acik('yeniBoy=700'); const o = await a.bekle(x => x.t === 'girisBilgi', 'girisBilgi'); say(o.asio.arabellek === 512, JSON.stringify(o)); await a.kapat(); }],
  ['kayıtta gelen yeniden başlatma isteği kaydı bölmez', async k => { const { a, b, w } = await kaydet(k, 'reset=1300;sonraOneri=512', 2200); say(b.neden === 'istek' && sayacla(w.f, 1).hata === 0 && b.kare > 1.4 * ORAN, JSON.stringify(b)); say(!a.olaylar.some(x => x.t === 'girisBilgi' && x.geldi < b.geldi), 'kayıtta yeniden açıldı'); await a.bekle(x => x.t === 'girisBilgi' && x.asio.arabellek === 512, 'kayıttan sonra yenileme'); await a.kapat(); return `${b.kare} kare`; }],
  ['durmadan yeniden başlatma isteyen sürücü bırakılır', async () => { const { a } = await acik('reset=200;kez=99'); const o = await a.bekle(x => x.t === 'koptu', 'koptu', 9000); say(o.kod === 'surucuDongu', o.kod); await a.kapat(); }],
  ['kayıtta hız değişirse kayıt korunur', async k => { const { a, b, w } = await kaydet(k, 'hizDegis=1800', 2000, { dur: false }); say(b.neden === 'koptu' && sayacla(w.f, 1).hata === 0, JSON.stringify(b)); say((await a.bekle(x => x.t === 'koptu', 'koptu')).kod === 'hizDegisti', 'kod'); await a.kapat(); }],
  ['yanlış hızda akan sürücü yakalanır', async () => { const { a } = await acik('yanlisHiz=44100'), { a: c } = await acik('yanlisHiz=96000'); for (const x of [a, c]) { const o = await x.bekle(q => q.t === 'koptu', 'koptu', 9000); say(o.kod === 'hizTutmuyor', o.kod); await x.kapat(); } }],
  ['gecikme değişikliği bildirilir', async () => { const { a, y } = await acik('gecikme=400;gecikmeDegis=500'); say(y.gecikmeKare === 400, y.gecikmeKare); const o = await a.bekle(x => x.t === 'girisBilgi', 'girisBilgi'); say(o.asio.gecikmeKare === 500, JSON.stringify(o)); await a.kapat(); }],
  ['sürücü paneli', async () => {
    const { a } = await acik('', {}, {}); let s = ''; a.c.stderr.on('data', d => { s += d; }); await a.tamam({ k: 'panel' }); await uyu(500); say(/sahte panel: görünür/.test(s), `panel ${s || 'açılmadı'}`);
    await ac(a, 'panelsiz'); await a.tamam({ k: 'panel' }); await a.bekle(o => o.t === 'uyari' && o.kod === 'panelYok', 'panelYok');
    await ac(a, 'panelModal'); await a.tamam({ k: 'panel' }); await uyu(1200); say(!a.olaylar.some(o => o.t === 'koptu'), 'panel açıkken koptu'); const z = performance.now(); await a.tamam({ k: 'girisKapat' }); say(performance.now() - z < 1000, 'açık panel kapatmayı bekletti'); await uyu(300); say(!a.oldu, 'öldü'); await a.kapat();
  }],
  ['açık panel kayıttaki donmayı gizlemez', async k => {
    const { a } = await acik('panelModal;sus=2000'), z = yollar(k); await a.tamam({ k: 'panel' }); await uyu(200); await a.tamam({ k: 'kayitBasla', ...z }); const b = await a.bekle(o => o.t === 'kayitBitti', 'kayitBitti', 5000);
    say(b.neden === 'koptu' && b.kare > 0.8 * ORAN, JSON.stringify(b)); await uyu(300); say(!a.oldu, 'süreç öldü'); await a.kapat(); return `${b.kare} kare`;
  }],
  ['Windows’un kaydı: listelenen, gölgeli, elenen', async k => {
    const a = new Aygit({ RESONA_ASIO_KAYIT: path.join(k, 'kayit.dat') }), y = await a.tamam({ k: 'listele' }), l = y.aygitlar.filter(x => x.kip === 'asio').map(x => x.ad); await a.kapat();
    say(l.length === 3 && l.some(x => /^Düz=C:\\Windows/.test(x)) && l.some(x => /^Kısa yol=C:\\WINDOWS\\system32\\kernel32.dll$/i.test(x)) && l.some(x => x.startsWith('Gölgeli (golgeli)')), JSON.stringify(l)); return l.length + ' kayıt';
  }],
  ['ürün derlemesinde sahte sürücü yok', async () => { const e = path.join(kok, 'dist/yerel/resona-aygit.exe'); say(!fs.readFileSync(e).includes('sahte asio') && fs.readFileSync(path.join(kok, 'dist/yerel/sinama/resona-aygit.exe')).includes('sahte asio'), 'sahte ürüne girmiş'); }],
  ...[['', 0], ['ppm=150;gecikme=700', 700]].map(([ayar]) => [`ASIO girişi + Windows çıkışı saati: kayıt duyulan yere konur (${ayar || 'düz'})`, async k => {
    const a = new Aygit(), boru = randomBytes(16).toString('hex'), sir = randomBytes(32).toString('hex'); await a.tamam({ k: 'cikisAc', id: null, kip: 'sahte', oran: ORAN, boru, sir }); const m = await Motor.baglan(boru, sir);
    const y = await ac(a, `dongu;${ayar}`); say(y.tamam, y.ileti); await uyu(900); await a.tamam({ k: 'cal', nesil: 1, konum: 48000 }); m.aralik(1, 48000, 48000 + 4 * ORAN); await a.bekle(o => o.t === 'saat');
    const z = yollar(k); await a.tamam({ k: 'kayitBasla', ...z }); const b0 = await a.bekle(o => o.t === 'kayitBasladi'); await uyu(1300); await a.tamam({ k: 'kayitDur', kayit: z.kayit }); const b = await a.bekle(o => o.t === 'kayitBitti'), w = wavOku(b.yol); await a.kapat();
    const s = []; for (let i = 4800; i < w.f.length - 4800; i += 997) s.push(coz(w.f[i]) - i - b0.duyulanKonum); s.sort((x, q) => x - q); const fark = s[0]; say(Math.abs(fark) <= 72, `kayma ${fark} örnek`); return `kayma ${fark} örnek (${(fark / 48).toFixed(2)} ms)`;
  }]),
];
const sec = process.argv[2], kos = sec ? isler.filter(i => i[0].includes(sec)) : isler;
await paralel(kos.length, 6, i => sina(kos[i][0], () => kos[i][1](klasor(String(i)))));
ozet(); process.exit();
