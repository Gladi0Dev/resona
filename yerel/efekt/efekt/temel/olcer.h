#pragma once

#include <algorithm>
#include <atomic>
#include <cmath>
#include <limits>

namespace resona::efekt {
struct Olcum
{
    float azaltmaDb = 0;
    float hedefDb = 0;
    float girisDb = -150;
    float cikisDb = -150;
};

class OlcerKaynagi
{
public:
    virtual ~OlcerKaynagi() = default;
    virtual Olcum olcumAl() noexcept = 0;
};

class OlcerDeposu
{
public:
    void yaz(const Olcum& o) noexcept
    {
        kucult(mAzaltma, std::min(0.0f, o.azaltmaDb));
        kucult(mHedef, std::min(0.0f, o.hedefDb));
        kucult(mGiris, -std::max(taban, o.girisDb));
        kucult(mCikis, -std::max(taban, o.cikisDb));
    }

    Olcum al() noexcept
    {
        return { topla(mAzaltma, mSon[0]), topla(mHedef, mSon[1]), -topla(mGiris, mSon[2]), -topla(mCikis, mSon[3]) };
    }

    void sifirla() noexcept
    {
        for (auto* a : { &mAzaltma, &mHedef, &mGiris, &mCikis }) {
            a->store(bos);
        }
        mSon[0].store(0);
        mSon[1].store(0);
        mSon[2].store(-taban);
        mSon[3].store(-taban);
    }

    static constexpr float taban = -150;

private:
    static constexpr float bos = std::numeric_limits<float>::infinity();

    static void kucult(std::atomic<float>& a, float d) noexcept
    {
        float e = a.load(std::memory_order_relaxed);
        while (d < e && !a.compare_exchange_weak(e, d, std::memory_order_relaxed)) {
        }
    }

    static float topla(std::atomic<float>& a, std::atomic<float>& son) noexcept
    {
        const float d = a.exchange(bos, std::memory_order_relaxed);
        if (d != bos) {
            son.store(d, std::memory_order_relaxed);
        }
        return son.load(std::memory_order_relaxed);
    }

    std::atomic<float> mAzaltma { bos };
    std::atomic<float> mHedef { bos };
    std::atomic<float> mGiris { bos };
    std::atomic<float> mCikis { bos };
    std::atomic<float> mSon[4] { 0.0f, 0.0f, -taban, -taban };
};

inline float olcerDb(double oran) noexcept
{
    return oran > 0 ? static_cast<float>(std::max<double>(OlcerDeposu::taban, 20 * std::log10(oran))) : OlcerDeposu::taban;
}
}
