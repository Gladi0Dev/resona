#include "sinama.h"

#include <algorithm>
#include <chrono>
#include <cstdlib>
#include <limits>
#include <random>
#include <stdexcept>

#include <windows.h>

using namespace sinama;

namespace {
bool okurkenCoker(const volatile float* p)
{
    __try {
        const float x = *p;
        (void)x;
        return false;
    } __except (EXCEPTION_EXECUTE_HANDLER) {
        return true;
    }
}

bool yazarkenCoker(volatile float* p)
{
    __try {
        *p = 1.0f;
        return false;
    } __except (EXCEPTION_EXECUTE_HANDLER) {
        return true;
    }
}

bool saglam(const Kanallar& c)
{
    for (const auto& k : c) {
        for (const float x : k) {
            if (!std::isfinite(x)) {
                return false;
            }
        }
    }
    return true;
}

Kanallar bozukGirdi(int kanal, int kare)
{
    auto c = gurultu(kanal, kare, 0.5f, 7);
    const float ozel[] { std::numeric_limits<float>::quiet_NaN(), std::numeric_limits<float>::infinity(),
                         -std::numeric_limits<float>::infinity(), std::numeric_limits<float>::max(),
                         std::numeric_limits<float>::lowest(), std::numeric_limits<float>::denorm_min(), 1.0e6f };
    for (auto& k : c) {
        for (std::size_t i = 0; i < k.size(); i += 5) {
            k[i] = ozel[(i / 5) % std::size(ozel)];
        }
    }
    return c;
}

void ayarlaHepsi(efekt_ornek* o, const efekt_tanim& t, int tarz, std::mt19937& r)
{
    for (int i = 0; i < t.parametre_sayisi; ++i) {
        const auto& p = t.parametreler[i];
        const double oran = static_cast<double>(r()) / 4294967295.0;
        const double d = tarz == 0 ? p.varsayilan : tarz == 1 ? -std::numeric_limits<double>::infinity()
                         : tarz == 2 ? std::numeric_limits<double>::infinity() : p.enaz + oran * (p.encok - p.enaz);
        BEKLE(efekt_ayarla_sira(o, i, d) == EFEKT_TAMAM);
        BEKLE(efekt_deger(o, i) >= p.enaz && efekt_deger(o, i) <= p.encok);
        BEKLE(efekt_ayarla_sira(o, i, std::numeric_limits<double>::quiet_NaN()) == EFEKT_HATA_ARGUMAN);
    }
}

bool suresiDoldu(std::chrono::steady_clock::time_point bas, double sn)
{
    return std::chrono::duration<double>(std::chrono::steady_clock::now() - bas).count() > sn;
}

#ifdef EFEKT_DENETIM
constexpr double efektBasinaSn = 6;
#else
constexpr double efektBasinaSn = 2;
#endif
}

SINAMA("genel: olcum araclari hatayi gercekten yakalar")
{
    Korumali k(2, 100, 0.5f);
    BEKLE(!okurkenCoker(k.oku()[1] + 99));
    BEKLE(okurkenCoker(k.oku()[1] + 100));
    BEKLE(!yazarkenCoker(k.yaz()[0]));
    k.yalnizOkunur();
    BEKLE(yazarkenCoker(k.yaz()[0]));
    BEKLE(!okurkenCoker(k.oku()[0]));
    const auto once = tahsisSayisi();
#ifdef EFEKT_DENETIM
    volatile auto* m = static_cast<char*>(std::malloc(10));
    std::free(const_cast<char*>(m));
    volatile auto* f = new float[4] {};
    BEKLE(okurkenCoker(f + 4));
    delete[] const_cast<float*>(f);
#else
    volatile auto* m = new char[10];
    delete[] const_cast<char*>(m);
#endif
    BEKLE(tahsisSayisi() > once);
}

SINAMA("genel: kayit defteri")
{
    BEKLE(efekt_surum() == EFEKT_SURUM);
    BEKLE(efekt_sayisi() > 0);
    BEKLE(efekt_kayit_hatasi() == 0);
    BEKLE(efekt_tanimi(-1) == nullptr);
    BEKLE(efekt_tanimi(efekt_sayisi()) == nullptr);
    BEKLE(efekt_bul(nullptr) == nullptr);
    BEKLE(efekt_bul("boyle-bir-efekt-yok") == nullptr);
    for (int i = 0; i < efekt_sayisi(); ++i) {
        const auto* t = efekt_tanimi(i);
        BEKLE(efekt_bul(t->kimlik) == t);
        std::printf("    %s: %s, %d parametre\n", t->kimlik, t->ad, t->parametre_sayisi);
    }
}

SINAMA("genel: gecersiz istek")
{
    const char* k = efekt_tanimi(0)->kimlik;
    int32_t h = 0;
    BEKLE(!efekt_olustur("yok", 48000, 1, 512, &h) && h == EFEKT_HATA_BULUNAMADI);
    BEKLE(!efekt_olustur(nullptr, 48000, 1, 512, &h) && h == EFEKT_HATA_BULUNAMADI);
    BEKLE(!efekt_olustur(k, NAN, 1, 512, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_olustur(k, 0, 1, 512, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_olustur(k, 48000, 0, 512, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_olustur(k, 48000, EFEKT_ENCOK_KANAL + 1, 512, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_olustur(k, 48000, 1, 0, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_olustur(k, 48000, 1, EFEKT_ENCOK_BLOK + 1, nullptr));
    BEKLE(efekt_isle(nullptr, nullptr, nullptr, 1) == EFEKT_HATA_ARGUMAN);
    BEKLE(efekt_bosalt(nullptr, nullptr, 1) == EFEKT_HATA_ARGUMAN);
    BEKLE(efekt_sifirla(nullptr) == EFEKT_HATA_ARGUMAN);
    BEKLE(efekt_ayarla(nullptr, "x", 1) == EFEKT_HATA_ARGUMAN);
    BEKLE(efekt_sonuc_kare(nullptr) == 0 && efekt_sonuc_kanal(nullptr) == 0 && !efekt_sonuc_veri(nullptr, 0));
    efekt_sil(nullptr);
    efekt_sonuc_sil(nullptr);
    Ornek o(k, 48000, 1, 64);
    BEKLE(efekt_ayarla(o, "boyle-parametre-yok", 1) == EFEKT_HATA_BULUNAMADI);
    BEKLE(efekt_ayarla_sira(o, 9999, 1) == EFEKT_HATA_ARGUMAN);
    efekt_sonuc* s = nullptr;
    BEKLE(efekt_parca_isle(o, nullptr, nullptr, nullptr, &s) == EFEKT_HATA_ARGUMAN && !s);
    const efekt_parca eksi { nullptr, -1, 0, 0 };
    BEKLE(efekt_parca_isle(o, &eksi, nullptr, nullptr, &s) == EFEKT_HATA_ARGUMAN && !s);
}

SINAMA("genel: ayni arabellek geri cevrilir")
{
    for (int i = 0; i < efekt_sayisi(); ++i) {
        const auto* t = efekt_tanimi(i);
        if (!(t->yetenek & EFEKT_YETENEK_CANLI)) {
            continue;
        }
        Ornek o(t->kimlik, 48000, 1, 64);
        std::vector<float> v(128, 0.25f);
        const float* g[] { v.data() };
        float* ayni[] { v.data() };
        float* kesisen[] { v.data() + 32 };
        BEKLE(efekt_isle(o, g, ayni, 64) == EFEKT_HATA_AYNI_ARABELLEK);
        BEKLE(efekt_isle(o, g, kesisen, 64) == EFEKT_HATA_AYNI_ARABELLEK);
        BEKLE(std::all_of(v.begin(), v.end(), [](float x) { return x == 0.25f; }));
    }
}

SINAMA("genel: canli kotu girdi")
{
    for (int e = 0; e < efekt_sayisi(); ++e) {
        const auto* t = efekt_tanimi(e);
        if (!(t->yetenek & EFEKT_YETENEK_CANLI)) {
            continue;
        }
        const auto bas = std::chrono::steady_clock::now();
        std::mt19937 r(42);
        int kosan = 0;
        int atlanan = 0;
        for (const int kanal : { 1, 2, 8, 3 }) {
            for (const double hiz : { 48000.0, 8000.0, 192000.0 }) {
                for (int tarz = 0; tarz < 5; ++tarz) {
                    if (suresiDoldu(bas, efektBasinaSn)) {
                        ++atlanan;
                        continue;
                    }
                    ++kosan;
                    Ornek o(t->kimlik, hiz, kanal, 512);
                    ayarlaHepsi(o, *t, tarz, r);
                    BEKLE(efekt_isle(o, nullptr, nullptr, 0) == EFEKT_TAMAM);
                    BEKLE(efekt_isle(o, nullptr, nullptr, 1) == EFEKT_HATA_ARGUMAN);
                    BEKLE(efekt_isle(o, nullptr, nullptr, -1) == EFEKT_HATA_ARGUMAN);
                    BEKLE(saglam(canliKos(o, gurultu(kanal, 1, 0.5f), 1)));
                    int uyari = 0;
                    BEKLE(saglam(canliKos(o, bozukGirdi(kanal, 1500), 700, &uyari)));
                    BEKLE(uyari & EFEKT_UYARI_BOZUK_GIRIS);
                    BEKLE(efekt_gecikme(o) >= 0 && efekt_kuyruk(o) >= 0);
                    Korumali y(kanal, 300, 0);
                    BEKLE(efekt_bosalt(o, y.yaz(), 300) >= 0);
                    BEKLE(efekt_sifirla(o) == EFEKT_TAMAM);
                    BEKLE(saglam(canliKos(o, Kanallar(static_cast<std::size_t>(kanal), std::vector<float>(900)), 131)));
                }
            }
        }
        std::printf("    %s: %d durum kostu, %d sure nedeniyle atlandi\n", t->kimlik, kosan, atlanan);
    }
}

SINAMA("genel: sifirlama ayni sonucu verir")
{
    for (int e = 0; e < efekt_sayisi(); ++e) {
        const auto* t = efekt_tanimi(e);
        if (!(t->yetenek & EFEKT_YETENEK_CANLI)) {
            continue;
        }
        Ornek o(t->kimlik, 48000, 2, 512);
        const auto g = gurultu(2, 5000, 0.3f, 3);
        const auto a = canliKos(o, g, 512);
        BEKLE(efekt_sifirla(o) == EFEKT_TAMAM);
        BEKLE(birebir(a, canliKos(o, g, 512)));
    }
}

SINAMA("genel: parca kotu girdi")
{
    for (int e = 0; e < efekt_sayisi(); ++e) {
        const auto* t = efekt_tanimi(e);
        const auto bas = std::chrono::steady_clock::now();
        std::mt19937 r(43);
        int kosan = 0;
        int atlanan = 0;
        int hata = 0;
        for (const int kanal : { 1, 2, 8 }) {
            for (const int kare : { 0, 1, 2, 3, 17, 2048, 5000 }) {
                for (int tarz = 0; tarz < 4; ++tarz) {
                    if (suresiDoldu(bas, efektBasinaSn)) {
                        ++atlanan;
                        continue;
                    }
                    ++kosan;
                    Ornek o(t->kimlik, 48000, kanal, 512);
                    ayarlaHepsi(o, *t, tarz, r);
                    if (t->yetenek & EFEKT_YETENEK_OGRENIR) {
                        const auto g = gurultu(kanal, 9000, 0.01f, 5);
                        Korumali k(g);
                        const efekt_parca p { k.oku(), 9000, 0, 0 };
                        BEKLE(efekt_ogren(o, &p, nullptr, nullptr) >= 0);
                        const auto kisa = gurultu(kanal, std::max(kare, 1), 0.01f, 6);
                        Korumali kk(kisa);
                        const efekt_parca q { kk.oku(), kare, 0, 0 };
                        Ornek ayri(t->kimlik, 48000, kanal, 512);
                        efekt_ogren(ayri, &q, nullptr, nullptr);
                    }
                    const auto c = parcaKos(o, bozukGirdi(kanal, kare));
                    BEKLE(saglam(c.ses));
                    BEKLE(c.kod >= 0 || c.ses.empty());
                    hata += c.kod < 0 ? 1 : 0;
                    if (kare > 3) {
                        const auto d = parcaKos(o, bozukGirdi(kanal, kare), 1, kare - 1);
                        BEKLE(saglam(d.ses));
                    }
                }
            }
        }
        std::printf("    %s: %d durum kostu, %d sure nedeniyle atlandi, %d kez hata kodu dondu\n", t->kimlik, kosan, atlanan, hata);
    }
}

SINAMA("genel: parca iptal")
{
    for (int e = 0; e < efekt_sayisi(); ++e) {
        const auto* t = efekt_tanimi(e);
        Ornek o(t->kimlik, 48000, 1, 512);
        const auto c = parcaKos(o, gurultu(1, 4000, 0.3f), 0, 0, [](void*, double) { return 0; });
        BEKLE(c.kod == EFEKT_IPTAL && c.ses.empty());
    }
}
