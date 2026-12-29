#pragma once

#include "../sinama.h"

#include <chrono>
#include <memory>
#include <vector>

#include "efekt/temel/olcer.h"
#include "efekt/temel/cekirdek.h"

namespace dinamik {
using sinama::Kanallar;

#ifdef EFEKT_DENETIM
constexpr int bolen = 5;
inline const std::vector<double> hizlar { 48000 };
#else
constexpr int bolen = 1;
inline const std::vector<double> hizlar { 44100, 48000, 96000 };
#endif

inline Kanallar konusma(int kanal, int kare, double hiz, unsigned tohum = 1)
{
    auto g = sinama::gurultu(kanal, kare, 1.0f, tohum);
    for (auto& k : g) {
        for (std::size_t i = 0; i < k.size(); ++i) {
            const double t = static_cast<double>(i) / hiz;
            const double hece = std::max(0.0, std::sin(2 * 3.14159265358979 * 3.1 * t));
            const double cumle = std::fmod(t, 2.0) < 1.3 ? 1.0 : 0.002;
            k[i] = static_cast<float>(k[i] * (0.001 + 0.9 * hece * hece * cumle));
        }
    }
    return g;
}

inline Kanallar kaydir(const Kanallar& c, int gecikme)
{
    Kanallar s;
    for (const auto& k : c) {
        s.emplace_back(k.begin() + gecikme, k.end());
    }
    return s;
}

inline Kanallar kes(Kanallar c, std::size_t n)
{
    for (auto& k : c) {
        k.resize(n);
    }
    return c;
}

struct Dogrudan
{
    Dogrudan(const char* kimlik, double hiz, int kanal, int encok)
    {
        const auto* t = resona::efekt::tanimBul(kimlik);
        canli = t->canli({ hiz, kanal, encok });
        for (const auto& p : t->parametreler) {
            degerler.push_back(p.varsayilan);
        }
        uygula();
    }
    void uygula()
    {
        canli->planla(degerler);
        for (std::size_t i = 0; i < degerler.size(); ++i) {
            canli->ayarla(static_cast<int>(i), degerler[i]);
        }
        canli->sifirla();
    }
    Kanallar isle(const Kanallar& g)
    {
        Kanallar c(g.size(), std::vector<float>(g[0].size()));
        std::vector<const float*> gu;
        std::vector<float*> cu;
        for (std::size_t k = 0; k < g.size(); ++k) {
            gu.push_back(g[k].data());
            cu.push_back(c[k].data());
        }
        canli->isle(gu.data(), cu.data(), static_cast<int>(g[0].size()));
        return c;
    }
    resona::efekt::Olcum olc() { return dynamic_cast<resona::efekt::OlcerKaynagi&>(*canli).olcumAl(); }

    std::unique_ptr<resona::efekt::Canli> canli;
    std::vector<double> degerler;
};

inline double hizKati(const char* kimlik, double hiz, int kanal, int blok, const std::vector<std::pair<const char*, double>>& ayar,
                      double saniye)
{
    sinama::Ornek o(kimlik, hiz, kanal, blok);
    for (const auto& [ad, d] : ayar) {
        efekt_ayarla(o, ad, d);
    }
    efekt_sifirla(o);
    saniye /= bolen;
    const int kare = static_cast<int>(hiz * saniye);
    const auto g = konusma(kanal, kare, hiz);
    Kanallar c(g.size(), std::vector<float>(static_cast<std::size_t>(kare)));
    std::vector<const float*> gu(g.size());
    std::vector<float*> cu(g.size());
    const auto bas = std::chrono::steady_clock::now();
    for (int i = 0; i < kare; i += blok) {
        for (std::size_t k = 0; k < g.size(); ++k) {
            gu[k] = g[k].data() + i;
            cu[k] = c[k].data() + i;
        }
        efekt_isle(o, gu.data(), cu.data(), std::min(blok, kare - i));
    }
    return saniye / std::chrono::duration<double>(std::chrono::steady_clock::now() - bas).count();
}
}
