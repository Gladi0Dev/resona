#include "yardimci.h"

#include <chrono>
#include <complex>
#include <random>

using namespace sinama;

namespace temizlikSinama {
int ogret(efekt_ornek* o, const Kanallar& profil, std::int64_t bas, std::int64_t son)
{
    Korumali g(profil);
    g.yalnizOkunur();
    const efekt_parca p { g.oku(), static_cast<std::int64_t>(profil[0].size()), bas, son };
    return efekt_ogren(o, &p, nullptr, nullptr);
}

void ayarla(efekt_ornek* o, const GurultuAyari& a, bool tiziKoru)
{
    BEKLE(efekt_ayarla(o, "azaltma", a.azaltma) == EFEKT_TAMAM);
    BEKLE(efekt_ayarla(o, "duyarlilik", a.duyarlilik) == EFEKT_TAMAM);
    BEKLE(efekt_ayarla(o, "yumusatma", a.yumusatma) == EFEKT_TAMAM);
    BEKLE(efekt_ayarla(o, "cikis", a.cikis) == EFEKT_TAMAM);
    BEKLE(efekt_ayarla(o, "tizi-koru", tiziKoru ? 1 : 0) == EFEKT_TAMAM);
}

Kanallar gauss(int kanal, std::size_t kare, double seviye, unsigned tohum)
{
    std::mt19937 r(tohum);
    std::normal_distribution<double> n(0, seviye);
    Kanallar c(static_cast<std::size_t>(kanal), std::vector<float>(kare));
    for (auto& k : c) {
        for (auto& x : k) {
            x = static_cast<float>(n(r));
        }
    }
    return c;
}

Kanallar topla(Kanallar a, const Kanallar& b, float kat)
{
    for (std::size_t k = 0; k < a.size(); ++k) {
        for (std::size_t i = 0; i < a[k].size(); ++i) {
            a[k][i] += kat * b[k][i];
        }
    }
    return a;
}

double tonSeviyesi(const std::vector<float>& v, std::size_t bas, std::size_t son, double hiz, double frekans)
{
    std::complex<double> t = 0;
    double w = 0;
    const double n = static_cast<double>(son - bas);
    for (std::size_t i = bas; i < son; ++i) {
        const double p = 0.5 - 0.5 * std::cos(2 * 3.14159265358979323846 * static_cast<double>(i - bas) / n);
        t += p * v[i] * std::polar(1.0, -2 * 3.14159265358979323846 * frekans * static_cast<double>(i) / hiz);
        w += p;
    }
    return 2 * std::abs(t) / w;
}

double saniye()
{
    return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count();
}
}
