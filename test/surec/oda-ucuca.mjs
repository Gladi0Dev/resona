import fs from 'node:fs';
import net from 'node:net';
import { once } from 'node:events';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sunucuKoduYaz } from '../../src/cekirdek/oda.ts';
import { bekle, bitir, denet, klasorAc, KOK, wavOku } from './ana-ortak.mjs';
import { filmUret, Kullanici, O, sha, srtUret } from './kullanici.mjs';

registerHooks({ load: (url, c, sonra) => url.endsWith('/sunucu/test/duzenek.ts') ? { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(fs.readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }) } : sonra(url, c) });
const { Sunucu } = await import('../../sunucu/test/duzenek.ts');

const k = klasorAc('oda-ucuca'), cikti = path.join(KOK, 'cikti/oda-ucuca'), BOLUM = process.env.BOLUM?.split(',') ?? ['hizli', 'gercek'], acik = [];
fs.mkdirSync(cikti, { recursive: true });
let no = 0;
const duz = s => (s ?? '').replace(/\s+/g, ' ').trim(), sn = ms => `${(ms / 1000).toFixed(1)} sn`;
const kadar = async (ne, f, ms = 30_000) => { for (const t = Date.now(); ;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`olmadı: ${ne}`); await bekle(50); } };

class Kapi {
  baglar = new Set(); s = null; port = 0;
  constructor(sunucu) { this.sunucu = sunucu; }
  async ac() {
    this.s = net.createServer(c => { const h = net.connect(Number(this.sunucu.adres.split(':')[1]), '127.0.0.1'), son = () => { c.destroy(); h.destroy(); this.baglar.delete(c); }; this.baglar.add(c); for (const x of [c, h]) x.on('error', son).on('close', son); c.pipe(h).pipe(c); });
    this.s.listen(this.port, '127.0.0.1'); await once(this.s, 'listening'); this.port = this.s.address().port;
  }
  async kapat() { const { s } = this; this.s = null; if (!s) return; const p = once(s, 'close'); s.close(); for (const c of this.baglar) c.destroy(); await p; }
}

const sesYaz = (ad, tohum) => { const y = path.join(k, `${ad}.f32`), f = new Float32Array(O * 60); let x = tohum; for (let i = 0; i < f.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; f[i] = (x / 0x7fffffff - 0.5) * 0.4; } fs.writeFileSync(y, Buffer.from(f.buffer)); return y; };
const SES = { Ayşe: sesYaz('ayse', 11), Can: sesYaz('can', 97) };
async function ac(tur, ad, hiz, pano, boy = [1366, 768]) {
  const y = path.join(k, `${tur}-${ad}`); fs.mkdirSync(y, { recursive: true });
  const u = await Kullanici.ac(y, { en: boy[0], boy: boy[1], ortam: { RESONA_SINAMA_PANO: pano, ...(hiz ? { RESONA_SINAMA_ODA_HIZ: String(hiz) } : {}), ...(SES[ad] ? { SAHTE_SES: SES[ad] } : {}) } });
  u.ad = ad; acik.push(u);
  await u.kadar('!!document.querySelector(".acilis,.kayitE")');
  return u;
}
const resim = async (ad, ...l) => { const n = String(++no).padStart(2, '0'); await bekle(150); for (const u of l) await u.resim(path.join(cikti, `${n}-${ad}-${u.ad.toLowerCase().replace('ş', 's').replace('ö', 'o')}.png`)); };
const yazi = (u, sec) => u.js(`document.querySelector(${JSON.stringify(sec)})?.innerText ?? ''`).then(duz);
const oda = u => u.js('__o.filter(o => o.t === "oda").at(-1)?.oda ?? null');
const menu = async (u, ad) => { await u.tikla(/^Dosya$/); await u.tikla(ad); };
const pencere = (u, baslik, ms) => u.kadar(`document.querySelector('.odaP h2')?.textContent === ${JSON.stringify(baslik)}`, ms);
const kapandi = (u, sec = '.odaP', ms) => u.kadar(`!document.querySelector(${JSON.stringify(sec)})`, ms);
const doldur = async (u, i, metin) => { await u.js(`(() => { const e = document.querySelectorAll('.odaP input[type=text]')[${i}]; e.focus(); e.select(); })()`); await u.cdp('Input.insertText', { text: metin }); };
const liste = async (u, acikMi) => { if (await u.js('!!document.querySelector(".odaL")') !== acikMi) { await u.tikla('.odaD'); await bekle(80); } };
const satir = r => `.replik[data-no="${r.no}"]`;
const kisinin = (p, ad) => { const id = p.karakterler.find(x => x.ad === ad).id; return p.replikler.filter(r => r.karakter === id).sort((a, b) => a.no - b.no); };
const klibi = (p, r) => { const l = p.klipler.filter(c => c.kaynak.tur === 'belge' && !c.sustur && p.alimlar.some(a => a.replik === r && a.belge === c.kaynak.belge)); if (l.length !== 1) return null; const a = p.alimlar.find(x => x.belge === l[0].kaynak.belge); return { c: l[0], a, m: p.medya.find(x => x.id === a.hamMedya) }; };
const uyarilar = u => u.js('__o.filter(o => o.t === "uyari").map(o => o.ileti)');

async function projeKur(y, film, srt, replik) {
  await y.js('(() => { const e = document.querySelector(".acAd input"); e.focus(); e.select(); })()'); await y.cdp('Input.insertText', { text: 'Bölüm 3' });
  y.sec(film); await y.tikla(/^Video seç$/); await y.projede(p => p.videolar.length === 1, 'video', 60_000); await y.hazir();
  y.sec(srt); await menu(y, /^Altyazı ekle/); return y.projede(p => p.replikler.length === replik, 'altyazı');
}
async function odaAcDavetAl(y, kod, pano) {
  await menu(y, /^Oda aç…$/); await pencere(y, 'Oda aç'); await doldur(y, 0, 'Selin'); await doldur(y, 1, kod); await resim('oda-ac', y);
  await y.tikla(/^Odayı aç$/); await pencere(y, 'Oda açık', 60_000); await y.tikla('.odaP .davetD'); await y.kadar('document.querySelector(".odaP .davetD").textContent === "Kopyalandı"'); await resim('oda-acik', y);
  await y.tikla('.odaP footer button'); await kapandi(y);
  return fs.readFileSync(pano, 'utf8');
}
async function katil(u, karakter, video) {
  await u.tikla('.acKatil'); await pencere(u, 'Odaya katıl'); await u.kadar('/Kopyaladığın davet bulundu/.test(document.querySelector(".odaP").innerText)');
  await doldur(u, 0, u.ad); await resim('katil', u); await u.tikla(/^Katıl$/); await pencere(u, 'Hangi karakterleri okuyorsun?', 60_000);
  denet(`${u.ad}: karakter seçmeden başlanmaz`, await u.js('document.querySelector(".odaP footer .asil").disabled'));
  const i = await u.js(`[...document.querySelectorAll('.odaP .karakterS li')].findIndex(e => e.querySelector('b').textContent === ${JSON.stringify(karakter)})`);
  await u.tikla(`.odaP .karakterS li:nth-child(${i + 1}) label`); await resim('karakter', u);
  await u.tikla(/^Başla$/); await kapandi(u, '.odaP', 60_000); await u.kadar('!!document.querySelector(".kayitE")'); await resim('basladi', u);
  const t = Date.now(), p = await u.projede(q => q.videolar.length === 1, 'video gelmesi', 60_000); await u.hazir();
  denet(`${u.ad}: video gelir, bayt bayt aynı`, sha(path.join(u.klasoru(), p.medya.find(m => m.tur === 'video').konum.yol)) === sha(video), sn(Date.now() - t));
  denet(`${u.ad}: liste yalnız kendi karakterini gösterir`, await u.js('document.querySelectorAll(".replik").length') === kisinin(p, karakter).length);
  await kadar('bağlandı', async () => (await oda(u))?.baglanti === 'bagli');
}
async function birlikteKaydet(l, ms, arada) {
  const once = new Map();
  for (const [u, r] of l) { once.set(u, (await u.p()).alimlar.length); await u.tikla(satir(r)); }
  await Promise.all(l.map(([u]) => u.tikla('.kayitD')));
  await Promise.all(l.map(([u]) => u.kadar('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"')));
  const t = Date.now(); if (arada) await arada();
  await bekle(Math.max(0, ms - (Date.now() - t)));
  const birlikte = (await Promise.all(l.map(([u]) => u.js('document.querySelector(".kayitYazi b")?.textContent === "KAYIT"')))).every(Boolean);
  await Promise.all(l.map(([u]) => u.tikla('.kayitD')));
  await Promise.all(l.map(([u]) => u.projede(p => p.alimlar.length === once.get(u) + 1, 'tekrar'))); await Promise.all(l.map(([u]) => kapandi(u, '.kayitYazi')));
  return birlikte;
}
async function oturdu(ne, y, u, r, ms = 30_000) {
  const o = klibi(await u.p(), r.id), h = sha(path.join(u.klasoru(), o.m.konum.yol));
  const p = await y.projede(q => klibi(q, r.id)?.m.sha256 === h, `${ne}: ${u.ad} ${r.no}. replik`, ms), z = klibi(p, r.id), alan = x => ['bas', 'uzunluk', 'icerikBas', 'kazanc'].map(a => x.c[a]).join();
  denet(`${ne}: ${u.ad} ${r.no}. replik örneği örneğine yerinde`, alan(z) === alan(o) && sha(path.join(y.klasoru(), z.m.konum.yol)) === h, `yönetmende ${alan(z)}, oyuncuda ${alan(o)}`);
  return z;
}
async function metinDegistir(y, r, metin) {
  await y.tikla(satir(r)); await y.tikla('[aria-label="Metni ve kişiyi düzenle"]'); await y.kadar('!!document.querySelector(".metinD textarea")'); await y.js('(() => { const e = document.querySelector(".metinD textarea"); e.focus(); e.select(); })()');
  await y.cdp('Input.insertText', { text: metin }); await y.tikla('.metinD button[type=submit]'); await y.projede(p => p.replikler.find(x => x.id === r.id).metin === metin, 'metin');
}
async function paketAl(u, yol) { fs.writeFileSync(u.kaydetKancasi, yol); await u.tikla(/^Paketi hazırla$/); await u.kadar('!!document.querySelector("dialog .sonuc")', 60_000); const y = await yazi(u, 'dialog .sonuc'); await u.tikla('.pencere [aria-label="Kapat"]'); await kapandi(u, '.pencere'); return fs.existsSync(yol) ? y : null; }
async function yoldaKalmaz(ne, y, ad) {
  const bak = async () => { const o = await oda(y), n = o.kisiler.find(x => x.ad === ad).yolda, hal = Object.values(o.replikler).filter(x => x === 'yolda').length; return [n, hal]; };
  await kadar('yolda', async () => (await bak())[0] === 0, 8000).then(() => denet(`${ne}: yönetmende ${ad} için “yolda” yazısı kalkar`, true), async () => denet(`${ne}: yönetmende ${ad} için “yolda” yazısı kalkar`, false, `hepsi geldi ama 8 sn sonra ${(await bak())[0]} kayıt yolda yazıyor, ${(await bak())[1]} replik “yolda” işaretli`));
}
async function sessizMi(l) { for (const u of l) denet(`${u.ad}: konsol temiz`, !u.konsol.length, u.konsol.join(' | ').slice(0, 300)); }

async function hizli(s, kapi, kod, film, srt) {
  console.log('OS27');
  const HIZ = Number(process.env.HIZ ?? 0.1), pano = path.join(k, 'pano-hizli.txt'), yeni = (ad, boy) => ac('hizli', ad, HIZ, pano, boy); fs.writeFileSync(pano, '');
  const y = await yeni('Yönetmen', [1440, 900]); await projeKur(y, film, srt, 16);
  const davet = await odaAcDavetAl(y, kod, pano);
  denet('davet metni panoda', davet.startsWith('“Bölüm 3” dublajına davetlisin.\n1. Resona’yı aç, “Odaya katıl”a bas.\n2. Bu iletinin tamamını yapıştır.\nRESONA1 '));
  const [a, c0] = await Promise.all([yeni('Ayşe'), yeni('Can')]); let c = c0;
  await katil(a, 'Ayşe', film); await katil(c, 'Can', film);
  await y.kadar('document.querySelector(".odaD")?.textContent === "Oda: 3 / 3 bağlı"'); await liste(y, true); await resim('herkes-bagli', y); denet('yönetmen herkesi görür', /Oda · 3 \/ 3 bağlı.*Selin.*Ayşe.*0 \/ 8.*Can.*0 \/ 8/.test(await yazi(y, '.odaL')), await yazi(y, '.odaL'));
  const p0 = await y.p(), A = kisinin(p0, 'Ayşe'), C = kisinin(p0, 'Can');

  const birlikte = await birlikteKaydet([[a, A[0]], [c, C[0]]], 1500, async () => { await kadar('yönetmen kayıtları görür', async () => ((await yazi(y, '.odaL')).match(/Kayıt yapıyor/g) ?? []).length === 2, 5000).then(() => denet('yönetmen iki oyuncunun da kaydettiğini görür', true), e => denet('yönetmen iki oyuncunun da kaydettiğini görür', false, e.message)); await resim('ayni-anda-kayit', y, a, c); });
  denet('iki oyuncu aynı anda kaydeder', birlikte);
  await oturdu('aynı anda', y, a, A[0]); await oturdu('aynı anda', y, c, C[0]); await resim('kayitlar-geldi', y);
  await kadar('oyuncu sonucu görür', async () => (await oda(a)).replikler[A[0].id] === 'yonetmende'); denet('oyuncunun listesinde “Yönetmende”', await a.js(`document.querySelector(${JSON.stringify(satir(A[0]))}).querySelector('.rD').title`) === 'Yönetmende'); await resim('yonetmende', a);
  await yoldaKalmaz('aynı anda', y, 'Ayşe'); await yoldaKalmaz('aynı anda', y, 'Can');
  await liste(y, false);

  await metinDegistir(y, A[0], 'Hemen geldin mi?'); await y.tikla('.yenidenD'); await y.kadar('!!document.querySelector(".yenidenF input")'); await y.cdp('Input.insertText', { text: 'daha kızgın' }); await y.tikla(/^İste$/); await resim('yeniden-istendi', y);
  await Promise.all([a, c].map(u => u.projede(p => (r => r.metin === 'Hemen geldin mi?' && r.durum === (u === a ? 'yeniden' : r.durum))(p.replikler.find(r => r.id === A[0].id)), `${u.ad} değişiklik`, 30_000)));
  denet('metin iki oyuncuya da gider', true); await a.tikla(satir(A[0])); await bekle(150); denet('oyuncu yeni metni ve isteği ekranda görür', /Hemen geldin mi\?/.test(await yazi(a, '.metinA')) && /Yeniden isteniyor: daha kızgın/.test(await yazi(a, '.yenidenY')), `${await yazi(a, '.metinA')} / ${await yazi(a, '.yenidenY')}`); await resim('istek-geldi', a, c);
  denet('istek öteki oyuncuda “yeniden” olmaz', (await c.p()).replikler.find(r => r.id === A[0].id).durum !== 'yeniden');
  await birlikteKaydet([[a, A[0]]], 1800); await oturdu('yeniden kayıt', y, a, A[0]);
  const y1 = await y.p(), r1 = y1.replikler.find(r => r.id === A[0].id); denet('yeniden kayıt öncekinin yerine geçer, eskisi Tekrarlar’da durur', y1.alimlar.filter(x => x.replik === A[0].id).length === 2 && r1.durum !== 'yeniden', `${y1.alimlar.filter(x => x.replik === A[0].id).length} tekrar, durum ${r1.durum}`); await y.tikla(satir(A[0])); await resim('yeniden-kayit-geldi', y, a);

  const eski = C[7].metin; await metinDegistir(y, C[7], 'Yanlış yazdım.'); const n0 = (await y.p()).alimlar.length;
  await birlikteKaydet([[a, A[1]], [c, C[1]]], 1300); await y.projede(p => p.alimlar.length > n0, 'ilk gelen'); await y.tus('ctrl+z');
  await y.projede(p => p.replikler.find(r => r.id === C[7].id).metin === eski, 'geri alma', 5000).then(() => denet('kayıt gelirken Ctrl+Z yönetmenin kendi işini alır', true), e => denet('kayıt gelirken Ctrl+Z yönetmenin kendi işini alır', false, e.message));
  await oturdu('geri alırken', y, a, A[1]); await oturdu('geri alırken', y, c, C[1]); denet('gelen kayıtlar yerinde kalır', (await y.p()).alimlar.length === n0 + 2 && !!klibi(await y.p(), A[0].id) && !!klibi(await y.p(), C[0].id));
  await bekle(20_000 * HIZ + 1500); await c.projede(p => p.replikler.find(r => r.id === C[7].id).metin === eski, 'oyuncuda metin'); denet('oyuncuda metin eski hâlinde', true); await resim('geri-alindi', y);

  console.log('OS28');
  await kapi.kapat(); await s.oldur();
  for (const u of [y, a, c]) await u.kadar('/^Bağlantı yok/.test(document.querySelector(".odaD").textContent)', 30_000);
  const bes = C.slice(2, 7); for (const r of bes) await birlikteKaydet([[c, r]], 900);
  await c.kadar('document.querySelector(".odaD").textContent === "Bağlantı yok · 5"', 15_000).then(() => denet('bağlantısızken beş kayıt sayılır', true), async () => denet('bağlantısızken beş kayıt sayılır', false, await yazi(c, '.odaD')));
  await liste(c, true); await liste(y, true); await resim('baglanti-yok', y, a, c); await liste(y, false);
  const cp = await c.p(), ozler = bes.map(r => klibi(cp, r.id).m.sha256); await c.kapat(); denet('bağlantı yokken kapanış soru sormaz, kayıtlar yönetmende değil', (await y.p()).alimlar.every(x => !bes.some(r => r.id === x.replik)));
  c = await yeni('Can'); await c.kadar('!!document.querySelector(".acGiden")'); denet('açılışta gitmeyen kartı', await yazi(c, '.acGiden') === '5 kaydın daha gitmedi: Bölüm 3 Projeyi açınca kendiliğinden gider. Projeyi aç', await yazi(c, '.acGiden')); await resim('gitmeyen-karti', c);
  await c.tikla('.acGiden button'); await c.kadar('!!document.querySelector(".kayitE")'); await c.kadar('/^Bağlantı yok/.test(document.querySelector(".odaD")?.textContent ?? "")', 30_000); await resim('acildi-baglanti-yok', c);
  await s.ac(); await kapi.ac(); const t0 = Date.now();
  const py = await y.projede(p => bes.every(r => klibi(p, r.id)), 'beş kayıt', 90_000); denet('sunucu dönünce beşi de gelir', true, sn(Date.now() - t0));
  for (const r of bes) await oturdu('bağlantı dönünce', y, c, r);
  await kadar('oyuncu bitti', async () => { const o = await oda(c); return o.giden.sayi === 0 && bes.every(r => o.replikler[r.id] === 'yonetmende'); }); await bekle(3000);
  denet('beşi de bir kez gelir', bes.every((r, i) => py.medya.filter(m => m.sha256 === ozler[i]).length === 1) && (await y.p()).alimlar.filter(x => bes.some(r => r.id === x.replik)).length === 5); await yoldaKalmaz('bağlantı dönünce', y, 'Can'); await liste(y, true); await resim('besi-de-geldi', y, c); await liste(y, false);
  await y.tikla(/^4Dışa aktar$/); await y.tikla('dialog input[value=wav]'); await y.tikla('.secenek:not(.yan) label:nth-of-type(3) input'); if (await y.js('[...document.querySelectorAll("dialog .denetim button")].some(b => b.textContent === "Sustur")')) await y.tikla(/^Sustur$/); await y.kadar('![...document.querySelectorAll("dialog .denetim button")].some(b => b.textContent === "Sustur")');
  const wav = path.join(k, 'cikti.wav'); fs.writeFileSync(y.kaydetKancasi, wav); await y.tikla(/^WAV al$/); await y.kadar('!!document.querySelector("dialog .sonuc")', 60_000); await y.tikla('.pencere [aria-label="Kapat"]'); await kapandi(y, '.pencere');
  { const w = wavOku(wav), sol = w.kanalAl(0), p = await y.p(); let en = 0, n = 0;
    for (const u of [a, c]) { const q = await u.p(); for (const r of kisinin(q, u.ad)) { const z = klibi(q, r.id); if (!z) continue; const ham = wavOku(path.join(u.klasoru(), z.m.konum.yol)).v, pay = 4800; n++; for (let i = pay; i < z.c.uzunluk - pay; i++) en = Math.max(en, Math.abs(sol[z.c.bas + i] - ham[z.c.icerikBas + i] * Math.SQRT1_2)); } }
    denet('yönetmenin aldığı WAV’da bütün kayıtlar oyuncunun ham sesiyle örneği örneğine aynı', n === 9 && en < 1e-6, `${n} kayıt, en büyük fark ${en.toExponential(1)}, ${w.bit} bit, ${p.alimlar.length} tekrar`); }

  console.log('OS29');
  await liste(a, true); await a.tikla(/^Odadan ayrıl…$/); await pencere(a, 'Odadan ayrılınsın mı?'); await resim('ayril', a); await a.tikla(/^Ayrıl$/); await kapandi(a); await kadar('oda kalktı', async () => await oda(a) === null);
  await y.kadar('document.querySelector(".odaD").textContent === "Oda: 2 / 2 bağlı"', 15_000); denet('ayrılan oyuncuda proje ve kayıtlar durur', (await a.p()).alimlar.length === 3 && !(await a.js('!!document.querySelector(".odaD")')));
  await menu(a, /^Projeyi kapat$/); await a.kadar('!!document.querySelector(".acilis")'); await a.tikla('.acKatil'); await pencere(a, 'Odaya katıl'); await a.tikla(/^Katıl$/); await pencere(a, 'Hangi karakterleri okuyorsun?', 60_000);
  { const i = await a.js(`[...document.querySelectorAll('.odaP .karakterS li')].findIndex(e => e.querySelector('b').textContent === 'Ayşe')`); if (!await a.js(`document.querySelectorAll('.odaP .karakterS li input')[${i}].checked`)) await a.tikla(`.odaP .karakterS li:nth-child(${i + 1}) label`); }
  await a.tikla(/^Başla$/); await kapandi(a, '.odaP', 60_000); await kadar('yeniden bağlandı', async () => (await oda(a))?.baglanti === 'bagli'); await y.kadar('document.querySelector(".odaD").textContent === "Oda: 3 / 3 bağlı"', 15_000);
  denet('ayrılan aynı davetle döner, kayıtları ikilenmez', (await a.p()).alimlar.length === 3 && fs.readdirSync(path.join(a.k, 'projeler')).length === 1); await bekle(3000 + 30_000 * HIZ); denet('dönünce yönetmende tekrar sayısı değişmez', (await y.p()).alimlar.length === 10, `${(await y.p()).alimlar.length}`);
  await liste(y, true); await y.tikla('[aria-label="Can: seçenekler"]'); await resim('cikar-menu', y); await y.tikla(/^Odadan çıkar…$/); await pencere(y, 'Can odadan çıkarılsın mı?'); await resim('cikar-soru', y); await y.tikla(/^Çıkar$/); await kapandi(y);
  await c.kadar('document.querySelector(".odaD")?.textContent === "Odadan çıkarıldın"', 15_000); denet('çıkarılan oyuncu bunu görür', true);
  await liste(c, false); await birlikteKaydet([[c, C[7]]], 1000); await liste(c, true); await resim('cikarildi', c, y); denet('çıkarılana ne yapacağı söylenir', /Yönetmen seni odadan çıkardı\. Kayıtların bu bilgisayarda duruyor\..*Kayıtlarımı gönder….*Odayı kaldır/.test(await yazi(c, '.odaL')), await yazi(c, '.odaL'));
  const donus = path.join(k, 'can.resonapaket'); await c.tikla(/^Kayıtlarımı gönder…$/); await c.kadar('!!document.querySelector(".kisiS input")'); await resim('elle-paket', c); denet('çıkarılan oyuncu elle paket yapar', !!await paketAl(c, donus));

  await liste(y, true); await y.tikla(/^Odayı kapat…$/); await pencere(y, 'Oda kapansın mı?'); await resim('kapat-soru', y); const odaKlasorleri = path.join(y.k, 'veri/oda'), odaNo = fs.readdirSync(odaKlasorleri).find(x => /^[0-9a-f]{32}$/.test(x));
  await y.tikla('.odaP footer .asil'); await kapandi(y, '.odaP', 30_000); for (const u of [y, a]) await u.kadar('document.querySelector(".odaD")?.textContent === "Oda kapandı"', 15_000); await liste(y, true); await liste(a, true); await resim('oda-kapandi', y, a);
  const son = await fetch(`http://127.0.0.1:${kapi.port}/v1/oda/${odaNo}`, { headers: { 'Resona-Protokol': '1', Authorization: `Resona ${'0'.repeat(32)}.${'0'.repeat(64)}` } }), nesneler = () => { const l = []; const gez = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) gez(f); else if (/[\\/]blobs[\\/]/.test(f)) l.push(f); } }; gez(s.klasor); return l.length; };
  denet('sunucu odayı tanımaz', son.status === 404 && (await son.json()).kod === 'yok', String(son.status)); await kadar('sunucu boşalır', () => nesneler() === 0, 15_000).then(() => denet('sunucuda dosya kalmaz', true), () => denet('sunucuda dosya kalmaz', false, `${nesneler()} dosya`));
  denet('iki tarafta proje ve kayıtlar durur', (await y.p()).alimlar.length === 10 && (await a.p()).alimlar.length === 3);

  await liste(y, false); const elle = async (ad, r) => { await y.kadar('!!document.querySelector(".paketP")', 20_000); await resim(`elle-${ad}`, y); await y.tikla(/^Kayıtları ekle$/); await kapandi(y, '.paketP', 60_000); return y.projede(p => klibi(p, r.id), `${ad} paketi`); };
  y.sec(donus); await menu(y, /^Paket aç…$/); await elle('can', C[7]); await oturdu('elle paket', y, c, C[7]); denet('elle paket odadan gelenleri ikilemez', (await y.p()).alimlar.length === 11, `${(await y.p()).alimlar.length}`);
  await liste(a, false); await birlikteKaydet([[a, A[2]]], 1000); const donus2 = path.join(k, 'ayse.resonapaket'); await menu(a, /^Kayıtlarımı gönder…$/); await a.kadar('!!document.querySelector(".kisiS input")'); await paketAl(a, donus2); await y.dosyaBirak(donus2, 600, 300); await elle('ayse', A[2]); await oturdu('elle paket', y, a, A[2]);
  await metinDegistir(y, C[7], 'Elle giden metin.'); await menu(y, /^Oyuncuya gönder…$/); await y.tikla('.kisiS input'); await y.cdp('Input.insertText', { text: 'Can' }); { const i = await y.js(`[...document.querySelectorAll('dialog .karakterS li')].findIndex(e => e.querySelector('b').textContent === 'Can')`); await y.tikla(`dialog .karakterS li:nth-child(${i + 1}) label`); }
  const gidis = path.join(k, 'gidis.resonapaket'); await paketAl(y, gidis); await liste(c, false); await c.dosyaBirak(gidis, 600, 300); await c.kadar('!!document.querySelector(".paketP")', 20_000); await resim('elle-gidis', c); await c.tikla(/^Projemi güncelle$/); await c.projede(p => p.replikler.find(r => r.id === C[7].id).metin === 'Elle giden metin.', 'elle gidiş', 30_000); await kapandi(c, '.paketP', 30_000); denet('elle gidiş paketi de çalışır', true);
  for (const u of [y, c]) { await liste(u, true); await u.tikla(/^Odayı kaldır$/); await kadar('bağ kalkar', async () => await oda(u) === null); } await resim('oda-kalkti', y, c); denet('kaldırınca oda düğmesi gider', !(await y.js('!!document.querySelector(".odaD")')));
  console.log(`  uyarılar: yönetmen ${JSON.stringify(await uyarilar(y))}, Ayşe ${JSON.stringify(await uyarilar(a))}, Can ${JSON.stringify(await uyarilar(c))}`);
  await sessizMi([y, a, c]); for (const u of [y, a, c]) await u.kapat();
}

async function gercek(kapi, kod, film, srt) {
  console.log('Gerçek süreler');
  const pano = path.join(k, 'pano-gercek.txt'), yeni = (ad, boy) => ac('gercek', ad, null, pano, boy); fs.writeFileSync(pano, '');
  const y = await yeni('Yönetmen', [1440, 900]); await projeKur(y, film, srt, 16); await odaAcDavetAl(y, kod, pano);
  const [a, c] = await Promise.all([yeni('Ayşe'), yeni('Can')]); await katil(a, 'Ayşe', film); await katil(c, 'Can', film);
  const p0 = await y.p(), A = kisinin(p0, 'Ayşe'), C = kisinin(p0, 'Can');
  await birlikteKaydet([[a, A[0]], [c, C[0]]], 1500); const t0 = Date.now(), ilk = klibi(await a.p(), A[0].id).m.sha256; await birlikteKaydet([[a, A[0]]], 1200); const t1 = Date.now(); await bekle(3000); await resim('gercek-bekliyor', a, c, y);
  await oturdu('gerçek süre', y, c, C[0], 90_000); const g0 = Date.now() - t0; await oturdu('gerçek süre', y, a, A[0], 90_000); const g1 = Date.now() - t1;
  denet('kayıt 30 saniyeden sonra gelir', g0 >= 29_000 && g0 < 45_000 && g1 >= 29_000 && g1 < 45_000, `Can ${sn(g0)}, Ayşe ${sn(g1)}`); denet('30 saniye içinde yenilenen tekrar gitmez', !(await y.p()).medya.some(m => m.sha256 === ilk) && (await y.p()).alimlar.length === 2);
  await metinDegistir(y, A[1], 'Gerçek sürede değişti.'); const t2 = Date.now(); await a.projede(p => p.replikler.find(r => r.id === A[1].id).metin === 'Gerçek sürede değişti.', 'metin', 90_000); const g2 = Date.now() - t2; denet('metin 20 saniyeden sonra gider', g2 >= 19_000 && g2 < 35_000, sn(g2));
  await birlikteKaydet([[c, C[1]]], 1000); const h = klibi(await c.p(), C[1].id).m.sha256; await resim('gercek-kapanmadan', c); fs.writeFileSync(c.soruKancasi, '0'); const t3 = Date.now(); await c.kapat(); const g3 = Date.now() - t3;
  await y.projede(p => p.medya.some(m => m.sha256 === h), 'kapanırken giden', 20_000); denet('“Gönder, sonra kapat” 30 saniyeyi beklemeden yollar', g3 < 15_000, sn(g3)); await yoldaKalmaz('“Gönder, sonra kapat”', y, 'Can'); await liste(y, true); await resim('gercek-son', y);
  await y.tikla(/^Odayı kapat…$/); await pencere(y, 'Oda kapansın mı?'); await resim('gercek-kapat-soru', y); denet('bütün kayıtlar gelmişken kapatma sorusu “gelmedi” demez', !/daha gelmedi/.test(await yazi(y, '.odaP')), await yazi(y, '.odaP .ic')); await y.tikla('.odaP footer .asil'); await kapandi(y, '.odaP', 30_000); await a.kadar('document.querySelector(".odaD")?.textContent === "Oda kapandı"', 15_000); denet('gerçek sürede oda kapanır', true);
  console.log(`  uyarılar: yönetmen ${JSON.stringify(await uyarilar(y))}, Ayşe ${JSON.stringify(await uyarilar(a))}`);
  await sessizMi([y, a, c]); for (const u of [y, a]) await u.kapat();
}

const s = new Sunucu(), kapi = new Kapi(s);
try {
  await s.ac(); await kapi.ac();
  const kod = sunucuKoduYaz({ kurma: Buffer.from(s.kurma, 'hex'), sunucu: `127.0.0.1:${kapi.port}` }), film = filmUret(k, { sure: 56, boy: '1280x720' }).mp4;
  const srt = srtUret(k, Array.from({ length: 16 }, (_, i) => [2 + i * 3.25, 4.5 + i * 3.25, `${i % 2 ? 'Can' : 'Ayşe'}: ${['Geldin mi?', 'Geldim, kapıdayım.', 'Yağmur başladı.', 'Şemsiyem yok.', 'İçeri gir.', 'Teşekkür ederim.', 'Çay ister misin?', 'Olur, şekersiz.'][i % 8]}`]));
  if (BOLUM.includes('hizli')) await hizli(s, kapi, kod, film, srt);
  if (BOLUM.includes('gercek')) await gercek(kapi, kod, film, srt);
} catch (e) { denet('akış', false, `${e.stack}\n${acik.filter(u => !u.oldu).map(u => `--- ${u.ad}\n${u.cikti.slice(-1200)}`).join('\n')}`); await resim('hata', ...acik.filter(u => !u.oldu)).catch(() => {}); }
for (const u of acik) if (!u.oldu) await u.kapat();
await kapi.kapat(); await s.kapat();
bitir(); process.exit();
