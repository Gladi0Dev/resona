#include "olcum.h"

#include <algorithm>
#include <cmath>

#include "au3-math/Biquad.h"
#include "au3-math/EBUR128.h"

namespace resona::efekt::duzey {
namespace {
constexpr double enBuyukGuc = 0.9;
constexpr double enBuyukAgirlikKazanci = 2.6;
constexpr std::int64_t bildirimAraligi = 1 << 16;

double enGucluBlok(const Secim& s, double hiz)
{
    const auto adim = static_cast<std::int64_t>(std::ceil(0.1 * hiz));
    const auto kanal = s.kanallar.size();
    const auto agirlik = kanalAgirliklari(kanal);
    std::vector<ArrayOf<Biquad>> suzgec;
    for (std::size_t k = 0; k < kanal; ++k) {
        suzgec.push_back(EBUR128::CalcWeightingFilter(hiz));
        suzgec.back()[0].Reset();
        suzgec.back()[1].Reset();
    }
    double dilim[4] {};
    double enBuyuk = 0;
    std::size_t sira = 0;
    for (std::int64_t i = s.bas; i < s.son; i += adim) {
        const auto son = std::min(i + adim, s.son);
        double toplam = 0;
        for (std::size_t k = 0; k < kanal; ++k) {
            double kt = 0;
            for (auto j = i; j < son; ++j) {
                double v = suzgec[k][0].ProcessOne(s.kanallar[k][static_cast<std::size_t>(j)]);
                v = suzgec[k][1].ProcessOne(v);
                kt += v * v;
            }
            toplam += kt * agirlik[k];
        }
        dilim[sira++ % 4] = toplam;
        const double blok = dilim[0] + dilim[1] + dilim[2] + dilim[3];
        const auto uzunluk = std::min<std::int64_t>(son - s.bas, 4 * adim);
        enBuyuk = std::max(enBuyuk, blok / static_cast<double>(uzunluk));
    }
    return enBuyuk;
}
}

std::int32_t AltIlerleme::ilet(void* b, double oran)
{
    auto& a = *static_cast<AltIlerleme*>(b);
    return a.mUst.bildir(a.mBas + (a.mSon - a.mBas) * std::clamp(oran, 0.0, 1.0)) ? 1 : 0;
}

std::vector<double> kanalAgirliklari(std::size_t kanal)
{
    if (kanal == 5) {
        return { 1, 1, 1, 1.41, 1.41 };
    }
    if (kanal == 6) {
        return { 1, 1, 1, 0, 1.41, 1.41 };
    }
    return std::vector<double>(kanal, 1.0);
}

double tepe(const std::vector<float>& v, std::int64_t bas, std::int64_t son)
{
    float t = 0;
    for (auto i = bas; i < son; ++i) {
        t = std::max(t, std::fabs(v[static_cast<std::size_t>(i)]));
    }
    return t;
}

double tepe(const Secim& s)
{
    double t = 0;
    for (const auto& k : s.kanallar) {
        t = std::max(t, tepe(k, s.bas, s.son));
    }
    return t;
}

double etkin(const std::vector<float>& v, std::int64_t bas, std::int64_t son)
{
    double toplam = 0;
    for (auto i = bas; i < son; ++i) {
        const double x = v[static_cast<std::size_t>(i)];
        toplam += x * x;
    }
    return son > bas ? std::sqrt(toplam / static_cast<double>(son - bas)) : 0.0;
}

double dbYaz(double oran)
{
    return oran > 0 ? std::max(20.0 * std::log10(oran), -400.0) : -400.0;
}

double tasmayanOlcek(const Secim& s, double hiz)
{
    const auto agirlik = kanalAgirliklari(s.kanallar.size());
    double sinir = 0;
    for (std::size_t k = 0; k < s.kanallar.size(); ++k) {
        const double t = tepe(s.kanallar[k], s.bas, s.son);
        sinir += t * t * agirlik[k] * enBuyukAgirlikKazanci;
    }
    if (sinir <= enBuyukGuc) {
        return 1.0;
    }
    const double guc = enGucluBlok(s, hiz);
    double olcek = 1.0;
    while (guc * olcek * olcek > enBuyukGuc && olcek > 1.0e-9) {
        olcek *= 0.5;
    }
    return olcek;
}

bool yukseklikOlc(const Secim& s, double hiz, double olcek, Ilerleme& ilerleme, Yukseklik& y)
{
    const auto kanal = s.kanallar.size();
    const auto agirlik = kanalAgirliklari(kanal);
    std::vector<float> carpan(kanal);
    std::transform(agirlik.begin(), agirlik.end(), carpan.begin(),
                   [&](double a) { return static_cast<float>(std::sqrt(a) * olcek); });
    EBUR128 olcer(hiz, kanal);
    for (auto i = s.bas; i < s.son; ++i) {
        if ((i - s.bas) % bildirimAraligi == 0
            && !ilerleme.bildir(static_cast<double>(i - s.bas) / static_cast<double>(s.son - s.bas))) {
            return false;
        }
        for (std::size_t k = 0; k < kanal; ++k) {
            olcer.ProcessSampleFromChannel(s.kanallar[k][static_cast<std::size_t>(i)] * carpan[k], k);
        }
        olcer.NextSample();
    }
    const double g = s.son > s.bas ? olcer.IntegrativeLoudness() : 0.0;
    y.var = g > 0;
    y.guc = g;
    y.lufs = y.var ? olcer.IntegrativeLoudnessToLUFS(g) - dbYaz(olcek) : -400.0;
    return true;
}
}
