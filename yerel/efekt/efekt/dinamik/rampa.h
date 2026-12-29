#pragma once

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <vector>

namespace resona::efekt {
class Rampa
{
public:
    void hazirla(int encokGecikme, int gecikme)
    {
        const auto boy = static_cast<std::size_t>(std::max(encokGecikme, gecikme)) + 2;
        if (mHalka.size() < boy) {
            mHalka.resize(boy);
        }
        mGecikme = gecikme;
        mSayac = 0;
        mBas = 0;
        mAdet = 0;
    }

    float isle(float g) noexcept
    {
        if (mGecikme <= 0) {
            return g;
        }
        const Cizgi yeni { mSayac++, std::numeric_limits<std::int64_t>::min(), g };
        const std::int64_t t = yeni.yer - mGecikme;
        std::int64_t gecis = yeni.gecis;
        while (mAdet > 0) {
            const auto& son = al(mAdet - 1);
            gecis = gecisYeri(son, yeni);
            if (gecis > (mAdet == 1 ? t : son.gecis)) {
                break;
            }
            --mAdet;
        }
        ++mAdet;
        al(mAdet - 1) = { yeni.yer, gecis, g };
        while (mAdet > 1 && al(1).gecis <= t) {
            mBas = mBas + 1 == mHalka.size() ? 0 : mBas + 1;
            --mAdet;
        }
        const auto& ilk = al(0);
        return static_cast<float>(static_cast<double>(ilk.deger) * static_cast<double>(yeni.yer - ilk.yer) / mGecikme);
    }

private:
    struct Cizgi
    {
        std::int64_t yer = 0;
        std::int64_t gecis = 0;
        float deger = 0;
    };

    Cizgi& al(std::size_t i) noexcept
    {
        const auto j = mBas + i;
        return mHalka[j >= mHalka.size() ? j - mHalka.size() : j];
    }

    std::int64_t gecisYeri(const Cizgi& eski, const Cizgi& yeni) const noexcept
    {
        if (yeni.deger < eski.deger) {
            const double a = eski.deger;
            const double fark = static_cast<double>(yeni.deger) - a;
            const double uzaklik = std::ceil(a * static_cast<double>(yeni.yer - eski.yer) / fark);
            return static_cast<std::int64_t>(std::min(static_cast<double>(eski.yer - yeni.yer + mGecikme + 1), uzaklik))
                   + yeni.yer - mGecikme;
        }
        return yeni.deger == 0.0f && eski.deger == 0.0f ? std::numeric_limits<std::int64_t>::min() : eski.yer + 1;
    }

    std::vector<Cizgi> mHalka;
    std::size_t mBas = 0;
    std::size_t mAdet = 0;
    std::int64_t mSayac = 0;
    int mGecikme = 0;
};
}
