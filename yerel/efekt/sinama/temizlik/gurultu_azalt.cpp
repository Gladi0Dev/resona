#include "yardimci.h"

#include <algorithm>
#include <cstring>
#include <limits>
#include <random>

#include "au3-fft/FFT.h"
#include "au3-fft/SpectrumTransformer.h"

using namespace sinama;
using namespace temizlikSinama;

namespace {
constexpr double pi2 = 2 * 3.14159265358979323846;

Kanallar harmonikSes(std::size_t kare, double hiz, double seviye)
{
    Kanallar c(1, std::vector<float>(kare));
    std::vector<double> d(kare);
    double guc = 0;
    for (std::size_t i = 0; i < kare; ++i) {
        const double t = static_cast<double>(i) / hiz;
        double x = 0;
        for (int k = 1; k <= 40; ++k) {
            x += std::sin(pi2 * 150 * k * t + 0.7 * k * k) / k;
        }
        d[i] = x * (1 + 0.4 * std::sin(pi2 * 4 * t)) / 1.4;
        guc += d[i] * d[i];
    }
    const double kat = seviye / std::sqrt(guc / static_cast<double>(kare));
    for (std::size_t i = 0; i < kare; ++i) {
        c[0][i] = static_cast<float>(d[i] * kat);
    }
    return c;
}

Kanallar bizimki(const Kanallar& profil, const Kanallar& ses, double hiz, const GurultuAyari& a, bool tiziKoru,
                 int encok = 512, std::int64_t bas = 0, std::int64_t son = 0)
{
    Ornek o("gurultu-azalt", hiz, static_cast<int>(ses.size()), encok);
    BEKLE(ogret(o, profil) == EFEKT_TAMAM);
    ayarla(o, a, tiziKoru);
    const auto c = parcaKos(o, ses, bas, son);
    BEKLE(c.kod == EFEKT_TAMAM);
    return c.ses;
}

double snr(const std::vector<float>& temiz, const std::vector<float>& ses, std::size_t bas, std::size_t son)
{
    double xy = 0, xx = 0, yy = 0;
    for (std::size_t i = bas; i < son; ++i) {
        xy += static_cast<double>(temiz[i]) * ses[i];
        xx += static_cast<double>(temiz[i]) * temiz[i];
        const double f = static_cast<double>(ses[i]) - temiz[i];
        yy += f * f;
    }
    return 10 * std::log10(xx / yy);
}

double basiklik(const std::vector<float>& v)
{
    constexpr std::size_t n = 1024;
    std::vector<double> b1(n / 2), b2(n / 2);
    std::vector<float> p(n / 2 + 1), w(n);
    double kare = 0;
    for (std::size_t i = 8192; i + n + 8192 <= v.size(); i += n, ++kare) {
        for (std::size_t j = 0; j < n; ++j) {
            w[j] = v[i + j] * static_cast<float>(0.5 - 0.5 * std::cos(pi2 * static_cast<double>(j) / n));
        }
        PowerSpectrum(n, w.data(), p.data());
        for (std::size_t j = 4; j < n / 2 - 4; ++j) {
            b1[j] += p[j];
            b2[j] += static_cast<double>(p[j]) * p[j];
        }
    }
    double t = 0;
    for (std::size_t j = 4; j < n / 2 - 4; ++j) {
        t += b2[j] * kare / (b1[j] * b1[j]);
    }
    return t / static_cast<double>(n / 2 - 8);
}
}

SINAMA("gurultu-azalt: kapaliyken degismemis Audacity kaynagiyla birebir")
{
    if (!ozgunVar()) {
        std::printf("    ATLANDI: ozgun Audacity kaynagi yok\n");
        return;
    }
    int kosan = 0;
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2 }) {
            const auto n = static_cast<std::size_t>(hiz * 1.3) + 37;
            const auto profil = gauss(kanal, static_cast<std::size_t>(hiz), 0.002, 3);
            const auto ses = topla(gauss(kanal, n, 0.002, 4), sinus(kanal, static_cast<int>(n), hiz, 700, 0.1f));
            for (const auto& a : { GurultuAyari {}, GurultuAyari { 24, 3.3, 3, 0 }, GurultuAyari { 12, 6, 12, 1 },
                                   GurultuAyari { 48, 0.5, 0, 0 } }) {
                BEKLE(birebir(bizimki(profil, ses, hiz, a, false), ozgunGurultuAzalt(profil, ses, hiz, a)));
                ++kosan;
            }
            const GurultuAyari a { 18, 6, 6, 0 };
            BEKLE(birebir(bizimki(profil, ses, hiz, a, false, 512, 5001, 40003),
                          ozgunGurultuAzalt(profil, ses, hiz, a, 5001, 40003)));
            ++kosan;
        }
    }
    olc("birebir ayni cikan durum", kosan, "adet");
}

SINAMA("gurultu-azalt: tiz kaybi, Audacity kaynagi ve duzeltme")
{
    constexpr double hiz = 48000;
    constexpr std::size_t n = 48000 * 6;
    const double ses = std::pow(10.0, -24.5 / 20);
    const double gur = std::pow(10.0, -60.0 / 20);
    const auto temiz = harmonikSes(n, hiz, ses);
    const auto giris = topla(temiz, gauss(1, n, gur, 11));
    const auto profil = gauss(1, 48000 * 2, gur, 12);
    const auto yalnizGurultu = gauss(1, n, gur, 13);
    constexpr std::size_t a0 = 48000, a1 = n - 48000;
    olc("giris SNR", snr(temiz[0], giris[0], a0, a1), "dB");
    for (const auto& a : { GurultuAyari { 6, 6, 6, 0 }, GurultuAyari { 12, 6, 6, 0 }, GurultuAyari { 12, 6, 3, 0 },
                           GurultuAyari { 12, 6, 0, 0 }, GurultuAyari { 24, 6, 6, 0 } }) {
        std::printf("    azaltma %d dB, duyarlilik %.0f, yumusatma %d\n", a.azaltma, a.duyarlilik, a.yumusatma);
        for (const bool koru : { false, true }) {
            const auto kos = [&](const Kanallar& g) {
                return koru || !ozgunVar() ? bizimki(profil, g, hiz, a, koru) : ozgunGurultuAzalt(profil, g, hiz, a);
            };
            const auto c = kos(giris);
            const auto fark = [&](double f) {
                return db(tonSeviyesi(c[0], a0, a1, hiz, f) / tonSeviyesi(giris[0], a0, a1, hiz, f));
            };
            const double azalma = db(etkinDeger(kos(yalnizGurultu)[0], a0, a1) / etkinDeger(yalnizGurultu[0], a0, a1));
            const double f6 = fark(6000);
            std::printf("      %s: 150 Hz %+.2f, 3 kHz %+.2f, 6 kHz %+.2f dB; gurultu %+.2f dB; SNR %.1f dB\n",
                        koru ? "duzeltme acik    " : "Audacity kaynagi ", fark(150), fark(3000), f6, azalma,
                        snr(temiz[0], c[0], a0, a1));
            BEKLE(std::abs(azalma + a.azaltma) < 0.1);
            if (koru) {
                BEKLE(std::abs(f6) < 0.1);
            } else if (a.yumusatma > 0) {
                BEKLE(f6 < -2);
            }
        }
    }
}

SINAMA("gurultu-azalt: duzeltmenin yan etkisi, muzikal gurultu")
{
    constexpr double hiz = 48000;
    const auto profil = gauss(1, 48000 * 2, 0.001, 21);
    std::printf("    girisin basikligi %.3f (Gauss gurultusunde 2)\n", basiklik(gauss(1, 48000 * 12, 0.001, 22)[0]));
    for (const double seviye : { 0.0, 3.0, 6.0 }) {
        const auto ses = gauss(1, 48000 * 12, 0.001 * std::pow(10.0, seviye / 20), 22);
        for (const double s : { 6.0, 3.0, 1.0 }) {
            for (const int tarz : { 0, 1, 2 }) {
                const auto c = bizimki(profil, ses, hiz, { 12, s, tarz == 2 ? 0 : 6, 0 }, tarz == 1);
                std::printf("    gurultu profilden %+.0f dB, duyarlilik %.0f, %s: %.2f dB, basiklik %.3f\n", seviye, s,
                            tarz == 0 ? "kapali       " : tarz == 1 ? "acik         " : "yumusatma yok",
                            db(etkinDeger(c[0], 8192, c[0].size() - 8192) / etkinDeger(ses[0], 8192, ses[0].size() - 8192)),
                            basiklik(c[0]));
            }
        }
    }
}

SINAMA("gurultu-azalt: kuramsal degerler")
{
    constexpr double hiz = 48000;
    const auto profil = gauss(1, 96000, 0.01, 31);
    const auto ses = gauss(1, 48000 * 5, 0.01, 32);
    const auto azalma = [&](double s, bool koru) {
        const auto c = bizimki(profil, ses, hiz, { 12, s, 6, 0 }, koru);
        return db(etkinDeger(c[0], 9600, 230000) / etkinDeger(ses[0], 9600, 230000));
    };
    for (const bool koru : { false, true }) {
        const double d6 = azalma(6, koru);
        olc(koru ? "s=6 azalma (acik)" : "s=6 azalma (kapali)", d6, "dB");
        BEKLE(std::abs(d6 + 12) < 0.1);
    }
    olc("s=1 azalma (kapali)", azalma(1, false), "dB");
    olc("s=1 azalma (acik)", azalma(1, true), "dB");
    for (const bool koru : { false, true }) {
        const double f = enBuyukFark(bizimki(profil, ses, hiz, { 0, 6, 6, 0 }, koru), ses);
        olc("azaltma 0 iken en buyuk fark", f, "");
        BEKLE(f < 1e-6);
    }
    const auto tonlu = topla(ses, sinus(1, static_cast<int>(ses[0].size()), hiz, 1000, 0.1f));
    const auto c = bizimki(profil, tonlu, hiz, { 12, 6, 0, 0 }, false);
    const double t = db(tonSeviyesi(c[0], 9600, 230000, hiz, 1000) / tonSeviyesi(tonlu[0], 9600, 230000, hiz, 1000));
    olc("1 kHz ton degisimi, yumusatma 0", t, "dB");
    BEKLE(std::abs(t) < 0.1);
    for (const bool koru : { false, true }) {
        const auto cikan = bizimki(profil, tonlu, hiz, { 12, 6, 6, 0 }, koru);
        const auto kalan = bizimki(profil, tonlu, hiz, { 12, 6, 6, 1 }, koru);
        BEKLE(enBuyukFark(topla(cikan, kalan, -1), tonlu) < 1e-6);
    }
}

SINAMA("gurultu-azalt: blok boyu sonucu degistirmez")
{
    const auto profil = gauss(2, 48000, 0.003, 41);
    const auto ses = topla(gauss(2, 70001, 0.003, 42), sinus(2, 70001, 48000, 440, 0.2f));
    const auto ilk = bizimki(profil, ses, 48000, {}, true, 1);
    for (const int blok : { 64, 480, 4096 }) {
        BEKLE(birebir(ilk, bizimki(profil, ses, 48000, {}, true, blok)));
    }
    struct Donusturucu final : SpectrumTransformer
    {
        Donusturucu() : SpectrumTransformer(true, eWinFuncHann, eWinFuncHann, 2048, 4, true, true) {}
        void DoOutput(const float* b, size_t n) override { cikti.insert(cikti.end(), b, b + n); }
        std::vector<float> cikti;
    };
    const auto cevir = [&](std::size_t blok) {
        Donusturucu d;
        const auto islem = [](SpectrumTransformer& t) {
            auto& w = t.Latest();
            for (std::size_t i = 100; i < w.mRealFFTs.size(); ++i) {
                w.mRealFFTs[i] *= 0.25f;
                w.mImagFFTs[i] *= 0.25f;
            }
            return true;
        };
        BEKLE(d.Start(5));
        for (std::size_t i = 0; i < ses[0].size(); i += blok) {
            BEKLE(d.ProcessSamples(islem, ses[0].data() + i, std::min(blok, ses[0].size() - i)));
        }
        BEKLE(d.Finish(islem));
        d.cikti.resize(ses[0].size());
        return Kanallar { d.cikti };
    };
    const auto tek = cevir(70001);
    for (const std::size_t blok : { 1, 64, 480, 4096 }) {
        BEKLE(birebir(tek, cevir(blok)));
    }
}

SINAMA("gurultu-azalt: her ayar sonucu degistirir, secim disi degismez")
{
    const auto profil = gauss(1, 48000, 0.003, 51);
    const auto ses = topla(gauss(1, 60000, 0.003, 52), sinus(1, 60000, 48000, 440, 0.2f));
    const auto temel = bizimki(profil, ses, 48000, {}, false);
    BEKLE(!birebir(temel, bizimki(profil, ses, 48000, { 7, 6, 6, 0 }, false)));
    BEKLE(!birebir(temel, bizimki(profil, ses, 48000, { 6, 1, 6, 0 }, false)));
    BEKLE(!birebir(temel, bizimki(profil, ses, 48000, { 6, 6, 5, 0 }, false)));
    BEKLE(!birebir(temel, bizimki(profil, ses, 48000, { 6, 6, 6, 1 }, false)));
    BEKLE(!birebir(temel, bizimki(profil, ses, 48000, {}, true)));
    const auto c = bizimki(profil, ses, 48000, { 12, 6, 6, 0 }, true, 512, 10007, 41003);
    BEKLE(std::equal(c[0].begin(), c[0].begin() + 10007, ses[0].begin()));
    BEKLE(std::equal(c[0].begin() + 41003, c[0].end(), ses[0].begin() + 41003));
    BEKLE(!std::equal(c[0].begin() + 10007, c[0].begin() + 41003, ses[0].begin() + 10007));
}

SINAMA("gurultu-azalt: profil")
{
    const auto profil = gauss(1, 48000, 0.003, 61);
    const auto ses = topla(gauss(1, 60000, 0.003, 62), sinus(1, 60000, 48000, 440, 0.2f));
    Ornek o("gurultu-azalt", 48000, 1, 512);
    BEKLE(parcaKos(o, ses).kod == EFEKT_HATA_PROFIL_YOK);
    BEKLE(std::strstr(efekt_son_hata(), "profil") != nullptr);
    BEKLE(efekt_profil_al(o, nullptr, 0) == 0);
    BEKLE(ogret(o, gauss(1, 2047, 0.003, 1)) == EFEKT_HATA_ISLEM);
    BEKLE(std::strstr(efekt_son_hata(), "kısa") != nullptr);
    BEKLE(ogret(o, gauss(1, 2048, 0.003, 1)) == EFEKT_TAMAM);
    BEKLE(ogret(o, profil) == EFEKT_TAMAM);
    const auto a = parcaKos(o, ses);
    BEKLE(birebir(a.ses, parcaKos(o, ses).ses));
    BEKLE(ogret(o, gauss(1, 100, 0.5, 1)) == EFEKT_HATA_ISLEM);
    BEKLE(birebir(a.ses, parcaKos(o, ses).ses));

    const auto boy = efekt_profil_al(o, nullptr, 0);
    BEKLE(boy > 4100);
    std::vector<std::uint8_t> p(static_cast<std::size_t>(boy));
    BEKLE(efekt_profil_al(o, p.data(), boy) == boy);
    Ornek y("gurultu-azalt", 48000, 1, 512);
    BEKLE(efekt_profil_ver(y, p.data(), boy) == EFEKT_TAMAM);
    BEKLE(birebir(a.ses, parcaKos(y, ses).ses));
    Ornek iki("gurultu-azalt", 48000, 2, 512);
    BEKLE(efekt_profil_ver(iki, p.data(), boy) == EFEKT_TAMAM);
    BEKLE(birebir({ a.ses[0], a.ses[0] }, parcaKos(iki, { ses[0], ses[0] }).ses));
    Ornek baska("gurultu-azalt", 44100, 1, 512);
    BEKLE(efekt_profil_ver(baska, p.data(), boy) == EFEKT_HATA_ARGUMAN);
    BEKLE(parcaKos(baska, ses).kod == EFEKT_HATA_PROFIL_YOK);

    BEKLE(efekt_profil_ver(y, p.data(), boy - 1) == EFEKT_HATA_ARGUMAN);
    BEKLE(efekt_profil_ver(y, p.data(), 3) == EFEKT_HATA_ARGUMAN);
    auto uzun = p;
    uzun.resize(p.size() + 4);
    BEKLE(efekt_profil_ver(y, uzun.data(), boy + 4) == EFEKT_HATA_ARGUMAN);
    for (const float kotu : { std::numeric_limits<float>::quiet_NaN(), std::numeric_limits<float>::infinity(), -1.0f }) {
        auto b = p;
        std::memcpy(b.data() + b.size() - 4, &kotu, 4);
        BEKLE(efekt_profil_ver(y, b.data(), boy) == EFEKT_HATA_ARGUMAN);
    }
    std::mt19937 r(5);
    for (int i = 0; i < 200; ++i) {
        auto b = p;
        for (int j = 0; j < 4; ++j) {
            b[r() % (i % 2 ? b.size() : 24)] = static_cast<std::uint8_t>(r());
        }
        Ornek z("gurultu-azalt", 48000, 1, 512);
        const int h = efekt_profil_ver(z, b.data(), boy);
        const auto c = parcaKos(z, gauss(1, 3000, 0.1, 1));
        BEKLE(h == EFEKT_TAMAM ? c.kod >= 0 : c.kod == EFEKT_HATA_PROFIL_YOK);
    }
    BEKLE(birebir(a.ses, parcaKos(y, ses).ses));
}

SINAMA("gurultu-azalt: ortada iptal")
{
    Ornek o("gurultu-azalt", 48000, 2, 512);
    BEKLE(ogret(o, gauss(2, 48000, 0.003, 71)) == EFEKT_TAMAM);
    int sayac = 0;
    const auto c = parcaKos(o, gauss(2, 200000, 0.1, 72), 0, 0, [](void* k, double) {
        return ++*static_cast<int*>(k) < 100 ? 1 : 0;
    }, &sayac);
    BEKLE(c.kod == EFEKT_IPTAL && c.ses.empty() && sayac == 100);
}

SINAMA("gurultu-azalt: hiz")
{
    for (const double hiz : { 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2 }) {
            const auto n = static_cast<std::size_t>(hiz * 20);
            const auto g = gauss(kanal, n, 0.01, 81);
            Ornek o("gurultu-azalt", hiz, kanal, 512);
            BEKLE(ogret(o, gauss(kanal, static_cast<std::size_t>(hiz), 0.01, 82)) == EFEKT_TAMAM);
            const double t = saniye();
            BEKLE(parcaKos(o, g).kod == EFEKT_TAMAM);
            const std::string ad = std::to_string(static_cast<int>(hiz)) + " Hz, " + std::to_string(kanal) + " kanal";
            olc(ad.c_str(), 20 / (saniye() - t), "x gercek zaman");
        }
    }
}
