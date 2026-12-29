/* octaveLufs and its test signals are ported from Audacity au3/tests/octave/loudness_test.m (Max Maisel, GPL-2.0-or-later). Modified for Resona, 2026-12-29: rewritten in C++. */
#include "ortak.h"

#include <cstring>
#include <numbers>
#include <random>

using namespace sinama;
using namespace duzey_sinama;

namespace {
void suz(std::vector<double>& x, double b0, double b1, double b2, double a1, double a2)
{
    double x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (auto& v : x) {
        const double y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1;
        x1 = v;
        y2 = y1;
        y1 = y;
        v = y;
    }
}

double octaveLufs(const Kanallar& g, double fs)
{
    const auto blok = static_cast<std::size_t>(std::llround(0.4 * fs));
    const auto adim = static_cast<std::size_t>(std::llround(0.1 * fs));
    std::vector<double> guc;
    for (const auto& k : g) {
        std::vector<double> x(k.begin(), k.end());
        double K = std::tan(std::numbers::pi * 38.13547087602444 / fs);
        double Q = 0.5003270373238773;
        suz(x, 1, -2, 1, 2 * (K * K - 1) / (1 + K / Q + K * K), (1 - K / Q + K * K) / (1 + K / Q + K * K));
        K = std::tan(std::numbers::pi * 1681.974450955533 / fs);
        Q = 0.7071752369554196;
        const double Vh = std::pow(10.0, 3.999843853973347 / 20);
        const double Vb = std::pow(Vh, 0.4996667741545416);
        const double a0 = 1 + K / Q + K * K;
        suz(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0,
            2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
        std::size_t s = 0;
        for (std::size_t i = 0; i + blok <= x.size(); i += adim, ++s) {
            double t = 0;
            for (std::size_t j = 0; j < blok; ++j) {
                t += x[i + j] * x[i + j];
            }
            if (guc.size() <= s) {
                guc.push_back(0);
            }
            guc[s] += t / static_cast<double>(blok);
        }
    }
    const auto ortalama = [&](double esik) {
        double t = 0;
        int n = 0;
        for (const double p : guc) {
            if (p > 0 && -0.691 + 10 * std::log10(p) >= esik) {
                t += p;
                ++n;
            }
        }
        return -0.691 + 10 * std::log10(t / n);
    };
    return ortalama(ortalama(-70) - 10);
}

std::vector<float> randn(std::size_t n, double seviye, unsigned tohum)
{
    std::mt19937 r(tohum);
    std::normal_distribution<double> d;
    std::vector<float> v(n);
    for (auto& x : v) {
        x = static_cast<float>(seviye * d(r));
    }
    return v;
}

Kanallar octaveSinyali(double fs)
{
    const auto n = static_cast<std::size_t>(fs);
    Kanallar x { randn(35 * n, 0.1, 1), randn(35 * n, 0.1, 2) };
    for (std::size_t k = 0; k < 2; ++k) {
        std::fill(x[k].begin() + 15 * n, x[k].begin() + 20 * n, 0.0f);
        for (std::size_t i = 0; i < x[k].size(); ++i) {
            x[k][i] *= static_cast<float>(std::sin(2 * std::numbers::pi / fs / 35 * static_cast<double>(i + 1)) * (k == 0 ? 1.2 : 1.0));
        }
    }
    return x;
}

Kanallar islet(const Kanallar& g, double hiz, std::initializer_list<std::pair<const char*, double>> ayar)
{
    Ornek o("ses-yuksekligi", hiz, static_cast<int>(g.size()), 512);
    for (const auto& a : ayar) {
        BEKLE(efekt_ayarla(o, a.first, a.second) == EFEKT_TAMAM);
    }
    const auto t = kos(o, g);
    BEKLE(t.kod == EFEKT_TAMAM);
    return t.ses;
}

bool yakin(double a, double b, double e)
{
    return std::fabs(a - b) <= e;
}

void ekle(Kanallar& g, double hiz, double sn, std::initializer_list<double> dbfs)
{
    const auto n = static_cast<std::size_t>(std::llround(sn * hiz));
    std::size_t k = 0;
    for (const double d : dbfs) {
        const double a = std::pow(10.0, d / 20);
        const auto bas = g[k].size();
        for (std::size_t i = 0; i < n; ++i) {
            g[k].push_back(static_cast<float>(a * std::sin(2 * std::numbers::pi * 1000 / hiz * static_cast<double>(bas + i))));
        }
        ++k;
    }
}
}

SINAMA("ses-yuksekligi: Audacity loudness_test.m beklenen degerleri")
{
    constexpr double fs = 44100;
    constexpr double eps = 0.02;
    {
        Ornek o("ses-yuksekligi", fs, 2, 512);
        const Kanallar sessiz(2, std::vector<float>(static_cast<std::size_t>(std::ceil(fs * 0.35))));
        BEKLE(kos(o, sessiz).kod == EFEKT_HATA_ISLEM);
        BEKLE(std::strstr(efekt_son_hata(), "sessiz") != nullptr);
    }
    const auto x = octaveSinyali(fs);
    auto y = islet(x, fs, { { "hedef", -23 }, { "cift-mono", 1 }, { "ayri", 0 } });
    olc("bagli stereo, beklenen -23", octaveLufs(y, fs), "LUFS");
    BEKLE(yakin(octaveLufs(y, fs), -23, eps));
    BEKLE(!yakin(octaveLufs({ y[0] }, fs), octaveLufs({ y[1] }, fs), 1));

    y = islet(x, fs, { { "hedef", -23 }, { "cift-mono", 0 }, { "ayri", 1 } });
    olc("ayri kanal 1, beklenen -26", octaveLufs({ y[0] }, fs), "LUFS");
    olc("ayri kanal 2, beklenen -26", octaveLufs({ y[1] }, fs), "LUFS");
    BEKLE(yakin(octaveLufs({ y[0] }, fs), -26, eps));
    BEKLE(yakin(octaveLufs({ y[1] }, fs), -26, eps));

    const Kanallar mono { x[0] };
    y = islet(mono, fs, { { "hedef", -26 }, { "cift-mono", 0 }, { "ayri", 1 } });
    olc("mono, beklenen -26", octaveLufs(y, fs), "LUFS");
    BEKLE(yakin(octaveLufs(y, fs), -26, eps));
    y = islet(mono, fs, { { "hedef", -26 }, { "cift-mono", 1 }, { "ayri", 0 } });
    olc("cift mono, beklenen -29", octaveLufs(y, fs), "LUFS");
    BEKLE(yakin(octaveLufs(y, fs), -29, eps));

    Kanallar sekiz { randn(240000, 0.2, 3), randn(240000, 0.2, 4) };
    for (auto& k : sekiz) {
        std::fill(k.begin() + 80000, k.begin() + 160000, 0.0f);
        for (std::size_t i = 160000; i < k.size(); ++i) {
            k[i] *= 0.5f;
        }
    }
    for (auto& v : sekiz[0]) {
        v *= 0.6f;
    }
    y = islet(sekiz, 8000, { { "hedef", -30 }, { "cift-mono", 0 }, { "ayri", 0 } });
    olc("8 kHz stereo, beklenen -30", octaveLufs(y, 8000), "LUFS");
    BEKLE(yakin(octaveLufs(y, 8000), -30, eps));

    Kanallar r { randn(1323000, 0.06, 1), randn(1323000, 0.1, 2) };
    const auto rmsDb = [](const std::vector<float>& v) { return db(etkinDeger(v, 0, v.size())); };
    y = islet(r, fs, { { "yontem", 1 }, { "hedef-rms", -20 }, { "ayri", 1 } });
    BEKLE(yakin(rmsDb(y[0]), -20, 0.001) && yakin(rmsDb(y[1]), -20, 0.001));
    y = islet(r, fs, { { "yontem", 1 }, { "hedef-rms", -22 }, { "ayri", 0 } });
    const double a = etkinDeger(y[0], 0, y[0].size());
    const double b = etkinDeger(y[1], 0, y[1].size());
    olc("bagli RMS, beklenen -22", db(std::sqrt((a * a + b * b) / 2)), "dB");
    BEKLE(yakin(db(std::sqrt((a * a + b * b) / 2)), -22, 0.001));
    BEKLE(!yakin(db(a), db(b), 1));
}

SINAMA("ses-yuksekligi: 44,1/48/96 kHz, kisa ses, secim disi")
{
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2 }) {
            const auto g = gurultu(kanal, static_cast<int>(hiz * 6), 0.05f, 9);
            const auto y = islet(g, hiz, { { "hedef", -16 }, { "cift-mono", 0 } });
            const double l = octaveLufs(y, hiz);
            BEKLE(yakin(l, -16, 0.02));
        }
    }
    const auto kisa = gurultu(2, 9600, 0.05f, 9);
    const auto y = islet(kisa, 48000, { { "hedef", -20 } });
    BEKLE(y[0].size() == 9600 && etkinDeger(y[0], 0, 9600) > 0);

    Ornek o("ses-yuksekligi", 48000, 2, 512);
    auto g = gurultu(2, 200000, 0.01f, 5);
    for (std::size_t i = 0; i < 1000; ++i) {
        g[0][i] = 40.0f;
    }
    const auto t = kos(o, g, { "kazanc-db", "olculen-lufs" }, 50001, 150003);
    BEKLE(t.kod == EFEKT_TAMAM);
    bool disi = true;
    for (std::size_t k = 0; k < 2; ++k) {
        for (std::size_t i = 0; i < g[k].size(); ++i) {
            if (i < 50001 || i >= 150003) {
                disi = disi && t.ses[k][i] == g[k][i];
            }
        }
    }
    BEKLE(disi);
    BEKLE(yakin(t.olcum.at("kazanc-db"), -23 - t.olcum.at("olculen-lufs"), 0.01));
}

SINAMA("ses-yuksekligi: 0 LUFS ustu duzeltmesi")
{
    const auto normal = gurultu(2, 480000, 0.3f, 3);
    BEKLE(birebir(islet(normal, 48000, { { "yuksek-ses", 0 } }), islet(normal, 48000, { { "yuksek-ses", 1 } })));

    const auto cokYuksek = sinus(2, 480000, 48000, 997, 1.6f);
    Ornek kapali("ses-yuksekligi", 48000, 2, 512);
    efekt_ayarla(kapali, "yuksek-ses", 0);
    BEKLE(kos(kapali, cokYuksek).kod == EFEKT_HATA_ISLEM);
    const double duz = octaveLufs(islet(cokYuksek, 48000, { { "yuksek-ses", 1 } }), 48000);
    olc("+4 dBFS stereo sinus, acik, beklenen -23", duz, "LUFS");
    BEKLE(yakin(duz, -23, 0.02));

    auto karisik = sinus(2, 480000, 48000, 997, 0.1f);
    for (auto& k : karisik) {
        for (std::size_t i = 240000; i < k.size(); ++i) {
            k[i] *= 15.0f;
        }
    }
    const double kap = octaveLufs(islet(karisik, 48000, { { "yuksek-ses", 0 } }), 48000);
    const double ac = octaveLufs(islet(karisik, 48000, { { "yuksek-ses", 1 } }), 48000);
    olc("yarisi 0 LUFS ustu, kapali (Audacity), beklenen -23", kap, "LUFS");
    olc("yarisi 0 LUFS ustu, acik, beklenen -23", ac, "LUFS");
    BEKLE(yakin(ac, -23, 0.02));
    BEKLE(!yakin(kap, -23, 1));
}

SINAMA("ses-yuksekligi: cok kanal tek kazancla islenir")
{
    auto iki = gurultu(2, 480000, 0.1f, 4);
    for (auto& v : iki[1]) {
        v *= 0.3f;
    }
    auto uc = iki;
    uc.emplace_back(iki[0].size());
    for (const int yontem : { 0, 1 }) {
        const auto a = islet(iki, 48000, { { "yontem", yontem }, { "hedef-rms", -23 } });
        const auto b = islet(uc, 48000, { { "yontem", yontem }, { "hedef-rms", -23 } });
        const double fark = db(static_cast<double>(b[0][777]) / a[0][777]);
        if (yontem == 0) {
            BEKLE(birebir(a, { b[0], b[1] }));
        } else {
            BEKLE(yakin(fark, 10 * std::log10(1.5), 0.001));
        }
    }
    auto alti = gurultu(6, 480000, 0.1f, 4);
    for (auto& v : alti[4]) {
        v *= 0.2f;
    }
    const auto y = islet(alti, 48000, { { "hedef", -23 } });
    BEKLE(yakin(lufs(y, 48000), -23, 0.01));
    const double g0 = static_cast<double>(y[0][999]) / alti[0][999];
    bool ayni = true;
    for (std::size_t k = 0; k < 6; ++k) {
        ayni = ayni && yakin(static_cast<double>(y[k][999]) / alti[k][999], g0, 1e-6);
    }
    BEKLE(ayni);
}

SINAMA("ses-yuksekligi-olc: EBU Tech 3341 durum 1-6")
{
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        const auto dene = [&](const char* ad, double beklenen, std::initializer_list<std::pair<double, double>> parca) {
            Kanallar g(2);
            for (const auto& p : parca) {
                ekle(g, hiz, p.first, { p.second, p.second });
            }
            const double l = lufs(g, hiz);
            if (hiz == 48000) {
                olc(ad, l, "LUFS");
            }
            BEKLE(yakin(l, beklenen, 0.1));
        };
        dene("durum 1, beklenen -23", -23, { { 20, -23 } });
        dene("durum 2, beklenen -33", -33, { { 20, -33 } });
        dene("durum 3, beklenen -23", -23, { { 10, -36 }, { 60, -23 }, { 10, -36 } });
        dene("durum 4, beklenen -23", -23, { { 10, -72 }, { 10, -36 }, { 60, -23 }, { 10, -36 }, { 10, -72 } });
        dene("durum 5, beklenen -23", -23, { { 20, -26 }, { 20.1, -20 }, { 20, -26 } });
        Kanallar bes(5);
        ekle(bes, hiz, 20, { -28, -28, -24, -30, -30 });
        const double l = lufs(bes, hiz);
        if (hiz == 48000) {
            olc("durum 6 (5 kanal), beklenen -23", l, "LUFS");
        }
        BEKLE(yakin(l, -23, 0.1));
        Kanallar alti { bes[0], bes[1], bes[2], gurultu(1, static_cast<int>(bes[0].size()), 0.9f)[0], bes[3], bes[4] };
        BEKLE(yakin(lufs(alti, hiz), l, 0.001));
    }
}

SINAMA("ses-yuksekligi-olc: sesi degistirmez, sessizde deger vermez")
{
    Ornek o("ses-yuksekligi-olc", 48000, 2, 512);
    const auto g = sinus(2, 96000, 48000, 997, 0.5f);
    const auto t = kos(o, g, { "tepe-dbfs", "rms-dbfs" });
    BEKLE(birebir(t.ses, g));
    BEKLE(yakin(t.olcum.at("tepe-dbfs"), -6.0206, 0.001) && yakin(t.olcum.at("rms-dbfs"), -9.0309, 0.001));
    BEKLE(std::isnan(lufs(Kanallar(1, std::vector<float>(96000)), 48000)));
}

SINAMA("ses-yuksekligi: olculemeyen seste halka tamponun disi okunmaz")
{
    for (const double hiz : { 8000.0, 48000.0 }) {
        for (const int kanal : { 1, 2 }) {
            for (const double sn : { 0.45, 0.55, 2.05, 2.083 }) {
                const int kare = static_cast<int>(sn * hiz);
                const auto sessiz = gurultu(kanal, kare, 1e-5f);
                BEKLE(std::isnan(lufs(sessiz, hiz)));
                Ornek o("ses-yuksekligi", hiz, kanal, 512);
                BEKLE(parcaKos(o, sessiz).kod == EFEKT_HATA_ISLEM);
                efekt_ayarla(o, "yuksek-ses", 0);
                BEKLE(parcaKos(o, gurultu(kanal, kare, 20.0f)).kod == EFEKT_HATA_ISLEM);
            }
        }
    }
}

SINAMA("ses-yuksekligi: hiz")
{
    const auto g = gurultu(2, 48000 * 60, 0.2f);
    hizOlc("ses-yuksekligi", {}, g, 48000);
    hizOlc("ses-yuksekligi-olc", {}, g, 48000);
    hizOlc("normalize", {}, g, 48000);
    hizOlc("sessizlik", {}, g, 48000);
    hizOlc("sessizlik", { { "eylem", 1 } }, g, 48000);
    hizOlc("fade", {}, g, 48000);
    hizOlc("fade", { { "egri", 7 } }, g, 48000);
    hizOlc("ters-cal", {}, g, 48000);
    hizOlc("faz-cevir", {}, g, 48000);
    hizOlc("ton", {}, g, 48000);
    hizOlc("ton", { { "dalga", 3 } }, g, 48000);
    hizOlc("kayan-ton", { { "gecis", 1 } }, g, 48000);
    hizOlc("gurultu-uret", { { "tur", 1 } }, g, 48000);
    hizOlc("sessizlik-uret", {}, g, 48000);
    hizOlc("telefon-tusu", {}, g, 48000);
}
