import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { bekle, bitir, denet, klasorAc, Uygulama, wavOku, YEREL } from './ana-ortak.mjs';
import { sayac } from './kullanici.mjs';

const k = klasorAc('zincir-kayit'), O = 48000, SN = 14, IZ = 25, kare = O * SN;
const ef = (tur, param = {}) => ({ id: randomUUID(), tur, surum: 1, acik: true, karisim: 1, konum: 'faderOnce', param }), zincir = i => [ef('klasik-suzgec', { yon: 1, frekans: 60 }), ...(i % 5 ? [] : [ef('grafik-eq')]), ef('kompresor', { esik: -26 }), ef('limiter', { esik: -3, tavan: -3, diz: 0 })];
const wavYaz = (y, f) => { const v = Float32Array.from({ length: kare }, (_, i) => f(i)), b = new Uint8Array(kare * 4); ornekKodla(v, 'f32', b); fs.writeFileSync(y, Buffer.concat([wavBasligiYaz({ oran: O, kanal: 1, kare, depo: 'f32' }), b])); };
wavYaz(path.join(k, 'vurus.wav'), i => i % 24000 < 480 ? 0.7 * Math.sin(0.02 * (i % 24000) + 0.0006 * (i % 24000) ** 2) * Math.sin(Math.PI * (i % 24000) / 480) : 0);
wavYaz(path.join(k, 'ses.wav'), i => 0.02 * Math.sin(i * 0.021));

const u = await Uygulama.ac(k, { aygit: YEREL });
try {
  await u.cagir('yeniProje', 'Zincir kaydı'); await u.hazir();
  await u.dosyaEkle('ses', path.join(k, 'vurus.wav'));
  for (let i = 1; i < IZ; i++) { const y = path.join(k, `iz ${i}.wav`); fs.linkSync(path.join(k, 'ses.wav'), y); await u.dosyaEkle('ses', y); }
  const izler = [...new Set((await u.durum()).proje.klipler.map(x => x.iz))];
  const alan = async (id, ad, deger) => { const z = (await u.durum()).proje.izler.find(x => x.id === id); await u.cagir('uygula', { ad: 'Sınama', ileri: [{ tablo: 'izler', id, alan: ad, deger }], geri: [{ tablo: 'izler', id, alan: ad, deger: z[ad] }] }); };
  for (const [i, id] of izler.entries()) await alan(id, 'efektler', zincir(i));
  const kaydet = async is => {
    await u.js('__o = __o.filter(o => o.t !== "kayit"); true');
    await u.cagir('kayitBasla', null, O, 0); await u.kadar('__o.some(o => o.t === "kayit" && o.durum === "kayitta")');
    await is(); await u.cagir('kayitDur');
    const s = await u.kadar('__o.find(o => o.t === "kayit" && (o.durum === "bitti" || o.durum === "hata"))'), p = (await u.durum()).proje, a = p.alimlar.at(-1), m = p.medya.find(x => x.id === a.hamMedya), kl = p.klipler.find(x => x.kaynak.belge === a.belge);
    return { s, v: wavOku(path.join(k, 'projeler', 'Zincir kaydı', m.konum.yol)).kanalAl(0), duyulan: kl.bas - kl.icerikBas };
  };
  let ret = null;
  const bir = await kaydet(async () => { await bekle(1500); ret = await alan(izler[1], 'efektler', []).then(() => 'kabul', e => e.message); await bekle(4000); });
  const sy = sayac(bir.v);
  denet('kayıt sürerken efekt değişmez', /kayitta/.test(ret), ret);
  denet('25 zincirli iz çalarken kayıt kesintisiz', bir.s.durum === 'bitti' && sy.kopuk === 0 && bir.v.length > 4 * O, `${bir.v.length} örnek, ${sy.kopuk} kopukluk`);
  await u.cagir('geriAl');
  await u.cagir('girisSec', 'dongu', 'sahte');
  const iki = await kaydet(() => bekle(3500)), kaynak = wavOku(path.join(k, 'vurus.wav')).v;
  let en = -Infinity, kayma = 0;
  for (let x = -300; x <= 300; x++) { let t = 0; for (let i = 0; i < 2400; i++) { const n = 3 * O - 960 + i; t += kaynak[n] * (iki.v[n + x - iki.duyulan] ?? 0); } if (t > en) { en = t; kayma = x; } }
  denet('zincirli iz kulaklıkta tam yerinde duyulur (gecikme telafisi)', Math.abs(kayma) <= 2 && en > 1, `${kayma} örnek`);
  denet('eşlik kesilmedi', !/yetişmedi|yetişemedi/.test(u.cikti), u.cikti.split('\n').filter(s => /yetiş/.test(s)).join(' ') || '0 kare');
} catch (e) { denet('akış', false, e.stack + u.cikti.slice(-2000)); } finally { await u.kapat(); for (const d of fs.readdirSync(k, { recursive: true })) try { fs.chmodSync(path.join(k, d), 0o666); } catch {} fs.rmSync(k, { recursive: true, force: true }); }
bitir();
