import { app, utilityProcess } from 'electron'

const [betik, eklenti, profil] = process.argv.slice(-3)
app.setPath('userData', profil)
app.disableHardwareAcceleration()
app.on('window-all-closed', () => {})
app.whenReady().then(() => {
  const c = utilityProcess.fork(betik, [eklenti], { serviceName: 'Resona efekt sinamasi', stdio: 'pipe' })
  c.stdout.on('data', d => process.stdout.write(d))
  c.stderr.on('data', d => process.stderr.write(d))
  c.on('exit', kod => setTimeout(() => app.exit(kod), 200))
})
