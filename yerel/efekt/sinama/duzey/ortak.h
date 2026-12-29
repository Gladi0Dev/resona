#pragma once

#include "../sinama.h"

#include <chrono>
#include <map>

namespace duzey_sinama {
using sinama::Kanallar;

struct Tam
{
    int kod = 0;
    Kanallar ses;
    std::vector<efekt_aralik> araliklar;
    std::map<std::string, double> olcum;
};

inline Tam kos(efekt_ornek* o, const Kanallar& g, std::initializer_list<const char*> adlar = {}, std::int64_t bas = 0,
               std::int64_t son = 0)
{
    std::vector<const float*> u;
    for (const auto& k : g) {
        u.push_back(k.data());
    }
    const efekt_parca p { u.data(), static_cast<std::int64_t>(g[0].size()), bas, son };
    efekt_sonuc* s = nullptr;
    Tam t;
    t.kod = efekt_parca_isle(o, &p, nullptr, nullptr, &s);
    for (int k = 0; k < efekt_sonuc_kanal(s); ++k) {
        const float* v = efekt_sonuc_veri(s, k);
        t.ses.emplace_back(v, v + efekt_sonuc_kare(s));
    }
    for (int i = 0; i < efekt_sonuc_aralik_sayisi(s); ++i) {
        efekt_aralik a {};
        efekt_sonuc_aralik(s, i, &a);
        a.etiket = nullptr;
        t.araliklar.push_back(a);
    }
    for (const char* ad : adlar) {
        double d = NAN;
        efekt_sonuc_olcum(s, ad, &d);
        t.olcum[ad] = d;
    }
    efekt_sonuc_sil(s);
    return t;
}

inline double lufs(const Kanallar& g, double hiz)
{
    sinama::Ornek o("ses-yuksekligi-olc", hiz, static_cast<int>(g.size()), 512);
    return kos(o, g, { "lufs" }).olcum["lufs"];
}

inline void hizOlc(const char* kimlik, std::initializer_list<std::pair<const char*, double>> ayar, const Kanallar& g, double hiz)
{
    sinama::Ornek o(kimlik, hiz, static_cast<int>(g.size()), 512);
    std::string ad = std::string("hiz ") + kimlik;
    for (const auto& a : ayar) {
        efekt_ayarla(o, a.first, a.second);
        ad += std::string(" ") + a.first + "=" + std::to_string(static_cast<int>(a.second));
    }
    const auto bas = std::chrono::steady_clock::now();
    const auto t = kos(o, g);
    const double sn = std::chrono::duration<double>(std::chrono::steady_clock::now() - bas).count();
    BEKLE(t.kod >= 0);
    sinama::olc(ad.c_str(), static_cast<double>(g[0].size()) / hiz / sn, "x gercek zaman");
}
}
