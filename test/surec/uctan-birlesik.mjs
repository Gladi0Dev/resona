import fs from 'node:fs';
import path from 'node:path';
import { bekle, bitir, denet, KOK, klasorAc, wavOku } from './ana-ortak.mjs';
import { filmUret, Kullanici, O, sha, srtUret } from './kullanici.mjs';
import { ozetler, probe } from './video-ortak.mjs';

const k = klasorAc('birlesik'), y = a => path.join(k, a), EN = Number(process.env.EN ?? 1366), BOY = Number(process.env.BOY ?? 768), ASIO = 'sahte:ad=NT1;kanal=2;tur=18';
const film = filmUret(k, { hiz: '24' }), srt = srtUret(k, [[4, 6, 'Ayşe: Kapıyı kim açtı?'], [8, 10, 'Can: Ben açtım, rüzgâr vardı.'], [12, 14, 'Ayşe: Peki.']]);
const u = await Kullanici.ac(k, { en: EN, boy: BOY, aygit: path.join(KOK, 'dist/yerel/sinama/resona-aygit.exe'), ortam: { RESONA_ASIO_LISTE: `NT1|${ASIO.slice(6)}` } });
const resim = async ad => { if (process.env.RESIM) await u.resim(path.join(process.env.RESIM, `b-${EN}-${ad}.png`)); };
const S = '(__o.filter(o => o.t === "ses").at(-1).ses)', temiz = () => u.js('__o = __o.filter(o => o.t !== "aktar" && o.t !== "saat"); true'), bitti = () => u.kadar('__o.find(o => o.t === "aktar" && o.bitti)', 60000);
const pencere = () => u.js(`(() => { const d = document.querySelector('dialog'), r = d.getBoundingClientRect(), a = d.querySelector('footer .asil, footer button:last-child').getBoundingClientRect(); return { ekranda: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, kayar: d.scrollHeight - d.clientHeight, dugme: a.bottom <= innerHeight, tasan: [...d.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && !e.classList.contains('kirp')).map(e => e.className || e.tagName) }; })()`);
const sigar = async ad => { const p = await pencere(); denet(`${ad}: pencere ekrana sığar, yazı taşmaz`, p.ekranda && p.dugme && p.kayar <= 0 && !p.tasan.length, JSON.stringify(p)); };
const tur = async t => { await u.tikla(`dialog .yan [value="${t}"]`); await bekle(80); };
try {
  await u.tikla('.acAd input'); await u.tus('ctrl+a'); await u.yaz('Birleşik'); u.sec(film.mp4); await u.tikla(/^Video seç$/);
  await u.projede(q => q.videolar.length === 1 && q.klipler.length === 1, 'video', 60000); await u.dosyaEkle('srt', srt); await u.projede(q => q.replikler.length === 3, 'altyazı'); await u.hazir();
  await u.cagir('girisSec', ASIO, 'asio'); await u.kadar(`${S}.asio && ${S}.hazir`); await u.cagir('girisKanal', [0, 1]); await u.kadar(`${S}.girisKanallar.join() === "0,1" && ${S}.hazir`);
  await u.kadar('document.querySelector("video")?.readyState >= 2'); await u.tikla('.replik'); await bekle(400); await resim('kayit');
  { const g = await u.js('(() => { const d = document.querySelector(".tasima"), l = [...d.querySelectorAll("button")].filter(b => b.offsetWidth); return { tasan: d.scrollWidth > d.clientWidth + 1, kesik: l.filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent), ust: l.some((a, i) => l.slice(i + 1).some(b => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return p.right > q.left + 1 && q.right > p.left + 1 && p.bottom > q.top + 1 && q.bottom > p.top + 1; })) }; })()'); denet('alt çubukta düğmeler sığar, üst üste binmez', !g.tasan && !g.kesik.length && !g.ust, JSON.stringify(g)); }

  await u.tus('d'); await u.tikla(/^Prova$/); await u.kadar('document.querySelector(".kayitYazi b")?.textContent === "PROVA"', 8000); await resim('prova-dongu');
  fs.writeFileSync(u.kaydetKancasi, y('provada.wav')); await temiz(); await u.cagir('wavAktar', 32); let o = await bitti();
  denet('prova sürerken alınan WAV provayı bitirir', o.dosyaAdi === 'provada.wav' && !await u.js('!!document.querySelector(".kayitYazi")'));
  await u.wavAl(32, y('duz.wav')); denet('provadaki susturma dosyaya girmez', sha(y('provada.wav')) === sha(y('duz.wav')));
  await u.tus('d');

  const { p, alim } = await u.kaydet(1200), m = p.medya.find(x => x.id === alim.hamMedya), ham = path.join(u.klasoru(), ...m.konum.yol.split('/')), ozet = sha(ham);
  { const w = wavOku(ham); let ters = 0; for (let i = 0; i < w.kare; i++) if (w.v[2 * i] !== -w.v[2 * i + 1]) ters++; denet('ASIO ile stereo kayıt, üç bip açıkken', w.kanal === 2 && w.kare > O && ters === 0, `${w.kare} kare, ${ters} hata`); }
  await u.tikla(/^2Düzelt$/); await bekle(400); await resim('duzelt');

  await u.tikla(/^4Dışa aktar$/); await bekle(150); await resim('aktar-video'); await sigar('bitmiş video');
  denet('dört seçenek tek pencerede, bitmiş video hazır seçili', await u.js('[...document.querySelectorAll("dialog .yan label")].map(e => e.textContent.slice(0, 11) + e.classList.contains("secili")).join("|")') === 'Bitmiş videtrue|Yalnız sesMfalse|İzleri ayırfalse|Audition prfalse');
  fs.writeFileSync(u.kaydetKancasi, y('bitmis.mp4')); await temiz(); await u.tikla(/^Videoyu al$/); o = await bitti(); await bekle(100); await resim('video-hazir'); await sigar('video hazır');
  denet('bitmiş video: görüntü aynı, ses AAC', o.dosyaAdi === 'bitmis.mp4' && ozetler(film.mp4, '0:v:0') === ozetler(y('bitmis.mp4'), '0:v:0') && probe(y('bitmis.mp4')).streams.some(x => x.codec_name === 'aac'), o.ileti ?? '');
  await tur('wav'); denet('tür değişince eski sonuç kalkar', !await u.js('!!document.querySelector(".sonuc")')); await resim('aktar-wav'); await sigar('yalnız ses');
  await tur('izler'); await resim('aktar-izler'); await sigar('izleri ayır');
  await u.tikla('dialog .orta label:nth-of-type(2)'); await temiz(); await u.tikla(/^Ayır$/); o = await bitti(); await bekle(100); await resim('izler-hazir'); await sigar('izler hazır');
  { const f = path.join(u.klasoru(), o.klasorAdi), d = fs.readdirSync(f), w = wavOku(path.join(f, d.find(x => x.includes('Ayşe')))), h = wavOku(ham), kl = p.klipler.find(x => x.kaynak.tur === 'belge' && x.kaynak.belge === alim.belge); let fark = 0; for (let i = 0; i < kl.uzunluk * 2; i++) if (w.v[kl.bas * 2 + i] !== h.v[kl.icerikBas * 2 + i]) fark++; denet('ham ayırma: ASIO stereo kaydı iki kanalıyla, örneği örneğine aynı', w.kanal === 2 && fark === 0, `${d.length} dosya, ${fark} fark`); }

  await u.js('__o = __o.filter(o => o.t !== "aktar"); (() => { window.__ayir = resona.izleriAyir({ islenmis: true, bit: 32, izler: ' + JSON.stringify(p.izler.map(z => z.id)) + ' }); window.__kayit = resona.kayitBasla(null, 0, 0, null); window.__iki = resona.videoAktar(); })(); true');
  const [r1, r2] = [await u.js('__kayit'), await u.js('__iki')]; denet('izler yazılırken kayıt ve ikinci aktarma başlamaz', r1.kod === 'mesgul' && /^İzler yazılıyor/.test(r1.ileti) && r2.kod === 'mesgul', `${r1.ileti} ${r2.ileti}`); await bitti();
  await u.tikla('dialog [aria-label="Kapat"]'); await bekle(80);
  denet('ham kayıt hiç değişmedi', sha(ham) === ozet);
  const klasorler = () => fs.readdirSync(u.klasoru()).filter(x => x.includes('izler')).length, once = klasorler();
  fs.writeFileSync(u.soruKancasi, '1'); await u.js('(() => { window.__a = resona.izleriAyir({ islenmis: true, bit: 32, izler: ' + JSON.stringify(p.izler.map(z => z.id)) + ' }); window.__k = resona.projeKapat(); })(); true'); await u.js('__k'); await bekle(200);
  denet('ayırırken projeyi kapatıp vazgeçince yarım klasör kalmaz', (await u.durum()).proje === null && [once, once + 1].includes(klasorler()) && !fs.readdirSync(u.klasoru(), { recursive: true }).some(x => String(x).endsWith('.yarim')));
  denet('konsolda ve ana süreçte hata yok', !u.konsol.length && !/Yakalanmayan|yetişemedi|IPC hatası|TypeError/.test(u.cikti), u.konsol.join(' | '));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-1500)}`); await resim('hata').catch(() => {}); }
await u.kapat();
fs.rmSync(k, { recursive: true, force: true });
bitir();
