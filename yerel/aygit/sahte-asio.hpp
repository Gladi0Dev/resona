#pragma once
#include "asio.hpp"
#include "cikis.hpp"

namespace resona {
class SahteAsio final : public IASIO {
  std::string id_; std::atomic<ULONG> sayi_{1}; const DWORD parcacik_ = GetCurrentThreadId();
  const float kat_ = (float)std::max(1, sayi("kat", 1)); int tur_, kanal_, enAz_, enCok_, oneri_, adim_, gecikme_, boy_ = 0; double oran_ = 48000, ppm_; bool eski_, konumsuz_, dongu_, zamanli_ = false;
  std::vector<int> acik_; std::vector<std::vector<uint8_t>> tampon_; ASIOCallbacks geri_{}; HANDLE dur_ = CreateEventW(nullptr, TRUE, FALSE, nullptr); std::thread is_; std::atomic<int64_t> konum_{0};
  static std::atomic<int>& acilis() { static std::atomic<int> a{0}; return a; }

  std::string ayar(const char* ad) const {
    const std::string i = ";" + id_ + ";", a = std::string(";") + ad; for (size_t n = 0; (n = i.find(a, n)) != std::string::npos; n++) { const char c = i[n + a.size()]; if (c == '=') { n += a.size() + 1; return i.substr(n, i.find(';', n) - n); } if (c == ';') return "1"; }
    return {};
  }
  int sayi(const char* ad, int yoksa) const { const std::string s = ayar(ad); return s.empty() ? yoksa : atoi(s.c_str()); }
  bool var(const char* ad) const { return !ayar(ad).empty(); }
  void denetle() const { if (GetCurrentThreadId() != parcacik_) { fprintf(stderr, "sahte asio: yanlış iş parçacığı\n"); TerminateProcess(GetCurrentProcess(), 77); } }
  static void cok() { volatile int* p = nullptr; *p = 1; }

  void koy(uint8_t* p, int64_t s) const {
    const int32_t x = (int32_t)s;
    auto yaz = [&](const void* v, int n) { memcpy(p, v, (size_t)n); };
    switch (tur_) {
      case ASIOSTInt16LSB: { const int16_t v = (int16_t)(x >> 8); yaz(&v, 2); break; }
      case ASIOSTInt24LSB: yaz(&x, 3); break;
      case ASIOSTInt32LSB: { const int32_t v = (int32_t)((uint32_t)x << 8); yaz(&v, 4); break; }
      case ASIOSTFloat32LSB: { const float v = (float)x / 8388608.f * kat_; yaz(&v, 4); break; }
      case ASIOSTFloat64LSB: { const double v = (double)x / 8388608.0; yaz(&v, 8); break; }
      case ASIOSTInt32LSB16: { const int32_t v = x >> 8; yaz(&v, 4); break; }
      case ASIOSTInt32LSB18: { const int32_t v = x >> 6; yaz(&v, 4); break; }
      case ASIOSTInt32LSB20: { const int32_t v = x >> 4; yaz(&v, 4); break; }
      case ASIOSTInt32LSB24: { const int32_t v = x & 0xFFFFFF; yaz(&v, 4); break; }
      default: break;
    }
  }
  void calis() {
    ProAudio pa; Bekleyici b; const double hiz = oran_ * (1 + ppm_ * 1e-6) * (var("yanlisHiz") ? sayi("yanlisHiz", 0) / oran_ : 1); const int bayt = std::max(1, asioBayt(tur_));
    const int64_t q0 = simdi100ns(), basMs = simdiMs(); int64_t n = 0, gercek = 0; int yari = 0; auto& so = sahteOrtam(); bool resetli = false, hizli = false, gecti = false;
    auto ms = [&](const char* ad) { const int x = sayi(ad, 0); return x && simdiMs() - basMs >= x; };
    const std::string bs = ayar("bosluk"); const int64_t bosBas = bs.empty() ? -1 : atoll(bs.c_str()), bosBoy = bs.empty() ? 0 : atoll(bs.c_str() + bs.find(':') + 1);
    int64_t takil = sayi("takil", 0); const int64_t yitir = (int64_t)(oran_ * sayi("yitir", 0) / 1000); int64_t yitme = (int64_t)oran_;
    for (;;) {
      if (bosBas >= 0 && gercek <= bosBas && gercek + boy_ > bosBas) { n += bosBoy; gercek += bosBoy; }
      if (yitir && gercek >= yitme) { yitme += (int64_t)oran_; n += yitir; gercek += yitir; }
      const int64_t an = q0 + (int64_t)((double)(gercek + boy_) * 1e7 / hiz);
      if (!b.bekle(dur_, an - simdi100ns())) return;
      if (ms("cok")) cok();
      if (ms("don") || (ms("sus"))) { WaitForSingleObject(dur_, INFINITE); return; }
      if (takil && ms("takil")) { takil = 0; if (WaitForSingleObject(dur_, (DWORD)sayi("takilMs", 120)) == WAIT_OBJECT_0) return; }
      for (size_t c = 0; c < acik_.size(); c++) {
        uint8_t* p = tampon_[c * 2 + (size_t)yari].data();
        for (int i = 0; i < boy_; i++) {
          int64_t v = (n + i) & 0x7FFFFF; if (acik_[c] & 1) v = -v;
          if (dongu_) { const int64_t s = (int64_t)std::floor((double)(an - so.q0) * oran_ / 1e7 - (double)so.gecikme) - gecikme_ + i, son = so.son.load(std::memory_order_acquire); v = so.oran == (int)oran_ && s >= 0 && s < son && s > son - SahteOrtam::N ? std::lround(so.v[(size_t)((s & (SahteOrtam::N - 1)) * 2)].load(std::memory_order_relaxed) * 8388607.f) : 0; }
          koy(p + i * bayt, v);
        }
      }
      konum_ = n;
      if (zamanli_) {
        ASIOTime t{}; t.timeInfo.flags = kSystemTimeValid | (konumsuz_ ? 0 : kSamplePositionValid) | kSampleRateValid; t.timeInfo.sampleRate = oran_; t.timeInfo.samplePosition.hi = (ASIOUInt32)(n >> 32); t.timeInfo.samplePosition.lo = (ASIOUInt32)n; geri_.bufferSwitchTimeInfo(&t, yari, ASIOFalse);
      } else geri_.bufferSwitch(yari, ASIOFalse);
      if (ms("reset") && !resetli && acilis() <= sayi("kez", 1)) { resetli = true; geri_.asioMessage(kAsioResetRequest, 0, nullptr, nullptr); }
      if (ms("yeniBoy") && !resetli && acilis() <= 1) { resetli = true; geri_.asioMessage(kAsioBufferSizeChange, 512, nullptr, nullptr); }
      if (ms("hizDegis") && !hizli && acilis() <= 1) { hizli = true; geri_.sampleRateDidChange(96000); }
      if (ms("gecikmeDegis") && !gecti) { gecti = true; gecikme_ += 100; geri_.asioMessage(kAsioLatenciesChanged, 0, nullptr, nullptr); }
      n += boy_; gercek += boy_; yari ^= 1;
    }
  }

public:
  explicit SahteAsio(std::string id) : id_(std::move(id)), tur_(sayi("tur", ASIOSTFloat32LSB)), kanal_(sayi("kanal", 2)), enAz_(sayi("enAz", 144)), enCok_(sayi("enCok", 2048)), oneri_(sayi("oneri", 144)), adim_(sayi("adim", 16)), gecikme_(sayi("gecikme", 0)), ppm_(sayi("ppm", 0)), eski_(var("eski")), konumsuz_(var("konumsuz")), dongu_(var("dongu")) { acilis()++; }
  ~SahteAsio() { if (is_.joinable()) stop(); CloseHandle(dur_); }
  STDMETHODIMP QueryInterface(REFIID, void** p) override { *p = nullptr; return E_NOINTERFACE; }
  STDMETHODIMP_(ULONG) AddRef() override { return ++sayi_; }
  STDMETHODIMP_(ULONG) Release() override { const ULONG n = --sayi_; if (!n) delete this; return n; }
  ASIOBool init(void* p) override { denetle(); if (var("initCok")) cok(); if (var("initDon")) Sleep(INFINITE); if (acilis() > 1) Sleep((DWORD)sayi("sonraBekle", 0)); return IsWindow((HWND)p) && !var("acilmaz") ? ASIOTrue : ASIOFalse; }
  void getDriverName(char* ad) override { strcpy_s(ad, kASIODriverNameLength, "Sahte"); }
  ASIOInt32 getDriverVersion() override { return 1; }
  void getErrorMessage(char* m) override { strcpy_s(m, kASIOErrorMessageLength, "Driver open Failure"); }
  ASIOError start() override {
    denetle(); if (boy_ <= sayi("baslamaz", 144) && oran_ <= 48000) return -999;
    ResetEvent(dur_); if (var("sessiz")) return ASE_OK;
    is_ = std::thread([this] { calis(); }); return ASE_OK;
  }
  ASIOError stop() override { denetle(); if (var("don") || var("stopDon")) Sleep(INFINITE); if (const int x = sayi("stopBekle", 0)) Sleep((DWORD)x); SetEvent(dur_); if (is_.joinable()) is_.join(); return ASE_OK; }
  ASIOError getChannels(ASIOInt32* g, ASIOInt32* c) override { *g = kanal_; *c = 2; return kanal_ ? ASE_OK : ASE_NotPresent; }
  ASIOError getLatencies(ASIOInt32* g, ASIOInt32* c) override { *g = gecikme_ ? gecikme_ : boy_; *c = boy_; return ASE_OK; }
  ASIOError getBufferSize(ASIOInt32* a, ASIOInt32* b, ASIOInt32* c, ASIOInt32* d) override { *a = enAz_; *b = enCok_; *c = acilis() > 1 ? sayi("sonraOneri", oneri_) : oneri_; *d = adim_; return ASE_OK; }
  ASIOError canSampleRate(ASIOSampleRate h) override { return h == 48000 || h == 96000 || h == 192000 ? ASE_OK : ASE_NoClock; }
  ASIOError getSampleRate(ASIOSampleRate* h) override { *h = oran_; return ASE_OK; }
  ASIOError setSampleRate(ASIOSampleRate h) override { denetle(); if (var("hizSabit")) return ASE_InvalidMode; oran_ = h; return ASE_OK; }
  ASIOError getClockSources(ASIOClockSource*, ASIOInt32* n) override { *n = 0; return ASE_OK; }
  ASIOError setClockSource(ASIOInt32) override { return ASE_OK; }
  ASIOError getSamplePosition(ASIOSamples* s, ASIOTimeStamp* t) override { const int64_t n = konum_; s->hi = (ASIOUInt32)(n >> 32); s->lo = (ASIOUInt32)n; t->hi = t->lo = 0; return konumsuz_ ? ASE_SPNotAdvancing : ASE_OK; }
  ASIOError getChannelInfo(ASIOChannelInfo* k) override { if (k->channel < 0 || k->channel >= kanal_) return ASE_InvalidParameter; k->type = tur_; k->isActive = ASIOFalse; k->channelGroup = 0; sprintf_s(k->name, "Giriş %d", (int)k->channel + 1); return ASE_OK; }
  ASIOError createBuffers(ASIOBufferInfo* t, ASIOInt32 k, ASIOInt32 boy, ASIOCallbacks* g) override {
    denetle(); if (boy < enAz_ || boy > enCok_ || (adim_ > 0 && (boy - enAz_) % adim_) || k < 1) return ASE_InvalidMode;
    acik_.clear(); tampon_.assign((size_t)k * 2, std::vector<uint8_t>((size_t)boy * 8)); boy_ = boy; geri_ = *g; if (!gecikme_) gecikme_ = boy;
    for (int i = 0; i < k; i++) { if (!t[i].isInput || t[i].channelNum < 0 || t[i].channelNum >= kanal_ || std::find(acik_.begin(), acik_.end(), t[i].channelNum) != acik_.end()) return ASE_InvalidMode; acik_.push_back(t[i].channelNum); for (int j = 0; j < 2; j++) t[i].buffers[j] = tampon_[(size_t)(i * 2 + j)].data(); }
    zamanli_ = !eski_ && geri_.asioMessage(kAsioSelectorSupported, kAsioSupportsTimeInfo, nullptr, nullptr) == 1 && geri_.asioMessage(kAsioSupportsTimeInfo, 0, nullptr, nullptr) == 1; return ASE_OK;
  }
  ASIOError disposeBuffers() override { denetle(); if (is_.joinable()) stop(); if (tampon_.empty()) return ASE_InvalidMode; tampon_.clear(); acik_.clear(); return ASE_OK; }
  ASIOError controlPanel() override {
    denetle(); if (var("panelsiz")) return ASE_NotPresent;
    HWND h = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, L"STATIC", L"Sahte panel", WS_OVERLAPPEDWINDOW, -30000, -30000, 200, 100, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
    ShowWindow(h, SW_SHOWNORMAL); fprintf(stderr, "sahte panel: %s\n", IsWindowVisible(h) ? "görünür" : "gizli"); fflush(stderr);
    if (var("panelModal")) for (MSG i; IsWindow(h) && GetMessageW(&i, nullptr, 0, 0) > 0;) { TranslateMessage(&i); if (i.message == WM_CLOSE) { DestroyWindow(h); break; } DispatchMessageW(&i); }
    else { Sleep(50); DestroyWindow(h); }
    return ASE_OK;
  }
  ASIOError future(ASIOInt32, void*) override { return ASE_InvalidParameter; }
  ASIOError outputReady() override { return ASE_NotPresent; }
};

inline IASIO* sahteAsioAc(const std::string& id, std::string& kod, std::string& ileti) {
  if (id.rfind("sahte:", 0) != 0) { kod = "surucuYok"; ileti = "Bu ASIO sürücüsü bilgisayarda bulunamadı."; return nullptr; }
  return new SahteAsio(id.substr(6));
}

inline std::vector<std::pair<std::string, std::string>> asioListesi() {
  std::vector<std::pair<std::string, std::string>> l; const std::string e = ortam("RESONA_ASIO_LISTE");
  for (size_t i = 0; i < e.size();) { size_t s = e.find('\n', i); if (s == std::string::npos) s = e.size(); const std::string x = e.substr(i, s - i); const size_t b = x.find('|'); if (b != std::string::npos) l.push_back({"sahte:" + x.substr(b + 1), x.substr(0, b)}); i = s + 1; }
  const std::string h = ortam("RESONA_ASIO_KAYIT"); HKEY k = nullptr, m = nullptr, u = nullptr;
  if (!h.empty() && RegLoadAppKeyW(genis(h).c_str(), &k, KEY_ALL_ACCESS, REG_PROCESS_APPKEY, 0) == ERROR_SUCCESS) {
    RegCreateKeyW(k, L"makine", &m); RegCreateKeyW(k, L"kullanici", &u);
    auto yaz = [](HKEY kok, const std::wstring& a, const wchar_t* ad, const std::wstring& v) { RegSetKeyValueW(kok, a.c_str(), ad, REG_SZ, v.c_str(), (DWORD)(v.size() + 1) * 2); };
    auto surucu = [&](const wchar_t* ad, const std::wstring& c, const std::wstring& dll) { yaz(m, std::wstring(L"SOFTWARE\\ASIO\\") + ad, L"CLSID", c); yaz(m, L"SOFTWARE\\Classes\\CLSID\\" + c + L"\\InprocServer32", nullptr, dll); };
    surucu(L"Düz", L"{11111111-1111-1111-1111-111111111111}", L"C:\\Windows\\System32\\kernel32.dll"); surucu(L"Kısa yol", L"{22222222-2222-2222-2222-222222222222}", L"kernel32.dll");
    surucu(L"Ağdaki", L"{33333333-3333-3333-3333-333333333333}", L"\\\\127.0.0.1\\yok\\a.dll"); surucu(L"Silinmiş", L"{44444444-4444-4444-4444-444444444444}", L"C:\\yok\\a.dll"); surucu(L"Göreli", L"{55555555-5555-5555-5555-555555555555}", L"..\\a.dll");
    surucu(L"Gölgeli", L"{66666666-6666-6666-6666-666666666666}", L"C:\\Windows\\System32\\kernel32.dll"); yaz(u, L"SOFTWARE\\Classes\\CLSID\\{66666666-6666-6666-6666-666666666666}\\InprocServer32", nullptr, L"C:\\kotu.dll"); yaz(m, L"SOFTWARE\\ASIO\\Bozuk", L"CLSID", L"değil");
    for (auto& a : asioKayitlari(m, u)) l.push_back({"kayit:" + a.ad, a.ad + (a.golgeli ? " (golgeli)" : "") + "=" + dar(a.yol)});
    RegCloseKey(m); RegCloseKey(u); RegCloseKey(k);
  }
  return l;
}
}
