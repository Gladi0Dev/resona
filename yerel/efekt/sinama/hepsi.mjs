import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEPO = path.resolve(KOK, '..', '..')
const MODUL = path.join(DEPO, 'node_modules')
const CIKTI = path.join(DEPO, 'dist', 'efekt')
const URUN = path.join(DEPO, 'dist', 'yerel', 'resona-efekt.node')
const KOPRU = path.join(DEPO, 'test', 'motor', 'efekt-kopru.ts')
const PARCALAR = ['derle', 'cpp', 'kaynak', 'yorum', 'node', 'electron', 'isci']
const denetim = process.argv.includes('--denetim')
const ayrinti = process.argv.includes('--ayrinti')
const secili = process.argv.slice(2).filter(a => !a.startsWith('--')).flatMap(a => a === 'kopru' ? ['node', 'electron', 'isci'] : [a])
const suzgec = process.argv.find(a => a.startsWith('--ad='))?.slice(5) ?? ''
const yabanci = secili.filter(a => !PARCALAR.includes(a))
if (yabanci.length) { console.error(`Boyle bir parca yok: ${yabanci.join(', ')} (var olanlar: ${PARCALAR.join(', ')}, kopru)`); process.exit(1) }
const kosar = p => !secili.length || secili.includes(p)
const yol = (...p) => path.join(KOK, ...p)
const bas = performance.now()
const ozet = []

const kos = (exe, arg, s = {}) => new Promise(c => {
  const p = spawn(exe, arg, { cwd: KOK, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...s })
  const parca = []
  p.stdout.on('data', d => parca.push(d)); p.stderr.on('data', d => parca.push(d))
  const saat = setTimeout(() => { parca.push(Buffer.from('\nSURE ASILDI\n')); p.kill() }, s.sure ?? 300000)
  p.on('error', e => { clearTimeout(saat); c({ kod: -1, cikti: String(e) }) })
  p.on('close', kod => { clearTimeout(saat); c({ kod, cikti: Buffer.concat(parca).toString('utf8') }) })
})
const yaz = (ad, tamam, metin, sure, cikti = '') => {
  ozet.push({ ad, tamam })
  console.log(`${tamam ? 'GECTI ' : 'KALDI '} ${ad}: ${metin} (${(sure / 1000).toFixed(1)} sn)`)
  if (!tamam || ayrinti) console.log(cikti.trimEnd().split('\n').slice(ayrinti ? 0 : -60).map(s => `    ${s}`).join('\n'))
}
const adim = async (parca, ad, f) => { if (!kosar(parca)) return; const t = performance.now(); const { tamam, metin, cikti } = await f(); yaz(ad, tamam, metin, performance.now() - t, cikti) }
const eksik = p => fs.existsSync(p) ? null : { tamam: false, metin: `${path.relative(DEPO, p)} yok; once "derle" parcasini kos`, cikti: '' }

const cppSina = klasor => async () => {
  const exe = path.join(CIKTI, klasor, 'sinama.exe')
  const yok = eksik(exe)
  if (yok) return yok
  const adlar = (await kos(exe, ['--liste'])).cikti.split(/\r?\n/).filter(Boolean)
  const sira = adlar.map((ad, i) => ({ ad, i })).filter(s => s.ad.includes(suzgec)).sort((a, b) => Number(b.ad.startsWith('genel')) - Number(a.ad.startsWith('genel')))
  const hepsi = sira.length
  let gecen = 0, denetimSayisi = 0, atlanan = 0, cikti = ''
  const kotu = []
  const isci = async () => {
    for (let s; (s = sira.shift());) {
      const r = await kos(exe, ['--sira', String(s.i)], { cwd: path.dirname(exe), sure: 600000 })
      const m = /1 sinama kostu, 0 kaldi; (\d+) denetim gecti, 0 kaldi/.exec(r.cikti)
      if (r.kod === 0 && m) { gecen++; denetimSayisi += Number(m[1]) } else kotu.push(`${s.ad} (cikis ${r.kod})`)
      for (const a of r.cikti.matchAll(/(\d+) sure nedeniyle atlandi/g)) atlanan += Number(a[1])
      if (ayrinti || r.kod !== 0) cikti += r.cikti
    }
  }
  await Promise.all([isci(), isci()])
  return { tamam: hepsi > 0 && !kotu.length, metin: `${gecen}/${hepsi} sinama, ${denetimSayisi} denetim${atlanan ? `, sure siniri yuzunden denenmeyen durum ${atlanan}` : ''}${kotu.length ? `, kalan: ${kotu.join('; ')}` : ''}`, cikti }
}

const kopru = (parca, ad, hazirla) => adim(parca, ad, async () => {
  const yok = eksik(URUN)
  if (yok) return yok
  const [exe, arg, s] = await hazirla()
  const r = await kos(exe, arg, s)
  const son = /^kopru \(.*$/m.exec(r.cikti)?.[0]
  return { tamam: r.kod === 0 && !!son && / 0 kaldi/.test(son), metin: son?.trim() ?? `cikis ${r.kod}`, cikti: r.cikti }
})

const electron = path.join(MODUL, 'electron', 'dist', 'electron.exe')
const paket = path.join(CIKTI, 'ara', 'kopru', 'sinama.mjs')
const paketle = async () => {
  const { buildSync } = await import(pathToFileURL(path.join(MODUL, 'esbuild', 'lib', 'main.js')).href).then(m => m.default ?? m)
  fs.mkdirSync(path.dirname(paket), { recursive: true })
  buildSync({ entryPoints: [KOPRU], outfile: paket, bundle: true, platform: 'node', format: 'esm', target: 'node24' })
}
const ortam = node => { const o = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }; if (!node) delete o.ELECTRON_RUN_AS_NODE; return { env: o } }

await adim('derle', 'derleme', async () => {
  const r = await kos(process.execPath, [yol('derle.mjs')], { sure: 600000 })
  if (r.kod === 0 && denetim) { const n = await kos(process.execPath, [yol('derle.mjs'), '--denetim'], { sure: 600000 }); return { tamam: n.kod === 0, metin: 'normal ve denetim', cikti: r.cikti + n.cikti } }
  return { tamam: r.kod === 0, metin: r.cikti.trim().split('\n').at(-1), cikti: r.cikti }
})
if (ozet.some(o => !o.tamam)) process.exit(1)

await adim('cpp', 'C++ sinamalari', cppSina(''))
if (denetim) await adim('cpp', 'C++ sinamalari, denetim derlemesi', cppSina('denetim'))

if (process.env.RESONA_AUDACITY) {
  await adim('kaynak', 'kaynak listesi', async () => {
    const r = await kos(process.execPath, [yol('derle.mjs'), '--kaynak'])
    return { tamam: r.kod === 0, metin: r.cikti.trim().split('\n').at(-1), cikti: r.cikti }
  })
} else if (kosar('kaynak')) console.log('ATLANDI kaynak listesi: RESONA_AUDACITY verilmedi')

await adim('yorum', 'kendi kodumuzda yorum satiri', async () => {
  const gez = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'asil' ? [] : gez(path.join(d, e.name))) : [path.join(d, e.name)])
  const dosyalar = [...['uyum', 'efekt', 'sinama', 'kopru'].flatMap(d => gez(yol(d))), yol('derle.mjs'), KOPRU, ...['efekt.ts', 'izZinciri.ts'].map(a => path.join(DEPO, 'src', 'motor', a))].filter(f => !/\.(json|md)$/.test(f))
  const bulunan = []
  for (const f of dosyalar) {
    const m = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, b => /Modified for Resona/.test(b) ? '' : b)
    m.split('\n').forEach((s, i) => { if (/^\s*(\/\/|\/\*)/.test(s) || /[;{})]\s+\/\/ /.test(s)) bulunan.push(`${path.relative(DEPO, f)}:${i + 1} ${s.trim().slice(0, 80)}`) })
  }
  return { tamam: !bulunan.length, metin: `${dosyalar.length} dosya, ${bulunan.length} yorum`, cikti: bulunan.join('\n') }
})

await kopru('node', 'kopru, Node', () => [process.execPath, [KOPRU, URUN]])
await kopru('electron', 'kopru, Electron (Node kipi)', async () => { await paketle(); return [electron, [paket, URUN], ortam(true)] })
await kopru('isci', 'kopru, Electron utilityProcess', async () => { await paketle(); return [electron, [yol('sinama', 'surec.mjs'), paket, URUN, path.join(path.dirname(paket), 'profil')], ortam(false)] })

const kotu = ozet.filter(o => !o.tamam)
console.log(`${ozet.length - kotu.length}/${ozet.length} adim gecti, toplam ${((performance.now() - bas) / 1000).toFixed(0)} sn`)
process.exit(kotu.length || !ozet.length ? 1 : 0)
