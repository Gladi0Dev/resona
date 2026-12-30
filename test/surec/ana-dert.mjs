import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Depo } from '../../src/cekirdek/depo.ts';
import { islenmisBelgeKur, islenmisKoy } from '../../src/cekirdek/guzellestir.ts';
import { PLAN_SURUMU } from '../../src/cekirdek/guzelPlan.ts';
import { ornekKodla, wavBasligiYaz } from '../../src/cekirdek/wav.ts';
import { kirp, konusma, oda } from '../isci/konusma.ts';
import { bitir, denet, klasorAc, Uygulama, wavOku } from './ana-ortak.mjs';

const k = klasorAc('dert'), sha = y => createHash('sha256').update(fs.readFileSync(y)).digest('hex'), klasor = path.join(k, 'projeler', 'Dert');
const f32 = (x, oran = 48000) => { const b = new Uint8Array(x.length * 4); ornekKodla(x, 'f32', b); return Buffer.concat([wavBasligiYaz({ oran, kanal: 1, kare: x.length, depo: 'f32' }), b]); }, wavYaz = (ad, x, oran) => { const y = path.join(k, `${ad}.wav`); fs.writeFileSync(y, f32(x, oran)); return y; };
const telefon = hz => hz < 350 ? -25 : hz < 700 ? -8 : hz < 1400 ? 7 : hz > 3800 ? -45 : 0, S = [
  ['teneke', 'egri-eq', konusma(12, { renk: telefon })], ['banyo', 'yanki-azalt', oda(konusma(12), 0.8)], ['vizilti', 'tini-centik', konusma(12, { f0: 120, otme: { hz: 118.7, genlik: 0.003 } })], ['yilan', 's-yumusat', konusma(12, { s: 1.8 })], ['kirmizi', 'kirpik-onar', kirp(konusma(12, { duzey: 0.4 }), 0.6)]];

let u = await Uygulama.ac(k);
await u.cagir('yeniProje', 'Dert');
for (const [d, , x] of S) await u.dosyaEkle('ses', wavYaz(d, x));
await u.dosyaEkle('ses', wavYaz('temiz', konusma(12)));
await u.dosyaEkle('ses', wavYaz('tavanda', kirp(konusma(12, { duzey: 0.4 }), 0.6).map(v => v / 0.6)));
await u.dosyaEkle('ses', wavYaz('boguk', konusma(12, { renk: hz => hz > 2500 ? -18 : 0 })));
await u.dosyaEkle('ses', wavYaz('ezik', kirp(konusma(40, { duzey: 0.4 }), 0.12)));
await u.dosyaEkle('ses', wavYaz('uzun441', konusma(300, { oran: 44100, renk: telefon }), 44100));
await u.hazir();
const p0 = (await u.durum()).proje, klip = ad => p0.klipler.find(x => x.ad === ad).id, hamlar = p0.medya.map(m => path.join(klasor, m.konum.yol)), ozetler = hamlar.map(sha);
const calis = async (l, a) => { const is = await u.cagir('guzellestir', l, a); return u.kadar(`__o.find(o => o.t === "guzel" && o.is === ${JSON.stringify(is)} && o.bitti)`, 60000); };
const islenen = async ad => { const p = (await u.durum()).proje, x = p.klipler.find(z => z.id === klip(ad)), b = p.belgeler.find(z => z.id === x.ekler?.['resona.guzellestir']?.belge); return b ? p.medya.find(m => m.id === b.kanallar[0][0].medya) : null; };
for (const [d, adim] of S) {
  const o = await u.cagir('sesimiDinle', [klip(d)]);
  denet(`Sesimi dinle ${d} derdini bulur`, o.emin && o.dertler.join() === d, o.ileti);
  const b = await calis([klip(d)], { dertler: [d], guc: 50, duzey: true }), m = await islenen(d);
  denet(`${d}: işlenir, adımı çalışır, düzey tutar`, !b.ileti && !!m && m.uretim.param.adimlar.some(a => a.efekt === adim) && Math.abs(m.uretim.param.lufs - 3 + 23) < 1, b.ileti ?? `${m.uretim.param.adimlar.map(a => a.efekt).join(' ')}, ${m.uretim.param.lufs.toFixed(1)}`);
  denet(`${d}: yeni dosya float32, özeti doğru`, m.ses.depo === 'f32' && sha(path.join(klasor, m.konum.yol)) === m.sha256);
}
const temiz = await u.cagir('sesimiDinle', [klip('temiz')]);
denet('temiz seste dert uydurmaz', temiz.emin && !temiz.dertler.length, temiz.ileti);
const bos = await calis([klip('temiz')], { dertler: ['banyo', 'vizilti', 'kirmizi'], guc: 100, duzey: false });
denet('olmayan derdi işlemez, nedenini söyler', !bos.ileti && ['yankı bulunamadı', 'ses bulunamadı', 'yer bulunamadı'].every(x => bos.notlar?.join(' ').includes(x)), bos.notlar?.join(' | '));
const KISMA = 'tepeler sığsın diye', kirik = { dertler: ['kirmizi'], guc: 50, duzey: false };
for (const ad of ['düzey kapalıyken onarılan ses sabit kısılır ve söylenir', 'aynı sonuç yeniden kullanılınca da söylenir']) { const o = await calis([klip('tavanda')], kirik), m = await islenen('tavanda'); denet(ad, !o.ileti && !!o.notlar?.join(' ').includes(KISMA) && m.uretim.param.kismaDb > 1 && m.uretim.param.kismaDb < 7.1, `${m?.uretim.param.kismaDb?.toFixed(1)} dB, ${o.notlar?.join(' | ')}`); }
const parlak = await calis([klip('boguk')], { dertler: ['teneke'], guc: 100, duzey: true });
denet('ince sesler çok yükselince söylenir', !parlak.ileti && !!parlak.notlar?.join(' ').includes('öne çıkmış olabilir'), parlak.notlar?.join(' | '));
const k441 = await u.cagir('sesimiDinle', [klip('uzun441')]);
denet('44,1 kHz uzun kayıtta dar mikrofon bulunur', k441.emin && k441.dertler.join() === 'teneke', k441.ileti);
const ezik = await u.cagir('guzellestir', [klip('ezik')], kirik), yurudu = await u.kadar(`(l => l.length > 5 && l.at(-1).oran > 0.25)(__o.filter(o => o.t === "guzel" && o.is === ${JSON.stringify(ezik)}))`, 60000), t0 = Date.now();
await u.cagir('guzelVazgec', ezik);
const son = await u.kadar(`__o.find(o => o.t === "guzel" && o.is === ${JSON.stringify(ezik)} && o.bitti)`, 10000);
denet('uzun onarımda ilerleme yürür, Vazgeç hemen işler', yurudu && son.vazgecildi === true && Date.now() - t0 < 2000 && await islenen('ezik') === null, `${Date.now() - t0} ms`);
denet('ham dosyalar değişmedi', hamlar.every((y, i) => sha(y) === ozetler[i]));
await u.kapat();

const d = Depo.ac(klasor), x = d.proje.klipler.find(z => z.id === klip('temiz')), belge = d.proje.belgeler.find(b => b.id === x.kaynak.belge), ham = d.proje.medya.find(m => m.id === belge.kanallar[0][0].medya), id = randomUUID(), goreli = `medya/islenmis/${id}.wav`, eskiYol = path.join(klasor, goreli), eskiSes = f32(konusma(12).map(v => v * 0.5)), AYAR = { dertler: ['roket', 'iyi'], guc: 50, duzey: false };
fs.writeFileSync(eskiYol, eskiSes);
const eski = { ...ham, id, konum: { tur: 'proje', yol: goreli }, boy: eskiSes.length, sha256: sha(eskiYol), tur: 'islenmis', uretim: { islem: 'guzellestir', kaynaklar: [ham.id], param: { ...AYAR, duzeyDb: 0, lufsHam: -20, lufs: -26, adimlar: [{ efekt: 'klasik-suzgec', ayar: { tur: 0, yon: 1, derece: 2, frekans: 80 }, karisim: 1 }], surum: 2, ornek: null } } };
d.uygula(islenmisKoy(d.proje, [x.id], [{ hamBelge: belge.id, medya: eski, belge: islenmisBelgeKur(belge, eski) }], AYAR)); d.kapat();
const cozumYolu = path.join(klasor, 'onbellek', `${ham.id}.cozum`), yeniCozum = JSON.parse(fs.readFileSync(cozumYolu, 'utf8')), { tinilar: _t, sonum: _s, renk: _r, farkDb: _f, ...eskiCozum } = yeniCozum.cozum;
fs.writeFileSync(cozumYolu, JSON.stringify({ ...yeniCozum, surum: 1, cozum: eskiCozum }));

u = await Uygulama.ac(k);
await u.cagir('projeAc', (await u.k_('sonProjeler'))[0].kimlik);
await u.hazir();
denet('eski sürümün işlenmiş sesi geçerli kalır', (await islenen('temiz'))?.id === id && !(await u.durum()).eksikMedya?.length);
const yol = path.join(k, 'eski.wav'); await u.wavAl(32, yol);
denet('eski işlenmiş sesle dışa aktarılır', wavOku(yol).kare > 0);
const b = await calis([klip('temiz')], AYAR), m = await islenen('temiz');
denet('yeniden uygulayınca yeni tarifle yeni dosya olur, eskisi silinmez', !b.ileti && m.id !== id && m.uretim.param.surum === PLAN_SURUMU && sha(eskiYol) === eski.sha256, b.ileti ?? '');
denet('eski çözümleme yenilenir', JSON.parse(fs.readFileSync(cozumYolu, 'utf8')).surum === yeniCozum.surum);
denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
await u.kapat();
bitir();
