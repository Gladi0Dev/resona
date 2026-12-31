import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as I from '../../src/cekirdek/islemler.ts';
import { paketMetni } from '../../src/arayuz/mantik/paket.ts';
import { zipOku, ZipYazici } from '../../src/cekirdek/zip.ts';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { bekle, bitir, denet, klasorAc, Uygulama } from './ana-ortak.mjs';
import { ff, filmUret, sha, srtUret } from './kullanici.mjs';

const k = klasorAc('uctan-paket'), y = (...a) => path.join(k, ...a), ozet = b => createHash('sha256').update(b).digest('hex');
for (const a of ['yonetmen', 'oyuncu', 'ucuncu', 'paketler', 'kopya']) fs.mkdirSync(y(a));
const film = filmUret(k, { sure: 40 }), srt = srtUret(k, Array.from({ length: 6 }, (_, i) => [2 + i * 6, 5 + i * 6, `Söz ${i + 1}`])), KISI = ['Ayşe', 'Mehmet'];
const duz = x => JSON.stringify(x, (_a, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
const temiz = u => u.js('(() => { const d = __o.filter(o => o.t === "durum").at(-1); __o = d ? [d] : []; return true; })()');
const proje = async u => (await u.durum())?.proje ?? null, klasoru = (u, ad) => path.join(u.k, 'projeler', ad);
async function paketle(u, tur, ayar, hedef) { fs.writeFileSync(u.kaydetKancasi, hedef); await temiz(u); await u.cagir(tur, ayar); const o = await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000); if (!o.dosyaAdi) throw new Error(o.ileti ?? 'vazgeçildi'); return o; }
async function goster(u, yol, nasil = 'birak') { await temiz(u); const r = nasil === 'birak' ? await u.birak(yol) : (fs.writeFileSync(u.dosyaKancasi, yol), await u.k_('projeAc', null)); if (r.kod !== 'vazgecildi') return { hata: r }; return (await u.kadar('__o.find(o => o.t === "paket")')).onizleme; }
async function al(u, o) { const r = await u.k_('paketAl', o.kimlik); if (!r.tamam) throw new Error(`paketAl: ${r.kod}: ${r.ileti}`); await bekle(100); return r.deger; }
async function kaydet(u, r, ms = 900, bas = r.giris) { const n = (await proje(u)).alimlar.length; for (let i = 0; i < 200 && !(await u.k_('sesDurumu')).hazir; i++) await bekle(50); await u.cagir('kayitBasla', r?.id ?? null, bas, 0); await bekle(ms); await u.cagir('kayitDur'); for (let i = 0; i < 200; i++) { const p = await proje(u); if (p.alimlar.length > n) return p; await bekle(50); } throw new Error('kayıt gelmedi'); }
const girisler = async yol => { const b = fs.readFileSync(yol); return { b, l: await zipOku(async (a, n) => b.subarray(a, a + n), b.length), al(ad) { const g = this.l.find(x => x.ad === ad); return b.subarray(g.veri, g.veri + g.boy); } }; };
const manifest = async yol => JSON.parse((await girisler(yol)).al('paket.json').toString('utf8'));
function sizinti(yol, ek = []) {
  const b = fs.readFileSync(yol), ad = os.userInfo().username, l = [];
  for (const s of [ad, os.hostname(), k, k.replaceAll('\\', '\\\\'), k.replaceAll('\\', '/'), 'C:\\', 'D:\\', 'C:\\\\', 'D:\\\\', ...ek]) for (const [tur, d] of [['utf8', Buffer.from(s, 'utf8')], ['utf16', Buffer.from(s, 'utf16le')]]) if (d.length > 4 && b.includes(d)) l.push(tur);
  return l;
}
const hamlar = p => new Map(p.alimlar.map(a => [a.id, p.medya.find(m => m.id === a.hamMedya)])), yerler = (p, r) => I.replikKlipleri(p, r).map(c => [c.bas, c.uzunluk, c.icerikBas]);
async function paketYap(hedef, m, dosyalar) { const d = fs.openSync(hedef, 'w'), z = new ZipYazici(async (b, a) => { fs.writeSync(d, b, 0, b.length, a); }, new Date()); for (const [ad, b, boy] of dosyalar) await z.ekle(ad, boy ?? b.length, boy ? b : [b]); const j = Buffer.from(JSON.stringify(m)); await z.ekle('paket.json', j.length, [j]); await z.bitir(); fs.closeSync(d); }

const kayitSayisi = kl => fs.readdirSync(path.join(kl, 'medya', 'kayit')).filter(a => a.endsWith('.wav')).length, araVar = kl => fs.readdirSync(path.join(kl, 'medya')).some(a => a.startsWith('.paket-'));

let u = null, o = null, c = null, e = null;
try {
  u = await Uygulama.ac(y('yonetmen'));
  await u.cagir('yeniProje', 'Bölüm 1'); await u.hazir(); await u.dosyaEkle('video', film.mp4); await u.dosyaEkle('srt', srt);
  for (let i = 0; i < 6; i++) { const p = await proje(u); await u.cagir('uygula', I.replikKisi(p, p.replikler[i].id, KISI[i % 2])); await bekle(60); }
  let p = await proje(u);
  const yonetmenId = p.id, kisi = ad => p.karakterler.find(x => x.ad === ad).id, video = p.medya.find(m => m.tur === 'video'), g1 = y('paketler', 'Bölüm 1 - Ayşe için.resonapaket');
  denet('kişisiz paket istenmez', (await u.k_('gidisPaketi', { kisi: ' ', karakterler: [], video: false })).kod === 'kisi');
  denet('bağsız projede kayıt paketi hazırlanmaz', (r => !r.tamam && /ekip paketinden açılmadı/.test(r.ileti))(await u.k_('donusPaketi', { kisi: 'Ayşe', hepsi: false })));
  { fs.writeFileSync(u.kaydetKancasi, path.join(klasoru(u, 'Bölüm 1'), 'medya', 'x.resonapaket')); const r = await u.k_('gidisPaketi', { kisi: 'Ayşe', karakterler: [], video: false }); denet('medya klasörüne paket yazılmaz', r.kod === 'hedef', r.ileti); }
  const son = await paketle(u, 'gidisPaketi', { kisi: 'Ayşe', karakterler: [kisi('Ayşe')], video: true }, g1);
  denet('gidiş paketi yazılır', fs.existsSync(g1) && son.klasorVar === true && fs.readdirSync(y('paketler')).length === 1, son.dosyaAdi);
  { const g = await girisler(g1); denet('paketteki video özgün videoyla aynı', ozet(g.al(g.l.find(x => x.ad.startsWith('video/')).ad)) === sha(film.mp4)); }
  denet('gidiş paketinde kişisel bilgi yok', !sizinti(g1).length, sizinti(g1).join());
  { const e = sha(g1), h = y('paketler', 'uzun.resonapaket'); fs.writeFileSync(u.kaydetKancasi, h); await temiz(u); await u.js(`resona.gidisPaketi(${JSON.stringify({ kisi: 'Ayşe', karakterler: [], video: true })}); resona.aktarVazgec()`); const s = await u.k_('aktarVazgec').then(() => bekle(600)).then(() => u.js('__o.filter(o => o.t === "aktar" && o.bitti).at(-1) ?? null'));
    denet('vazgeçilince yarım dosya kalmaz, eskisi bozulmaz', fs.readdirSync(y('paketler')).every(a => a.endsWith('.resonapaket')) && sha(g1) === e && (s?.vazgecildi === true ? !fs.existsSync(h) : fs.existsSync(h)), s?.vazgecildi ? 'vazgeçildi' : 'yetişti'); fs.rmSync(h, { force: true }); }
  { const r = await goster(u, g1); denet('yönetmenin kendi paketi engellenmez, ayrı proje önerilir', r.hedef === 'yeni' && r.kopya === true && r.engel === null, JSON.stringify(r)); await u.cagir('paketBirak', r.kimlik); denet('önizleme yönetmenin projesine dokunmaz', JSON.stringify(await proje(u)) === JSON.stringify(p) && fs.readdirSync(path.join(u.k, 'projeler')).length === 1); }
  denet('temiz videoda gizlilik notu yok', !son.notlar.length, son.notlar.join(' '));

  o = await Uygulama.ac(y('oyuncu'), { arg: [g1] });
  await o.kadar('__o.some(o => o.t === "paket") || true'); await bekle(300);
  let on = await o.js('__o.find(o => o.t === "paket")?.onizleme ?? null') ?? await goster(o, g1);
  denet('oyuncuda önizleme çıkar, proje kurulmaz', on.hedef === 'yeni' && on.gidis.replik === 6 && on.gidis.onun === 3 && on.gidis.video && on.gidis.karakterler.join() === 'Ayşe' && !fs.existsSync(path.join(y('oyuncu'), 'projeler', 'Bölüm 1')), JSON.stringify(on.gidis));
  denet('uydurma kimlikle paket alınmaz', (await o.k_('paketAl', randomUUID())).kod === 'paketYok');
  await o.cagir('paketBirak', on.kimlik); denet('vazgeçilen paket alınmaz', (await o.k_('paketAl', on.kimlik)).kod === 'paketYok');
  on = await goster(o, g1, 'ac'); denet('“Proje aç” ile de önizleme çıkar', on.hedef === 'yeni');
  const ilk = await al(o, on); let op = await proje(o); const oyuncuId = op.id;
  denet('yeni proje kurulur, kimliği başka, replikleri aynı', op.id !== p.id && op.ad === 'Bölüm 1' && op.oran === p.oran && JSON.stringify(op.replikler.map(r => [r.id, r.giris, r.cikis, r.metin])) === JSON.stringify(p.replikler.map(r => [r.id, r.giris, r.cikis, r.metin])), ilk.ileti);
  denet('video ve özgün ses gelir', op.medya.find(m => m.tur === 'video')?.sha256 === video.sha256 && op.videolar.length === 1 && !!I.ozgunSes(op));
  denet('özgün ses yönetmendekiyle aynı yerde ve aynı seste', JSON.stringify(I.ozgunSes(op).klipler.map(x => [x.bas, x.uzunluk, x.icerikBas])) === JSON.stringify(I.ozgunSes(p).klipler.map(x => [x.bas, x.uzunluk, x.icerikBas])) && op.medya.find(m => m.tur === 'acilmis').sha256 === p.medya.find(m => m.tur === 'acilmis').sha256);
  { const bak = async ad => { const z = await o.durum(); denet(ad, z.geriAd === null && z.proje.replikler.length === 6 && z.proje.videolar.length === 1 && z.proje.ekler['resona.paket'].proje === yonetmenId); };
    await bak('kurulan projede geri alınacak bir şey yok'); await o.cagir('geriAl'); await bekle(100); await bak('geri al kurulan projeyi boşaltmaz');
    await o.cagir('projeKapat'); await temiz(o); await o.cagir('projeAc', (await o.k_('sonProjeler'))[0].kimlik); await bekle(100); await o.cagir('geriAl'); await bekle(100); await bak('kapatıp açınca da geri al projeyi boşaltmaz'); op = await proje(o); }
  denet('başkasının replikleri gereksiz sayılır', op.replikler.filter(r => r.durum === 'gereksiz').length === 3);
  denet('henüz kayıt yokken dönüş paketi söylenir', (r => !r.tamam && r.ileti === 'Henüz kayıt yok.')(await o.k_('donusPaketi', { kisi: 'Ayşe', hepsi: false })));

  const benim = op.replikler.filter(r => r.durum === 'bos');
  for (const r of benim) op = await kaydet(o, r);
  op = await kaydet(o, benim[0], 1100);
  await o.cagir('kayitBasla', benim[1].id, benim[1].giris, 0); await bekle(500);
  { const r = await o.birak(g1), n = (await proje(o)).alimlar.length; denet('kayıt sürerken paket açılmaz, söylenir', r.tamam === false && /Kayıt sürüyor/.test(r.ileti), r.ileti); await o.cagir('kayitDur'); for (let i = 0; i < 100 && (await proje(o)).alimlar.length === n; i++) await bekle(50); }
  op = await proje(o); await o.cagir('uygula', I.klipKirp(op, I.replikKlipleri(op, benim[2].id)[0].id, 'bas', I.replikKlipleri(op, benim[2].id)[0].bas + 4801)); await bekle(100);
  op = await proje(o); await o.cagir('uygula', I.klipBol(op, [I.replikKlipleri(op, benim[2].id)[0].id], I.replikKlipleri(op, benim[2].id)[0].bas + 9001)); await bekle(100); op = await proje(o);

  const d1 = y('paketler', 'Bölüm 1 - Ayşe kayıtları.resonapaket'); await paketle(o, 'donusPaketi', { kisi: 'Ayşe', hepsi: true }, d1);
  const dm = await manifest(d1);
  denet('dönüş paketinde bütün tekrarlar var', dm.alimlar.length === 5 && dm.alimlar.filter(a => a.kullanilan).length === 3 && dm.proje.id === yonetmenId && dm.gonderen === oyuncuId, dm.alimlar.map(a => a.dosya.yol).join(' | '));
  { const g = await girisler(d1), h = hamlar(op); denet('paketteki sesler oyuncunun ham dosyalarıyla bit bit aynı', dm.alimlar.every(a => ozet(g.al(a.dosya.yol)) === sha(path.join(klasoru(o, 'Bölüm 1'), h.get(a.id).konum.yol)))); }
  denet('dönüş paketinde kişisel bilgi ve mikrofon adı yok', !sizinti(d1, ['Mikrofon', 'Sahte']).length, sizinti(d1, ['Mikrofon', 'Sahte']).join());
  { const r = await goster(o, d1); denet('oyuncu kendi kayıt paketini açamaz', r.hedef === 'yok' && /sen hazırladın/.test(r.engel), r.engel); }

  const zipli = y('paketler', 'inen.zip'); fs.copyFileSync(d1, zipli);
  await u.cagir('projeKapat'); await temiz(u);
  on = await goster(u, zipli, 'ac');
  denet('proje kapalıyken .zip adlı paket tanınır, projesi bulunur', on.hedef === 'baska' && on.hedefAdi === 'Bölüm 1' && on.engel === null && on.donus.kayit === 5 && on.donus.kullanilacak === 3 && on.donus.tekrara === 2, JSON.stringify(on.donus));
  denet('önizleme projeyi açmaz', !(await u.js('__o.some(o => o.t === "durum" && o.durum.proje)')));
  const sonuc = await al(u, on), once = p; p = await proje(u);
  denet('kapalı proje açılıp kayıtlar eklenir', p.id === yonetmenId && p.alimlar.length === 5 && p.alimlar.every(a => a.oyuncu === oyuncuId && a.etiket === 'Ayşe'), `${sonuc.ileti} ${sonuc.notlar.join(' ')}`);
  denet('klipler oyuncudaki yerinde, 0 örnek kayma', benim.every(r => JSON.stringify(yerler(p, r.id)) === JSON.stringify(yerler(op, r.id))) && yerler(p, benim[2].id).length === 2);
  { const a = hamlar(p), b = hamlar(op); denet('yönetmendeki ses dosyaları bit bit aynı', p.alimlar.every(x => sha(path.join(klasoru(u, 'Bölüm 1'), a.get(x.id).konum.yol)) === sha(path.join(klasoru(o, 'Bölüm 1'), b.get(x.id).konum.yol)))); }
  denet('ara klasör kalmaz', !fs.readdirSync(path.join(klasoru(u, 'Bölüm 1'), 'medya')).some(a => a.startsWith('.paket-')));
  await temiz(u); on = await goster(u, d1); denet('ikinci açışta hepsi zaten var', on.hedef === 'acik' && on.donus.ayni === 5 && on.donus.kullanilacak + on.donus.tekrara + on.donus.sahipsiz === 0);
  { const s = (await u.durum()).surum, r = await al(u, on); denet('ikinci açış hiçbir şeyi değiştirmez', (await u.durum()).surum === s && JSON.stringify(await proje(u)) === JSON.stringify(p), r.ileti); }
  await u.cagir('geriAl'); await bekle(100); { const g = await proje(u); denet('tek geri almayla çizelge eski hâline döner, tekrarlar kalır', duz(g.klipler) === duz(once.klipler) && duz(g.replikler) === duz(once.replikler) && duz(g.izler) === duz(once.izler) && g.alimlar.length === 5); }
  await u.cagir('yinele'); await bekle(100); denet('yinele aynı sonucu verir', JSON.stringify((await proje(u)).klipler) === JSON.stringify(p.klipler));
  { const sesDosyalari = () => fs.readdirSync(path.join(klasoru(u, 'Bölüm 1'), 'medya', 'kayit')).sort().join(), d0 = sesDosyalari(); await u.cagir('geriAl'); await bekle(100); const bos = await proje(u);
    on = await goster(u, d1); denet('geri alınan paket yeniden açılınca konacak kayıtlar söylenir', on.donus.ayni === 5 && on.donus.kullanilacak === 0 && on.donus.yenidenKonacak === 3, JSON.stringify(on.donus));
    const r = await al(u, on), z = await proje(u); denet('kayıtlar yerine konur, ses yinelenmez', benim.every(b => JSON.stringify(yerler(z, b.id)) === JSON.stringify(yerler(op, b.id))) && z.alimlar.length === 5 && z.medya.length === p.medya.length && sesDosyalari() === d0, [r.ileti, ...r.notlar].join(' '));
    on = await goster(u, d1); denet('yerine konduktan sonra konacak bir şey kalmaz', on.donus.ayni === 5 && !on.donus.yenidenKonacak); { const n = (await u.durum()).surum; await al(u, on); denet('yerine konmuş paket yeniden açılınca hiçbir şey değişmez', (await u.durum()).surum === n && duz(await proje(u)) === duz(z)); }
    await u.cagir('geriAl'); await bekle(100); denet('yerine koyma tek adımda geri alınır', duz(await proje(u)) === duz(bos)); await u.cagir('yinele'); await bekle(100); }

  p = await proje(u); await u.cagir('uygula', I.yenidenIste(p, benim[0].id, 'daha kızgın')); await bekle(80); p = await proje(u);
  await u.cagir('uygula', I.replikDegistir(p, benim[1].id, { metin: 'Yeni söz' })); await bekle(80);
  const g2 = y('paketler', 'g2.resonapaket'); await paketle(u, 'gidisPaketi', { kisi: 'Ayşe', karakterler: [kisi('Ayşe')], video: true }, g2);
  on = await goster(o, g2); denet('güncelleme paketi açık projeye gider', on.hedef === 'acik' && on.gidis.yeniden === 2 && on.gidis.yeni === 0, JSON.stringify(on.gidis));
  const kOnce = JSON.stringify(op.klipler), gs = await al(o, on); op = await proje(o);
  denet('istek ve yeni metin gelir, klipler ve video olduğu gibi kalır', op.replikler.find(r => r.id === benim[0].id).yenidenNedeni === 'daha kızgın' && op.replikler.find(r => r.id === benim[1].id).metin === 'Yeni söz' && op.replikler.filter(r => r.durum === 'yeniden').length === 2 && JSON.stringify(op.klipler) === kOnce && op.videolar.length === 1, gs.ileti);
  { const once = duz(op); await o.cagir('geriAl'); await bekle(100); const g = await proje(o); denet('güncelleme tek adımda geri alınır, bağ kalır', g.replikler.find(r => r.id === benim[1].id).metin !== 'Yeni söz' && !g.replikler.some(r => r.durum === 'yeniden') && g.ekler['resona.paket'].proje === yonetmenId); await o.cagir('yinele'); await bekle(100); denet('güncelleme yinelenir', duz(await proje(o)) === once); }
  on = await goster(o, g2); { const s = (await o.durum()).surum, m = paketMetni(on); denet('güncel ve videolu paket yeniden açılınca güncelleme önerilmez', on.gidis.video === false && on.gidis.yeni + on.gidis.degisen + on.gidis.yeniden + on.gidis.kalkan === 0 && m.dugme === null && m.satirlar.map(x => x.yazi).join() === 'Repliklerin zaten güncel.', JSON.stringify(on.gidis)); const r = await al(o, on); denet('güncel paket alınsa da proje değişmez', (await o.durum()).surum === s && duz(await proje(o)) === duz(op), r.ileti); }
  on = await goster(o, g1); denet('eski paket geç açılırsa engellenir', /daha yenisini/.test(on.engel ?? ''), on.engel); denet('engelli paket alınmaz', (await o.k_('paketAl', on.kimlik)).kod === 'paketEngel' && JSON.stringify(await proje(o)) === JSON.stringify(op));
  op = await kaydet(o, benim[0], 700); const d2 = y('paketler', 'd2.resonapaket'); await paketle(o, 'donusPaketi', { kisi: 'Ayşe', hepsi: false }, d2);
  await u.cagir('projeKapat'); on = await goster(u, d2, 'ac'); { const r = await al(u, on); denet('olağan ikinci dönüş uyarı saymaz, bilgi söylenir', !r.notlar.length && /zaten projedeydi/.test(r.ileti), `${r.ileti} [${r.notlar.join(' ')}]`); } p = await proje(u);
  denet('yeniden istenen kayıt eskisinin yerine geçer, eskisi silinmez', JSON.stringify(yerler(p, benim[0].id)) === JSON.stringify(yerler(op, benim[0].id)) && p.replikler.find(r => r.id === benim[0].id).durum === 'kaydedildi' && p.alimlar.length === 6);

  op = await kaydet(o, benim[1], 800); op = await kaydet(o, benim[2], 800); const d3 = y('paketler', 'd3.resonapaket'); await paketle(o, 'donusPaketi', { kisi: 'Ayşe', hepsi: false }, d3);
  { const g = await girisler(d3), m = JSON.parse(g.al('paket.json').toString('utf8')), x = m.alimlar.find(a => a.replik === benim[2].id), b = Buffer.from(g.b); b[g.l.find(e => e.ad === x.dosya.yol).veri + 5000] ^= 1; fs.writeFileSync(d3, b); }
  await u.cagir('uygula', I.klipKazanc(p, [I.replikKlipleri(p, benim[2].id)[0].id], -3)); await bekle(80); const p3 = await proje(u);
  on = await goster(u, d3); { const r = await al(u, on), l = await u.k_('noktalar'); p = await proje(u);
    denet('bozuk tekrar atlanır ve söylenir, sağlam olan çizelgeye girer', p.alimlar.length === 7 && r.notlar.some(n => /1 kayıt pakette bozuk/.test(n)) && JSON.stringify(yerler(p, benim[1].id)) === JSON.stringify(yerler(op, benim[1].id)) && JSON.stringify(yerler(p, benim[2].id)) === JSON.stringify(yerler(p3, benim[2].id)), `${r.ileti} ${r.notlar.join(' ')}`);
    denet('paketten önce dönüş noktası konur', l.some(n => n.oto && n.ad === 'Paketi açmadan önce'), l.map(n => n.ad).join(' | ')); }

  const bozuk = y('paketler', 'bozuk.resonapaket'), yarim = y('paketler', 'yarim.resonapaket'), b1 = fs.readFileSync(d1); fs.writeFileSync(yarim, b1.subarray(0, b1.length / 2 | 0));
  { const r = await goster(u, yarim); denet('yarım inen paket sade söylenir', r.hata?.kod === 'paketBozuk' && /eksik ya da bozuk/.test(r.hata.ileti), r.hata?.ileti); }
  c = await Uygulama.ac(y('ucuncu')); on = await goster(c, g1, 'ac'); { const r = Buffer.from(fs.readFileSync(g1)), g = await girisler(g1), v = g.l.find(x => x.ad.startsWith('video/')); r[v.veri + (v.boy >> 1)] ^= 255; fs.writeFileSync(bozuk, r); }
  on = await goster(c, bozuk, 'ac'); { const r = await al(c, on), q = await proje(c); denet('videosu bozuk paketin replikleri gelir, video eklenmez', q.replikler.length === 6 && q.videolar.length === 0 && r.notlar.some(n => /video bozuk/.test(n)), r.notlar.join(' ')); }
  await c.cagir('projeKapat');
  { const g = await girisler(g1), v = g.l.find(x => x.ad.startsWith('video/')).ad, m = JSON.parse(g.al('paket.json').toString('utf8')), h = y('paketler', 'elle.resonapaket'), kl = path.join(c.k, 'projeler'), once = new Set(fs.readdirSync(kl));
    for (const [ad, video, not] of [['aşırı kare değeri olan videonun', { ...m.video, ilkKare: 1e10 }, /Video projeye eklenemedi/], ['boyu yalan yazılmış videonun', { ...m.video, boy: 2 ** 45 }, /video bozuk/]]) {
      await paketYap(h, { ...m, id: randomUUID(), proje: { ...m.proje, id: randomUUID(), ad: 'Elle' }, video }, [[v, g.al(v)]]); on = await goster(c, h, 'ac');
      const r = await c.k_('paketAl', on.kimlik), q = await proje(c), y2 = fs.readdirSync(kl).filter(a => !once.has(a)).at(-1); y2 && once.add(y2);
      denet(`${ad} replikleri gelir, videosu iz bırakmaz`, r.tamam && q.replikler.length === 6 && q.videolar.length === 0 && not.test(r.deger.notlar.join(' ')) && ['video', 'islenmis'].every(a => !fs.readdirSync(path.join(kl, y2, 'medya', a)).length) && !araVar(path.join(kl, y2)), r.tamam ? r.deger.notlar.join(' ') : r.ileti); await c.cagir('projeKapat'); } }
  { const eski = path.join(c.k, 'projeler', 'Bölüm 1'), yer = path.join(c.k, 'projeler', 'Kopya'); await u.cagir('projeKapat'); fs.cpSync(klasoru(u, 'Bölüm 1'), yer, { recursive: true }); fs.rmSync(eski, { recursive: true, force: true, maxRetries: 5 }); await u.cagir('projeAc', (await u.k_('sonProjeler')).find(x => x.ad === 'Bölüm 1').kimlik);
    const once = JSON.stringify(fs.readdirSync(yer, { recursive: true }).sort()), l = fs.readdirSync(path.dirname(yer)); on = await goster(c, g1, 'ac'); denet('yönetmenin klasörü kopyalanmış oyuncuda paket açılabilir', on.hedef === 'yeni' && on.kopya === true && on.engel === null, JSON.stringify(on)); await al(c, on); const q = await proje(c);
    denet('ayrı oyuncu projesi kurulur, kopyaya dokunulmaz', q.id !== yonetmenId && q.ekler['resona.paket'].proje === yonetmenId && q.replikler.length === 6 && fs.readdirSync(path.dirname(yer)).length === l.length + 1 && JSON.stringify(fs.readdirSync(yer, { recursive: true }).sort()) === once);
    await c.cagir('projeKapat'); on = await goster(c, g1, 'ac'); denet('sonraki paket kopyaya değil oyuncu projesine gider', on.hedef === 'baska' && on.engel === null && !on.kopya, JSON.stringify(on)); await c.cagir('paketBirak', on.kimlik);
    { const kl = path.join(path.dirname(yer), fs.readdirSync(path.dirname(yer)).find(a => !l.includes(a))); fs.writeFileSync(c.dosyaKancasi, path.join(kl, fs.readdirSync(kl).find(a => a.endsWith('.resona')))); await c.cagir('projeAc', null); await bekle(100); }
    const cp = await kaydet(c, q.replikler.find(r => r.durum === 'bos'), 600), dc = y('paketler', 'dc.resonapaket'); await paketle(c, 'donusPaketi', { kisi: 'Ayşe', hepsi: false }, dc);
    on = await goster(c, dc); { const m = paketMetni(on, cp.ad); denet('oyuncu kendi kayıt paketini açınca kopyaya eklenmeden uyarılır', on.hedef === 'baska' && on.kopya === true && on.engel === null && on.donus.kayit === 1 && m.odakVazgecte === true && /sen hazırladın/.test(m.satirlar[0].yazi) && m.dugme === 'Kayıtları ekle', m.satirlar.map(x => x.yazi).join(' ')); }
    await c.cagir('paketBirak', on.kimlik); denet('uyarıda vazgeçince oyuncu projesi açık kalır, kopyaya dokunulmaz', (await proje(c)).id === q.id && (await proje(c)).alimlar.length === 1 && JSON.stringify(fs.readdirSync(yer, { recursive: true }).sort()) === once);
    on = await goster(u, dc); denet('yönetmenin açık projesinde aynı paket uyarısız', on.hedef === 'acik' && !on.kopya && on.engel === null && on.donus.kayit === 1, JSON.stringify(on)); await u.cagir('paketBirak', on.kimlik); await c.cagir('projeKapat'); }

  { const r = await girisler(d1), m = JSON.parse(r.al('paket.json').toString('utf8')), x = m.alimlar.find(a => a.kullanilan), b = Buffer.from(r.b); b[r.l.find(g => g.ad === x.dosya.yol).veri + 5000] ^= 1; fs.writeFileSync(bozuk, b);
    await u.cagir('yeniProje', 'Başka'); on = await goster(u, bozuk); denet('başka proje açıkken paketin projesi bulunur', on.hedef === 'baska' && on.hedefAdi === 'Bölüm 1'); await u.cagir('paketBirak', on.kimlik); }
  fs.mkdirSync(y('klasor')); fs.writeFileSync(y('klasor', 'Bölüm.resona'), '{}');
  { const r = await u.birak(y('klasor')).catch(e => ({ ileti: e.message })); denet('proje klasörü bırakılınca ne yapacağı söylenir', /içindeki “Bölüm\.resona” dosyasını aç/.test(r.ileti ?? ''), r.ileti); }
  const gercekZip = y('proje.zip'); spawnSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -LiteralPath '${y('klasor')}' -DestinationPath '${gercekZip}'`], { windowsHide: true });
  { const r = await u.birak(gercekZip); denet('proje zip’i bırakılınca ne yapacağı söylenir', /Önce zip’i klasöre çıkar/.test(r.ileti ?? ''), r.ileti); }

  { const s = new Float32Array(48000 * 600).map((_, i) => Math.sin(i / 20) * 0.1), b = new Uint8Array(s.length * 4), w = y('uzun.wav'); ornekKodla(s, 'f32', b); fs.writeFileSync(w, Buffer.concat([wavBasligiYaz({ oran: 48000, kanal: 1, kare: s.length, depo: 'f32' }), b])); await u.cagir('yeniProje', 'Uzun'); await u.dosyaEkle('ses', w); const q = await proje(u);
    await temiz(u); await u.cagir('guzellestir', [q.klipler[0].id], { dertler: ['roket'], guc: 50, duzey: true }); fs.writeFileSync(u.dosyaKancasi, path.join(klasoru(u, 'Bölüm 1'), fs.readdirSync(klasoru(u, 'Bölüm 1')).find(a => a.endsWith('.resona')))); const r = await u.k_('projeAc', null); await bekle(200);
    denet('ses işlenirken başka proje açılmaz, neden söylenir', r.kod === 'mesgul' && /Ses işleniyor\. Bitince “Bölüm 1” projesini aç/.test(r.ileti) && (await proje(u)).id === q.id && !(await u.js('__o.some(o => o.t === "guzel" && o.vazgecildi)')), r.ileti); await u.cagir('projeKapat'); await u.cagir('projeAc', (await u.k_('sonProjeler')).find(x => x.ad === 'Bölüm 1').kimlik); }

  const wav = path.join(klasoru(o, 'Bölüm 1'), hamlar(op).get(op.alimlar[0].id).konum.yol), ham = fs.readFileSync(wav), a0 = dm.alimlar[0], cok = y('paketler', 'cok.resonapaket'), N = 1500;
  await paketYap(cok, { ...dm, id: randomUUID(), yazildi: new Date().toISOString(), alimlar: Array.from({ length: N }, (_, i) => ({ ...a0, id: randomUUID(), replik: benim[i % 3].id, kullanilan: false, dosya: { yol: `kayitlar/${i}.wav`, boy: ham.length, sha256: ozet(ham) } })) }, Array.from({ length: N }, (_, i) => [`kayitlar/${i}.wav`, ham]));
  { const yalan = y('paketler', 'yalan.resonapaket'), a = { ...a0, replik: benim[0].id, kullanilan: false }; await paketYap(yalan, { ...dm, id: randomUUID(), alimlar: [{ ...a, id: randomUUID(), dosya: { yol: 'kayitlar/a.wav', boy: ham.length, sha256: ozet(ham) } }, { ...a, id: randomUUID(), dosya: { yol: 'kayitlar/b.wav', boy: 2 ** 45, sha256: ozet(ham) } }] }, [['kayitlar/a.wav', ham]]);
    on = await goster(u, yalan); const r = await al(u, on); p = await proje(u); denet('boyu yalan yazılmış kayıt sağlamın girmesini engellemez', p.alimlar.length === 8 && r.notlar.some(n => /1 kayıt pakette bozuk/.test(n)), `${r.ileti} ${r.notlar.join(' ')}`); }
  on = await goster(u, cok); u.js(`resona.paketAl(${JSON.stringify(on.kimlik)})`).catch(() => {});
  const kl = klasoru(u, 'Bölüm 1'), medya = path.join(kl, 'medya'), kayitlar = kayitSayisi(kl); let ara = null;
  for (let i = 0; i < 400 && !ara; i++) { const d = fs.readdirSync(medya).find(a => a.startsWith('.paket-')); if (d && fs.readdirSync(path.join(medya, d)).length > 20) ara = d; else await bekle(20); }
  await u.oldur(); denet('program içe alırken öldürüldü', !!ara, ara ? `${fs.readdirSync(path.join(medya, ara)).length} dosya çıkmıştı` : 'ara klasör görülmedi');
  u = await Uygulama.ac(y('yonetmen')); await u.cagir('projeAc', (await u.k_('sonProjeler')).find(x => x.ad === 'Bölüm 1').kimlik); { const q = await proje(u); denet('öldürme sonrası proje eskisi gibi, ara klasör kalmaz', duz(q) === duz(p) && !araVar(kl) && kayitSayisi(kl) === kayitlar, `${q.alimlar.length} tekrar`); }
  on = await goster(u, cok); u.js(`resona.paketAl(${JSON.stringify(on.kimlik)})`).catch(() => {}); let tasinan = 0; for (const t = Date.now(); Date.now() - t < 60000 && (tasinan = kayitSayisi(kl) - kayitlar) < 150;) await bekle(1);
  await u.oldur(); tasinan = kayitSayisi(kl) - kayitlar; denet('program taşırken öldürüldü', tasinan >= 150 && tasinan < N, `${tasinan} dosya taşınmıştı`);
  u = await Uygulama.ac(y('yonetmen')); await u.cagir('projeAc', (await u.k_('sonProjeler')).find(x => x.ad === 'Bölüm 1').kimlik); { const q = await proje(u); denet('taşınmış sahipsiz dosyalar silinir, proje ve kayıtları durur', duz(q) === duz(p) && kayitSayisi(kl) === kayitlar && !araVar(kl) && [...hamlar(q).values()].every(m => fs.existsSync(path.join(kl, m.konum.yol))), `${kayitSayisi(kl)} / ${kayitlar}`); }
  on = await goster(u, cok); { const t = Date.now(), r = await al(u, on), q = await proje(u); denet('aynı paket sonra tam eklenir, ara klasör temizlenir', q.alimlar.length === 8 + N && kayitSayisi(kl) === kayitlar + N && !fs.readdirSync(medya).some(a => a.startsWith('.paket-')) && duz(q.klipler) === duz(p.klipler), `${r.ileti} ${Date.now() - t} ms`); }

  { const v = y('yollu.mp4'); ff('-i', film.mp4, '-c', 'copy', '-metadata', 'comment=D:\\Dublaj\\Biri\\kurgu.prproj', v); await u.cagir('yeniProje', 'Yollu'); await u.dosyaEkle('video', v); await u.dosyaEkle('srt', srt); const h = y('paketler', 'yollu.resonapaket'), s = await paketle(u, 'gidisPaketi', { kisi: 'Ayşe', karakterler: [], video: true }, h);
    denet('videonun içindeki klasör yolu söylenir, video değişmez', s.notlar.length === 1 && /klasör yolu yazılı/.test(s.notlar[0]) && (await manifest(h)).video.sha256 === sha(v), s.notlar.join(' ')); denet('videosuz pakette not yok', !(await paketle(u, 'gidisPaketi', { kisi: 'Ayşe', karakterler: [], video: false }, h)).notlar.length); await u.cagir('projeKapat'); }

  { const gm = await manifest(g1), buyuk = y('paketler', 'buyuk.resonapaket'), parca = Buffer.alloc(4 << 20), n = 200, kok = path.join(y('kopya'), 'projeler'), boy = () => { try { const m = path.join(kok, 'Buyuk', 'medya'), a = path.join(m, fs.readdirSync(m).find(x => x.startsWith('.paket-'))); return fs.statSync(path.join(a, fs.readdirSync(a)[0])).size; } catch { return 0; } }, bekleBoy = async () => { for (const t = Date.now(); Date.now() - t < 20000 && boy() < 16e6;) await bekle(1); return boy(); };
    await paketYap(buyuk, { ...gm, id: randomUUID(), proje: { ...gm.proje, id: randomUUID(), ad: 'Buyuk' }, video: { ...gm.video, yol: 'video/b.mp4', boy: n * parca.length } }, [['video/b.mp4', (function* () { for (let i = 0; i < n; i++) yield parca; })(), n * parca.length]]);
    e = await Uygulama.ac(y('kopya')); await e.cagir('yeniProje', 'Bos'); on = await goster(e, buyuk); e.js(`resona.paketAl(${JSON.stringify(on.kimlik)})`).catch(() => {}); const cikan = await bekleBoy(); await e.kapat();
    denet('kurulum sürerken kapatınca boş proje kalmaz, kullanıcının boş projesi durur', cikan > 0 && cikan < n * parca.length && fs.readdirSync(kok).join() === 'Bos', `${Math.round(cikan / 1e6)} MB çıkmıştı, ${fs.readdirSync(kok).join()}`);
    e = await Uygulama.ac(y('kopya')); on = await goster(e, buyuk, 'ac'); e.js(`resona.paketAl(${JSON.stringify(on.kimlik)})`).catch(() => {}); await bekleBoy(); await e.oldur(); const kalan = boy(); fs.rmSync(buyuk);
    e = await Uygulama.ac(y('kopya')); await e.cagir('projeAc', (await e.k_('sonProjeler')).find(x => x.ad === 'Buyuk').kimlik); denet('kurulum sürerken ölünce yarım video ilk açılışta silinir', kalan > 0 && !araVar(path.join(kok, 'Buyuk')), `${Math.round(kalan / 1e6)} MB kalmıştı`); }

  for (const [ad, x] of [['yönetmen', u], ['oyuncu', o], ['üçüncü', c], ['kopya', e]]) { denet(`${ad} konsolu temiz`, !x.konsol.length, x.konsol.join(' | ').slice(0, 600)); const kirli = /Yakalanmayan|TypeError|ReferenceError|IPC hatası/.exec(x.cikti); denet(`${ad} ana süreç günlüğü temiz`, !kirli, kirli ? x.cikti.slice(-1200) : ''); }
} catch (e) { denet('akış', false, `${e.stack}\n${(u?.cikti ?? '').slice(-1200)}\n${(o?.cikti ?? '').slice(-1200)}`); } finally { await Promise.all([u, o, c, e].map(x => x?.kapat())); }
bitir();
if (!process.exitCode) fs.rmSync(k, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
