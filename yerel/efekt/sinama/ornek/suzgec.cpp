#include "../sinama.h"

#include <algorithm>

#include "au3-math/Biquad.h"

using namespace sinama;

namespace {
constexpr double hiz = 48000;

double olculenDb(double frekans, double kesim, int tur)
{
    Ornek o("suzgec", hiz, 1, 512);
    efekt_ayarla(o, "tur", tur);
    efekt_ayarla(o, "frekans", kesim);
    const auto g = sinus(1, 96000, hiz, frekans, 0.5f);
    const auto c = canliKos(o, g, 512);
    return db(etkinDeger(c[0], 48000, 96000) / etkinDeger(g[0], 48000, 96000));
}

double kuramsalDb(double frekans, double kesim, int tur)
{
    const double p = 3.14159265358979323846;
    const double w = std::tan(p * frekans / hiz) / std::tan(p * kesim / hiz);
    return -10 * std::log10(1 + std::pow(w, tur == 0 ? 4 : -4));
}
}

SINAMA("suzgec: Audacity Biquad ile birebir, blok boyundan bagimsiz")
{
    for (const int tur : { 0, 1 }) {
        const auto g = gurultu(2, 20000, 0.5f);
        auto b = Biquad::CalcButterworthFilter(2, hiz / 2, 1500, tur ? Biquad::kHighPass : Biquad::kLowPass);
        Kanallar bek = g;
        for (std::size_t k = 0; k < 2; ++k) {
            b[0].Reset();
            b[0].Process(g[k].data(), bek[k].data(), 20000);
        }
        for (const int blok : { 7, 37, 512, 4096 }) {
            Ornek o("suzgec", hiz, 2, 512);
            efekt_ayarla(o, "tur", tur);
            efekt_ayarla(o, "frekans", 1500);
            BEKLE(birebir(canliKos(o, g, blok), bek));
        }
        Ornek o("suzgec", hiz, 2, 512);
        efekt_ayarla(o, "tur", tur);
        efekt_ayarla(o, "frekans", 1500);
        BEKLE(birebir(parcaKos(o, g).ses, bek));
    }
}

SINAMA("suzgec: frekans yaniti kuramla ayni")
{
    double enCok = 0;
    for (const int tur : { 0, 1 }) {
        for (const double f : { 250.0, 500.0, 1000.0, 2000.0, 4000.0 }) {
            enCok = std::max(enCok, std::abs(olculenDb(f, 1000, tur) - kuramsalDb(f, 1000, tur)));
        }
    }
    olc("en buyuk sapma", enCok, "dB");
    olc("kesimde (kuram -3.0103)", olculenDb(1000, 1000, 0), "dB");
    BEKLE(enCok < 0.01);
}

SINAMA("suzgec: kuyruk bosalir")
{
    Ornek o("suzgec", hiz, 1, 512);
    canliKos(o, gurultu(1, 1000, 0.5f), 512);
    BEKLE(efekt_kuyruk(o) == 48000);
    Korumali y(1, 1000, 0);
    int toplam = 0;
    int n = 0;
    double ilk = 0;
    double son = 0;
    while ((n = efekt_bosalt(o, y.yaz(), 1000)) > 0) {
        toplam += n;
        son = etkinDeger(y.al()[0], 0, static_cast<std::size_t>(n));
        ilk = toplam == n ? son : ilk;
    }
    BEKLE(n == 0);
    BEKLE(toplam == 48000);
    BEKLE(ilk > 0 && son < 1e-12);
}
