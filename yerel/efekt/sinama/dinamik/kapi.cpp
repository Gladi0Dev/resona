#include "ortak.h"

#include <algorithm>
#include <string>

using namespace sinama;
using namespace dinamik;

namespace {
struct Ayar
{
    double esik = -40;
    double azaltma = -24;
    double atak = 10;
    double tutma = 50;
    double birakma = 100;
};

void uygula(efekt_ornek* o, const Ayar& a)
{
    efekt_ayarla(o, "esik", a.esik);
    efekt_ayarla(o, "azaltma", a.azaltma);
    efekt_ayarla(o, "atak", a.atak);
    efekt_ayarla(o, "tutma", a.tutma);
    efekt_ayarla(o, "birakma", a.birakma);
}

std::vector<double> tanimdanZarf(const std::vector<float>& seviye, double hiz, const Ayar& a)
{
    const int n = static_cast<int>(seviye.size());
    const double taban = std::max(1e-5, std::pow(10, a.azaltma / 20));
    const double esik = std::pow(10, a.esik / 20);
    const double atak = std::lround(a.atak * hiz / 1000);
    const double tutma = std::lround(a.tutma * hiz / 1000);
    const double birakma = a.birakma * hiz / 1000;
    std::vector<double> z(seviye.size(), taban);
    double onceki = -1;
    std::vector<char> acik(seviye.size());
    for (int i = 0; i < n; ++i) {
        onceki = seviye[static_cast<std::size_t>(i)] >= esik ? i : onceki;
        acik[static_cast<std::size_t>(i)] = onceki >= 0 && i - onceki <= tutma;
    }
    double son = -1e18;
    for (int i = 0; i < n; ++i) {
        const auto j = static_cast<std::size_t>(i);
        son = acik[j] ? i : son;
        z[j] = std::max(z[j], std::pow(taban, (i - son) / birakma));
    }
    double gelecek = 1e18;
    for (int i = n - 1; i >= 0; --i) {
        const auto j = static_cast<std::size_t>(i);
        gelecek = acik[j] ? i : gelecek;
        z[j] = std::max(z[j], std::pow(taban, (gelecek - i) / atak));
    }
    const double cikar = a.azaltma > -96 ? 0 : taban;
    for (auto& x : z) {
        x = (x - cikar) / (1 - cikar);
    }
    return z;
}

double kademe(const char* ad, double frekans, double kesim)
{
    Ornek o("gurultu-kapisi", 48000, 1, 480);
    efekt_ayarla(o, "frekans", kesim / 1000);
    efekt_ayarla(o, "esik", std::string(ad) == "acik" ? -96 : -6);
    efekt_ayarla(o, "azaltma", -100);
    const auto g = sinus(1, 96000, 48000, frekans, 0.1f);
    return db(etkinDeger(canliKos(o, g, 480)[0], 48000, 96000) / etkinDeger(g[0], 48000, 96000));
}
}

SINAMA("kapi: zarf, noisegate.ny ve nyquist.lsp tarifinden ayri yazilan formulle ayni")
{
    double enCok = 0;
    for (const double hiz : hizlar) {
        for (const Ayar& a : { Ayar {}, Ayar { -20, -60, 3, 0, 30 }, Ayar { -30, -100, 25, 5, 400 }, Ayar { -10, -6, 200, 0, 10 },
                               Ayar { -26, -96, 1, 1, 50 } }) {
            for (const int kanal : { 1, 2 }) {
                const auto g = konusma(kanal, 150000 / bolen, hiz);
                std::vector<float> s(g[0].size());
                for (std::size_t i = 0; i < s.size(); ++i) {
                    for (const auto& k : g) {
                        s[i] = std::max(s[i], std::abs(k[i]));
                    }
                }
                const auto z = tanimdanZarf(s, hiz, a);
                Ornek o("gurultu-kapisi", hiz, kanal, 480);
                uygula(o, a);
                const auto c = parcaKos(o, g).ses;
                for (std::size_t k = 0; k < c.size(); ++k) {
                    for (std::size_t i = 0; i < s.size(); ++i) {
                        enCok = std::max(enCok, std::abs(c[k][i] - g[k][i] * z[i]));
                    }
                }
            }
        }
    }
    olc("en buyuk fark", enCok, "");
    BEKLE(enCok < 1e-6);
}

SINAMA("kapi: blok boyundan bagimsiz, gecikme atak kadar")
{
    constexpr int kare = 12000 / bolen;
    for (const double hiz : hizlar) {
        for (const int kanal : { 1, 2 }) {
            for (const double frekans : { 0.0, 1.0 }) {
                const auto g = konusma(kanal, kare, hiz);
                Kanallar ilk;
                for (const int blok : { 1, 64, 480, 4096 }) {
                    Ornek o("gurultu-kapisi", hiz, kanal, blok);
                    efekt_ayarla(o, "frekans", frekans);
                    efekt_ayarla(o, "bag", kanal - 1);
                    const auto c = canliKos(o, g, blok);
                    const int d = efekt_gecikme(o);
                    BEKLE(d == static_cast<int>(std::lround(hiz / 100)));
                    if (ilk.empty()) {
                        ilk = c;
                        BEKLE(birebir(kaydir(c, d), kes(parcaKos(o, g).ses, static_cast<std::size_t>(kare - d))));
                    }
                    BEKLE(birebir(ilk, c));
                }
            }
        }
    }
}

SINAMA("kapi: acikken ses birebir, kapaliyken azaltma kadar, sureler")
{
    const double hiz = 48000;
    Kanallar g(1, std::vector<float>(96000, 0.001f));
    std::fill(g[0].begin() + 48000, g[0].begin() + 52800, 0.5f);
    Ornek o("gurultu-kapisi", hiz, 1, 480);
    const auto c = parcaKos(o, g).ses[0];
    const auto kazanc = [&](int i) { return db(c[static_cast<std::size_t>(i)] / g[0][static_cast<std::size_t>(i)]); };
    BEKLE(std::equal(c.begin() + 48000, c.begin() + 52800, g[0].begin() + 48000));
    olc("kapali", kazanc(40000), "dB");
    olc("sesten 5 ms once (beklenen -12)", kazanc(48000 - 240), "dB");
    olc("tutma sonu", kazanc(52800 + 2399), "dB");
    olc("birakmanin yarisi (beklenen -12)", kazanc(52799 + 2400 + 2400), "dB");
    BEKLE(std::abs(kazanc(40000) + 24) < 1e-3 && std::abs(kazanc(48000 - 480) + 24) < 1e-3);
    BEKLE(std::abs(kazanc(48000 - 240) + 12) < 0.01 && kazanc(52800 + 2399) == 0);
    BEKLE(std::abs(kazanc(52799 + 4800) + 12) < 0.01 && std::abs(kazanc(52799 + 2400 + 4800) + 24) < 0.01);
    efekt_ayarla(o, "azaltma", -96);
    const auto s = parcaKos(o, g).ses[0];
    BEKLE(s[40000] == 0.0f && s[80000] == 0.0f && s[50000] == 0.5f);
}

SINAMA("kapi: bagli ve ayri kanal")
{
    Kanallar g(2, std::vector<float>(48000, 0.001f));
    std::fill(g[0].begin() + 24000, g[0].begin() + 30000, 0.5f);
    Ornek o("gurultu-kapisi", 48000, 2, 480);
    auto c = parcaKos(o, g).ses;
    BEKLE(c[1][27000] == g[1][27000]);
    efekt_ayarla(o, "bag", 1);
    c = parcaKos(o, g).ses;
    BEKLE(c[0][27000] == g[0][27000] && std::abs(db(c[1][27000] / g[1][27000]) + 24) < 1e-3);
}

SINAMA("kapi: frekans bolme")
{
    double enCok = 0;
    for (const double f : { 500.0, 700.0, 850.0, 1000.0, 1200.0, 1500.0, 2000.0 }) {
        const double k = kademe("kapali", f, 1000);
        const double w = std::tan(3.14159265358979 * f / 48000) / std::tan(3.14159265358979 * 910 / 48000);
        enCok = f < 1500 ? std::max(enCok, std::abs(k + 10 * std::log10(1 + std::pow(w, 16)))) : enCok;
    }
    olc("kapaliyken alt bandin 8. derece Butterworth'ten sapmasi", enCok, "dB");
    BEKLE(enCok < 0.6);
    double enAz = 0;
    double enFazla = 0;
    for (double f = 100; f < 10000; f *= 1.03) {
        const double k = kademe("acik", f, 1000);
        enAz = std::min(enAz, k);
        enFazla = std::max(enFazla, k);
    }
    olc("kapi acikken en dusuk kazanc", enAz, "dB");
    olc("kapi acikken en yuksek kazanc", enFazla, "dB");
}

SINAMA("kapi: esik oner")
{
    Ornek o("kapi-esigi-oner", 48000, 2, 480);
    Kanallar g(2, std::vector<float>(96000, 0.001f));
    g[1][100] = -0.01f;
    std::fill(g[0].begin() + 24000, g[0].end(), 0.9f);
    Korumali k(g);
    k.yalnizOkunur();
    const efekt_parca p { k.oku(), 96000, 0, 0 };
    efekt_sonuc* s = nullptr;
    BEKLE(efekt_parca_isle(o, &p, nullptr, nullptr, &s) == EFEKT_TAMAM);
    double tepe = 0;
    double esik = 0;
    BEKLE(efekt_sonuc_olcum(s, "tepe", &tepe) == EFEKT_TAMAM && std::abs(tepe + 40) < 1e-4);
    BEKLE(efekt_sonuc_olcum(s, "onerilen-esik", &esik) == EFEKT_TAMAM && esik == -39);
    efekt_sonuc_sil(s);
}

SINAMA("kapi: olcer")
{
    Dogrudan d("gurultu-kapisi", 48000, 1, 480);
    const Kanallar az(1, std::vector<float>(480, 0.001f));
    const Kanallar cok(1, std::vector<float>(480, 0.5f));
    for (int i = 0; i < 10; ++i) {
        d.isle(az);
    }
    auto o = d.olc();
    BEKLE(std::abs(o.azaltmaDb + 24) < 0.01 && std::abs(o.girisDb + 60) < 0.01 && std::abs(o.cikisDb + 84) < 0.01);
    for (int i = 0; i < 5; ++i) {
        d.isle(cok);
    }
    d.olc();
    d.isle(cok);
    o = d.olc();
    BEKLE(o.azaltmaDb == 0 && std::abs(o.cikisDb + 6.02) < 0.01);
}

SINAMA("kapi: her parametre sonucu degistirir, calisirken degisim guvenli")
{
    const auto* t = efekt_bul("gurultu-kapisi");
    auto g = konusma(2, 60000, 48000);
    for (auto& x : g[1]) {
        x *= 0.02f;
    }
    Ornek o("gurultu-kapisi", 48000, 2, 480);
    const auto ilk = canliKos(o, g, 480);
    for (int i = 0; i < t->parametre_sayisi; ++i) {
        const auto& p = t->parametreler[i];
        Ornek b("gurultu-kapisi", 48000, 2, 480);
        efekt_ayarla_sira(b, i, p.encok);
        BEKLE(!birebir(ilk, canliKos(b, g, 480)));
        for (const double d : { p.enaz, p.encok, p.varsayilan }) {
            efekt_ayarla_sira(o, i, d);
            canliKos(o, kes(g, 6000), 480);
        }
    }
    canliKos(o, g, 480);
    canliKos(o, g, 480);
    BEKLE(enBuyukFark(kaydir(canliKos(o, Kanallar(2, std::vector<float>(9600, 0.3f)), 480), 4800), Kanallar(2, std::vector<float>(4800, 0.3f))) == 0);
}

SINAMA("kapi: hiz")
{
    for (const int kanal : { 1, 2 }) {
        olc(("48 kHz, blok 480, kanal " + std::to_string(kanal)).c_str(), hizKati("gurultu-kapisi", 48000, kanal, 480, {}, 20), "kat");
    }
    olc("192 kHz, stereo, frekans bolmeli, 1 sn atak", hizKati("gurultu-kapisi", 192000, 2, 64, { { "frekans", 1 }, { "atak", 1000 } }, 5), "kat");
}
