#include "ortak.h"

#include <algorithm>
#include <cstdlib>
#include <numbers>
#include <random>

#include "effects/builtin_collection/dtmfgen/dtmfgenerator.h"
#include "effects/builtin_collection/noisegen/noisegenerator.h"
#include "effects/builtin_collection/tonegen/chirpeffect.h"
#include "effects/builtin_collection/tonegen/toneeffect.h"

using namespace sinama;
using namespace duzey_sinama;

namespace {
double genlik(const std::vector<float>& v, std::size_t bas, std::size_t son, double frekans, double hiz)
{
    double c = 0, s = 0;
    for (auto i = bas; i < son; ++i) {
        const double a = 2 * std::numbers::pi * frekans / hiz * static_cast<double>(i);
        c += v[i] * std::cos(a);
        s += v[i] * std::sin(a);
    }
    return 2 * std::sqrt(c * c + s * s) / static_cast<double>(son - bas);
}

template<typename T>
struct Acik : T
{
    void boyVer(long long n) { this->mSampleCnt = n; }
    void frekans(double a, double b, bool log)
    {
        this->mFrequency0 = a;
        this->mFrequency1 = b;
        this->mInterpolation = log ? 1 : 0;
    }
    void dalga(int d) { this->mWaveform = d; }
};

template<typename F>
std::vector<float> bloklarla(std::size_t boy, std::size_t blok, const F& isle)
{
    std::vector<float> y(boy);
    for (std::size_t i = 0; i < boy; i += blok) {
        float* c[] { y.data() + i };
        isle(c, std::min(blok, boy - i));
    }
    return y;
}

double enBuyukFarkDizi(const std::vector<float>& a, const std::vector<float>& b)
{
    return enBuyukFark({ a }, { b });
}
}

SINAMA("uretecler: secim boyu ve secim disi korunur")
{
    std::mt19937 r(5);
    for (const char* kimlik : { "ton", "kayan-ton", "gurultu-uret", "sessizlik-uret", "telefon-tusu" }) {
        bool boy = true;
        bool disi = true;
        bool ici = true;
        for (int tur = 0; tur < 150; ++tur) {
            const double hizlar[] { 44100, 48000, 96000, 22050, 11025 };
            const double hiz = hizlar[r() % 5];
            const int kanal = static_cast<int>(r() % 3 + 1);
            const int kare = static_cast<int>(r() % 30000 + 2);
            const auto bas = static_cast<std::int64_t>(r() % (kare - 1));
            const auto son = bas + 1 + static_cast<std::int64_t>(r() % static_cast<unsigned>(kare - bas));
            const auto g = gurultu(kanal, kare, 0.3f, static_cast<unsigned>(tur + 1));
            Ornek o(kimlik, hiz, kanal, 512);
            if (std::string(kimlik) == "telefon-tusu") {
                efekt_ayarla(o, "hane", 1 + r() % 15);
                efekt_ayarla(o, "numara", r() % 10);
                efekt_ayarla(o, "tam-gecis", r() % 2);
                efekt_ayarla(o, "doluluk", r() % 101);
            }
            const auto t = kos(o, g, {}, bas, son);
            BEKLE(t.kod == EFEKT_TAMAM);
            for (std::size_t k = 0; k < t.ses.size(); ++k) {
                boy = boy && t.ses[k].size() == g[k].size();
                disi = disi && boy && std::equal(g[k].begin(), g[k].begin() + bas, t.ses[k].begin())
                       && std::equal(g[k].begin() + son, g[k].end(), t.ses[k].begin() + son);
                if (std::string(kimlik) == "sessizlik-uret") {
                    ici = ici && boy && std::all_of(t.ses[k].begin() + bas, t.ses[k].begin() + son, [](float x) { return x == 0; });
                }
            }
        }
        BEKLE(boy);
        BEKLE(disi);
        BEKLE(ici);
    }
}

SINAMA("ton: sinus formulu, dalga sekilleri, frekans siniri")
{
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        Ornek o("ton", hiz, 2, 512);
        efekt_ayarla(o, "frekans", 1000);
        efekt_ayarla(o, "genlik", 0.5);
        const auto y = kos(o, Kanallar(2, std::vector<float>(600000))).ses;
        double fark = 0;
        for (std::size_t i = 0; i < y[0].size(); ++i) {
            fark = std::max(fark, std::fabs(y[0][i] - 0.5 * std::sin(2 * std::numbers::pi * 1000 * static_cast<double>(i) / hiz)));
        }
        if (hiz == 48000) {
            olc("ton: sinus formulunden en buyuk fark", fark, "");
        }
        BEKLE(fark < 1e-6);
        BEKLE(birebir({ y[0] }, { y[1] }));
    }
    for (int d = 0; d < 5; ++d) {
        Ornek o("ton", 48000, 1, 512);
        efekt_ayarla(o, "frekans", 480);
        efekt_ayarla(o, "genlik", 0.5);
        efekt_ayarla(o, "dalga", d);
        const auto y = kos(o, Kanallar(1, std::vector<float>(48000))).ses[0];
        const double pi = std::numbers::pi;
        const double beklenen[] { 0.5, 2 / pi, 1 / pi, 0, 4 / (pi * pi) };
        if (d != 3) {
            BEKLE(std::fabs(genlik(y, 0, 48000, 480, 48000) - beklenen[d]) < 0.002);
        } else {
            BEKLE(genlik(y, 0, 48000, 480, 48000) > 0.4);
        }
    }
    Ornek o("ton", 8000, 1, 512);
    efekt_ayarla(o, "frekans", 5000);
    BEKLE(kos(o, Kanallar(1, std::vector<float>(100))).kod == EFEKT_HATA_ISLEM);
}

SINAMA("kayan-ton: bas ve son frekansi, genligi")
{
    for (const int gecis : { 0, 1 }) {
        Ornek o("kayan-ton", 48000, 1, 512);
        efekt_ayarla(o, "bas-frekans", 200);
        efekt_ayarla(o, "son-frekans", 3200);
        efekt_ayarla(o, "gecis", gecis);
        const auto y = kos(o, Kanallar(1, std::vector<float>(960000))).ses[0];
        const auto gecisSay = [&](std::size_t a, std::size_t b) {
            int n = 0;
            for (auto i = a + 1; i < b; ++i) {
                n += y[i - 1] < 0 && y[i] >= 0;
            }
            return n / (static_cast<double>(b - a) / 48000);
        };
        const auto beklenen = [&](double t) { return gecis == 0 ? 200 + 3000 * t : 200 * std::pow(16.0, t); };
        BEKLE(std::fabs(gecisSay(0, 9600) - beklenen(0.005)) <= 5);
        BEKLE(std::fabs(gecisSay(950400, 960000) - beklenen(0.995)) <= 5);
        BEKLE(std::fabs(gecisSay(475200, 484800) - beklenen(0.5)) <= 5);
        BEKLE(std::fabs(*std::max_element(y.begin(), y.begin() + 480) - 0.8) < 0.01);
        BEKLE(std::fabs(*std::max_element(y.end() - 480, y.end()) - 0.1) < 0.01);
    }
}

SINAMA("gurultu-uret: tur, genlik, tekrarlanabilirlik")
{
    const Kanallar bos(2, std::vector<float>(960000));
    std::vector<Kanallar> y;
    for (const int tur : { 0, 1, 2 }) {
        Ornek o("gurultu-uret", 48000, 2, 512);
        efekt_ayarla(o, "tur", tur);
        y.push_back(kos(o, bos).ses);
        BEKLE(birebir(kos(o, bos).ses, y.back()));
        efekt_ayarla(o, "tohum", 77);
        BEKLE(!birebir(kos(o, bos).ses, y.back()));
        double ilinti = 0, a = 0, b = 0, enBuyuk = 0;
        for (std::size_t i = 0; i < 960000; ++i) {
            const double l = y.back()[0][i], s = y.back()[1][i];
            ilinti += l * s;
            a += l * l;
            b += s * s;
            enBuyuk = std::max({ enBuyuk, std::fabs(l), std::fabs(s) });
        }
        if (tur != 2) {
            BEKLE(std::fabs(ilinti / std::sqrt(a * b)) < 0.05);
        }
        olc((std::string("genlik 0,8 iken en buyuk ornek, tur ") + std::to_string(tur)).c_str(), enBuyuk, "");
        BEKLE(tur == 1 || enBuyuk <= 0.8001);
    }
    BEKLE(std::fabs(etkinDeger(y[0][0], 0, 960000) - 0.8 / std::sqrt(3.0)) < 0.002);
    const auto bant = [&](const std::vector<float>& v, double f) {
        double t = 0;
        for (std::size_t p = 0; p < 200; ++p) {
            for (const double o : { 0.8, 0.9, 1.0, 1.1, 1.2 }) {
                const double g = genlik(v, p * 4800, (p + 1) * 4800, f * o, 48000);
                t += g * g;
            }
        }
        return 10 * std::log10(t);
    };
    const double beyaz = bant(y[0][0], 4000) - bant(y[0][0], 250);
    const double pembe = bant(y[1][0], 4000) - bant(y[1][0], 250);
    const double kahve = bant(y[2][0], 4000) - bant(y[2][0], 250);
    olc("beyaz egim 250-4000 Hz, beklenen 0", beyaz / 4, "dB/oktav");
    olc("pembe egim 250-4000 Hz, beklenen -3", pembe / 4, "dB/oktav");
    olc("kahverengi egim 250-4000 Hz, beklenen -6", kahve / 4, "dB/oktav");
    BEKLE(std::fabs(beyaz / 4) < 0.3 && std::fabs(pembe / 4 + 3) < 0.4 && std::fabs(kahve / 4 + 6) < 0.5);
}

SINAMA("telefon-tusu: frekanslar, ek tuslar")
{
    const double alt[] { 941, 697, 697, 697, 770, 770, 770, 852, 852, 852 };
    const double ust[] { 1336, 1209, 1336, 1477, 1209, 1336, 1477, 1209, 1336, 1477 };
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        Ornek o("telefon-tusu", hiz, 1, 512);
        efekt_ayarla(o, "numara", 123456789);
        efekt_ayarla(o, "hane", 10);
        efekt_ayarla(o, "onek", 1);
        efekt_ayarla(o, "sonek", 2);
        const auto n = static_cast<std::size_t>(4 * hiz);
        const auto y = kos(o, Kanallar(1, std::vector<float>(n))).ses[0];
        const double dilim = 4 / (12 + 0.55 - 1);
        bool dogru = true;
        for (int i = 0; i < 12; ++i) {
            const double bas = i * dilim;
            const double a = i == 0 || i == 11 ? 941 : alt[i - 1];
            const double b = i == 0 ? 1209 : i == 11 ? 1477 : ust[i - 1];
            const auto p = static_cast<std::size_t>((bas + 0.02) * hiz);
            const auto q = static_cast<std::size_t>((bas + 0.17) * hiz);
            dogru = dogru && std::fabs(genlik(y, p, q, a, hiz) - 0.4) < 0.02 && std::fabs(genlik(y, p, q, b, hiz) - 0.4) < 0.02;
            if (i < 11) {
                dogru = dogru && etkinDeger(y, static_cast<std::size_t>((bas + 0.56 * dilim) * hiz),
                                            static_cast<std::size_t>((bas + 0.99 * dilim) * hiz)) == 0;
            }
        }
        BEKLE(dogru);
    }
}

SINAMA("telefon-tusu: uzun dizide blok siniri")
{
    const auto tusFarki = [](const std::vector<float>& v) {
        std::size_t ikinci = 524288 - 1000;
        while (ikinci > 0 && v[ikinci] != 0) {
            --ikinci;
        }
        while (v[ikinci] == 0) {
            ++ikinci;
        }
        --ikinci;
        olc("ikinci tusun basi blok sinirindan once", 524288.0 - static_cast<double>(ikinci), "ornek");
        double e = 0;
        for (std::size_t i = 0; i < 400; ++i) {
            e = std::max(e, std::fabs(static_cast<double>(v[i]) - v[ikinci + i]));
        }
        return e;
    };
    const Kanallar bos(1, std::vector<float>(812572));
    Ornek o("telefon-tusu", 48000, 1, 512);
    efekt_ayarla(o, "hane", 2);
    efekt_ayarla(o, "numara", 11);
    const auto tam = kos(o, bos).ses[0];
    efekt_ayarla(o, "tam-gecis", 0);
    const auto audacity = kos(o, bos).ses[0];
    const double kapali = tusFarki(audacity);
    const double acik = tusFarki(tam);
    olc("ayni tusun iki basi arasindaki fark, kapali (Audacity)", kapali, "");
    olc("ayni tusun iki basi arasindaki fark, acik", acik, "");
    BEKLE(acik < 1e-6 && kapali > 0.05);
    const Kanallar kisa(2, std::vector<float>(48000 * 5));
    const auto a = kos(o, kisa).ses;
    efekt_ayarla(o, "tam-gecis", 1);
    BEKLE(birebir(kos(o, kisa).ses, a));
}

SINAMA("uretecler: Audacity sinifi blok boyuna duyarliligi")
{
    constexpr std::size_t boy = 40000;
    const std::size_t bloklar[] { 1, 64, 480, 4096 };
    for (int d = 0; d < 5; ++d) {
        for (const bool kayan : { false, true }) {
            std::vector<std::vector<float>> c;
            for (const auto blok : bloklar) {
                const auto yap = [&](auto& e) {
                    e.boyVer(boy);
                    e.dalga(d);
                    if (kayan) {
                        e.frekans(200, 3000, true);
                    }
                    auto ayar = e.MakeSettings();
                    e.ProcessInitialize(ayar, 48000, nullptr);
                    c.push_back(bloklarla(boy, blok, [&](float* const* y, std::size_t n) { e.ProcessBlock(ayar, nullptr, y, n); }));
                };
                if (kayan) {
                    Acik<au::effects::ChirpEffect> e;
                    yap(e);
                } else {
                    Acik<au::effects::ToneEffect> e;
                    yap(e);
                }
            }
            double fark = 0;
            for (const auto& x : c) {
                fark = std::max(fark, enBuyukFarkDizi(x, c[3]));
            }
            olc((std::string(kayan ? "kayan ton" : "ton") + " dalga " + std::to_string(d) + " bloklar arasi en buyuk fark").c_str(), fark, "");
        }
    }
    for (int tur = 0; tur < 3; ++tur) {
        std::vector<std::vector<float>> c;
        for (const auto blok : bloklar) {
            au::effects::NoiseGenerator e;
            auto ayar = e.MakeSettings();
            au::effects::NoiseGenerator::GetSettings(ayar).type = tur;
            au::effects::NoiseGenerator::Instance o(e);
            o.ProcessInitialize(ayar, 48000, nullptr);
            std::srand(9);
            c.push_back(bloklarla(boy, blok, [&](float* const* y, std::size_t n) { o.ProcessBlock(ayar, nullptr, y, n); }));
        }
        BEKLE(c[0] == c[1] && c[0] == c[2] && c[0] == c[3]);
    }
    std::vector<std::vector<float>> c;
    for (const auto blok : bloklar) {
        au::effects::DtmfGenerator e;
        auto ayar = e.MakeSettings();
        ayar.extra.SetDuration(boy / 48000.0);
        au::effects::DtmfGenerator::GetSettings(ayar).Recalculate(ayar);
        au::effects::DtmfGenerator::Instance o(e, 0.0);
        BEKLE(o.ProcessInitialize(ayar, 48000, nullptr));
        c.push_back(bloklarla(boy, blok, [&](float* const* y, std::size_t n) { o.ProcessBlock(ayar, nullptr, y, n); }));
    }
    olc("telefon tusu (Audacity sinifi) 64 ile 4096 blok arasi en buyuk fark", enBuyukFarkDizi(c[1], c[3]), "");
}
