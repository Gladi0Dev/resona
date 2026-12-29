import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('cozucu', Object.freeze({
  is: () => ipcRenderer.invoke('cozucu:is'),
  sonraki: () => ipcRenderer.invoke('cozucu:sonraki'),
  yaz: (veri: Float32Array, kanal: number, oran: number) => ipcRenderer.invoke('cozucu:yaz', veri, kanal, oran),
  bitti: (hata: string | null) => ipcRenderer.invoke('cozucu:bitti', hata),
}));
