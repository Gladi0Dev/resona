#pragma once
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef UNICODE
#define UNICODE
#endif
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#endif
#include <windows.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace resona {
static_assert(sizeof(void*) == 8, "yalnız x64");
constexpr int EN_COK_KANAL = 8;
constexpr uint32_t EN_COK_CERCEVE = 64 * 1024;

inline std::wstring genis(std::string_view s) {
  if (s.empty()) return {};
  int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.data(), (int)s.size(), nullptr, 0);
  std::wstring w((size_t)std::max(n, 0), L'\0');
  if (n > 0) MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.data(), (int)s.size(), w.data(), n);
  return w;
}
inline std::string dar(std::wstring_view w) {
  if (w.empty()) return {};
  int n = WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), nullptr, 0, nullptr, nullptr);
  std::string s((size_t)std::max(n, 0), '\0');
  if (n > 0) WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), s.data(), n, nullptr, nullptr);
  return s;
}
inline int64_t simdi100ns() {
  static const int64_t f = [] { LARGE_INTEGER l; QueryPerformanceFrequency(&l); return (int64_t)l.QuadPart; }();
  LARGE_INTEGER c; QueryPerformanceCounter(&c);
  return c.QuadPart / f * 10000000 + c.QuadPart % f * 10000000 / f;
}
inline int64_t simdiMs() { return simdi100ns() / 10000; }

inline void sertlestir() {
  SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX);
  SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_APPLICATION_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32);
  SetDllDirectoryW(L"");
  PROCESS_MITIGATION_IMAGE_LOAD_POLICY p{};
  p.NoRemoteImages = 1; p.NoLowMandatoryLabelImages = 1;
  SetProcessMitigationPolicy(ProcessImageLoadPolicy, &p, sizeof p);
  wchar_t yol[MAX_PATH * 4]; DWORD n = GetModuleFileNameW(nullptr, yol, (DWORD)std::size(yol));
  if (n && n < std::size(yol)) { if (wchar_t* s = wcsrchr(yol, L'\\')) { *s = 0; SetCurrentDirectoryW(yol); } }
}
inline bool boruMu(HANDLE h) { return h && h != INVALID_HANDLE_VALUE && GetFileType(h) == FILE_TYPE_PIPE; }

#ifdef RESONA_SINAMA
inline std::string ortam(const char* ad) { char b[1024]; DWORD n = GetEnvironmentVariableA(ad, b, sizeof b); return n && n < sizeof b ? std::string(b, n) : std::string(); }
#endif

inline uint32_t crc32(const void* veri, size_t boy, uint32_t onceki = 0) {
  static const auto t = [] {
    std::vector<uint32_t> v(8 * 256);
    for (uint32_t i = 0; i < 256; i++) { uint32_t c = i; for (int k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320u ^ (c >> 1) : c >> 1; v[i] = c; }
    for (uint32_t i = 0; i < 256; i++) for (int j = 1; j < 8; j++) v[j * 256 + i] = v[v[(j - 1) * 256 + i] & 255] ^ (v[(j - 1) * 256 + i] >> 8);
    return v;
  }();
  const uint8_t* p = (const uint8_t*)veri;
  uint32_t c = ~onceki;
  while (boy >= 8) {
    uint64_t x; memcpy(&x, p, 8); x ^= c;
    c = t[7 * 256 + (x & 255)] ^ t[6 * 256 + (x >> 8 & 255)] ^ t[5 * 256 + (x >> 16 & 255)] ^ t[4 * 256 + (x >> 24 & 255)]
      ^ t[3 * 256 + (x >> 32 & 255)] ^ t[2 * 256 + (x >> 40 & 255)] ^ t[256 + (x >> 48 & 255)] ^ t[x >> 56];
    p += 8; boy -= 8;
  }
  while (boy--) c = t[(c ^ *p++) & 255] ^ (c >> 8);
  return ~c;
}
inline std::string onaltilik(uint32_t v) { char b[9]; snprintf(b, sizeof b, "%08x", v); return b; }

struct Json {
  enum Tur : uint8_t { Bos, Mantik, Sayi, Metin, Dizi, Nesne } tur = Bos;
  bool m = false; double s = 0; std::string metin; std::vector<Json> dizi; std::vector<std::pair<std::string, Json>> alan;
  const Json* al(std::string_view ad) const { if (tur != Nesne) return nullptr; for (auto& [k, v] : alan) if (k == ad) return &v; return nullptr; }
  std::string yazi(std::string_view ad) const { auto* j = al(ad); return j && j->tur == Metin ? j->metin : std::string(); }
  bool yaziMi(std::string_view ad) const { auto* j = al(ad); return j && j->tur == Metin; }
  bool bosMu(std::string_view ad) const { auto* j = al(ad); return !j || j->tur == Bos; }
  bool mantik(std::string_view ad) const { auto* j = al(ad); return j && j->tur == Mantik && j->m; }
  bool sayi(std::string_view ad, double& d) const { auto* j = al(ad); if (!j || j->tur != Sayi) return false; d = j->s; return true; }
  bool tam(std::string_view ad, int64_t enAz, int64_t enCok, int64_t& d) const {
    double x; if (!sayi(ad, x) || std::floor(x) != x || x < (double)enAz || x > (double)enCok) return false; d = (int64_t)x; return true;
  }
};
class JsonOkuyucu {
  const char *p, *e;
  void bosluk() { while (p < e && (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r')) p++; }
  bool sabit(const char* s) { size_t n = strlen(s); if ((size_t)(e - p) < n || memcmp(p, s, n)) return false; p += n; return true; }
  bool kod(uint32_t& v) { if (e - p < 4) return false; v = 0; for (int i = 0; i < 4; i++) { char c = *p++; v <<= 4; if (c >= '0' && c <= '9') v |= c - '0'; else if (c >= 'a' && c <= 'f') v |= c - 'a' + 10; else if (c >= 'A' && c <= 'F') v |= c - 'A' + 10; else return false; } return true; }
  bool metin(std::string& o) {
    if (p >= e || *p != '"') return false;
    p++;
    while (p < e) {
      unsigned char c = (unsigned char)*p++;
      if (c == '"') return true;
      if (c < 0x20) return false;
      if (c != '\\') { o += (char)c; continue; }
      if (p >= e) return false;
      switch (*p++) {
        case '"': o += '"'; break; case '\\': o += '\\'; break; case '/': o += '/'; break;
        case 'b': o += '\b'; break; case 'f': o += '\f'; break; case 'n': o += '\n'; break; case 'r': o += '\r'; break; case 't': o += '\t'; break;
        case 'u': {
          uint32_t v; if (!kod(v)) return false;
          if (v >= 0xDC00 && v < 0xE000) return false;
          if (v >= 0xD800 && v < 0xDC00) { uint32_t w; if (!sabit("\\u") || !kod(w) || w < 0xDC00 || w > 0xDFFF) return false; v = 0x10000 + ((v - 0xD800) << 10) + (w - 0xDC00); }
          if (v < 0x80) o += (char)v;
          else if (v < 0x800) { o += (char)(0xC0 | v >> 6); o += (char)(0x80 | (v & 63)); }
          else if (v < 0x10000) { o += (char)(0xE0 | v >> 12); o += (char)(0x80 | (v >> 6 & 63)); o += (char)(0x80 | (v & 63)); }
          else { o += (char)(0xF0 | v >> 18); o += (char)(0x80 | (v >> 12 & 63)); o += (char)(0x80 | (v >> 6 & 63)); o += (char)(0x80 | (v & 63)); }
          break; }
        default: return false;
      }
    }
    return false;
  }
  bool sayi(double& d) {
    const char* b = p;
    if (p < e && *p == '-') p++;
    if (p >= e || *p < '0' || *p > '9') return false;
    if (*p == '0' && p + 1 < e && p[1] >= '0' && p[1] <= '9') return false;
    while (p < e && *p >= '0' && *p <= '9') p++;
    if (p < e && *p == '.') { p++; if (p >= e || *p < '0' || *p > '9') return false; while (p < e && *p >= '0' && *p <= '9') p++; }
    if (p < e && (*p == 'e' || *p == 'E')) { p++; if (p < e && (*p == '+' || *p == '-')) p++; if (p >= e || *p < '0' || *p > '9') return false; while (p < e && *p >= '0' && *p <= '9') p++; }
    if (p - b > 64) return false;
    d = strtod(std::string(b, p).c_str(), nullptr);
    return std::isfinite(d);
  }
  bool deger(Json& j, int derinlik) {
    if (derinlik > 8) return false;
    bosluk();
    if (p >= e) return false;
    if (*p == '"') { j.tur = Json::Metin; return metin(j.metin); }
    if (*p == '{') {
      j.tur = Json::Nesne; p++; bosluk();
      if (p < e && *p == '}') { p++; return true; }
      for (;;) {
        std::string k; bosluk(); if (!metin(k)) return false;
        if (j.al(k)) return false;
        bosluk(); if (p >= e || *p++ != ':') return false;
        Json v; if (!deger(v, derinlik + 1)) return false;
        j.alan.emplace_back(std::move(k), std::move(v)); bosluk();
        if (p >= e) return false;
        if (*p == ',') { p++; continue; }
        if (*p == '}') { p++; return true; }
        return false;
      }
    }
    if (*p == '[') {
      j.tur = Json::Dizi; p++; bosluk();
      if (p < e && *p == ']') { p++; return true; }
      for (;;) {
        Json v; if (!deger(v, derinlik + 1)) return false;
        j.dizi.push_back(std::move(v)); bosluk();
        if (p >= e) return false;
        if (*p == ',') { p++; continue; }
        if (*p == ']') { p++; return true; }
        return false;
      }
    }
    if (sabit("true")) { j.tur = Json::Mantik; j.m = true; return true; }
    if (sabit("false")) { j.tur = Json::Mantik; return true; }
    if (sabit("null")) return true;
    j.tur = Json::Sayi; return sayi(j.s);
  }
public:
  static bool oku(std::string_view s, Json& j) {
    if (s.size() > EN_COK_CERCEVE) return false;
    if (!s.empty() && !MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.data(), (int)s.size(), nullptr, 0)) return false;
    JsonOkuyucu o; o.p = s.data(); o.e = s.data() + s.size();
    if (!o.deger(j, 0)) return false;
    o.bosluk(); return o.p == o.e;
  }
};
class Yaz {
  std::string o = "{";
  void ad(const char* a) { if (o.size() > 1) o += ','; o += '"'; o += a; o += "\":"; }
public:
  static std::string tirnak(std::string_view m) {
    std::string r = "\"";
    for (unsigned char c : m) { if (c == '"' || c == '\\') { r += '\\'; r += (char)c; } else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); r += b; } else r += (char)c; }
    return r += '"';
  }
  static std::string kisa(double d) { char b[32]; if (!std::isfinite(d)) d = 0; snprintf(b, sizeof b, "%.6g", d); return b; }
  Yaz& s(const char* a, std::string_view m) { ad(a); o += tirnak(m); return *this; }
  Yaz& sBos(const char* a, std::string_view m) { ad(a); if (m.empty()) o += "null"; else o += tirnak(m); return *this; }
  Yaz& n(const char* a, int64_t v) { ad(a); o += std::to_string(v); return *this; }
  Yaz& d(const char* a, double v) { ad(a); o += kisa(v); return *this; }
  Yaz& b(const char* a, bool v) { ad(a); o += v ? "true" : "false"; return *this; }
  Yaz& ham(const char* a, std::string_view v) { ad(a); o += v; return *this; }
  std::string bitir() { return o + "}"; }
};
inline std::string hataMetni(DWORD k) {
  wchar_t* m = nullptr;
  DWORD n = FormatMessageW(FORMAT_MESSAGE_ALLOCATE_BUFFER | FORMAT_MESSAGE_FROM_SYSTEM | FORMAT_MESSAGE_IGNORE_INSERTS, nullptr, k, 0, (LPWSTR)&m, 0, nullptr);
  std::string s = n ? dar({m, n}) : std::string(); if (m) LocalFree(m);
  while (!s.empty() && (s.back() == '\n' || s.back() == '\r' || s.back() == ' ')) s.pop_back();
  char b[16]; snprintf(b, sizeof b, "0x%lx", (unsigned long)k);
  return s.empty() ? std::string(b) : s + " (" + b + ")";
}

class Kanal {
  HANDLE h; HANDLE olay;
  template <class F> bool isle(F f, uint8_t* p, size_t n) {
    while (n) {
      OVERLAPPED o{}; o.hEvent = olay; ResetEvent(olay);
      DWORD k = 0;
      if (!f(h, p, (DWORD)std::min<size_t>(n, 1 << 20), &o) && GetLastError() != ERROR_IO_PENDING) return false;
      if (!GetOverlappedResult(h, &o, &k, TRUE) || !k) return false;
      p += k; n -= k;
    }
    return true;
  }
public:
  explicit Kanal(HANDLE t) : h(t), olay(CreateEventW(nullptr, TRUE, FALSE, nullptr)) {}
  Kanal(const Kanal&) = delete;
  ~Kanal() { CloseHandle(olay); }
  bool oku(void* p, size_t n) { return isle([](HANDLE h, uint8_t* p, DWORD n, OVERLAPPED* o) { return ReadFile(h, p, n, nullptr, o); }, (uint8_t*)p, n); }
  bool yaz(const void* p, size_t n) { return isle([](HANDLE h, uint8_t* p, DWORD n, OVERLAPPED* o) { return WriteFile(h, p, n, nullptr, o); }, (uint8_t*)p, n); }
  enum Sonuc { Tamam, Kapandi, Bozuk };
  Sonuc cerceveOku(Json& j) {
    uint32_t n; if (!oku(&n, 4)) return Kapandi;
    if (n < 2 || n > EN_COK_CERCEVE) return Bozuk;
    std::string g(n, '\0'); if (!oku(g.data(), n)) return Kapandi;
    return JsonOkuyucu::oku(g, j) && j.tur == Json::Nesne ? Tamam : Bozuk;
  }
  bool cerceveYaz(const std::string& g) {
    std::string t(4, '\0'); uint32_t n = (uint32_t)g.size(); if (n > EN_COK_CERCEVE) return false;
    memcpy(t.data(), &n, 4); t += g; return yaz(t.data(), t.size());
  }
};

template <class T, size_t N> class Kuyruk {
  static_assert((N & (N - 1)) == 0);
  T v[N]; alignas(64) std::atomic<size_t> b{0}; alignas(64) std::atomic<size_t> s{0};
public:
  bool koy(const T& x) { size_t i = s.load(std::memory_order_relaxed); if (i - b.load(std::memory_order_acquire) >= N) return false; v[i & (N - 1)] = x; s.store(i + 1, std::memory_order_release); return true; }
  bool al(T& x) { size_t i = b.load(std::memory_order_relaxed); if (i == s.load(std::memory_order_acquire)) return false; x = v[i & (N - 1)]; b.store(i + 1, std::memory_order_release); return true; }
};
template <class T> class Anlik {
  static_assert(sizeof(T) % 8 == 0 && std::is_trivially_copyable_v<T>);
  static constexpr size_t N = sizeof(T) / 8;
  std::atomic<uint64_t> sira{0}; std::atomic<uint64_t> k[N]{};
public:
  void yaz(const T& x) {
    uint64_t t[N]; memcpy(t, &x, sizeof x); uint64_t s = sira.load(std::memory_order_relaxed);
    sira.store(s + 1, std::memory_order_relaxed); std::atomic_thread_fence(std::memory_order_release);
    for (size_t i = 0; i < N; i++) k[i].store(t[i], std::memory_order_relaxed);
    sira.store(s + 2, std::memory_order_release);
  }
  bool oku(T& x) const {
    uint64_t t[N];
    for (;;) {
      uint64_t s = sira.load(std::memory_order_acquire); if (!s) return false; if (s & 1) { YieldProcessor(); continue; }
      for (size_t i = 0; i < N; i++) t[i] = k[i].load(std::memory_order_relaxed);
      std::atomic_thread_fence(std::memory_order_acquire);
      if (sira.load(std::memory_order_relaxed) == s) { memcpy(&x, t, sizeof x); return true; }
    }
  }
};

constexpr int HALKA_SANIYE = 20;
constexpr uint32_t BOSLUK_KAPASITE = 8192;
constexpr uint32_t HALKA_SIHIR = 0x484c4244;
struct Denetim {
  uint32_t sihir, surum;
  alignas(64) std::atomic<int64_t> yaz;
  std::atomic<int64_t> kayitBas, kayitSon, kayitQpc;
  std::atomic<uint32_t> boslukSayisi;
  alignas(64) std::atomic<int64_t> onay;
  struct { std::atomic<int64_t> bas, boy; } bosluk[BOSLUK_KAPASITE];
};
static_assert(std::atomic<int64_t>::is_always_lock_free);
constexpr size_t HALKA_VERI = (sizeof(Denetim) + 65535) & ~size_t(65535);
struct Halka {
  Denetim* d = nullptr; float* veri = nullptr; int64_t kap = 0; int kanal = 0; int oran = 0;
  static size_t boy(int64_t kap, int kanal) { return HALKA_VERI + (size_t)kap * (size_t)kanal * 4; }
  bool bagla(HANDLE bolum, int o, int k) {
    oran = o; kanal = k; kap = (int64_t)o * HALKA_SANIYE;
    void* p = MapViewOfFile(bolum, FILE_MAP_READ | FILE_MAP_WRITE, 0, 0, boy(kap, k));
    if (!p) return false;
    d = (Denetim*)p; veri = (float*)((uint8_t*)p + HALKA_VERI); return true;
  }
  void coz() { if (d) UnmapViewOfFile(d); d = nullptr; veri = nullptr; }
  template <class F> void parca(int64_t bas, int64_t n, F f) const {
    while (n > 0) { int64_t i = bas % kap, k = std::min(n, kap - i); f(veri + i * kanal, k); bas += k; n -= k; }
  }
};
inline bool oranGecerli(int64_t o) { return o == 44100 || o == 48000 || o == 88200 || o == 96000 || o == 176400 || o == 192000; }
}
