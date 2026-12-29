#pragma once
#include "../ortak/ortak.hpp"
#include <bcrypt.h>

namespace resona {
inline std::wstring yolHazirla(const std::string& u) {
  std::wstring y = genis(u);
  for (auto& c : y) { if (c < 32 || wcschr(L"<>\"|?*", c)) return {}; if (c == L'/') c = L'\\'; }
  size_t kok;
  bool ag = false;
  if (y.size() > 3 && iswalpha(y[0]) && y[1] == L':' && y[2] == L'\\') kok = 3;
  else if (y.size() > 4 && y[0] == L'\\' && y[1] == L'\\' && y[2] != L'\\' && y[2] != L'.') { kok = 2; ag = true; }
  else return {};
  if (y.find(L':', kok) != std::wstring::npos || y.size() > 32000) return {};
  std::wstring d = L"\\" + y + L"\\";
  if (d.find(L"\\..\\") != std::wstring::npos || d.find(L"\\.\\") != std::wstring::npos) return {};
  return ag ? L"\\\\?\\UNC" + y.substr(1) : L"\\\\?\\" + y;
}
inline std::string yolGoster(const std::wstring& y) {
  if (y.rfind(L"\\\\?\\UNC\\", 0) == 0) return dar(L"\\\\" + y.substr(8));
  return dar(y.rfind(L"\\\\?\\", 0) == 0 ? y.substr(4) : y);
}
inline std::wstring klasoru(const std::wstring& y) { return y.substr(0, y.rfind(L'\\')); }
inline std::wstring adi(const std::wstring& y) { return y.substr(y.rfind(L'\\') + 1); }
inline std::wstring govde(const std::wstring& ad) { size_t n = ad.rfind(L'.'); return n == std::wstring::npos || n == 0 ? ad : ad.substr(0, n); }

class Disk {
#ifdef RESONA_SINAMA
  std::string tur; int64_t esik = -1, sayac = 0;
public:
  std::wstring bozuk;
  Disk() { std::string o = ortam("RESONA_DISK_HATASI"); size_t n = o.find('@'); if (n != std::string::npos) { tur = o.substr(0, n); esik = strtoll(o.c_str() + n + 1, nullptr, 10); } }
private:
  bool bozuldu(const std::wstring& y) const { return esik >= 0 && sayac >= esik && !bozuk.empty() && klasoru(y) == bozuk; }
  bool hataVer(const std::wstring& y, char is, DWORD& h, bool ustune = false) {
    if (!bozuldu(y)) return false;
    if (tur == "dolu") { if (is == 'y' && !ustune) { h = ERROR_DISK_FULL; return true; } }
    else if (tur == "kilitli") { if (is == 'y') { h = ERROR_LOCK_VIOLATION; return true; } }
    else if (tur == "kaybolan") { h = is == 'a' ? ERROR_PATH_NOT_FOUND : ERROR_NO_SUCH_DEVICE; return true; }
    else if (tur == "yavas" && is == 'b') Sleep(1500);
    return false;
  }
  void say(const std::wstring& y, DWORD n) { if (klasoru(y) == bozuk) sayac += n; }
#else
  static bool hataVer(const std::wstring&, char, DWORD&, bool = false) { return false; }
  static void say(const std::wstring&, DWORD) {}
#endif
public:
  HANDLE yeni(const std::wstring& y, DWORD& hata) {
    if (hataVer(y, 'a', hata)) return INVALID_HANDLE_VALUE;
    HANDLE h = CreateFileW(y.c_str(), GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ, nullptr, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (h == INVALID_HANDLE_VALUE) hata = GetLastError();
    return h;
  }
  HANDLE okumaya(const std::wstring& y, DWORD& hata) {
    if (hataVer(y, 'a', hata)) return INVALID_HANDLE_VALUE;
    HANDLE h = CreateFileW(y.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, nullptr);
    if (h == INVALID_HANDLE_VALUE) hata = GetLastError();
    return h;
  }
  HANDLE ekle(const std::wstring& y, DWORD& hata) {
    if (hataVer(y, 'a', hata)) return INVALID_HANDLE_VALUE;
    HANDLE h = CreateFileW(y.c_str(), GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (h == INVALID_HANDLE_VALUE) hata = GetLastError();
    return h;
  }
  bool yaz(HANDLE h, const std::wstring& y, int64_t konum, const void* p, size_t n, DWORD& hata) {
    const uint8_t* b = (const uint8_t*)p;
    while (n) {
      DWORD k = 0, ist = (DWORD)std::min<size_t>(n, 4 << 20);
      if (hataVer(y, 'y', hata, konum == 0 && n <= 104)) return false;
      OVERLAPPED o{}; o.Offset = (DWORD)konum; o.OffsetHigh = (DWORD)(konum >> 32);
      if (!WriteFile(h, b, ist, &k, &o)) { hata = GetLastError(); return false; }
      if (!k) { hata = ERROR_DISK_FULL; return false; }
      say(y, k); b += k; konum += k; n -= k;
    }
    return true;
  }
  bool oku(HANDLE h, const std::wstring& y, int64_t konum, void* p, size_t n, DWORD& hata, size_t* okunan = nullptr) {
    uint8_t* b = (uint8_t*)p; if (okunan) *okunan = 0;
    while (n) {
      if (hataVer(y, 'o', hata)) return false;
      DWORD k = 0; OVERLAPPED o{}; o.Offset = (DWORD)konum; o.OffsetHigh = (DWORD)(konum >> 32);
      if (!ReadFile(h, b, (DWORD)std::min<size_t>(n, 4 << 20), &k, &o)) { DWORD e = GetLastError(); if (e == ERROR_HANDLE_EOF && okunan) return true; hata = e; return false; }
      if (!k) { if (okunan) return true; hata = ERROR_HANDLE_EOF; return false; }
      b += k; konum += k; n -= k; if (okunan) *okunan += k;
    }
    return true;
  }
  bool bosalt(HANDLE h, const std::wstring& y, DWORD& hata) {
    if (hataVer(y, 'b', hata)) return false;
    if (!FlushFileBuffers(h)) { hata = GetLastError(); return false; }
    return true;
  }
};

struct Baslik { uint8_t b[104]; int boy; };
inline int baslikBoyu(int kanal) { return kanal <= 2 ? 92 : 104; }
inline Baslik baslikYap(int oran, int kanal, int64_t kare) {
#ifdef RESONA_SINAMA
  static const int64_t esik = [] { std::string s = ortam("RESONA_RF64_ESIK"); return s.empty() ? (int64_t)0xFFFFFFFF : strtoll(s.c_str(), nullptr, 10); }();
#else
  constexpr int64_t esik = 0xFFFFFFFF;
#endif
  Baslik t{}; t.boy = baslikBoyu(kanal);
  uint8_t* p = t.b;
  auto u16 = [&](int v) { *p++ = (uint8_t)v; *p++ = (uint8_t)(v >> 8); };
  auto u32 = [&](uint32_t v) { for (int i = 0; i < 4; i++) *p++ = (uint8_t)(v >> (8 * i)); };
  auto u64 = [&](int64_t v) { u32((uint32_t)v); u32((uint32_t)((uint64_t)v >> 32)); };
  auto ad = [&](const char* a) { memcpy(p, a, 4); p += 4; };
  const int blok = kanal * 4; const int64_t veri = kare * blok, riff = veri + t.boy - 8; const bool genis = riff >= esik;
  ad(genis ? "RF64" : "RIFF"); u32(genis ? 0xFFFFFFFF : (uint32_t)riff); ad("WAVE");
  ad(genis ? "ds64" : "JUNK"); u32(28); u64(genis ? riff : 0); u64(genis ? veri : 0); u64(genis ? kare : 0); u32(0);
  ad("fmt ");
  if (kanal <= 2) { u32(16); u16(3); u16(kanal); u32((uint32_t)oran); u32((uint32_t)(oran * blok)); u16(blok); u16(32); ad("fact"); u32(4); u32(genis ? 0xFFFFFFFF : (uint32_t)kare); }
  else {
    u32(40); u16(0xFFFE); u16(kanal); u32((uint32_t)oran); u32((uint32_t)(oran * blok)); u16(blok); u16(32); u16(22); u16(32); u32(0);
    static const uint8_t f32[16] = {3, 0, 0, 0, 0, 0, 0x10, 0, 0x80, 0, 0, 0xAA, 0, 0x38, 0x9B, 0x71}; memcpy(p, f32, 16); p += 16;
  }
  ad("data"); u32(genis ? 0xFFFFFFFF : (uint32_t)veri);
  return t;
}

class Gunluk {
  HANDLE h = INVALID_HANDLE_VALUE; int64_t konum = 0;
public:
  std::wstring yol;
  bool acik() const { return h != INVALID_HANDLE_VALUE; }
  bool yeni(Disk& d, const std::wstring& y, DWORD& hata) { kapat(); h = d.yeni(y, hata); yol = y; konum = 0; return acik(); }
  bool surdur(Disk& d, const std::wstring& y, DWORD& hata) {
    kapat(); h = d.ekle(y, hata); yol = y; if (!acik()) return false;
    LARGE_INTEGER b; if (!GetFileSizeEx(h, &b)) { hata = GetLastError(); return false; }
    konum = b.QuadPart; char c = '\n';
    if (konum && !d.oku(h, y, konum - 1, &c, 1, hata)) return false;
    return c == '\n' || (d.yaz(h, y, konum, "\n", 1, hata) && ++konum);
  }
  bool yaz(Disk& d, const std::string& json, DWORD& hata) {
    std::string s = onaltilik(crc32(json.data(), json.size())) + " " + json + "\n";
    if (!d.yaz(h, yol, konum, s.data(), s.size(), hata)) return false;
    konum += (int64_t)s.size(); return true;
  }
  bool bosalt(Disk& d, DWORD& hata) { return d.bosalt(h, yol, hata); }
  void kapat() { if (acik()) CloseHandle(h); h = INVALID_HANDLE_VALUE; }
};

class Sha256 {
  BCRYPT_HASH_HANDLE h = nullptr;
public:
  Sha256() { BCryptCreateHash(BCRYPT_SHA256_ALG_HANDLE, &h, nullptr, 0, nullptr, 0, 0); }
  ~Sha256() { if (h) BCryptDestroyHash(h); }
  void ekle(const void* p, size_t n) { BCryptHashData(h, (PUCHAR)p, (ULONG)n, 0); }
  std::string bitir() { uint8_t o[32]; if (BCryptFinishHash(h, o, 32, 0) != 0) return {}; std::string s; char b[3]; for (uint8_t x : o) { snprintf(b, 3, "%02x", x); s += b; } return s; }
};
}
