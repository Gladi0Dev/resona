#include "ortak.h"

using namespace sinama;
using namespace sinama::ton;

SINAMA("eko: canli ve parca birebir, blok boyundan bagimsiz")
{
    for (const double hiz : hizlar) {
        for (const int kanal : { 1, 2 }) {
            const auto g = gurultu(kanal, karsilastirmaKare, 0.2f);
            Ornek p("eko", hiz, kanal, 512);
            ver(p, { { "gecikme", 0.031 }, { "azalma", 0.7 } });
            const auto bek = parcaKos(p, g).ses;
            for (const int blok : bloklar) {
                Ornek o("eko", hiz, kanal, blok);
                ver(o, { { "gecikme", 0.031 }, { "azalma", 0.7 } });
                BEKLE(birebir(canliKos(o, g, blok), bek));
            }
        }
    }
}

SINAMA("eko: tekrarlar dogru yerde ve dogru duzeyde")
{
    Ornek o("eko", 48000, 1, 512);
    ver(o, { { "gecikme", 0.1 }, { "azalma", 0.5 } });
    const auto c = canliKos(o, darbe(1, 24000), 512)[0];
    bool dogru = true;
    for (int i = 0; i < 24000; ++i) {
        const float bek = i % 4800 == 0 ? static_cast<float>(std::pow(0.5, i / 4800)) : 0.0f;
        dogru = dogru && c[static_cast<std::size_t>(i)] == bek;
    }
    BEKLE(dogru);
}

SINAMA("eko: kuyruk")
{
    Ornek o("eko", 48000, 2, 512);
    ver(o, { { "gecikme", 0.1 }, { "azalma", 0.5 } });
    BEKLE(efekt_kuyruk(o) == 14 * 4800);
    const auto g = gurultu(2, 10000, 0.2f);
    const auto kapali = parcaKos(o, g, 1000, 5000).ses;
    BEKLE(kapali[0].size() == 10000);
    efekt_ayarla(o, "kuyruk-ekle", 1);
    const auto acik = parcaKos(o, g, 1000, 5000).ses;
    BEKLE(acik[0].size() == 5000 + 14 * 4800);
    BEKLE(std::equal(acik[0].begin(), acik[0].begin() + 5000, kapali[0].begin()));
    bool ustune = true;
    for (std::size_t i = 5800; i < 9800; ++i) {
        ustune = ustune && std::abs(acik[1][i] - (g[1][i] + 0.5f * g[1][i - 4800])) < 1e-6f;
    }
    BEKLE(ustune);
    olc("eklenen kuyrugun son 10 ms'si", db(etkinDeger(acik[0], acik[0].size() - 480, acik[0].size()) + 1e-12), "dBFS");
    efekt_ayarla(o, "azalma", 0);
    BEKLE(efekt_kuyruk(o) == 0);
}

SINAMA("eko: calarken ayar degisir")
{
    Ornek o("eko", 48000, 2, 512);
    for (int i = 0; i < 40; ++i) {
        efekt_ayarla(o, "gecikme", i % 2 ? 5.0 : 0.001 * (i + 1));
        efekt_ayarla(o, "azalma", 0.02 * i);
        canliKos(o, gurultu(2, 1100, 0.2f), 512);
    }
    ver(o, { { "gecikme", 0.01 }, { "azalma", 0.5 } });
    canliKos(o, darbe(2, 1), 1);
    const auto c = canliKos(o, Kanallar(2, std::vector<float>(1000)), 512);
    BEKLE(c[0][479] == 0.5f && c[1][959] == 0.25f);
}

SINAMA("eko: parametreler ve hiz")
{
    parametrelerEtkili("eko", { { "gecikme", 0.01 } }, { { "gecikme", 0.02 }, { "azalma", 0.8 } }, 3000);
    hizOlc("eko", { { "gecikme", 0.3 } });
}
