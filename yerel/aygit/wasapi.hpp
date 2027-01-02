#pragma once
#include "../ortak/ortak.hpp"
#include <initguid.h>
#include <mmreg.h>
#include <ks.h>
#include <ksmedia.h>
#include <propsys.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <endpointvolume.h>
#include <functiondiscoverykeys_devpkey.h>
#include <avrt.h>
#include <mutex>
#include <thread>
#ifndef AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM
#define AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM 0x80000000
#endif
#ifndef AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY
#define AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY 0x08000000
#endif

namespace resona {
template <class T> struct Com {
  T* p = nullptr;
  Com() = default; Com(const Com&) = delete; Com& operator=(const Com&) = delete;
  ~Com() { birak(); }
  void birak() { if (p) p->Release(); p = nullptr; }
  T* operator->() const { return p; }
  explicit operator bool() const { return p != nullptr; }
  T** al() { birak(); return &p; }
  void** alV() { birak(); return (void**)&p; }
};
struct ComOturum { HRESULT h = CoInitializeEx(nullptr, COINIT_MULTITHREADED); ~ComOturum() { if (SUCCEEDED(h)) CoUninitialize(); } };
struct Bicim { WAVEFORMATEX* p = nullptr; ~Bicim() { if (p) CoTaskMemFree(p); } };

static const PROPERTYKEY ANAHTAR_AYGIT_YOLU = {{0xb3f8fa53, 0x0004, 0x438e, {0x90, 0x03, 0x51, 0xa4, 0x6e, 0x13, 0x9b, 0xfc}}, 2};

inline bool sesHizmetiHatasi(HRESULT h) {
  const DWORD k = HRESULT_CODE(h);
  return h == REGDB_E_CLASSNOTREG || h == AUDCLNT_E_SERVICE_NOT_RUNNING || h == RPC_E_DISCONNECTED || h == RPC_E_SERVERFAULT || (FAILED(h) && HRESULT_FACILITY(h) == FACILITY_WIN32 && (k == ERROR_SERVICE_DISABLED || k == ERROR_SERVICE_NOT_ACTIVE || (k >= RPC_S_INVALID_STRING_BINDING && k <= RPC_X_BAD_STUB_DATA)));
}
inline void wasapiHata(HRESULT h, std::string& kod, std::string& ileti) {
  if (sesHizmetiHatasi(h)) { kod = "sesHizmeti"; ileti = "Windows'un ses sistemi yanıt vermiyor, mikrofon ve kulaklık açılamıyor. Bilgisayarı yeniden başlat."; return; }
  switch (h) {
    case AUDCLNT_E_DEVICE_INVALIDATED: case AUDCLNT_E_RESOURCES_INVALIDATED: kod = "aygitKoptu"; ileti = "Ses aygıtının bağlantısı koptu ya da ayarı değişti."; break;
    case AUDCLNT_E_DEVICE_IN_USE: case AUDCLNT_E_EXCLUSIVE_MODE_NOT_ALLOWED: kod = "aygitMesgul"; ileti = "Ses aygıtını başka bir program tek başına kullanıyor ya da özel kullanıma izin verilmiyor."; break;
    case AUDCLNT_E_UNSUPPORTED_FORMAT: kod = "oranYok"; ileti = "Ses aygıtı bu örnekleme hızını desteklemiyor."; break;
    case E_ACCESSDENIED: kod = "izinYok"; ileti = "Windows mikrofona izin vermiyor. Ayarlar > Gizlilik ve güvenlik > Mikrofon bölümüne bakın."; break;
    case (HRESULT)0x80070490: kod = "aygitYok"; ileti = "Ses aygıtı bulunamadı."; break;
    default: kod = "aygitHatasi"; ileti = "Ses aygıtı açılamadı: " + hataMetni((DWORD)h);
  }
}
inline HRESULT aygitBul(const std::string& id, EDataFlow yon, Com<IMMDevice>& a) {
  Com<IMMDeviceEnumerator> s; HRESULT h = CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), s.alV());
  if (FAILED(h)) return h;
  if (id.empty()) return s->GetDefaultAudioEndpoint(yon, eConsole, a.al());
  Com<IMMEndpoint> u; EDataFlow f = yon;
  if (FAILED(h = s->GetDevice(genis(id).c_str(), a.al())) || FAILED(h = a->QueryInterface(__uuidof(IMMEndpoint), u.alV())) || FAILED(h = u->GetDataFlow(&f)) || f != yon) return sesHizmetiHatasi(h) ? h : (HRESULT)0x80070490;
  return S_OK;
}
struct Duzey { bool var = false; float db = 0, enAz = 0, enCok = 0, adim = 0; };
inline HRESULT girisDuzeyi(const std::string& id, const float* yeni, Duzey& d) {
  if (id.rfind("sahte", 0) == 0) {
    static std::mutex m; static float db = 34; std::lock_guard<std::mutex> l(m); if (GetEnvironmentVariableW(L"RESONA_SAHTE_DUZEY", nullptr, 0) == 0) return S_OK;
    if (yeni) db = std::clamp(*yeni, 0.f, 60.f); d = {true, db, 0, 60, 1}; return S_OK;
  }
  ComOturum co; Com<IMMDevice> a; Com<IAudioEndpointVolume> v; DWORD donanim = 0; HRESULT h;
  if (FAILED(h = aygitBul(id, eCapture, a)) || FAILED(h = a->Activate(__uuidof(IAudioEndpointVolume), CLSCTX_ALL, nullptr, v.alV())) || FAILED(h = v->QueryHardwareSupport(&donanim))) return h;
  if (!(donanim & ENDPOINT_HARDWARE_SUPPORT_VOLUME)) return S_OK;
  if (FAILED(h = v->GetVolumeRange(&d.enAz, &d.enCok, &d.adim))) return h;
  if (d.enCok - d.enAz < 1) return S_OK;
  if (yeni && FAILED(h = v->SetMasterVolumeLevel(std::clamp(*yeni, d.enAz, d.enCok), nullptr))) return h;
  if (FAILED(h = v->GetMasterVolumeLevel(&d.db))) return h;
  d.var = true; return S_OK;
}
class AygitIzleyici final : public IMMNotificationClient {
  std::atomic<int> ne_{0}; std::atomic<int64_t> son_{0}, ilk_{0}; std::atomic<bool> kayitli_{false};
public:
  enum Ne : int { LISTE = 1, VARSAYILAN_GIRIS = 2, VARSAYILAN_CIKIS = 4 };
  void isaretle(int n) { const int64_t t = simdiMs(); son_ = t; if (!ne_.fetch_or(n)) ilk_ = t; }
  int topla() { if (!ne_.load()) return 0; const int64_t t = simdiMs(); return t - son_ >= 300 || t - ilk_ >= 1500 ? ne_.exchange(0) : 0; }
  bool kayitli() const { return kayitli_; }
  void baslat() {
    std::thread([this] {
      ComOturum co; Com<IMMDeviceEnumerator> s;
      while (FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), s.alV())) || FAILED(s->RegisterEndpointNotificationCallback(this))) Sleep(5000);
      kayitli_ = true; Sleep(INFINITE);
    }).detach();
  }
  STDMETHODIMP QueryInterface(REFIID r, void** p) override { if (r == __uuidof(IUnknown) || r == __uuidof(IMMNotificationClient)) { *p = static_cast<IMMNotificationClient*>(this); return S_OK; } *p = nullptr; return E_NOINTERFACE; }
  STDMETHODIMP_(ULONG) AddRef() override { return 1; }
  STDMETHODIMP_(ULONG) Release() override { return 1; }
  STDMETHODIMP OnDeviceStateChanged(LPCWSTR, DWORD) override { isaretle(LISTE); return S_OK; }
  STDMETHODIMP OnDeviceAdded(LPCWSTR) override { isaretle(LISTE); return S_OK; }
  STDMETHODIMP OnDeviceRemoved(LPCWSTR) override { isaretle(LISTE); return S_OK; }
  STDMETHODIMP OnDefaultDeviceChanged(EDataFlow yon, ERole rol, LPCWSTR) override { if (rol == eConsole) isaretle(LISTE | (yon == eCapture ? VARSAYILAN_GIRIS : VARSAYILAN_CIKIS)); return S_OK; }
  STDMETHODIMP OnPropertyValueChanged(LPCWSTR, const PROPERTYKEY k) override {
    for (const PROPERTYKEY& x : {PKEY_Device_FriendlyName, PKEY_AudioEngine_DeviceFormat}) if (k.pid == x.pid && k.fmtid == x.fmtid) isaretle(LISTE);
    return S_OK;
  }
};
inline AygitIzleyici& izleyici() { static AygitIzleyici i; return i; }

inline std::string aygitlariListele(std::string& hata) {
  ComOturum co; std::string o = "[";
  Com<IMMDeviceEnumerator> s; HRESULT h = CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), s.alV());
  auto hataKoy = [&](HRESULT x) { std::string kod; wasapiHata(x, kod, hata); if (kod != "sesHizmeti") hata = "Ses aygıtları listelenemedi: " + hataMetni((DWORD)x); };
  if (FAILED(h)) { hataKoy(h); return "[]"; }
  int bozuk = 0;
  for (EDataFlow yon : {eCapture, eRender}) {
    std::wstring vars; { Com<IMMDevice> v; LPWSTR i = nullptr; if (SUCCEEDED(h = s->GetDefaultAudioEndpoint(yon, eConsole, v.al())) && SUCCEEDED(h = v->GetId(&i))) { vars = i; CoTaskMemFree(i); } else if (sesHizmetiHatasi(h)) hataKoy(h); }
    Com<IMMDeviceCollection> c; UINT n = 0;
    if (FAILED(h = s->EnumAudioEndpoints(yon, DEVICE_STATE_ACTIVE, c.al())) || FAILED(h = c->GetCount(&n))) { if (++bozuk == 2 || sesHizmetiHatasi(h)) hataKoy(h); continue; }
    for (UINT i = 0; i < std::min(n, 64u); i++) {
      Com<IMMDevice> a; LPWSTR idp = nullptr; if (FAILED(c->Item(i, a.al())) || FAILED(a->GetId(&idp))) continue;
      const std::wstring id = idp; CoTaskMemFree(idp);
      Com<IPropertyStore> d; if (FAILED(a->OpenPropertyStore(STGM_READ, d.al()))) continue;
      std::wstring ad = L"?", yol; int oran = 0, kanal = 0; PROPVARIANT v;
      PropVariantInit(&v); if (SUCCEEDED(d->GetValue(PKEY_Device_FriendlyName, &v)) && v.vt == VT_LPWSTR) ad = v.pwszVal; PropVariantClear(&v);
      PropVariantInit(&v); if (SUCCEEDED(d->GetValue(ANAHTAR_AYGIT_YOLU, &v)) && v.vt == VT_LPWSTR) yol = v.pwszVal; PropVariantClear(&v);
      PropVariantInit(&v); if (SUCCEEDED(d->GetValue(PKEY_AudioEngine_DeviceFormat, &v)) && v.vt == VT_BLOB && v.blob.cbSize >= sizeof(WAVEFORMATEX)) { auto* w = (WAVEFORMATEX*)v.blob.pBlobData; oran = (int)w->nSamplesPerSec; kanal = w->nChannels; } PropVariantClear(&v);
      for (auto& ch : yol) ch = (wchar_t)towupper(ch);
      const std::string e = Yaz().s("id", dar(id)).s("ad", dar(ad.substr(0, 200))).s("yon", yon == eCapture ? "giris" : "cikis").b("varsayilan", id == vars).s("kip", "paylasimli")
        .n("oran", oran).n("kanal", kanal).b("bluetooth", yol.find(L"BTH") != std::wstring::npos).bitir();
      if (o.size() + e.size() > 60000) break;
      if (o.size() > 1) o += ','; o += e;
    }
  }
  return o + "]";
}

enum class Ornekleme { F32, S24, S24_32, S32, S16 };
inline int baytSayisi(Ornekleme t) { return t == Ornekleme::S24 ? 3 : t == Ornekleme::S16 ? 2 : 4; }
inline float ornekCevir(const uint8_t* p, Ornekleme t) {
  switch (t) {
    case Ornekleme::F32: { float f; memcpy(&f, p, 4); return std::isfinite(f) ? f : 0.f; }
    case Ornekleme::S24: return (float)((int32_t)((uint32_t)p[0] << 8 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 24) >> 8) / 8388608.f;
    case Ornekleme::S24_32: { int32_t v; memcpy(&v, p, 4); return (float)(v >> 8) / 8388608.f; }
    case Ornekleme::S32: { int32_t v; memcpy(&v, p, 4); return (float)((double)v / 2147483648.0); }
    default: { int16_t v; memcpy(&v, p, 2); return (float)v / 32768.f; }
  }
}
inline WAVEFORMATEXTENSIBLE bicimYap(int oran, int kanal, DWORD maske, Ornekleme t) {
  WAVEFORMATEXTENSIBLE w{}; const int b = baytSayisi(t);
  w.Format.wFormatTag = WAVE_FORMAT_EXTENSIBLE; w.Format.nChannels = (WORD)kanal; w.Format.nSamplesPerSec = (DWORD)oran;
  w.Format.wBitsPerSample = (WORD)(b * 8); w.Format.nBlockAlign = (WORD)(kanal * b); w.Format.nAvgBytesPerSec = (DWORD)(oran * kanal * b); w.Format.cbSize = 22;
  w.Samples.wValidBitsPerSample = (WORD)(t == Ornekleme::S24_32 ? 24 : b * 8); w.dwChannelMask = maske;
  w.SubFormat = t == Ornekleme::F32 ? KSDATAFORMAT_SUBTYPE_IEEE_FLOAT : KSDATAFORMAT_SUBTYPE_PCM;
  return w;
}
inline DWORD varsayilanMaske(int kanal) { return kanal == 1 ? 4u : kanal == 2 ? 3u : 0u; }

struct ProAudio { DWORD i = 0; HANDLE h = AvSetMmThreadCharacteristicsW(L"Pro Audio", &i); ProAudio() { if (h) AvSetMmThreadPriority(h, AVRT_PRIORITY_CRITICAL); else SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL); } ~ProAudio() { if (h) AvRevertMmThreadCharacteristics(h); } };
struct Bekleyici {
  HANDLE z = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
  ~Bekleyici() { if (z) CloseHandle(z); }
  bool bekle(HANDLE dur, int64_t yuzNs) { LARGE_INTEGER t; t.QuadPart = -std::max<int64_t>(yuzNs, 1); if (!z || !SetWaitableTimer(z, &t, 0, nullptr, nullptr, FALSE)) return WaitForSingleObject(dur, (DWORD)(yuzNs / 10000 + 1)) != WAIT_OBJECT_0; HANDLE h[2] = {dur, z}; return WaitForMultipleObjects(2, h, FALSE, INFINITE) != WAIT_OBJECT_0; }
};
}
