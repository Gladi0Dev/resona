import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { URUN_ADI } from '../ortak/sozlesme.ts';
import { Uygulama } from './bilesen/Uygulama.tsx';
import { olayIsle, sonlariOku, useArayuz } from './durum.ts';
import { kopruKur } from './kopru.ts';

document.title = URUN_ADI;
const kok = createRoot(document.getElementById('kok')!);
const k = await kopruKur();
if (!k) kok.render(<main className="acilisHata"><h1>{URUN_ADI} açılamadı</h1><p>Program parçaları birbirini bulamadı. Programı kapatıp aç; olmazsa yeniden kur.</p></main>);
else {
  k.dinle(olayIsle);
  void k.sesDurumu().then(ses => useArayuz.setState({ ses }), h => console.error(h));
  void k.efektler().then(efektler => useArayuz.setState({ efektler }), h => console.error(h));
  void sonlariOku();
  kok.render(<StrictMode><Uygulama /></StrictMode>);
}
