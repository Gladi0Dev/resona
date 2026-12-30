import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const KOK = path.dirname(fileURLToPath(import.meta.url))
const DEPO = path.resolve(KOK, '..', '..')
const CIKTI = path.join(DEPO, 'dist', 'efekt')
const ARA = path.join(CIKTI, 'ara')
const URET = path.join(ARA, 'uret')
const URUN = path.join(DEPO, 'dist', 'yerel', 'resona-efekt.node')
const AUDACITY = process.env.RESONA_AUDACITY ?? ''
const MSVC_YOK = 3
const secenekler = new Set(process.argv.slice(2).filter(a => a.startsWith('--')))
const adlar = process.argv.slice(2).filter(a => !a.startsWith('--'))
const taninan = new Set(['--denetim', '--sina', '--temiz', '--tara', '--kaynak', '--urun'])

const bitir = (m, kod = 1) => { console.error(m); process.exit(kod) }
for (const s of secenekler) if (!taninan.has(s)) bitir(`Bilinmeyen secenek: ${s}`)

const yol = (...p) => path.join(KOK, ...p)
const varMi = p => fs.existsSync(p)
const cppler = d => varMi(d) ? fs.readdirSync(d).filter(a => a.endsWith('.cpp')).sort().map(a => path.join(d, a)) : []
const gruplar = () => fs.readdirSync(yol('efekt'), { withFileTypes: true })
  .filter(d => d.isDirectory() && d.name !== 'temel').map(d => d.name).sort()

const grupOku = ad => {
  const d = yol('efekt', ad, 'grup.json')
  const g = varMi(d) ? JSON.parse(fs.readFileSync(d, 'utf8')) : {}
  return { audacity: g.audacity ?? [], sinamaAudacity: g.sinamaAudacity ?? [], degisen: g.degisen ?? {}, tasinan: g.tasinan ?? [], yalnizSinama: g.yalnizSinama === true }
}

const canliMi = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }

const kilitle = dizin => {
  fs.mkdirSync(dizin, { recursive: true })
  const k = path.join(dizin, 'kilit')
  for (let i = 0; i < 2; i++) {
    try {
      fs.writeFileSync(k, String(process.pid), { flag: 'wx' })
      process.on('exit', () => { try { fs.unlinkSync(k) } catch {} })
      return
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
      const pid = Number(fs.readFileSync(k, 'utf8'))
      if (pid && canliMi(pid)) bitir(`Bu hedef su an baska bir derlemede (PID ${pid}): ${dizin}`)
      try { fs.unlinkSync(k) } catch {}
    }
  }
  bitir(`Kilit alinamadi: ${k}`)
}

const OEM857 = { 0x80: 'Ç', 0x81: 'ü', 0x87: 'ç', 0x8d: 'ı', 0x94: 'ö', 0x98: 'İ', 0x99: 'Ö', 0x9a: 'Ü', 0x9e: 'Ş', 0x9f: 'ş', 0xa6: 'Ğ', 0xa7: 'ğ' }

const metinCoz = b => {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { return [...b].map(x => OEM857[x] ?? String.fromCharCode(x)).join('') }
}

const kos = (exe, arg, s = {}) => new Promise((coz, at) => {
  const c = spawn(exe, arg, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...s })
  const parca = []
  c.stdout.on('data', d => { parca.push(d); if (s.goster) process.stdout.write(d) })
  c.stderr.on('data', d => { parca.push(d); if (s.goster) process.stderr.write(d) })
  c.on('error', at)
  c.on('close', kod => coz({ kod, cikti: metinCoz(Buffer.concat(parca)) }))
})

const ortamAl = async () => {
  const kurucu = path.join(process.env['ProgramFiles(x86)'] ?? 'C:/Program Files (x86)', 'Microsoft Visual Studio', 'Installer')
  const vswhere = path.join(kurucu, 'vswhere.exe')
  if (!varMi(vswhere)) bitir('MSVC bulunamadi', MSVC_YOK)
  const { cikti } = await kos(vswhere, ['-latest', '-products', '*', '-requires',
    'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'])
  const vc = path.join(cikti.trim(), 'VC', 'Auxiliary', 'Build', 'vcvars64.bat')
  if (!varMi(vc)) bitir('MSVC bulunamadi', MSVC_YOK)
  const bat = path.join(ARA, `ortam-${process.pid}.bat`)
  fs.mkdirSync(ARA, { recursive: true })
  fs.writeFileSync(bat, `@echo off\r\nset "PATH=${kurucu};%PATH%"\r\ncall "${vc}" >nul || exit /b 1\r\nset\r\n`)
  const r = await kos(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${bat}"`], { windowsVerbatimArguments: true })
  fs.unlinkSync(bat)
  if (r.kod !== 0) bitir('vcvars64 calismadi')
  const o = {}
  for (const s of r.cikti.split(/\r?\n/)) { const i = s.indexOf('='); if (i > 0) o[s.slice(0, i)] = s.slice(i + 1) }
  const yolAdi = Object.keys(o).find(k => k.toLowerCase() === 'path')
  const cl = o[yolAdi].split(';').map(d => path.join(d, 'cl.exe')).find(varMi)
  if (!cl) bitir('cl.exe bulunamadi')
  delete o.CL
  delete o._CL_
  return { env: { ...o, VSLANG: '1033' }, cl, link: path.join(path.dirname(cl), 'link.exe') }
}

const denetim = secenekler.has('--denetim')
const bayraklar = [
  '/nologo', '/c', '/std:c++20', '/utf-8', '/EHsc', '/W3', '/Zc:__cplusplus', '/Zc:preprocessor', '/bigobj', '/fp:precise',
  '/wd4244', '/wd4267', '/wd4305', '/wd4018', '/wd4101', '/wd4996', '/wd4250', '/wd4477',
  '/DNOMINMAX', '/DWIN32_LEAN_AND_MEAN', '/D_CRT_SECURE_NO_WARNINGS', '/DEFEKT_KUR',
  ...(denetim ? ['/Od', '/Z7', '/RTC1', '/MTd', '/D_ITERATOR_DEBUG_LEVEL=2', '/DEFEKT_DENETIM'] : ['/O2', '/MT', '/GS', '/guard:cf', '/DNDEBUG']),
  '/FIresona_makro.h', `/d1trimfile:${DEPO}\\`,
  ...[yol('uyum'), yol('audacity'), yol('audacity', 'src'), yol('audacity', 'src', 'effects', 'builtin_collection'), KOK, URET].map(d => `/I${d}`)
]

const nesneYolu = (ara, kaynak) => path.join(ara, 'nesne', path.relative(KOK, kaynak).replace(/\.cpp$/, '.obj'))

const eskiMi = (kaynak, nesne) => {
  const bag = nesne.replace(/\.obj$/, '.json')
  if (!varMi(nesne) || !varMi(bag)) return true
  const t = fs.statSync(nesne).mtimeMs
  try {
    const liste = JSON.parse(fs.readFileSync(bag, 'utf8')).Data.Includes
    return [kaynak, ...liste].some(d => fs.statSync(d).mtimeMs > t)
  } catch { return true }
}

const derle = async (ortam, ara, kaynaklar) => {
  const iz = createHash('sha256').update(JSON.stringify([bayraklar, ortam.cl])).digest('hex')
  const izDosya = path.join(ara, 'bayrak.txt')
  if (!varMi(izDosya) || fs.readFileSync(izDosya, 'utf8') !== iz) {
    fs.rmSync(path.join(ara, 'nesne'), { recursive: true, force: true })
    fs.writeFileSync(izDosya, iz)
  }
  const bekleyen = new Map()
  for (const k of kaynaklar) {
    const n = nesneYolu(ara, k)
    if (eskiMi(k, n)) {
      const d = path.dirname(n)
      bekleyen.set(d, [...(bekleyen.get(d) ?? []), k])
    }
  }
  let hatali = false
  let sayi = 0
  for (const [d, liste] of bekleyen) {
    fs.mkdirSync(d, { recursive: true })
    sayi += liste.length
    const r = await kos(ortam.cl, [...bayraklar, '/MP2', `/Fo${d}\\`, '/sourceDependencies', d, ...liste], { env: ortam.env, cwd: ara })
    for (const k of liste) {
      const j = path.join(d, `${path.basename(k)}.json`)
      if (varMi(j)) fs.renameSync(j, path.join(d, path.basename(k).replace(/\.cpp$/, '.json')))
    }
    const ses = r.cikti.split(/\r?\n/).filter(s => s && !/^[\w.-]+\.cpp$/.test(s.trim()) && s.trim() !== 'Generating Code...')
    if (ses.length) console.log(ses.join('\n'))
    if (r.kod !== 0) {
      hatali = true
      for (const k of liste) if (new RegExp(`${path.basename(k).replace(/\./g, '\\.')}`).test(r.cikti)) fs.rmSync(nesneYolu(ara, k), { force: true })
    }
  }
  if (hatali) bitir('Derleme basarisiz')
  return sayi
}

const bekle = ms => new Promise(r => setTimeout(r, ms))

const yerineKoy = async (yeni, hedef) => {
  const d = path.dirname(hedef)
  const ad = path.basename(hedef)
  for (let i = 0; i < 5; i++) {
    const eski = path.join(d, `eski-${process.pid}-${i}-${ad}`)
    try {
      if (varMi(hedef)) fs.renameSync(hedef, eski)
      fs.renameSync(yeni, hedef)
      try { fs.unlinkSync(eski) } catch {}
      return
    } catch (e) {
      if (!varMi(hedef) && varMi(eski)) { try { fs.renameSync(eski, hedef) } catch {} }
      if (i === 4) bitir(`${hedef} yerine konamadi: ${e.message}`)
      await bekle(1000)
    }
  }
}

const supur = d => {
  if (!varMi(d)) return
  for (const a of fs.readdirSync(d)) {
    const m = /^eski-(\d+)-/.exec(a)
    if (m && !canliMi(Number(m[1]))) { try { fs.unlinkSync(path.join(d, a)) } catch {} }
  }
}

const bagla = async (ortam, ara, nesneler, hedef, ek) => {
  const d = path.dirname(hedef)
  fs.mkdirSync(d, { recursive: true })
  supur(d)
  const enYeni = Math.max(...nesneler.map(n => fs.statSync(n).mtimeMs))
  const listeMetni = nesneler.map(n => `"${n}"`).join('\r\n')
  const liste = path.join(ara, `${path.basename(hedef)}.rsp`)
  const ayni = varMi(liste) && fs.readFileSync(liste, 'utf8') === listeMetni
  if (ayni && varMi(hedef) && fs.statSync(hedef).mtimeMs > enYeni) return false
  fs.writeFileSync(liste, listeMetni)
  const gecici = path.join(ara, 'bag')
  fs.rmSync(gecici, { recursive: true, force: true })
  fs.mkdirSync(gecici, { recursive: true })
  const yeni = path.join(gecici, path.basename(hedef))
  const r = await kos(ortam.link, ['/nologo', '/incremental:no', ...(denetim ? ['/debug', `/pdb:${path.join(ara, `${path.basename(hedef)}.pdb`)}`] : ['/guard:cf']),
    ...ek, `/out:${yeni}`, `@${liste}`], { env: ortam.env, cwd: ara })
  const ses = r.cikti.split(/\r?\n/).filter(s => s.trim() && !/\.exp\b/.test(s))
  if (ses.length) console.log(ses.join('\n'))
  if (r.kod !== 0 || !varMi(yeni)) bitir(`Baglama basarisiz: ${path.basename(hedef)}`)
  await yerineKoy(yeni, hedef)
  return true
}

const ozgunBaslik = () => {
  const o = path.join(AUDACITY, 'src', 'effects', 'builtin_collection', 'noisereduction', 'noisereductioneffect.cpp')
  const metin = AUDACITY && varMi(o) ? `#define OZGUN_GURULTU "${path.resolve(o).replaceAll('\\', '/')}"\n` : '\n'
  const h = path.join(URET, 'ozgun_audacity.h')
  fs.mkdirSync(URET, { recursive: true })
  if (!varMi(h) || fs.readFileSync(h, 'utf8') !== metin) fs.writeFileSync(h, metin)
}

const hedefKur = async (ortam, ad, grupListesi) => {
  const tamAd = denetim ? `${ad}-denetim` : ad
  const ara = path.join(ARA, tamAd)
  const cikti = ad === 'hepsi' ? path.join(CIKTI, denetim ? 'denetim' : '') : path.join(CIKTI, tamAd)
  const yalnizUrun = ad === 'hepsi' && secenekler.has('--urun')
  if (secenekler.has('--temiz')) fs.rmSync(ara, { recursive: true, force: true })
  kilitle(ara)
  ozgunBaslik()
  const bas = Date.now()
  const hepsi = ['temel', ...grupListesi]
  const urunGrup = ad === 'hepsi' ? hepsi.filter(g => !grupOku(g).yalnizSinama) : hepsi
  const grupKaynagi = l => [...l.flatMap(g => grupOku(g).audacity.map(a => yol('audacity', a))), ...l.flatMap(g => cppler(yol('efekt', g)))]
  const kaynak = [...new Set([...cppler(yol('uyum')), ...grupKaynagi(urunGrup)].map(p => path.normalize(p)))]
  const sinama = yalnizUrun ? [] : [...new Set([
    ...grupKaynagi(hepsi.filter(g => !urunGrup.includes(g))),
    ...hepsi.flatMap(g => grupOku(g).sinamaAudacity.map(a => yol('audacity', a)))
  ].map(p => path.normalize(p)))].filter(p => !kaynak.includes(p))
  if (!yalnizUrun) sinama.push(...cppler(yol('sinama')), ...(ad === 'hepsi' ? hepsi : grupListesi).flatMap(g => cppler(yol('sinama', g))))
  const eklenti = ad === 'hepsi' ? cppler(yol('kopru')) : []
  const yok = [...kaynak, ...sinama, ...eklenti].filter(k => !varMi(k))
  if (yok.length) bitir(`Kaynak yok:\n${yok.join('\n')}`)
  const sayi = await derle(ortam, ara, [...kaynak, ...sinama, ...eklenti])
  const n = l => l.map(k => nesneYolu(ara, k))
  if (ad === 'hepsi') {
    await bagla(ortam, ara, n([...kaynak, ...eklenti]), denetim ? path.join(cikti, 'resona-efekt.node') : URUN, ['/dll', '/dynamicbase', '/highentropyva', '/nxcompat', `/implib:${path.join(ara, 'eklenti.lib')}`])
  }
  const exe = path.join(cikti, 'sinama.exe')
  if (sinama.length) await bagla(ortam, ara, n([...kaynak, ...sinama]), exe, ['/subsystem:console', `/implib:${path.join(ara, 'sinama.lib')}`])
  console.log(`${tamAd}: ${sayi} dosya derlendi, ${((Date.now() - bas) / 1000).toFixed(1)} sn -> ${path.relative(DEPO, yalnizUrun ? URUN : exe)}`)
  if (secenekler.has('--sina') && sinama.length) {
    const r = await kos(exe, [], { goster: true, cwd: cikti })
    if (r.kod !== 0) bitir(`Sinama basarisiz (${r.kod})`)
  }
}

const tara = async ortam => {
  if (!varMi(AUDACITY)) bitir('RESONA_AUDACITY Audacity 4.0.2 kaynak klasorunu gostermeli')
  const ara = path.join(ARA, 'tara')
  kilitle(ara)
  const koleksiyon = path.join(AUDACITY, 'src', 'effects', 'builtin_collection')
  const kitap = path.join(AUDACITY, 'au3', 'libraries')
  const gez = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory()
    ? (['tests', 'internal', 'qml', 'timeline'].includes(e.name) ? [] : gez(path.join(d, e.name))) : [path.join(d, e.name)])
  const adaylar = [
    ...gez(koleksiyon).filter(f => f.endsWith('.cpp') && !/(model|module|sliders)\.cpp$/.test(f)),
    ...gez(path.join(kitap, 'au3-builtin-effects')).filter(f => f.endsWith('.cpp')),
    ...gez(path.join(kitap, 'au3-dynamic-range-processor')).filter(f => f.endsWith('.cpp')),
    path.join(kitap, 'au3-mixer', 'Envelope.cpp')
  ].filter(f => !adlar.length || adlar.some(a => f.toLowerCase().includes(a.toLowerCase())))
  let sira = 0
  const sonuc = []
  const isci = async () => {
    while (sira < adaylar.length) {
      const f = adaylar[sira++]
      const r = await kos(ortam.cl, [...bayraklar, `/I${path.join(AUDACITY, 'src')}`, `/I${koleksiyon}`, `/I${kitap}`,
        '/w', `/Fo${path.join(ara, `${path.basename(f)}.obj`)}`, f], { env: ortam.env, cwd: ara })
      const hata = r.cikti.split(/\r?\n/).filter(s => /error/.test(s))
      sonuc.push({ f: path.relative(AUDACITY, f).replaceAll('\\', '/'), tamam: r.kod === 0, hata })
    }
  }
  await Promise.all([isci(), isci()])
  sonuc.sort((a, b) => a.f < b.f ? -1 : 1)
  for (const s of sonuc) console.log(`${s.tamam ? 'DERLENDI' : 'OLMADI  '} ${s.f}${s.tamam ? '' : `\n         ${s.hata.slice(0, 3).join('\n         ')}`}`)
  console.log(`${sonuc.filter(s => s.tamam).length}/${sonuc.length} derlendi (baglanmadi, calistirilmadi)`)
}

const ozgunYol = p => p.startsWith('src/') ? p : `au3/libraries/${p}`

const kaynakYaz = () => {
  if (!varMi(AUDACITY)) bitir('RESONA_AUDACITY Audacity 4.0.2 kaynak klasorunu gostermeli')
  const gez = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? gez(path.join(d, e.name)) : [path.join(d, e.name)])
  const lisans = p => {
    if (/SimpleCompressor/.test(p)) return 'GPL-3.0-only'
    if (/float_cast\.h$/.test(p)) return 'HPND turu izin (Erik de Castro Lopo, 2001); bildirim korunur'
    if (/SettingsVisitor\.cpp$/.test(p)) return 'wxWindows Library Licence'
    const m = fs.readFileSync(p, 'utf8').slice(0, 4000)
    const s = /SPDX-License-Identifier:\s*([^\s*]+)/.exec(m)
    if (s) return s[1]
    if (/Licence: LGPL v2\.1/.test(m)) return 'LGPL-2.1'
    if (/GNU Lesser General Public/i.test(m)) return 'LGPL-2.1-or-later'
    if (/GNU General Public License/i.test(m)) return /version 3/i.test(m) && !/version 2/i.test(m) ? 'GPL-3.0' : 'GPL-2.0-or-later'
    if (/Redistribution and use in source and binary/i.test(m)) return 'BSD-3-Clause'
    if (/wxWidgets license/i.test(m)) return 'wxWindows + GPL-2.0-or-later (proje)'
    return 'GPL-2.0-or-later (proje geneli)'
  }
  const notlar = Object.assign({}, ...['temel', ...gruplar()].map(g => grupOku(g).degisen))
  const tasinan = ['temel', ...gruplar()].flatMap(g => grupOku(g).tasinan).map(t => `${t.dosya}\n  ozgun: ${t.ozgun}\n  lisans: ${t.lisans}\n  degisiklik: ${t.not}`)
  const sinamalik = new Set(['temel', ...gruplar()].flatMap(g => grupOku(g).sinamaAudacity).map(p => p.replace(/\.cpp$/, '')).concat('au3-dynamic-range-processor/DynamicRangeProcessorDummyOutputs', [...gez(yol('audacity'))].filter(x => /dynamicseffectsmacros\.h$/.test(x)).map(x => path.relative(yol('audacity'), x).replaceAll('\\', '/').replace(/\.h$/, ''))))
  const satir = []
  let kotu = 0
  for (const d of gez(yol('audacity')).sort()) {
    const p = path.relative(yol('audacity'), d).replaceAll('\\', '/')
    const o = path.join(AUDACITY, ozgunYol(p))
    const ayni = varMi(o) && fs.readFileSync(o).equals(fs.readFileSync(d))
    let durum = 'yok, birebir'
    if (!ayni) {
      const isaretli = /Modified for Resona/.test(fs.readFileSync(d, 'utf8'))
      durum = notlar[p] ?? 'ACIKLAMA YOK'
      if (!isaretli || !notlar[p] || !varMi(o)) { kotu++; console.log(`SORUN ${p}: ${!varMi(o) ? 'ozgunu bulunamadi' : !isaretli ? 'Modified satiri yok' : 'grup.json degisen aciklamasi yok'}`) }
    }
    satir.push(`${p}\n  ozgun: ${ozgunYol(p)}\n  lisans: ${lisans(d)}\n  degisiklik: ${durum}${sinamalik.has(p.replace(/\.(cpp|h)$/, '')) ? '; yalniz sinamada' : ''}`)
  }
  const metin = `Audacity 4.0.2'den alınan dosyalar

Kaynak: https://github.com/audacity/audacity, etiket Audacity-4.0.2,
commit 7472497768314bcd4c641ef6dc91e366d92b2fcc.
Copyright (C) 1999-2026 Audacity Team ve katkı verenler.

Dosyada ayrıca yazmıyorsa lisans GPL-2.0-or-later'dır (GPL-2.0.txt, GPL-3.0 için ../LICENSE).
SimpleCompressor dosyaları yalnız GPL-3.0'dır; bu yüzden derlenen resona-efekt.node ve
onu içeren program GPL-3.0-only olarak dağıtılır.

Bu dosyayı "node yerel/efekt/derle.mjs --kaynak" üretir; her dosya RESONA_AUDACITY ile
gösterilen özgün kaynakla bayt bayt karşılaştırılır.


yerel/efekt/audacity/ altındaki dosyalar

${satir.join('\n')}


yerel/efekt/ altında başka dosyaya ya da başka dile taşınan kod

${tasinan.join('\n')}
`
  const hedef = path.join(DEPO, 'lisanslar', 'AUDACITY.txt')
  if (!varMi(hedef) || fs.readFileSync(hedef, 'utf8').replaceAll('\r\n', '\n') !== metin) fs.writeFileSync(hedef, metin)
  console.log(`lisanslar/AUDACITY.txt: ${satir.length} dosya, ${kotu} sorun`)
  if (kotu) process.exitCode = 1
}

if (secenekler.has('--kaynak')) {
  kaynakYaz()
} else {
  const ortam = await ortamAl()
  if (secenekler.has('--tara')) {
    await tara(ortam)
  } else if (adlar.length) {
    for (const a of adlar) {
      if (!gruplar().includes(a)) bitir(`Boyle bir grup yok: ${a} (var olanlar: ${gruplar().join(', ')})`)
      await hedefKur(ortam, a, [a])
    }
  } else {
    await hedefKur(ortam, 'hepsi', gruplar())
  }
}
