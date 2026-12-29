#include "../sinama.h"

#include <algorithm>
#include <cstring>

using namespace sinama;

namespace {
Kanallar beklenen(const Kanallar& g, double db)
{
    const double oran = std::clamp(std::pow(10.0, db / 20.0), static_cast<double>(0.003162f), static_cast<double>(316.227766f));
    auto c = g;
    for (auto& k : c) {
        for (auto& x : k) {
            x = static_cast<float>(x * oran);
        }
    }
    return c;
}
}

SINAMA("kazanc: canli sonuc Audacity formuluyle birebir")
{
    for (const int kanal : { 1, 2, 8 }) {
        for (const double d : { 6.0, -12.5, 0.0, 50.0, -50.0 }) {
            Ornek o("kazanc", 48000, kanal, 480);
            BEKLE(efekt_ayarla(o, "kazanc", d) == EFEKT_TAMAM);
            const auto g = gurultu(kanal, 10000, 0.4f);
            BEKLE(birebir(canliKos(o, g, 480), beklenen(g, d)));
        }
    }
}

SINAMA("kazanc: parca sonucu Audacity islem yolundan birebir")
{
    for (const int kanal : { 1, 2, 5 }) {
        Ornek o("kazanc", 44100, kanal, 512);
        efekt_ayarla(o, "kazanc", -7.3);
        const auto g = gurultu(kanal, 700001, 0.4f);
        const auto c = parcaKos(o, g);
        BEKLE(c.kod == EFEKT_TAMAM);
        BEKLE(birebir(c.ses, beklenen(g, -7.3)));
    }
}

SINAMA("kazanc: secim disi degismez")
{
    Ornek o("kazanc", 48000, 2, 512);
    efekt_ayarla(o, "kazanc", 6);
    const auto g = gurultu(2, 20000, 0.4f);
    const auto c = parcaKos(o, g, 5001, 12345);
    BEKLE(c.kod == EFEKT_TAMAM);
    auto b = g;
    const auto h = beklenen(g, 6);
    for (std::size_t k = 0; k < 2; ++k) {
        std::copy(h[k].begin() + 5001, h[k].begin() + 12345, b[k].begin() + 5001);
    }
    BEKLE(birebir(c.ses, b));
}

SINAMA("kazanc: sessiz ses Audacity gibi geri cevrilir")
{
    Ornek o("kazanc", 48000, 1, 512);
    const auto c = parcaKos(o, Kanallar(1, std::vector<float>(1000)));
    BEKLE(c.kod == EFEKT_HATA_ISLEM);
    BEKLE(std::strstr(efekt_son_hata(), "silent") != nullptr);
}

SINAMA("kazanc: calisirken parametre degisir")
{
    Ornek o("kazanc", 48000, 1, 100);
    const auto g = gurultu(1, 100, 0.4f);
    BEKLE(birebir(canliKos(o, g, 100), g));
    efekt_ayarla(o, "kazanc", 12);
    BEKLE(birebir(canliKos(o, g, 100), beklenen(g, 12)));
}
