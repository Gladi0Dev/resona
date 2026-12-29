#pragma once

#include <algorithm>
#include <cstdint>
#include <memory>
#include <vector>

#include "../temel/cekirdek.h"

namespace resona::efekt::ton {
constexpr int parcaBlok = 4096;

inline Baglam parcaBaglami(Baglam b)
{
    b.encokKare = parcaBlok;
    return b;
}

inline int canlidanIsle(Canli& canli, const std::vector<double>& degerler, const Ses& ses, Ilerleme& ilerleme, Sonuc& sonuc)
{
    canli.planla(degerler);
    for (std::size_t i = 0; i < degerler.size(); ++i) {
        canli.ayarla(static_cast<int>(i), degerler[i]);
    }
    canli.sifirla();
    sonuc.kanallar = ses.kanallar;
    const std::size_t kanal = ses.kanallar.size();
    const std::int64_t gecikme = std::max(0, canli.gecikme());
    const std::int64_t n = ses.son - ses.bas;
    std::vector<std::vector<float>> g(kanal, std::vector<float>(parcaBlok));
    std::vector<std::vector<float>> c = g;
    std::vector<const float*> gu(kanal);
    std::vector<float*> cu(kanal);
    for (std::size_t k = 0; k < kanal; ++k) {
        gu[k] = g[k].data();
        cu[k] = c[k].data();
    }
    for (std::int64_t i = 0; i < n + gecikme; i += parcaBlok) {
        const int m = static_cast<int>(std::min<std::int64_t>(parcaBlok, n + gecikme - i));
        for (std::size_t k = 0; k < kanal; ++k) {
            const auto var = std::clamp<std::int64_t>(n - i, 0, m);
            std::fill(g[k].begin(), g[k].end(), 0.0f);
            if (var > 0) {
                std::copy_n(ses.kanallar[k].begin() + ses.bas + i, var, g[k].begin());
            }
        }
        canli.isle(gu.data(), cu.data(), m);
        const std::int64_t atla = std::clamp<std::int64_t>(gecikme - i, 0, m);
        for (std::size_t k = 0; atla < m && k < kanal; ++k) {
            std::copy(c[k].begin() + atla, c[k].begin() + m, sonuc.kanallar[k].begin() + (ses.bas + i + atla - gecikme));
        }
        if (!ilerleme.bildir(static_cast<double>(i + m) / static_cast<double>(n + gecikme))) {
            return EFEKT_IPTAL;
        }
    }
    return EFEKT_TAMAM;
}
}
