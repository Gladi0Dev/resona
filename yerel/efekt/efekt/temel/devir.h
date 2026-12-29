#pragma once

#include <array>
#include <atomic>

namespace resona::efekt {
template<typename T>
class Devir
{
public:
    explicit Devir(const T& ilk = T()) : mYuva { ilk, ilk, ilk } {}

    T& yazilacak() { return mYuva[mYazan]; }
    void yayinla() { mYazan = mOrta.exchange(mYazan | taze, std::memory_order_acq_rel) & 3u; }

    bool al() noexcept
    {
        if ((mOrta.load(std::memory_order_relaxed) & taze) == 0) {
            return false;
        }
        mOkuyan = mOrta.exchange(mOkuyan, std::memory_order_acq_rel) & 3u;
        return true;
    }
    const T& gecerli() const noexcept { return mYuva[mOkuyan]; }
    T& gecerli() noexcept { return mYuva[mOkuyan]; }

private:
    static constexpr unsigned taze = 4u;
    std::array<T, 3> mYuva;
    unsigned mYazan = 0;
    std::atomic<unsigned> mOrta { 1 };
    unsigned mOkuyan = 2;
};
}
