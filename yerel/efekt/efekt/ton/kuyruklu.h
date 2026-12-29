#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <functional>
#include <utility>
#include <vector>

#include "../temel/audacity_uyar.h"

namespace resona::efekt::ton {
constexpr double kuyrukDb = 80;
constexpr double encokKuyrukSn = 60;

using KuyrukBoyu = std::function<std::int64_t(double hiz, const std::vector<double>& degerler)>;

inline std::int64_t kuyrukKare(double saniye, double hiz)
{
    return static_cast<std::int64_t>(std::ceil(std::clamp(saniye, 0.0, encokKuyrukSn) * hiz));
}

class KuyrukluParca final : public Parca
{
public:
    KuyrukluParca(AudacityEfekti a, Baglam b, std::size_t anahtar, KuyrukBoyu boy)
        : mA(std::move(a)), mB(b), mAnahtar(anahtar), mBoy(std::move(boy))
    {
    }

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        const std::int64_t ek = degerler[mAnahtar] >= 0.5 ? mBoy(mB.hiz, degerler) : 0;
        if (ek <= 0) {
            return audacityCalistir(mA, mB, ses, degerler, ilerleme, sonuc);
        }
        const std::int64_t n = ses.son - ses.bas;
        Ses uzun;
        uzun.kare = n + ek;
        uzun.son = uzun.kare;
        for (const auto& k : ses.kanallar) {
            std::vector<float> v(static_cast<std::size_t>(uzun.kare));
            std::copy(k.begin() + ses.bas, k.begin() + ses.son, v.begin());
            uzun.kanallar.push_back(std::move(v));
        }
        Sonuc ara;
        if (const int h = audacityCalistir(mA, mB, uzun, degerler, ilerleme, ara); h < 0) {
            return h;
        }
        sonuc.kanallar = ses.kanallar;
        for (std::size_t k = 0; k < sonuc.kanallar.size() && k < ara.kanallar.size(); ++k) {
            auto& hedef = sonuc.kanallar[k];
            const auto& islenen = ara.kanallar[k];
            const auto boy = static_cast<std::int64_t>(islenen.size());
            hedef.resize(static_cast<std::size_t>(std::max(ses.kare, ses.bas + uzun.kare)));
            for (std::int64_t i = 0; i < std::min(n, boy); ++i) {
                hedef[static_cast<std::size_t>(ses.bas + i)] = islenen[static_cast<std::size_t>(i)];
            }
            for (std::int64_t i = n; i < boy; ++i) {
                hedef[static_cast<std::size_t>(ses.bas + i)] += islenen[static_cast<std::size_t>(i)];
            }
        }
        return EFEKT_TAMAM;
    }

private:
    AudacityEfekti mA;
    Baglam mB;
    std::size_t mAnahtar;
    KuyrukBoyu mBoy;
};
}
