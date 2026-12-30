import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, klasorAc, wavOku } from './ana-ortak.mjs';
import { ff, Kullanici, O, sha, srtUret } from './kullanici.mjs';

const k = klasorAc('ayir'), y = a => path.join(k, a), dokum = y('dokum.bin'), hedef = y('hedef.txt'), P = path.join(k, 'projeler', 'Ayır'), EN = Number(process.env.EN ?? 1440), BOY = Number(process.env.BOY ?? 900);
ff('-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=12', '-c:a', 'pcm_f32le', y('zemin.wav'));
for (let i = 1; i <= 24; i++) ff('-f', 'lavfi', '-i', `sine=f=${200 + i * 20}:r=48000:d=${i % 4 + 1}`, '-c:a', 'pcm_s24le', y(`Ses ${i}.wav`));
fs.writeFileSync(hedef, k);
const srt = srtUret(k, [[4, 5, 'Ayşe: Bir.'], [7, 8, 'Can: İki.']]), dolu = v => { let n = 0; for (const x of v) if (Math.abs(x) > 1e-4) n++; return n; };
const guc = (v, bas, n, f) => { let c = 0, s = 0; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * f * i / O; c += (v[bas + i] ?? 0) * Math.cos(a); s += (v[bas + i] ?? 0) * Math.sin(a); } return 2 * Math.hypot(c, s) / n; };
const bipSay = v => { let n = 0, ses = false; for (let i = 0; i + 960 < v.length; i += 240) { const g = guc(v, i, 960, 1000); if (!ses && g > 0.05) { n++; ses = true; } else if (g < 0.02) ses = false; } return n; };
const duyulan = bas => { const b = fs.readFileSync(dokum).subarray(bas), v = new Float32Array(b.length / 16 | 0), yer = new Float64Array(v.length); for (let i = 0; i < v.length; i++) { yer[i] = b.readDoubleLE(i * 16); v[i] = b.readFloatLE(i * 16 + 8); } return { v, yer }; };
const u = await Kullanici.ac(k, { en: EN, boy: BOY, ortam: { SAHTE_DOKUM: dokum, SAHTE_DUYAR: '1', RESONA_SINAMA_KLASOR: hedef } });
const yazi = sec => u.js(`document.querySelector(${JSON.stringify(sec)})?.textContent ?? ''`), sifirla = () => u.js('__o = __o.filter(o => o.t === "durum" || o.t === "ses"); true'), saatler = () => u.js('__o.filter(o => o.t === "saat" && o.caliyor)'), boyu = () => fs.statSync(dokum).size;
const sayac = async () => { const m = /(\d+):(\d+):(\d+),(\d+)/.exec(await yazi('#sayac')); return (+m[1] * 60 + +m[2]) * 60 + +m[3] + +m[4] / 1000; };
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `ayir-${EN}-${ad}.png`)) : null;
const calindi = () => u.kadar('__o.some(o => o.t === "saat" && o.caliyor)');
try {
  await u.cagir('yeniProje', 'Ayır'); await u.hazir();
  await u.dosyaEkle('ses', y('zemin.wav')); await u.dosyaEkle('srt', srt);
  let p = await u.projede(q => q.replikler.length === 2 && q.klipler.length === 1, 'kurulum'); const [r1, r2] = p.replikler;
  await u.kadar('document.querySelectorAll(".replik").length === 2');
  await u.tikla('.replik'); await bekle(100);

  await u.tikla('[aria-label="Döngü"]'); await bekle(80); await resim('dongu');
  denet('döngü bölümü şeritte görünür', await u.js('!document.querySelector(".ssBolge").hidden'));
  await sifirla(); await u.tus('Space'); await calindi(); await bekle(3900);
  let l = await saatler(), a = r1.giris - 0.3 * O, b = r1.cikis + 0.3 * O, sarma = l.filter((o, i) => i && o.konum < l[i - 1].konum).length;
  denet('döngü: imleç bölümde kalır, başa sarar', sarma >= 2 && l.every(o => o.konum >= a - 1 && o.konum < b + 1), `${sarma} sarma`);
  const s0 = await sayac(); denet('döngüde sayaç bölümün içinde', s0 >= a / O - 0.01 && s0 <= b / O + 0.01, String(s0));
  await u.tus('Space'); await bekle(120); await u.tus('d'); await bekle(60);
  denet('D döngüyü kapatır', await u.js('document.querySelector("[aria-label=Döngü]").getAttribute("aria-pressed") === "false" && document.querySelector(".ssBolge").hidden'));
  { const s = await u.kutu('.ssYakin'); await u.fare('mouseMoved', s.x + s.en * 0.2, s.oy); await u.fare('mousePressed', s.x + s.en * 0.2, s.oy, { button: 'left', buttons: 1, clickCount: 1, modifiers: 8 });
    for (let i = 1; i <= 8; i++) { await u.fare('mouseMoved', s.x + s.en * (0.2 + 0.02 * i), s.oy, { button: 'left', buttons: 1, modifiers: 8 }); await bekle(15); }
    await u.fare('mouseReleased', s.x + s.en * 0.36, s.oy, { button: 'left', clickCount: 1, modifiers: 8 }); await bekle(80);
    denet('Shift ile şeritte çizilen bölüm döngü olur', await u.js('document.querySelector("[aria-label=Döngü]").getAttribute("aria-pressed") === "true"') && Math.abs((await u.kutu('.ssBolge')).en - s.en * 0.16) < 4); await u.tus('d'); }

  await u.tikla('.replik'); await bekle(80); await sifirla();
  const once = (await u.durum()).surum, kayitlar = () => fs.existsSync(path.join(P, 'medya', 'kayit')) ? fs.readdirSync(path.join(P, 'medya', 'kayit')).length : 0, n0 = kayitlar(), d0 = boyu();
  await u.tikla(/^Prova$/); await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "PROVA"', 8000); await resim('prova'); await bekle(900); await u.tus('Space'); await bekle(250);
  { const o = await u.olaylar('kayit'), v = duyulan(d0); denet('prova: 3, 2, 1, sonra PROVA', JSON.stringify(o.map(x => [x.prova, x.kalanSn])) === '[[true,3],[true,2],[true,1],[true,0]]', JSON.stringify(o.map(x => x.kalanSn))); denet('provada üç bip duyulur', bipSay(v.v) === 3, String(bipSay(v.v))); }
  denet('prova hiçbir şey kaydetmez, projeyi değiştirmez', kayitlar() === n0 && (await u.durum()).surum === once && (await u.p()).alimlar.length === 0);
  denet('prova bitince imleç repliğin başında, düğme eski hâlinde', Math.abs(await sayac() - 4) < 0.002 && !await u.js('!!document.querySelector(".kayitYazi")') && await u.js('document.querySelector(".provaD").getAttribute("aria-pressed") === "false"'));

  const ham = alim => { const m = p.medya.find(x => x.id === alim.hamMedya); return wavOku(path.join(P, ...m.konum.yol.split('/'))).v; };
  let d1 = boyu(), s = await u.kaydet(900); p = s.p;
  { const kl = p.klipler.find(x => x.kaynak.tur === 'belge' && x.kaynak.belge === s.alim.belge), v = ham(s.alim).subarray(kl.icerikBas, kl.icerikBas + kl.uzunluk); denet('kayıtta üç bip duyulur, klibe girmez', bipSay(duyulan(d1).v) === 3 && bipSay(v) === 0, `${bipSay(duyulan(d1).v)} / ${bipSay(v)}`); }
  await u.tikla('.bipS input'); await bekle(60); d1 = boyu(); await u.tikla('.replik'); s = await u.kaydet(600); p = s.p; denet('bip kapalıyken hiç bip yok, geri sayım sürer', bipSay(duyulan(d1).v) === 0); await u.tikla('.bipS input');

  await u.js('document.activeElement?.blur()'); await u.tikla('#sayac'); await u.kadar('document.activeElement?.id === "sayac"'); await u.yaz('5'); await u.tus('Enter'); await bekle(100);
  const hiz = async () => { const q = await saatler(), z = q.slice(-12); return (z.at(-1).konum - z[0].konum) / O / ((z.at(-1).anMs - z[0].anMs) / 1000); };
  await sifirla(); await u.tus('l'); await calindi(); await bekle(300); await u.tus('l'); await sifirla(); await calindi(); await bekle(600); let h = await hiz(); denet('L, L: ileri 2x', Math.abs(h - 2) < 0.05 && /İleri 2x/.test(await yazi('.kayitYazi')), h.toFixed(2));
  await u.tus('j'); await sifirla(); await calindi(); await bekle(500); h = await hiz(); denet('J: geri 1x', Math.abs(h + 1) < 0.05 && /Geri 1x/.test(await yazi('.kayitYazi')), h.toFixed(2));
  await u.tus('j'); await sifirla(); await calindi(); await bekle(450); h = await hiz(); const g0 = (await saatler())[0].konum; await u.tus('k'); await bekle(150);
  denet('J, J: geri 2x; K durdurur, imleç orada kalır', Math.abs(h + 2) < 0.1 && await sayac() < g0 / O && await u.js('!document.querySelector(".kayitYazi")'), `${h.toFixed(2)}, ${await sayac()}`);
  await u.tus('l'); await u.tus('l'); await u.tus('l'); await u.tus('l'); await u.kadar('__o.some(o => o.t === "saat" && o.hiz === 8)'); await u.kadar('!__o.filter(o => o.t === "saat").at(-1).caliyor', 6000); await bekle(200); denet('8x sonda kendi durur', Math.abs(await sayac() - 12) < 0.05, String(await sayac()));

  const kay = await u.kutu('.ssYakin'), sur = async () => { await bekle(250); await sifirla(); const d = boyu(); await u.surukle(kay.x + kay.en * 0.3, kay.oy, kay.x + kay.en * 0.36, kay.oy, 60); await bekle(300); return dolu(duyulan(d).v); };
  let ses = await sur(); denet('imleci sürüklerken ses duyulur, çalma sayılmaz', ses > O / 10 && !(await saatler()).length && await u.js('document.querySelector("[aria-label=Çal]") !== null'), `${ses} örnek`);
  await bekle(1700); { const d = boyu(); await bekle(300); denet('bırakınca çıkış kapanır', boyu() === d); await u.js('document.activeElement?.blur()'); await u.tus('ArrowRight'); await bekle(600); denet('kare adımı duyulur', dolu(duyulan(d).v) > 200); }
  await u.tikla(/^Dosya$/); await u.tikla(/^Sürüklerken ses$/); await bekle(1600); ses = await sur(); denet('ayar kapalıyken sessiz', ses === 0, String(ses));

  await u.tikla(/^2Düzelt$/); await bekle(300);
  { p = await u.p(); const c = await u.cizelge(), kl = p.klipler.find(x => x.kaynak.belge === s.alim.belge), z = p.klipler.find(x => x.uzunluk === 12 * O), sat = q => c.y(q); await u.tiklaYer(c.x(kl.bas + kl.uzunluk / 2), sat(kl)); await bekle(80); const ad = await yazi('.alimP .alimBas b');
    await u.tiklaYer(c.x(9 * O), c.cetvel); await bekle(100); denet('klip seçiliyken cetvele tıklayınca Tekrarlar aynı klipte kalır', ad.includes('Ayşe') && await yazi('.alimP .alimBas b') === ad && (await yazi('.ozellik .ozB b')) === ad, `${ad} / ${await yazi('.alimP .alimBas b')}`);
    await u.tikla(/^Tekrar 1: çizelgede bunu kullan|^Kullan$/); await bekle(300); denet('"Kullan"dan sonra seçim yeni klipte sürer', await yazi('.ozellik .ozB b') === ad && await yazi('.alimP .alimBas b') === ad);
    await u.tiklaYer(c.x(10 * O), sat(z)); await bekle(100); denet('müzik klibi seçilince eski replik görünmez', /tekrarı yok/.test(await yazi('.alimP'))); await resim('duzelt'); }

  for (let i = 1; i <= 24; i++) await u.dosyaEkle('ses', y(`Ses ${i}.wav`));
  p = await u.p(); const sesli = p.izler.filter(z => !z.sustur && p.klipler.some(q => q.iz === z.id)); await sifirla();
  await u.tikla(/^İzleri ayır$/); await bekle(150); await resim('ayir'); await u.tikla(/^Ayır$/);
  let o = await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 30000), kl = path.join(P, o.klasorAdi ?? ''), d = fs.readdirSync(kl);
  denet(`iki tıkla ${sesli.length} iz ${sesli.length} dosya`, sesli.length >= 25 && d.length === sesli.length && d.every(x => /^\d\d .+\.wav$/.test(x)) && o.klasorAdi === 'Ayır - izler', `${d.length} dosya, ${o.ileti ?? ''}`);
  denet('hepsi aynı uzunlukta', new Set(d.map(x => wavOku(path.join(kl, x)).kare)).size === 1); await resim('ayrildi');
  denet('bitince söylenir, klasör açma düğmesi çıkar', /dosya hazır: Ayır - izler/.test(await yazi('dialog .sonuc')) && await u.js('[...document.querySelectorAll("dialog .sonuc button")].length === 1'));
  await u.wavAl(32, y('miks.wav')); const izler = p.izler.filter(z => sesli.includes(z)).map(z => z.id), ozet = d.map(x => sha(path.join(kl, x)));
  const ayir = async (islenmis, bit) => { await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); await u.cagir('izleriAyir', { islenmis, bit, izler }); return u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 30000); };
  o = await ayir(true, 32); const kl2 = path.join(P, o.klasorAdi), m = wavOku(y('miks.wav')), t = new Float64Array(m.v.length);
  for (const x of fs.readdirSync(kl2)) { const w = wavOku(path.join(kl2, x)); for (let i = 0; i < w.kare; i++) { t[2 * i] += w.v[i * w.kanal]; t[2 * i + 1] += w.v[i * w.kanal + w.kanal - 1]; } }
  let fark = 0; for (let i = 0; i < t.length; i++) fark = Math.max(fark, Math.abs(t[i] - m.v[i])); denet('işlenmiş izlerin toplamı miks dosyasına eşit', fark < 1e-6 && m.v.length === t.length, fark.toExponential(1));
  denet('ikinci ayırma yeni klasöre yazar, ilki değişmez', o.klasorAdi === 'Ayır - izler 2' && d.every((x, i) => sha(path.join(kl, x)) === ozet[i]));
  o = await ayir(false, 32); { const i = p.izler.findIndex(z => z.ad === 'Ses 7'), kp = p.klipler.find(q => q.iz === p.izler[i].id), f = path.join(P, o.klasorAdi), w = wavOku(path.join(f, fs.readdirSync(f).find(x => x.includes('Ses 7')))), kay_ = wavOku(y('Ses 7.wav')); let x = 0; for (let n = 0; n < kay_.kare; n++) if (w.v[kp.bas + n] !== kay_.v[n]) x++; denet('ham dosya kaynağıyla örneği örneğine aynı', x === 0 && w.kanal === kay_.kanal); }
  await u.tikla('dialog footer .cizgili'); await u.kadar(`document.querySelector('dialog footer').textContent.includes(${JSON.stringify(path.basename(k))})`);
  await u.js('__o = __o.filter(o => o.t !== "aktar"); true'); await u.js(`(async () => { await resona.izleriAyir({ islenmis: true, bit: 32, izler: ${JSON.stringify(izler)} }); await resona.aktarVazgec(); })()`);
  o = await u.kadar('__o.find(o => o.t === "aktar" && o.bitti)'); denet('vazgeçince ne klasör ne yarım dosya kalır', o.vazgecildi === true && !fs.readdirSync(k).some(x => x.includes('izler')), JSON.stringify(o));
  denet('ayırma projeyi değiştirmez', JSON.stringify((await u.p()).klipler) === JSON.stringify(p.klipler));
  await u.tikla('dialog [aria-label="Kapat"]'); await bekle(100); await u.tikla(/^4Dışa aktar$/); await bekle(100); const turler = () => u.js('[...document.querySelectorAll("dialog .yan label")].map(e => e.querySelector("b").textContent + (e.classList.contains("secili") ? "*" : "")).join()');
  denet('videosuz projede dışa aktarma: önce yalnız ses, yanında izleri ayır', await turler() === 'Yalnız ses*,İzleri ayır,Audition projesi', await turler());
  await u.tikla('dialog .yan [value="izler"]'); await bekle(80); denet('aynı pencerede izlere geçilir', await turler() === 'Yalnız ses,İzleri ayır*,Audition projesi' && await u.js('document.querySelectorAll("dialog").length === 1 && document.querySelectorAll("dialog .izSec li").length') === p.izler.length && /^Yer: .*DeğiştirAyır$/.test(await yazi('dialog footer')));
  await u.tikla('dialog [aria-label="Kapat"]'); await bekle(100);
  denet('konsolda ve ana süreçte hata yok', !u.konsol.length && !/yetişemedi|IPC|hatası/.test(u.cikti), u.konsol.join(' | ') + (u.cikti.match(/.*(yetişemedi|IPC|hatası).*/g) ?? []).slice(0, 3).join(' | '));
} catch (e) { denet('betik sonuna kadar gitti', false, e.stack); if (process.env.RESIM) await u.resim(path.join(process.env.RESIM, 'ayir-hata.png')).catch(() => {}); }
await u.kapat();
bitir();
fs.rmSync(k, { recursive: true, force: true });
