#include "yardimci.h"

#include <algorithm>

using namespace sinama;
using namespace temizlikSinama;

namespace {
Kanallar kaymis(int kanal, std::size_t kare)
{
    auto c = gauss(kanal, kare, 0.05, 3);
    for (std::size_t k = 0; k < c.size(); ++k) {
        for (auto& x : c[k]) {
            x += 0.1f - 0.17f * static_cast<float>(k);
        }
    }
    return c;
}

Kanallar beklenen(Kanallar c, std::size_t bas, std::size_t son)
{
    for (auto& k : c) {
        double t = 0;
        for (std::size_t i = bas; i < son; ++i) {
            t += static_cast<double>(k[i]);
        }
        const float kayma = static_cast<float>(-t / static_cast<double>(son - bas));
        for (std::size_t i = bas; i < son; ++i) {
            k[i] = k[i] + kayma;
        }
    }
    return c;
}

double ortalama(const std::vector<float>& v)
{
    double t = 0;
    for (const float x : v) {
        t += x;
    }
    return t / static_cast<double>(v.size());
}
}

SINAMA("dc-gider: Audacity formuluyle birebir")
{
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2, 5 }) {
            const auto g = kaymis(kanal, 700001);
            for (const int blok : { 1, 64, 480, 4096 }) {
                Ornek o("dc-gider", hiz, kanal, blok);
                const auto c = parcaKos(o, g);
                BEKLE(c.kod == EFEKT_TAMAM);
                BEKLE(birebir(c.ses, beklenen(g, 0, 700001)));
                BEKLE(std::abs(ortalama(c.ses[0])) < 1e-6);
            }
            Ornek o("dc-gider", hiz, kanal, 512);
            BEKLE(birebir(parcaKos(o, g, 3001, 400007).ses, beklenen(g, 3001, 400007)));
        }
    }
    Ornek o("dc-gider", 48000, 1, 512);
    const auto g = kaymis(1, 700001);
    olc("once ortalama", ortalama(g[0]), "");
    olc("sonra ortalama", ortalama(parcaKos(o, g).ses[0]), "");
    BEKLE(parcaKos(o, Kanallar(1, std::vector<float>(1000))).kod == EFEKT_TAMAM);
}

SINAMA("dc-gider: hiz")
{
    const auto g = kaymis(2, 48000 * 60);
    Ornek o("dc-gider", 48000, 2, 512);
    const double t = saniye();
    BEKLE(parcaKos(o, g).kod == EFEKT_TAMAM);
    olc("48000 Hz, 2 kanal", 60 / (saniye() - t), "x gercek zaman");
}
