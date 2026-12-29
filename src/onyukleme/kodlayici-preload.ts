import { contextBridge, ipcRenderer } from 'electron';
import type { KodlayiciSonu } from '../ana/kodlayici-sayfa.ts';

contextBridge.exposeInMainWorld('kodlayici', Object.freeze({
  is: () => ipcRenderer.invoke('kodlayici:is'),
  sonraki: () => ipcRenderer.invoke('kodlayici:sonraki'),
  yaz: (boylar: number[], veri: Uint8Array) => ipcRenderer.invoke('kodlayici:yaz', boylar, veri),
  bitti: (s: KodlayiciSonu) => ipcRenderer.invoke('kodlayici:bitti', s),
}));
