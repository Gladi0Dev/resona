#pragma once

#include "../sinama.h"

#include <algorithm>
#include <chrono>
#include <complex>
#include <functional>
#include <string>
#include <utility>

namespace sinama::ton {
using Ayarlar = std::vector<std::pair<const char*, double>>;

#ifdef EFEKT_DENETIM
inline constexpr double hizlar[] { 48000 };
inline constexpr int bloklar[] { 1, 480 };
inline constexpr int karsilastirmaKare = 2500;
#else
inline constexpr double hizlar[] { 44100, 48000, 96000 };
inline constexpr int bloklar[] { 1, 64, 480, 4096 };
inline constexpr int karsilastirmaKare = 9000;
#endif
inline constexpr double pi = 3.14159265358979323846;

inline void ver(efekt_ornek* o, const Ayarlar& a)
{
    for (const auto& [kimlik, deger] : a) {
        BEKLE(efekt_ayarla(o, kimlik, deger) == EFEKT_TAMAM);
    }
}

inline Kanallar darbe(int kanal, int kare, int yer = 0)
{
    Kanallar k(static_cast<std::size_t>(kanal), std::vector<float>(static_cast<std::size_t>(kare)));
    for (auto& v : k) {
        v[static_cast<std::size_t>(yer)] = 1.0f;
    }
    return k;
}

inline double yanitDb(const std::vector<float>& h, double hiz, double frekans)
{
    std::complex<double> t = 0;
    for (std::size_t i = 0; i < h.size(); ++i) {
        t += static_cast<double>(h[i]) * std::polar(1.0, -2 * pi * frekans * static_cast<double>(i) / hiz);
    }
    return db(std::max(std::abs(t), 1e-12));
}

inline Kanallar kaydir(const Kanallar& a, int gecikme, int kare)
{
    Kanallar c;
    for (const auto& k : a) {
        c.emplace_back(k.begin() + gecikme, k.begin() + gecikme + kare);
    }
    return c;
}

inline Kanallar uzat(Kanallar a, int kare)
{
    for (auto& k : a) {
        k.resize(static_cast<std::size_t>(kare));
    }
    return a;
}

inline double sureSn(const std::function<void()>& is)
{
    const auto t = std::chrono::steady_clock::now();
    is();
    return std::chrono::duration<double>(std::chrono::steady_clock::now() - t).count();
}

inline void hizOlc(const char* kimlik, const Ayarlar& a, int hiz = 48000)
{
#ifdef EFEKT_DENETIM
    constexpr int sn = 1;
#else
    constexpr int sn = 20;
#endif
    const int blok = hiz / 100;
    const auto g = gurultu(2, sn * hiz, 0.1f);
    Ornek o(kimlik, hiz, 2, blok);
    ver(o, a);
    efekt_sifirla(o);
    Kanallar c(2, std::vector<float>(static_cast<std::size_t>(blok)));
    float* cu[] { c[0].data(), c[1].data() };
    std::vector<double> sure;
    const double canli = sureSn([&] {
        for (int i = 0; i < sn * hiz; i += blok) {
            const float* gu[] { g[0].data() + i, g[1].data() + i };
            sure.push_back(sureSn([&] { efekt_isle(o, gu, cu, blok); }));
        }
    });
    const double parca = sureSn([&] { parcaKos(o, g); });
    olc((std::string(kimlik) + ": canli hiz, " + std::to_string(hiz) + " Hz stereo").c_str(), sn / canli, "x gercek zaman");
    std::sort(sure.begin(), sure.end());
    olc((std::string(kimlik) + ": 10 ms'lik blok, %99'u bundan kisa").c_str(), sure[sure.size() * 99 / 100] * 1000, "ms");
    olc((std::string(kimlik) + ": 10 ms'lik blok, en uzun").c_str(), sure.back() * 1000, "ms");
    olc((std::string(kimlik) + ": parca hiz, " + std::to_string(hiz) + " Hz stereo").c_str(), sn / parca, "x gercek zaman");
}

inline void parametrelerEtkili(const char* kimlik, const Ayarlar& taban, const Ayarlar& degisik, int kare)
{
    const auto g = gurultu(2, kare, 0.2f, 9);
    Ornek ilk(kimlik, 48000, 2, 512);
    ver(ilk, taban);
    efekt_sifirla(ilk);
    const auto canli = canliKos(ilk, g, 512);
    const auto parca = parcaKos(ilk, g).ses;
    for (const auto& [p, d] : degisik) {
        Ornek o(kimlik, 48000, 2, 512);
        ver(o, taban);
        BEKLE(efekt_ayarla(o, p, d) == EFEKT_TAMAM);
        efekt_sifirla(o);
        const bool c = !birebir(canliKos(o, g, 512), canli);
        const bool q = !birebir(parcaKos(o, g).ses, parca);
        if (!c || !q) {
            std::printf("    etkisiz parametre: %s/%s canli=%d parca=%d\n", kimlik, p, c, q);
        }
        BEKLE(c && q);
    }
}
}
