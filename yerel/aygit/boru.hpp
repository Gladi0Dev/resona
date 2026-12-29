#pragma once
#include "cikis.hpp"
#include <sddl.h>
#include <tlhelp32.h>

namespace resona {
inline DWORD ustSurec(DWORD pid) {
  DWORD u = 0; HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0); if (s == INVALID_HANDLE_VALUE) return 0;
  PROCESSENTRY32W e{}; e.dwSize = sizeof e; for (BOOL v = Process32FirstW(s, &e); v; v = Process32NextW(s, &e)) if (e.th32ProcessID == pid) { u = e.th32ParentProcessID; break; }
  CloseHandle(s); return u;
}
inline int64_t dogum(DWORD pid) { HANDLE h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid); FILETIME a{}, b, c, d; if (h) { GetProcessTimes(h, &a, &b, &c, &d); CloseHandle(h); } return (int64_t)a.dwHighDateTime << 32 | a.dwLowDateTime; }

class Boru {
public:
  Boru(Cikis& c, DWORD ana) : cikis_(c), ana_(ana) { dur_ = CreateEventW(nullptr, TRUE, FALSE, nullptr); }
  ~Boru() { SetEvent(dur_); if (is_.joinable()) is_.join(); if (h_ != INVALID_HANDLE_VALUE) CloseHandle(h_); CloseHandle(dur_); }
  bool ac(const std::string& ad, const std::string& sir) {
    if (ad.size() != 32 || sir.size() != 64) return false;
    for (char c : ad + sir) if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
    for (int i = 0; i < 32; i++) sir_[i] = (uint8_t)strtoul(sir.substr((size_t)i * 2, 2).c_str(), nullptr, 16);
    HANDLE t = nullptr; uint8_t b[256]; DWORD n = 0; LPWSTR sid = nullptr;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &t)) return false;
    const bool ok = GetTokenInformation(t, TokenUser, b, sizeof b, &n) && ConvertSidToStringSidW(((TOKEN_USER*)b)->User.Sid, &sid); CloseHandle(t); if (!ok) return false;
    const std::wstring sddl = std::wstring(L"D:P(A;;GA;;;") + sid + L")"; LocalFree(sid);
    SECURITY_ATTRIBUTES sa{sizeof sa, nullptr, FALSE}; if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.c_str(), SDDL_REVISION_1, &sa.lpSecurityDescriptor, nullptr)) return false;
    h_ = CreateNamedPipeW((L"\\\\.\\pipe\\resona-" + genis(ad)).c_str(), PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED | FILE_FLAG_FIRST_PIPE_INSTANCE,
      PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS, 1, 1 << 16, 1 << 20, 0, &sa);
    LocalFree(sa.lpSecurityDescriptor); if (h_ == INVALID_HANDLE_VALUE) return false;
    is_ = std::thread([this] { calis(); }); return true;
  }
private:
  static constexpr uint32_t SIHIR = 0x31424b44; static constexpr size_t BASLIK = 32;
  Cikis& cikis_; DWORD ana_; HANDLE h_ = INVALID_HANDLE_VALUE, dur_; std::thread is_; uint8_t sir_[32];

  bool soyUygun() const {
    ULONG p = 0; if (!GetNamedPipeClientProcessId(h_, &p)) return false;
    for (int i = 0; i < 5 && p; i++) { if (p == ana_) return true; const DWORD u = ustSurec(p); if (!u || dogum(u) > dogum(p)) return false; p = u; }
    return false;
  }
  bool baglanti() {
    std::vector<uint8_t> t; t.reserve(BASLIK + 8192 * 8 * 4 + 65536); std::vector<uint8_t> g(65536); std::vector<float> ses(8192 * 8);
    HANDLE oe = CreateEventW(nullptr, TRUE, FALSE, nullptr), ye = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    OVERLAPPED oo{}, yo{}; uint8_t cer[BASLIK]; bool okuyor = false, yaziyor = false, kimlik = false, devam = true, surer = true;
    const int64_t bas = simdiMs(); int64_t sonHaber = 0, aclikOnce = 0; uint32_t nesilOnce = 0;
    while (surer) {
      if (!okuyor) {
        oo = OVERLAPPED{}; oo.hEvent = oe; ResetEvent(oe);
        if (!ReadFile(h_, g.data(), (DWORD)g.size(), nullptr, &oo) && GetLastError() != ERROR_IO_PENDING) break;
        okuyor = true;
      }
      HANDLE b[2] = {dur_, oe}; const DWORD w = WaitForMultipleObjects(2, b, FALSE, 5);
      if (w == WAIT_OBJECT_0) { devam = false; break; }
      if (w == WAIT_OBJECT_0 + 1) {
        DWORD n = 0; if (!GetOverlappedResult(h_, &oo, &n, FALSE) || !n) { okuyor = false; break; }
        okuyor = false; t.insert(t.end(), g.data(), g.data() + n); size_t i = 0;
        if (!kimlik && t.size() >= 32) { uint8_t f = 0; for (size_t j = 0; j < 32; j++) f |= (uint8_t)(t[j] ^ sir_[j]); if (f) break; kimlik = true; i = 32; }
        while (kimlik && t.size() - i >= BASLIK) {
          const uint8_t* p = t.data() + i; uint32_t sihir, kare, nesil; uint16_t tur, kanal; int64_t konum;
          memcpy(&sihir, p, 4); memcpy(&tur, p + 4, 2); memcpy(&kanal, p + 6, 2); memcpy(&kare, p + 8, 4); memcpy(&nesil, p + 12, 4); memcpy(&konum, p + 16, 8);
          if (sihir != SIHIR || tur != 1 || kanal < 1 || kanal > 8 || kare < 1 || kare > 8192 || konum > (1LL << 52) || konum < -(1LL << 52)) { surer = false; break; }
          const size_t govde = (size_t)kare * kanal * 4; if (t.size() - i - BASLIK < govde) break;
          memcpy(ses.data(), p + BASLIK, govde); cikis_.blok(nesil, konum, (int)kare, kanal, ses.data()); i += BASLIK + govde;
        }
        if (i) t.erase(t.begin(), t.begin() + (ptrdiff_t)i);
      }
      if (!kimlik) { if (simdiMs() - bas > 2000) break; continue; }
      if (yaziyor) { DWORD n = 0; if (GetOverlappedResult(h_, &yo, &n, FALSE)) yaziyor = false; else if (GetLastError() != ERROR_IO_INCOMPLETE) break; }
      uint32_t nesil; int64_t konum, aclik;
      if (!yaziyor && simdiMs() - sonHaber >= 10 && cikis_.tuketilen(nesil, konum, aclik)) {
        if (nesil != nesilOnce) { nesilOnce = nesil; aclikOnce = 0; }
        const uint32_t kare = (uint32_t)std::max<int64_t>(aclik - aclikOnce, 0), sifir = 0; const uint16_t tur = 2, kanal = 0; aclikOnce = aclik; sonHaber = simdiMs();
        memcpy(cer, &SIHIR_, 4); memcpy(cer + 4, &tur, 2); memcpy(cer + 6, &kanal, 2); memcpy(cer + 8, &kare, 4); memcpy(cer + 12, &nesil, 4); memcpy(cer + 16, &konum, 8); memcpy(cer + 24, &sifir, 4); memcpy(cer + 28, &sifir, 4);
        yo = OVERLAPPED{}; yo.hEvent = ye; ResetEvent(ye);
        if (!WriteFile(h_, cer, BASLIK, nullptr, &yo) && GetLastError() != ERROR_IO_PENDING) break;
        yaziyor = true;
      }
    }
    CancelIoEx(h_, nullptr); DWORD n; if (okuyor) GetOverlappedResult(h_, &oo, &n, TRUE); if (yaziyor) GetOverlappedResult(h_, &yo, &n, TRUE);
    CloseHandle(oe); CloseHandle(ye); return devam;
  }
  static constexpr uint32_t SIHIR_ = SIHIR;
  void calis() {
    ProAudio pa; HANDLE e = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    for (bool devam = true; devam;) {
      OVERLAPPED o{}; o.hEvent = e; ResetEvent(e); DWORD n = 0;
      if (!ConnectNamedPipe(h_, &o)) {
        const DWORD h = GetLastError();
        if (h == ERROR_IO_PENDING) { HANDLE b[2] = {dur_, e}; if (WaitForMultipleObjects(2, b, FALSE, INFINITE) == WAIT_OBJECT_0) { CancelIoEx(h_, &o); GetOverlappedResult(h_, &o, &n, TRUE); break; } if (!GetOverlappedResult(h_, &o, &n, FALSE)) { DisconnectNamedPipe(h_); continue; } }
        else if (h != ERROR_PIPE_CONNECTED) { DisconnectNamedPipe(h_); if (WaitForSingleObject(dur_, 50) == WAIT_OBJECT_0) break; continue; }
      }
      if (soyUygun()) devam = baglanti();
      DisconnectNamedPipe(h_);
    }
    CloseHandle(e);
  }
};
}
