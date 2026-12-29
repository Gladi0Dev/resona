#include "sinama.h"


#include <windows.h>

#include <crtdbg.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cstdlib>
#include <cstring>
#include <new>
#include <random>
#include <stdexcept>

namespace {
std::atomic<long long> sTahsis { 0 };
thread_local long long tTahsis = 0;

void* sayfadanAl(std::size_t n, std::size_t hiza)
{
    constexpr std::size_t sayfa = 4096;
    const std::size_t dolu = (std::max<std::size_t>(n, 1) + hiza - 1) / hiza * hiza;
    const std::size_t boy = (dolu + sayfa - 1) / sayfa * sayfa;
    auto* taban = static_cast<char*>(VirtualAlloc(nullptr, boy + sayfa, MEM_RESERVE, PAGE_NOACCESS));
    if (!taban) {
        return nullptr;
    }
    if (!VirtualAlloc(taban, boy, MEM_COMMIT, PAGE_READWRITE)) {
        VirtualFree(taban, 0, MEM_RELEASE);
        return nullptr;
    }
    std::memset(taban, 0xCD, boy);
    return taban + (boy - dolu);
}

void sayfayaVer(void* p)
{
    MEMORY_BASIC_INFORMATION b;
    if (p && VirtualQuery(p, &b, sizeof b)) {
        VirtualFree(b.AllocationBase, 0, MEM_RELEASE);
    }
}

void* al(std::size_t n, std::size_t hiza)
{
    ++sTahsis;
#ifdef EFEKT_DENETIM
    void* p = sayfadanAl(n, hiza);
#else
    ++tTahsis;
    void* p = _aligned_malloc(n ? n : 1, hiza);
#endif
    if (!p) {
        throw std::bad_alloc();
    }
    return p;
}

void ver(void* p) noexcept
{
#ifdef EFEKT_DENETIM
    sayfayaVer(p);
#else
    _aligned_free(p);
#endif
}

#ifdef EFEKT_DENETIM
int __cdecl mallocIzle(int islem, void*, std::size_t, int, long, const unsigned char*, int)
{
    tTahsis += islem == _HOOK_ALLOC || islem == _HOOK_REALLOC ? 1 : 0;
    return 1;
}
#endif

sinama::Kayit* sBas = nullptr;
int sGecen = 0;
int sKalan = 0;
}

void* operator new(std::size_t n) { return al(n, 16); }
void* operator new[](std::size_t n) { return al(n, 16); }
void* operator new(std::size_t n, std::align_val_t h) { return al(n, std::max<std::size_t>(16, static_cast<std::size_t>(h))); }
void* operator new[](std::size_t n, std::align_val_t h) { return al(n, std::max<std::size_t>(16, static_cast<std::size_t>(h))); }
void* operator new(std::size_t n, const std::nothrow_t&) noexcept { try { return al(n, 16); } catch (...) { return nullptr; } }
void* operator new[](std::size_t n, const std::nothrow_t&) noexcept { try { return al(n, 16); } catch (...) { return nullptr; } }
void operator delete(void* p) noexcept { ver(p); }
void operator delete[](void* p) noexcept { ver(p); }
void operator delete(void* p, std::size_t) noexcept { ver(p); }
void operator delete[](void* p, std::size_t) noexcept { ver(p); }
void operator delete(void* p, std::align_val_t) noexcept { ver(p); }
void operator delete[](void* p, std::align_val_t) noexcept { ver(p); }
void operator delete(void* p, std::size_t, std::align_val_t) noexcept { ver(p); }
void operator delete[](void* p, std::size_t, std::align_val_t) noexcept { ver(p); }

namespace sinama {
Kayit::Kayit(const char* a, void (*i)()) noexcept : ad(a), is(i), sonraki(sBas)
{
    sBas = this;
}

void sonuc(bool gecti, const char* ifade, const char* dosya, int satir)
{
    ++(gecti ? sGecen : sKalan);
    if (!gecti) {
        std::printf("    KALDI %s  (%s:%d)\n", ifade, dosya, satir);
    }
}

void olc(const char* ad, double deger, const char* birim)
{
    std::printf("    %s: %.6g %s\n", ad, deger, birim);
}

long long tahsisSayisi() noexcept
{
    return tTahsis;
}

void Korumali::kur(int kanal, int kare)
{
    mKare = kare;
    for (int k = 0; k < kanal; ++k) {
        const std::size_t bayt = static_cast<std::size_t>(kare) * sizeof(float);
        const std::size_t boy = (bayt + 4095) / 4096 * 4096;
        auto* taban = static_cast<char*>(VirtualAlloc(nullptr, boy + 8192, MEM_RESERVE, PAGE_NOACCESS));
        if (!taban || (boy > 0 && !VirtualAlloc(taban + 4096, boy, MEM_COMMIT, PAGE_READWRITE))) {
            throw std::bad_alloc();
        }
        mTaban.push_back(taban);
        mBoy.push_back(boy);
        mUc.push_back(reinterpret_cast<float*>(taban + 4096 + (boy - bayt)));
        mSabit.push_back(mUc.back());
    }
}

Korumali::Korumali(const Kanallar& k)
{
    kur(static_cast<int>(k.size()), k.empty() ? 0 : static_cast<int>(k[0].size()));
    for (std::size_t i = 0; i < k.size(); ++i) {
        std::copy(k[i].begin(), k[i].end(), mUc[i]);
    }
}

Korumali::Korumali(int kanal, int kare, float deger)
{
    kur(kanal, kare);
    for (auto* u : mUc) {
        std::fill(u, u + kare, deger);
    }
}

Korumali::~Korumali()
{
    for (void* t : mTaban) {
        VirtualFree(t, 0, MEM_RELEASE);
    }
}

void Korumali::yalnizOkunur()
{
    for (std::size_t i = 0; i < mTaban.size(); ++i) {
        DWORD eski = 0;
        if (mBoy[i] > 0) {
            VirtualProtect(static_cast<char*>(mTaban[i]) + 4096, mBoy[i], PAGE_READONLY, &eski);
        }
    }
}

Kanallar Korumali::al() const
{
    Kanallar c;
    for (const auto* u : mUc) {
        c.emplace_back(u, u + mKare);
    }
    return c;
}

Kanallar gurultu(int kanal, int kare, float seviye, unsigned tohum)
{
    std::mt19937 r(tohum);
    Kanallar c(static_cast<std::size_t>(kanal), std::vector<float>(static_cast<std::size_t>(kare)));
    for (auto& k : c) {
        for (auto& x : k) {
            x = seviye * (static_cast<float>(r() >> 8) / 8388608.0f - 1.0f);
        }
    }
    return c;
}

Kanallar sinus(int kanal, int kare, double hiz, double frekans, float seviye)
{
    Kanallar c(static_cast<std::size_t>(kanal), std::vector<float>(static_cast<std::size_t>(kare)));
    for (auto& k : c) {
        for (int i = 0; i < kare; ++i) {
            k[static_cast<std::size_t>(i)]
                = static_cast<float>(seviye * std::sin(2 * 3.14159265358979323846 * frekans * i / hiz));
        }
    }
    return c;
}

double etkinDeger(const std::vector<float>& v, std::size_t bas, std::size_t son)
{
    double t = 0;
    for (std::size_t i = bas; i < son; ++i) {
        t += static_cast<double>(v[i]) * v[i];
    }
    return son > bas ? std::sqrt(t / static_cast<double>(son - bas)) : 0;
}

double db(double oran)
{
    return 20 * std::log10(oran);
}

bool birebir(const Kanallar& a, const Kanallar& b)
{
    if (a.size() != b.size()) {
        return false;
    }
    for (std::size_t k = 0; k < a.size(); ++k) {
        if (a[k].size() != b[k].size()
            || (!a[k].empty() && std::memcmp(a[k].data(), b[k].data(), a[k].size() * sizeof(float)) != 0)) {
            return false;
        }
    }
    return true;
}

double enBuyukFark(const Kanallar& a, const Kanallar& b)
{
    double f = a.size() == b.size() ? 0 : INFINITY;
    for (std::size_t k = 0; k < a.size() && k < b.size(); ++k) {
        if (a[k].size() != b[k].size()) {
            return INFINITY;
        }
        for (std::size_t i = 0; i < a[k].size(); ++i) {
            f = std::max(f, std::abs(static_cast<double>(a[k][i]) - b[k][i]));
        }
    }
    return f;
}

Ornek::Ornek(const char* kimlik, double hiz, int kanal, int encok) : o(efekt_olustur(kimlik, hiz, kanal, encok, &hata))
{
    if (!o) {
        throw std::runtime_error(std::string("Efekt olusmadi: ") + kimlik + ": " + efekt_son_hata());
    }
}

Kanallar canliKos(efekt_ornek* o, const Kanallar& giris, int blok, int* uyari)
{
    const int kanal = static_cast<int>(giris.size());
    const int kare = static_cast<int>(giris[0].size());
    Kanallar c(giris.size(), std::vector<float>(giris[0].size()));
    for (int i = 0; i < kare; i += blok) {
        const int n = std::min(blok, kare - i);
        Kanallar parca;
        for (const auto& k : giris) {
            parca.emplace_back(k.begin() + i, k.begin() + i + n);
        }
        Korumali g(parca);
        g.yalnizOkunur();
        Korumali y(kanal, n, 12345.0f);
        const auto once = tahsisSayisi();
        const int r = efekt_isle(o, g.oku(), y.yaz(), n);
        const auto sonra = tahsisSayisi();
        if (r < 0) {
            throw std::runtime_error("efekt_isle hata verdi: " + std::to_string(r));
        }
        if (sonra != once) {
            throw std::runtime_error("efekt_isle bellek ayirdi: " + std::to_string(sonra - once));
        }
        if (uyari) {
            *uyari |= r;
        }
        const auto p = y.al();
        for (std::size_t k = 0; k < c.size(); ++k) {
            std::copy(p[k].begin(), p[k].end(), c[k].begin() + i);
        }
    }
    return c;
}

ParcaSonucu parcaKos(efekt_ornek* o, const Kanallar& giris, std::int64_t bas, std::int64_t son, efekt_ilerleme f,
                     void* kullanici)
{
    Korumali g(giris);
    g.yalnizOkunur();
    const efekt_parca p { g.oku(), giris.empty() ? 0 : static_cast<std::int64_t>(giris[0].size()), bas, son };
    efekt_sonuc* s = nullptr;
    ParcaSonucu c;
    c.kod = efekt_parca_isle(o, &p, f, kullanici, &s);
    for (int k = 0; k < efekt_sonuc_kanal(s); ++k) {
        const float* v = efekt_sonuc_veri(s, k);
        c.ses.emplace_back(v, v + efekt_sonuc_kare(s));
    }
    for (int i = 0; i < efekt_sonuc_aralik_sayisi(s); ++i) {
        efekt_aralik a {};
        efekt_sonuc_aralik(s, i, &a);
        a.etiket = nullptr;
        c.araliklar.push_back(a);
    }
    efekt_sonuc_sil(s);
    return c;
}
}

int main(int argc, char** argv)
{
    SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX);
    _set_abort_behavior(0, _WRITE_ABORT_MSG | _CALL_REPORTFAULT);
#ifdef EFEKT_DENETIM
    _CrtSetAllocHook(mallocIzle);
    for (const int t : { _CRT_WARN, _CRT_ERROR, _CRT_ASSERT }) {
        _CrtSetReportMode(t, _CRTDBG_MODE_FILE);
        _CrtSetReportFile(t, _CRTDBG_FILE_STDERR);
    }
#endif
    SetConsoleOutputCP(CP_UTF8);
    std::setvbuf(stdout, nullptr, _IONBF, 0);
    std::vector<sinama::Kayit*> liste;
    for (auto* k = sBas; k; k = k->sonraki) {
        liste.push_back(k);
    }
    std::sort(liste.begin(), liste.end(), [](auto* a, auto* b) { return std::strcmp(a->ad, b->ad) < 0; });
    if (argc > 1 && std::strcmp(argv[1], "--liste") == 0) {
        for (auto* k : liste) {
            std::printf("%s\n", k->ad);
        }
        return 0;
    }
    const int yalniz = argc > 2 && std::strcmp(argv[1], "--sira") == 0 ? std::atoi(argv[2]) : -1;
    int bozuk = 0;
    int kosan = 0;
    int sira = -1;
    for (auto* k : liste) {
        ++sira;
        if (yalniz >= 0 ? sira != yalniz : argc > 1 && !std::strstr(k->ad, argv[1])) {
            continue;
        }
        ++kosan;
        std::printf("- %s\n", k->ad);
        const int once = sKalan;
        const auto t = std::chrono::steady_clock::now();
        try {
            k->is();
        } catch (const std::exception& e) {
            sinama::sonuc(false, e.what(), k->ad, 0);
        } catch (...) {
            sinama::sonuc(false, "bilinmeyen istisna", k->ad, 0);
        }
        const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t).count();
        const bool iyi = sKalan == once;
        bozuk += iyi ? 0 : 1;
        std::printf("  %s (%.0f ms)\n", iyi ? "gecti" : "KALDI", ms);
    }
    std::printf("%d sinama kostu, %d kaldi; %d denetim gecti, %d kaldi\n", kosan, bozuk, sGecen, sKalan);
    return kosan == 0 || bozuk ? 1 : 0;
}
