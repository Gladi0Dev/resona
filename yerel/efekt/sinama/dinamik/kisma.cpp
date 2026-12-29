#include "ortak.h"

#include <algorithm>
#include <cstring>
#include <string>

using namespace sinama;
using namespace dinamik;

namespace {
Kanallar sahne(int muzikKanal, int kare, double hiz, unsigned tohum = 1)
{
    auto g = gurultu(muzikKanal + 1, kare, 0.3f, tohum);
    auto& k = g.back();
    const auto konusuyor = [](double t) {
        return (t > 2.0 && t < 3.2) || (t > 3.9 && t < 4.6) || (t > 7.0 && t < 7.4) || (t > 9.0 && t < 9.05);
    };
    for (std::size_t i = 0; i < k.size(); ++i) {
        k[i] *= konusuyor(static_cast<double>(i) / hiz) ? 1.0f : 0.001f;
    }
    return g;
}
}

SINAMA("kisma: canli sonuc Audacity AutoDuckBase ile birebir")
{
    std::size_t farkli = 0;
    std::size_t toplam = 0;
    double enCok = 0;
    const std::vector<std::vector<double>> ayarlar { { -12, 0, 0, 0.5, 0.5, -30, 1 }, { -24, 0.3, 0.7, 0.1, 0.2, -25, 0.5 },
                                                     { -6, 1, 1.5, 1.2, 0.9, -40, 0.1 }, { -18, 0, 0, 0, 0, -30, 0.2 },
                                                     { -10, 0, 2, 0.3, 0.1, -20, 1.5 } };
    for (const double hiz : hizlar) {
        for (const int muzik : { 1, 2 }) {
            const int kare = static_cast<int>(hiz * 13);
            const auto g = sahne(muzik, kare, hiz);
            for (const auto& a : ayarlar) {
                Ornek o("otomatik-kisma", hiz, muzik + 1, 480);
                for (int i = 0; i < 7; ++i) {
                    efekt_ayarla_sira(o, i, a[static_cast<std::size_t>(i)]);
                }
                const auto p = parcaKos(o, g);
                BEKLE(p.kod == EFEKT_TAMAM);
                auto uzun = g;
                const int d = efekt_gecikme(o);
                for (auto& k : uzun) {
                    k.resize(static_cast<std::size_t>(kare + d));
                }
                const auto c = kaydir(canliKos(o, uzun, 480), d);
                enCok = std::max(enCok, enBuyukFark(c, p.ses));
                for (std::size_t i = 0; i < c[0].size(); ++i) {
                    farkli += c[0][i] != p.ses[0][i] ? 1 : 0;
                    ++toplam;
                }
                BEKLE(c.back() == g.back() && p.ses.back() == g.back());
            }
        }
    }
    olc("en buyuk fark", enCok, "");
    olc("farkli ornek", static_cast<double>(farkli), "adet");
    olc("bakilan ornek", static_cast<double>(toplam), "adet");
    BEKLE(farkli == 0);
}

SINAMA("kisma: blok boyundan bagimsiz")
{
    for (const double hiz : hizlar) {
        constexpr int kare = bolen == 1 ? 12000 : 7200;
        const auto g = konusma(3, kare, hiz);
        Kanallar ilk;
        for (const int blok : { 1, 64, 480, 4096 }) {
            Ornek o("otomatik-kisma", hiz, 3, blok);
            for (const char* ad : { "dis-inis", "dis-cikis" }) {
                efekt_ayarla(o, ad, 0.02);
            }
            efekt_ayarla(o, "duraklama", 0.1);
            const auto c = canliKos(o, g, blok);
            ilk = ilk.empty() ? c : ilk;
            BEKLE(birebir(ilk, c));
            BEKLE(etkinDeger(c[0], kare / 2, kare) > 0);
        }
    }
}

SINAMA("kisma: Audacity sonucu beklenen yerde")
{
    Kanallar g(2, std::vector<float>(480000, 0.5f));
    std::fill(g[1].begin(), g[1].end(), 0.0f);
    std::fill(g[1].begin() + 144000, g[1].begin() + 240000, 0.5f);
    Ornek o("otomatik-kisma", 48000, 2, 480);
    const auto c = parcaKos(o, g).ses[0];
    const auto k = [&](double sn) { return db(c[static_cast<std::size_t>(sn * 48000)] / 0.5); };
    olc("konusmadan 0,6 sn once", k(2.4), "dB");
    olc("konusmadan 0,25 sn once (beklenen -6)", k(2.75), "dB");
    olc("konusma ortasi (beklenen -12)", k(4), "dB");
    olc("konusmadan 0,25 sn sonra (beklenen -6)", k(5.25), "dB");
    BEKLE(k(2.4) == 0 && std::abs(k(2.75) + 6) < 0.05 && std::abs(k(4) + 12) < 1e-3 && std::abs(k(5.25) + 6) < 0.05 && k(5.6) == 0);
}

SINAMA("kisma: hatalar, gecikme, olcer")
{
    Ornek t("otomatik-kisma", 48000, 1, 480);
    BEKLE(parcaKos(t, gurultu(1, 96000, 0.1f)).kod == EFEKT_HATA_ISLEM);
    BEKLE(std::strstr(efekt_son_hata(), "son kanal") != nullptr);
    Ornek k("otomatik-kisma", 48000, 2, 480);
    BEKLE(parcaKos(k, gurultu(2, 48000, 0.1f)).kod == EFEKT_HATA_ISLEM);
    BEKLE(std::strstr(efekt_son_hata(), "uzun") != nullptr);
    BEKLE(efekt_gecikme(k) == 48004);
    olc("varsayilan gecikme", efekt_gecikme(k) / 48.0, "ms");

    Dogrudan d("otomatik-kisma", 48000, 2, 480);
    Kanallar g(2, std::vector<float>(480, 0.5f));
    for (int i = 0; i < 150; ++i) {
        d.isle(g);
    }
    d.olc();
    d.isle(g);
    const auto o = d.olc();
    BEKLE(std::abs(o.azaltmaDb + 12) < 0.01 && std::abs(o.girisDb + 6.02) < 0.01 && std::abs(o.cikisDb + 18.02) < 0.01);
}

SINAMA("kisma: her parametre sonucu degistirir, calisirken degisim guvenli")
{
    const auto* t = efekt_bul("otomatik-kisma");
    const auto g = sahne(1, 480000, 48000);
    Ornek o("otomatik-kisma", 48000, 2, 480);
    const auto ilk = parcaKos(o, g).ses;
    for (int i = 0; i < t->parametre_sayisi; ++i) {
        const auto& p = t->parametreler[i];
        Ornek b("otomatik-kisma", 48000, 2, 480);
        efekt_ayarla_sira(b, i, i == 5 ? p.encok : i == 6 ? 2.5 : p.varsayilan == 0 ? 1.0 : p.enaz);
        BEKLE(!birebir(ilk, parcaKos(b, g).ses));
        for (const double d : { p.enaz, p.encok, p.varsayilan }) {
            efekt_ayarla_sira(o, i, d);
            canliKos(o, kes(g, 30000), 480);
        }
    }
}

SINAMA("kisma: hiz")
{
    olc("48 kHz, stereo muzik ve denetim, blok 480", hizKati("otomatik-kisma", 48000, 3, 480, {}, 20), "kat");
    olc("192 kHz, ayni", hizKati("otomatik-kisma", 192000, 3, 64, {}, 5), "kat");
}
