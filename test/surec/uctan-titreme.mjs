import path from 'node:path';
import { bekle, bitir, denet, klasorAc } from './ana-ortak.mjs';
import { Kullanici } from './kullanici.mjs';

const k = klasorAc('uctan-titreme'), u = await Kullanici.ac(k, { en: 1366, boy: 768, ortam: { SAHTE_ACILIS: '350', SAHTE_IKINCI: '1' } });
const resim = ad => process.env.RESIM ? u.resim(path.join(process.env.RESIM, `titreme-${ad}.png`)) : null;
const izle = () => u.js(`(() => { const p = document.querySelector('.giris'); window.__iz = []; window.__izle = true;
  const f = () => { if (!window.__izle) return; window.__iz.push({ yer: [...p.querySelectorAll('.alanlar > *, .alanlar select, .olcer')].map(e => { const r = e.getBoundingClientRect(); return e.className + Math.round(r.y) + 'x' + Math.round(r.height); }).join(' '), sec: [...p.querySelectorAll('select')].map(e => e.selectedOptions[0]?.textContent), soluk: [...p.querySelectorAll('select')].filter(e => e.disabled).length, not: p.querySelector('.not').textContent }); requestAnimationFrame(f); }; f(); return true; })()`);
const bitti = async () => { await u.js('window.__izle = false; true'); return JSON.parse(await u.js('JSON.stringify(window.__iz)')); };
const sec = (sira, deger) => u.js(`(() => { const e = document.querySelectorAll('.giris select')[${sira}]; const o = [...e.options].find(o => o.textContent.includes(${JSON.stringify(deger)})); if (!o) return [...e.options].map(o => o.textContent).join(); e.focus(); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(e, o.value); e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
const secimler = () => u.js('JSON.stringify([...document.querySelectorAll(".giris select")].map(e => [...e.options].map(o => o.textContent)))');
const farkli = l => [...new Set(l)].length;
try {
  await u.cagir('yeniProje', 'Titreme'); await u.hazir(); await bekle(500); await resim('once');
  const kanallar = JSON.parse(await secimler())[1], ilk = await u.js('document.querySelectorAll(".giris select")[1].selectedOptions[0].textContent'), oteki = kanallar.find(x => x !== ilk);
  for (const hedef of [oteki, ilk]) {
    await izle(); const y = await sec(1, hedef); await bekle(1300); const l = await bitti(), sonra = l.map(x => x.sec[1]);
    denet(`kanal “${hedef}” seçilince hiçbir satır oynamaz`, y === true && l.length > 20 && farkli(l.map(x => x.yer)) === 1, `${l.length} kare, ${farkli(l.map(x => x.yer))} düzen`);
    denet('seçim eskisine dönüp gelmez, alan solmaz', sonra.lastIndexOf(hedef === oteki ? ilk : oteki) <= sonra.indexOf(hedef) && sonra.at(-1) === hedef && l.every(x => !x.soluk), `${farkli(sonra)} değer, ${l.filter(x => x.soluk).length} soluk kare`);
    denet('kısa açılışta yazı değişmez', !l.some(x => /açılıyor/.test(x.not)));
  }
  await izle(); const m = await sec(0, 'ikinci'); await bekle(1300); const l = await bitti(), s = l.map(x => x.sec[0]);
  denet('mikrofon değişince satırlar yerinde kalır', m === true && farkli(l.map(x => x.yer)) === 1 && /ikinci/.test(s.at(-1)) && !s.slice(s.findIndex(x => /ikinci/.test(x))).some(x => !/ikinci/.test(x)), `${farkli(l.map(x => x.yer))} düzen, ${String(m)}`);
  await izle(); await sec(2, 'kulaklık'); await bekle(700); denet('kulaklık seçilince de', farkli((await bitti()).map(x => x.yer)) === 1); await resim('sonra');
  denet('konsol temiz', !u.konsol.length, u.konsol.join(' | '));
} catch (e) { denet('akış', false, `${e.stack}\n${u.cikti.slice(-800)}`); await resim('hata'); } finally { await u.kapat(); }
bitir();
