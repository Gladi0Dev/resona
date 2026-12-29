#pragma once
#include "wasapi.hpp"
#include <objbase.h>
#include <memory>
#include <mutex>
#include "../asio/iasiodrv.h"

namespace resona {
struct AsioKayit { std::string ad; std::wstring yol; CLSID sinif{}; bool golgeli = false; };

inline std::wstring kayitYazisi(HKEY k, const wchar_t* alt, const wchar_t* ad) {
  wchar_t b[1024]; DWORD n = sizeof b, tur = 0;
  if (RegGetValueW(k, alt, ad, RRF_RT_REG_SZ | RRF_RT_REG_EXPAND_SZ | RRF_ZEROONFAILURE, &tur, b, &n) != ERROR_SUCCESS) return {};
  return b;
}
inline bool yerelDosyaMi(const std::wstring& y) {
  if (y.size() < 4 || !iswalpha(y[0]) || y[1] != L':' || y[2] != L'\\' || y.find(L"..") != std::wstring::npos || y.find(L':', 2) != std::wstring::npos) return false;
  const DWORD o = GetFileAttributesW(y.c_str()); return o != INVALID_FILE_ATTRIBUTES && !(o & FILE_ATTRIBUTE_DIRECTORY);
}
inline std::vector<AsioKayit> asioKayitlari(HKEY makine, HKEY kullanici) {
  std::vector<AsioKayit> l; HKEY k = nullptr;
  if (RegOpenKeyExW(makine, L"SOFTWARE\\ASIO", 0, KEY_READ, &k) != ERROR_SUCCESS) return l;
  for (DWORD i = 0; i < 64; i++) {
    wchar_t ad[256]; DWORD n = (DWORD)std::size(ad); const LSTATUS s = RegEnumKeyExW(k, i, ad, &n, nullptr, nullptr, nullptr, nullptr);
    if (s == ERROR_NO_MORE_ITEMS) break;
    if (s != ERROR_SUCCESS) continue;
    AsioKayit a; const std::wstring c = kayitYazisi(k, ad, L"CLSID"); LPOLESTR yazi = nullptr;
    if (c.empty() || FAILED(CLSIDFromString(c.c_str(), &a.sinif)) || FAILED(StringFromCLSID(a.sinif, &yazi))) continue;
    const std::wstring anahtar = std::wstring(L"SOFTWARE\\Classes\\CLSID\\") + yazi; CoTaskMemFree(yazi);
    a.ad = dar({ad, n}); a.yol = kayitYazisi(makine, (anahtar + L"\\InprocServer32").c_str(), nullptr);
    if (a.yol.size() > 2 && a.yol.front() == L'"' && a.yol.back() == L'"') a.yol = a.yol.substr(1, a.yol.size() - 2);
    if (!a.yol.empty() && a.yol.find_first_of(L"\\/:") == std::wstring::npos) { wchar_t s32[MAX_PATH]; const UINT m = GetSystemDirectoryW(s32, MAX_PATH); if (m && m < MAX_PATH) a.yol = std::wstring(s32, m) + L"\\" + a.yol; }
    if (a.ad.empty() || !yerelDosyaMi(a.yol)) continue;
    HKEY g = nullptr; if (RegOpenKeyExW(kullanici, anahtar.c_str(), 0, KEY_READ, &g) == ERROR_SUCCESS) { a.golgeli = true; RegCloseKey(g); }
    l.push_back(std::move(a));
  }
  RegCloseKey(k); return l;
}

#ifdef RESONA_SINAMA
inline std::vector<std::pair<std::string, std::string>> asioListesi();
#else
inline std::vector<std::pair<std::string, std::string>> asioListesi() { std::vector<std::pair<std::string, std::string>> l; for (auto& a : asioKayitlari(HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER)) l.push_back({a.ad, a.ad}); return l; }
#endif
inline std::string asioEkle(std::string o) {
  if (o.empty() || o.back() != ']') return o;
  o.pop_back();
  for (auto& [id, ad] : asioListesi()) { const std::string e = Yaz().s("id", id).s("ad", ad).s("yon", "giris").b("varsayilan", false).s("kip", "asio").n("oran", 0).n("kanal", 0).b("bluetooth", false).bitir(); if (o.size() + e.size() > 63000) break; if (o.size() > 1) o += ','; o += e; }
  return o + "]";
}

inline const char* asioTurAdi(int t) {
  switch (t) {
    case ASIOSTInt16LSB: return "Int16LSB"; case ASIOSTInt24LSB: return "Int24LSB"; case ASIOSTInt32LSB: return "Int32LSB"; case ASIOSTFloat32LSB: return "Float32LSB"; case ASIOSTFloat64LSB: return "Float64LSB";
    case ASIOSTInt32LSB16: return "Int32LSB16"; case ASIOSTInt32LSB18: return "Int32LSB18"; case ASIOSTInt32LSB20: return "Int32LSB20"; case ASIOSTInt32LSB24: return "Int32LSB24";
    case ASIOSTInt16MSB: return "Int16MSB"; case ASIOSTInt24MSB: return "Int24MSB"; case ASIOSTInt32MSB: return "Int32MSB"; case ASIOSTFloat32MSB: return "Float32MSB"; case ASIOSTFloat64MSB: return "Float64MSB";
    case ASIOSTInt32MSB16: return "Int32MSB16"; case ASIOSTInt32MSB18: return "Int32MSB18"; case ASIOSTInt32MSB20: return "Int32MSB20"; case ASIOSTInt32MSB24: return "Int32MSB24";
    case ASIOSTDSDInt8LSB1: case ASIOSTDSDInt8MSB1: case ASIOSTDSDInt8NER8: return "DSD";
    default: return "?";
  }
}
inline int asioBayt(int t) {
  switch (t) {
    case ASIOSTInt16LSB: return 2; case ASIOSTInt24LSB: return 3; case ASIOSTFloat64LSB: return 8;
    case ASIOSTInt32LSB: case ASIOSTFloat32LSB: case ASIOSTInt32LSB16: case ASIOSTInt32LSB18: case ASIOSTInt32LSB20: case ASIOSTInt32LSB24: return 4;
    default: return 0;
  }
}
inline void asioCevir(const uint8_t* p, int t, float* o, int adim, int64_t n) {
  auto kutu = [&](int bit) { const int kay = 32 - bit; const float b = 1.f / (float)(1 << (bit - 1)); for (int64_t i = 0; i < n; i++) { uint32_t v; memcpy(&v, p + i * 4, 4); o[i * adim] = (float)((int32_t)(v << kay) >> kay) * b; } };
  switch (t) {
    case ASIOSTInt16LSB: for (int64_t i = 0; i < n; i++) o[i * adim] = ornekCevir(p + i * 2, Ornekleme::S16); break;
    case ASIOSTInt24LSB: for (int64_t i = 0; i < n; i++) o[i * adim] = ornekCevir(p + i * 3, Ornekleme::S24); break;
    case ASIOSTInt32LSB: for (int64_t i = 0; i < n; i++) o[i * adim] = ornekCevir(p + i * 4, Ornekleme::S32); break;
    case ASIOSTFloat32LSB: for (int64_t i = 0; i < n; i++) o[i * adim] = ornekCevir(p + i * 4, Ornekleme::F32); break;
    case ASIOSTFloat64LSB: for (int64_t i = 0; i < n; i++) { double d; memcpy(&d, p + i * 8, 8); const float f = (float)d; o[i * adim] = std::isfinite(f) ? f : 0.f; } break;
    case ASIOSTInt32LSB16: kutu(16); break; case ASIOSTInt32LSB18: kutu(18); break; case ASIOSTInt32LSB20: kutu(20); break; case ASIOSTInt32LSB24: kutu(24); break;
    default: for (int64_t i = 0; i < n; i++) o[i * adim] = 0;
  }
}

inline std::vector<int> asioBoylari(int64_t enAz, int64_t enCok, int64_t oneri, int64_t adim, int oran, int ipucu, bool yenilendi) {
  std::vector<int> l; enAz = std::clamp<int64_t>(enAz, 1, 1 << 16); enCok = std::clamp<int64_t>(enCok, enAz, 1 << 16);
  auto uygun = [&](int64_t x) -> int64_t {
    x = std::clamp(x, enAz, enCok);
    if (adim > 0) { const int64_t y = enAz + (x - enAz + adim / 2) / adim * adim; return y > enCok ? y - adim : y; }
    if (adim == 0) { int64_t en = enAz; for (int64_t y : {oneri, enCok}) if (y >= enAz && y <= enCok && std::llabs(y - x) < std::llabs(en - x)) en = y; return en; }
    int64_t y = enAz; while (y * 2 <= enCok && y * 2 - x <= x - y) y *= 2;
    return y;
  };
  auto koy = [&](int64_t x) { if (x < enAz || x > enCok || l.size() >= 8) return; for (int y : l) if (y == x) return; l.push_back((int)x); };
  const int64_t hedef = (int64_t)oran * 256 / 48000;
  if (ipucu > 0) koy(ipucu);
  if (yenilendi || oneri * 250 >= oran) koy(oneri);
  koy(uygun(hedef)); koy(uygun(hedef * 2)); koy(uygun(hedef * 4)); koy(oneri); koy(uygun(hedef * 8)); koy(enCok <= 8192 ? enCok : enAz); koy(enAz);
  return l;
}

struct AsioBilgi { std::string ad, bicim; int aygitOrani = 0, arabellek = 0, oneri = 0, gecikme = 0, kanalSayisi = 0; std::vector<std::string> kanalAdlari; };
struct AsioBlok { int64_t kare, konum, q; int32_t oturum, dusen; };

class AsioOrtak {
public:
  enum Istek : int { KAPAT = 1, PANEL = 2, YENIDEN = 4, GECIKME = 8 };
  enum Haber : int { YENIDEN_ISTENDI = 1, GECIKME_DEGISTI = 2, HIZ_DEGISTI = 4 };
  const std::string id; const int oran; const std::vector<int> kanallar; const int ipucu, ipucuOneri;
  const int64_t kap; std::vector<float> halka; std::atomic<int64_t> halkaYaz{0}, halkaOku{0}; Kuyruk<AsioBlok, 16384> bloklar;
  HANDLE isVar = CreateEventW(nullptr, FALSE, FALSE, nullptr), olay = CreateEventW(nullptr, FALSE, FALSE, nullptr), kapandi = CreateEventW(nullptr, TRUE, FALSE, nullptr);
  std::atomic<int> istek{0}, haber{0}, hazir{0}, oturum{0}, boy{0}, sayac{0}; std::atomic<bool> hata{false}, panelAcik{false}; std::atomic<int> istenenBoy{0};
  std::mutex m; AsioBilgi bilgi; std::string kod, ileti; DWORD parcacik = 0;
  std::atomic<bool> panelYok{false};
  const void* tampon[EN_COK_KANAL][2]{}; int tur[EN_COK_KANAL]{}; IASIO* surucu = nullptr; std::atomic<int> dusen{0};

  AsioOrtak(std::string i, int o, std::vector<int> k, int ip, int ipo) : id(std::move(i)), oran(o), kanallar(std::move(k)), ipucu(ip), ipucuOneri(ipo), kap((int64_t)o * 2), halka((size_t)kap * kanallar.size()) {}
  ~AsioOrtak() { CloseHandle(isVar); CloseHandle(olay); CloseHandle(kapandi); }
  void iste(int i) { istek.fetch_or(i); SetEvent(isVar); }
  void haberVer(int h) { haber.fetch_or(h); SetEvent(olay); }
  void blok(int yari, const ASIOTime* t) {
    const int64_t q = simdi100ns(); const int n = boy.load(std::memory_order_acquire), k = (int)kanallar.size(); if (!n || yari < 0 || yari > 1) return;
    int64_t konum = -1;
    if (t) { if (t->timeInfo.flags & kSamplePositionValid) konum = (int64_t)((uint64_t)t->timeInfo.samplePosition.hi << 32 | t->timeInfo.samplePosition.lo); }
    else { ASIOSamples s{}; ASIOTimeStamp z{}; if (surucu && surucu->getSamplePosition(&s, &z) == ASE_OK) konum = (int64_t)((uint64_t)s.hi << 32 | s.lo); }
    const int64_t y = halkaYaz.load(std::memory_order_relaxed); const int once = dusen.load(std::memory_order_relaxed);
    if (kap - (y - halkaOku.load(std::memory_order_acquire)) < n) { dusen.store(once + n, std::memory_order_relaxed); return; }
    for (int64_t i = 0; i < n;) {
      const int64_t yer = (y + i) % kap, p = std::min<int64_t>(n - i, kap - yer);
      for (int c = 0; c < k; c++) asioCevir((const uint8_t*)tampon[c][yari] + i * asioBayt(tur[c]), tur[c], halka.data() + yer * k + c, k, p);
      i += p;
    }
    halkaYaz.store(y + n, std::memory_order_release);
    if (!bloklar.koy({n, konum, q, oturum.load(std::memory_order_relaxed), once})) { halkaYaz.store(y, std::memory_order_release); dusen.store(once + n, std::memory_order_relaxed); return; }
    dusen.store(0, std::memory_order_relaxed); sayac.fetch_add(1, std::memory_order_relaxed); SetEvent(olay);
  }
};

inline std::atomic<AsioOrtak*> asioEtkin{nullptr};
inline std::atomic<int> asioIcerde{0};
template <class F> inline void asioIcinde(F f) { asioIcerde.fetch_add(1); if (AsioOrtak* o = asioEtkin.load()) f(*o); asioIcerde.fetch_sub(1); }
inline void asioBirakildi() { asioEtkin = nullptr; for (int i = 0; asioIcerde.load() && i < 200; i++) Sleep(1); }

inline void asioBlokGeldi(ASIOInt32 yari, ASIOBool) { asioIcinde([&](AsioOrtak& o) { o.blok(yari, nullptr); }); }
inline ASIOTime* asioBlokGeldiZamanli(ASIOTime* t, ASIOInt32 yari, ASIOBool) { asioIcinde([&](AsioOrtak& o) { o.blok(yari, t); }); return t; }
inline void asioHizDegisti(ASIOSampleRate h) { asioIcinde([&](AsioOrtak& o) { if (o.boy.load() && std::fabs(h - o.oran) > 1) o.haberVer(AsioOrtak::HIZ_DEGISTI); }); }
inline ASIOInt32 asioIleti(ASIOInt32 ne, ASIOInt32 deger, void*, double*) {
  switch (ne) {
    case kAsioSelectorSupported: return deger == kAsioSelectorSupported || deger == kAsioEngineVersion || deger == kAsioResetRequest || deger == kAsioResyncRequest || deger == kAsioLatenciesChanged || deger == kAsioSupportsTimeInfo;
    case kAsioEngineVersion: return 2;
    case kAsioSupportsTimeInfo: case kAsioResyncRequest: return 1;
    case kAsioResetRequest: asioIcinde([](AsioOrtak& o) { o.haberVer(AsioOrtak::YENIDEN_ISTENDI); }); return 1;
    case kAsioBufferSizeChange: asioIcinde([&](AsioOrtak& o) { o.istenenBoy = deger; o.haberVer(AsioOrtak::YENIDEN_ISTENDI); }); return 0;
    case kAsioLatenciesChanged: asioIcinde([](AsioOrtak& o) { o.haberVer(AsioOrtak::GECIKME_DEGISTI); }); return 1;
    default: return 0;
  }
}

#ifdef RESONA_SINAMA
inline IASIO* sahteAsioAc(const std::string& id, std::string& kod, std::string& ileti);
#endif

class AsioSurucu {
  std::shared_ptr<AsioOrtak> o; HWND pencere = nullptr; ASIOCallbacks geri{asioBlokGeldi, asioHizDegisti, asioIleti, asioBlokGeldiZamanli}; bool hazirlandi = false, calisiyor = false;

  bool dustu(const char* kod, const std::string& ileti) { std::lock_guard<std::mutex> l(o->m); o->kod = kod; o->ileti = ileti; return false; }
  bool kapatiliyor() const { return (o->istek.load() & AsioOrtak::KAPAT) != 0; }
  static std::string yazi(const char* p, size_t n) {
    n = strnlen(p, n); if (!n) return {};
    wchar_t w[256]; const int k = MultiByteToWideChar(CP_ACP, 0, p, (int)n, w, 256); std::string s = dar({w, (size_t)std::max(k, 0)});
    for (char& c : s) if ((unsigned char)c < 0x20) c = ' ';
    while (!s.empty() && s.back() == ' ') s.pop_back();
    return s;
  }
  std::string surucuDedi() { char b[256]{}; o->surucu->getErrorMessage(b); return yazi(b, sizeof b); }
  void pompala() { MSG i; while (PeekMessageW(&i, nullptr, 0, 0, PM_REMOVE)) { TranslateMessage(&i); DispatchMessageW(&i); } }
  void bekle(int ms) { MsgWaitForMultipleObjectsEx(1, &o->isVar, (DWORD)ms, QS_ALLINPUT, MWMO_INPUTAVAILABLE); pompala(); }

  bool yukle() {
#ifdef RESONA_SINAMA
    { std::string kod, ileti; o->surucu = sahteAsioAc(o->id, kod, ileti); if (!o->surucu) return dustu(kod.c_str(), ileti); std::lock_guard<std::mutex> l(o->m); o->bilgi.ad = "Sahte ASIO"; }
#else
    const auto l = asioKayitlari(HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER); const AsioKayit* a = nullptr; for (auto& x : l) if (x.ad == o->id) a = &x;
    if (!a) return dustu("surucuYok", "Bu ASIO sürücüsü bilgisayarda bulunamadı.");
    if (a->golgeli) return dustu("golgeli", "Bu ASIO sürücüsünün Windows kaydı değiştirilmiş, güvenlik için açılmadı. Sürücüyü yeniden kur.");
    { std::lock_guard<std::mutex> k(o->m); o->bilgi.ad = a->ad; }
    if (!LoadLibraryExW(a->yol.c_str(), nullptr, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32)) { fprintf(stderr, "ASIO yüklenemedi: %s\n", hataMetni(GetLastError()).c_str()); return dustu("yuklenemedi", "ASIO sürücüsü yüklenemedi. Sürücüyü yeniden kurmayı dene."); }
    const HRESULT h = CoCreateInstance(a->sinif, nullptr, CLSCTX_INPROC_SERVER, a->sinif, (void**)&o->surucu);
    if (FAILED(h) || !o->surucu) { o->surucu = nullptr; fprintf(stderr, "ASIO nesnesi kurulamadı: %s\n", hataMetni((DWORD)h).c_str()); return dustu("yuklenemedi", "ASIO sürücüsü yüklenemedi. Sürücüyü yeniden kurmayı dene."); }
#endif
    if (o->surucu->init(pencere) != ASIOTrue) { const std::string d = surucuDedi(); if (!d.empty()) fprintf(stderr, "ASIO: %s\n", d.c_str()); return dustu("asioAcilmadi", "ASIO sürücüsü açılmadı. Mikrofon takılı mı, Audition gibi başka bir program onu kullanıyor mu?"); }
    return true;
  }
  void birak() { if (o->surucu) { durdur(); o->surucu->Release(); } o->surucu = nullptr; }
  void durdur() {
    if (calisiyor) o->surucu->stop();
    asioBirakildi(); o->boy = 0;
    if (hazirlandi) o->surucu->disposeBuffers();
    calisiyor = hazirlandi = false;
  }

  bool hizla() {
    static constexpr int HIZLAR[] = {44100, 48000, 88200, 96000, 176400, 192000};
    auto khz = [](double h) { char b[32]; snprintf(b, sizeof b, "%.4g", h / 1000); std::string s = b; for (char& c : s) if (c == '.') c = ','; return s; };
    ASIOSampleRate h = 0; const ASIOError var = o->surucu->canSampleRate(o->oran);
    if (var == ASE_OK) { if (o->surucu->getSampleRate(&h) != ASE_OK || std::fabs(h - o->oran) > 0.5) { o->surucu->setSampleRate(o->oran); h = 0; o->surucu->getSampleRate(&h); } if (std::fabs(h - o->oran) <= 0.5) return true; }
    std::string l; int n = 0; for (int x : HIZLAR) if (x != o->oran && o->surucu->canSampleRate(x) == ASE_OK) { l += (n++ ? ", " : "") + khz(x); }
    if (var == ASE_OK) return dustu("oranYok", "ASIO sürücüsü " + khz(o->oran) + " kHz’e geçmedi" + (h > 0 ? ", " + khz(h) + " kHz’te kaldı. Mikrofonu kullanan öteki programları kapat." : "."));
    return dustu("oranYok", "Bu ASIO sürücüsü " + khz(o->oran) + " kHz vermiyor." + (n ? " Verdiği hızlar: " + l + " kHz." : ""));
  }
  bool kanalla(AsioBilgi& b) {
    ASIOInt32 g = 0, c = 0; if (o->surucu->getChannels(&g, &c) != ASE_OK || g < 1) return dustu("girisYok", "Bu ASIO sürücüsünde mikrofon girişi yok. Mikrofon takılı mı?");
    b.kanalSayisi = (int)std::min<ASIOInt32>(g, 64); b.kanalAdlari.clear();
    for (int i = 0; i < std::min(b.kanalSayisi, 32); i++) { ASIOChannelInfo k{}; k.channel = i; k.isInput = ASIOTrue; o->surucu->getChannelInfo(&k); b.kanalAdlari.push_back(yazi(k.name, sizeof k.name)); }
    for (size_t i = 0; i < o->kanallar.size(); i++) {
      if (o->kanallar[i] >= b.kanalSayisi) return dustu("kanalYok", "Seçilen giriş kanalı bu sürücüde yok (kanal sayısı " + std::to_string(b.kanalSayisi) + ").");
      ASIOChannelInfo k{}; k.channel = o->kanallar[i]; k.isInput = ASIOTrue; k.type = -1;
      if (o->surucu->getChannelInfo(&k) != ASE_OK || !asioBayt(k.type)) return dustu("bicimYok", std::string("Bu ASIO sürücüsünün ses biçimi desteklenmiyor (") + asioTurAdi(k.type) + ").");
      o->tur[i] = k.type; if (!i) b.bicim = asioTurAdi(k.type);
    }
    return true;
  }
  void gecikmeOku(AsioBilgi& b) { ASIOInt32 g = 0, c = 0; if (o->surucu->getLatencies(&g, &c) != ASE_OK || g < b.arabellek || g > o->oran * 2) g = b.arabellek; b.gecikme = g; }
  bool dene(int boy, AsioBilgi& b) {
    ASIOBufferInfo t[EN_COK_KANAL]{}; const int k = (int)o->kanallar.size(); for (int i = 0; i < k; i++) { t[i].isInput = ASIOTrue; t[i].channelNum = o->kanallar[(size_t)i]; }
    o->oturum++; o->sayac = 0; o->dusen = 0; o->haber = 0; asioEtkin = o.get();
    ASIOError h = o->surucu->createBuffers(t, k, boy, &geri);
    if (h != ASE_OK) { asioBirakildi(); fprintf(stderr, "ASIO %d örnek: arabellek kurulamadı (%d)\n", boy, h); return false; }
    hazirlandi = true; bool tam = true; for (int i = 0; i < k; i++) for (int j = 0; j < 2; j++) { o->tampon[i][j] = t[i].buffers[j]; tam = tam && t[i].buffers[j]; }
    b.arabellek = boy; gecikmeOku(b);
    if (tam) { o->boy.store(boy, std::memory_order_release); h = o->surucu->start(); }
    if (!tam || h != ASE_OK) { fprintf(stderr, "ASIO %d örnek: başlamadı (%d)\n", boy, h); durdur(); return false; }
    calisiyor = true;
    for (int64_t son = simdiMs() + 700 + 4000LL * boy / o->oran; o->sayac < 3 && simdiMs() < son && !kapatiliyor();) bekle(5);
    if (o->sayac >= 3) return true;
    if (!kapatiliyor()) fprintf(stderr, "ASIO %d örnek: ses gelmedi\n", boy);
    durdur(); return false;
  }
  bool ac(bool yenilendi) {
    AsioBilgi b;
    for (int tur = 0; tur < 2; tur++) {
      if (!o->surucu && !yukle()) return false;
      { std::lock_guard<std::mutex> l(o->m); b.ad = o->bilgi.ad; }
      if (kapatiliyor() || !hizla() || !kanalla(b)) return false;
      ASIOInt32 enAz = 0, enCok = 0, oneri = 0, adim = 0; if (o->surucu->getBufferSize(&enAz, &enCok, &oneri, &adim) != ASE_OK) { enAz = enCok = oneri = 256; adim = 0; }
      b.oneri = oneri; const int istenen = o->istenenBoy.exchange(0);
      auto l = asioBoylari(enAz, enCok, oneri, adim, o->oran, istenen ? istenen : !yenilendi && o->ipucuOneri == oneri ? o->ipucu : 0, yenilendi); if (tur) l.resize(std::min<size_t>(l.size(), 3));
      for (int x : l) {
        if (kapatiliyor()) return false;
        if (dene(x, b)) { b.aygitOrani = o->oran; ASIOSampleRate h = 0; if (o->surucu->getSampleRate(&h) == ASE_OK && h > 0) b.aygitOrani = (int)std::lround(h); { std::lock_guard<std::mutex> k(o->m); o->bilgi = b; } o->hazir++; SetEvent(o->olay); return true; }
      }
      birak();
    }
    return dustu("asioBaslamadi", "ASIO sürücüsü mikrofonu başlatamadı. Audition gibi mikrofonu kullanan programları kapat, sonra yeniden dene.");
  }
  void panel() {
    if (!o->surucu) return;
    o->panelAcik = true; const ASIOError h = o->surucu->controlPanel(); o->panelAcik = false;
    if (h == ASE_NotPresent) o->panelYok = true;
    SetEvent(o->olay);
  }
  void calis() {
    o->parcacik = GetCurrentThreadId(); const HRESULT co = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
    pencere = CreateWindowExW(WS_EX_TOOLWINDOW, L"STATIC", L"Resona", WS_POPUP | WS_CAPTION, -32000, -32000, 0, 0, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
    STARTUPINFOW s{}; s.cb = sizeof s; GetStartupInfoW(&s); if (pencere && (s.dwFlags & STARTF_USESHOWWINDOW) && s.wShowWindow == SW_HIDE) { static std::once_flag bir; std::call_once(bir, [&] { ShowWindow(pencere, SW_SHOWNOACTIVATE); ShowWindow(pencere, SW_HIDE); }); }
    bool acik = ac(false);
    while (acik && !kapatiliyor()) {
      if (!o->istek.load()) bekle(1000);
      const int i = o->istek.fetch_and(AsioOrtak::KAPAT);
      if (i & AsioOrtak::KAPAT) break;
      if (i & AsioOrtak::PANEL) panel();
      if (i & AsioOrtak::GECIKME) { AsioBilgi b; { std::lock_guard<std::mutex> l(o->m); b = o->bilgi; } gecikmeOku(b); { std::lock_guard<std::mutex> l(o->m); o->bilgi = b; } SetEvent(o->olay); }
      if (i & AsioOrtak::YENIDEN) { birak(); acik = ac(true); }
    }
    birak(); if (pencere) DestroyWindow(pencere);
    if (SUCCEEDED(co)) CoUninitialize();
    if (!acik) o->hata = true;
    SetEvent(o->kapandi); SetEvent(o->olay);
  }
public:
  explicit AsioSurucu(std::shared_ptr<AsioOrtak> x) : o(std::move(x)) {}
  static void baslat(std::shared_ptr<AsioOrtak> x) { std::thread([x] { AsioSurucu(x).calis(); }).detach(); }
};

class AsioBekleyen {
  std::mutex m; std::shared_ptr<AsioOrtak> o; int64_t ms = 0;
public:
  void koy(std::shared_ptr<AsioOrtak> x) { std::lock_guard<std::mutex> l(m); o = std::move(x); ms = simdiMs(); }
  int64_t sure() { std::lock_guard<std::mutex> l(m); if (o && WaitForSingleObject(o->kapandi, 0) == WAIT_OBJECT_0) o.reset(); return o ? simdiMs() - ms : -1; }
};
inline AsioBekleyen& asioBekleyen() { static AsioBekleyen b; return b; }
inline void asioKapat(std::shared_ptr<AsioOrtak> o, int ms) {
  o->iste(AsioOrtak::KAPAT);
  if (o->panelAcik) EnumThreadWindows(o->parcacik, [](HWND h, LPARAM) -> BOOL { if (IsWindowVisible(h)) PostMessageW(h, WM_CLOSE, 0, 0); return TRUE; }, 0);
  if (WaitForSingleObject(o->kapandi, (DWORD)ms) != WAIT_OBJECT_0) asioBekleyen().koy(std::move(o));
}

class AsioSaat {
  const double birim; double of = 0; bool var = false; int geciken = 0; double enAzGec = 0, ilkGec = 0; int64_t ilkQ = 0;
public:
  explicit AsioSaat(int oran) : birim(1e7 / oran) {}
  void sifirla() { var = false; geciken = 0; }
  bool olurMu(int64_t n, int64_t q) const { return !var || (double)q - (double)n * birim >= of - 20000; }
  int64_t ekle(int64_t n, int64_t boy, int64_t q, int64_t& eksik) {
    const double s = (double)q - (double)n * birim; eksik = 0;
    if (!var) { var = true; of = s; return q; }
    const double gec = s - of, esik = std::max(1.5 * (double)boy * birim, 50000.0);
    if (gec > esik) {
      if (!geciken || gec < ilkGec - 0.5 * (double)boy * birim) { geciken = 0; enAzGec = ilkGec = gec; ilkQ = q; }
      enAzGec = std::min(enAzGec, gec);
      if (++geciken >= 12 && (double)(q - ilkQ) >= 8 * (double)boy * birim) { eksik = std::llround(enAzGec / birim / (double)boy) * boy; geciken = 0; return (int64_t)std::llround(of + (double)(n + eksik) * birim); }
    } else { geciken = 0; of = gec < 0 ? s : of + gec * 0.005; }
    return (int64_t)std::llround(of + (double)n * birim);
  }
};
}
