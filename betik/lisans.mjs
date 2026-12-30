import fs from 'node:fs';
import path from 'node:path';

const UYGUN = /^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|0BSD)$/;
const CIZGI = '='.repeat(78);

function paketi(dosya) {
  for (let k = path.dirname(dosya); k !== path.dirname(k); k = path.dirname(k)) {
    const y = path.join(k, 'package.json');
    if (!fs.existsSync(y)) continue;
    const p = JSON.parse(fs.readFileSync(y, 'utf8'));
    if (p.name && p.version) return { klasor: k, ...p };
  }
  throw new Error(`Paketi bulunamadı: ${dosya}`);
}

export function npmLisanslari(kok, moduller) {
  const l = new Map(), ekle = p => l.set(`${p.name} ${p.version}`, p), arac = ad => ekle(paketi(path.join(kok, 'node_modules', ad, 'package.json')));
  for (const m of moduller) {
    if (m.startsWith('\0rolldown/')) arac('rolldown');
    else if (m.startsWith('\0vite/')) arac('vite');
    else if (m.startsWith('\0')) throw new Error(`Kaynağı bilinmeyen modül: ${m.slice(1)}`);
    else ekle(paketi(path.resolve(kok, m)));
  }
  arac('esbuild');
  const parca = [...l.entries()].sort(([a], [b]) => a < b ? -1 : 1).map(([ad, p]) => {
    if (!UYGUN.test(p.license ?? '')) throw new Error(`${ad}: lisansı denetlenmemiş (${p.license}).`);
    const dosya = fs.readdirSync(p.klasor).find(d => /^licen[cs]e(\.(md|txt))?$/i.test(d));
    if (!dosya) throw new Error(`${ad}: lisans metni yok.`);
    return `${CIZGI}\n${ad} (${p.license})\n${CIZGI}\n\n${fs.readFileSync(path.join(p.klasor, dosya), 'utf8').replaceAll('\r\n', '\n').trim()}\n`;
  });
  return `Resona'nın paketlenmiş kodunda bulunan npm kodları ve derleme araçlarının koda eklediği yardımcı parçalar.\nBu liste paketlenirken kodun içinden çıkarılır.\n\n${[...l.keys()].sort().join('\n')}\n\n${parca.join('\n')}`;
}

export const electronMetni = s => `Resona şu hazır parçalarla dağıtılır:

Electron ${s.electron} (MIT): LICENSE.electron.txt
  Kaynak: https://github.com/electron/electron/tree/v${s.electron}
Chromium ${s.chrome} ve içindeki parçalar: LICENSES.chromium.html
  Kaynak: https://chromium.googlesource.com/chromium/src/+/refs/tags/${s.chrome}
Node.js ${s.node} (MIT)
  Kaynak: https://github.com/nodejs/node/tree/v${s.node}

FFmpeg (ffmpeg.dll)
  Lisans: GNU LGPL 2.1 ya da sonrası. Metni LGPL-2.1.txt dosyasındadır.
  Kaynak: https://chromium.googlesource.com/chromium/third_party/ffmpeg
  Bu sürümde kullanılan kesin değişiklik Chromium'un DEPS dosyasında yazar:
  https://chromium.googlesource.com/chromium/src/+/refs/tags/${s.chrome}/DEPS
  Resona bu dosyayı Electron'un dağıttığı gibi, değiştirmeden taşır. Ayrı bir DLL'dir;
  aynı arayüzü sunan kendi derlemenle değiştirebilirsin.
`;

export const kaynakMetni = ({ surum, commit, kirli, adres, ucretsiz }) => `Resona ${surum}

${ucretsiz}

Resona GNU GPL 3.0 ile dağıtılır. Metni programın klasöründeki LICENSE dosyasındadır.
Bu sürümün tam kaynak kodu:
  ${adres}
  Etiket: v${surum}
  Commit: ${commit}${kirli ? '\n  Bu paket commit edilmemiş değişikliklerle yapıldı; yayımlanmak için değildir.' : ''}

Derleme betikleri aynı depodadır: npm ci, npm run paket.
`;
