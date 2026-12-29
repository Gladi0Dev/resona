#include "../temel/cekirdek.h"
#include "../temel/devir.h"

#include <algorithm>

#include "au3-math/Biquad.h"

using namespace resona::efekt;

namespace {
const char* const turler[] { "Alçak geçiren", "Yüksek geçiren" };

struct Katsayi
{
    double pay[3] { 1, 0, 0 };
    double payda[2] { 0, 0 };
};

class Suzgec final : public Canli
{
public:
    explicit Suzgec(const Baglam& b) : mB(b), mBiquad(static_cast<std::size_t>(b.kanal)) {}

    void planla(const std::vector<double>& d) override
    {
        const double nyquist = mB.hiz / 2;
        const auto b = Biquad::CalcButterworthFilter(2, nyquist, std::min(d[1], nyquist * 0.99),
                                                     d[0] >= 0.5 ? Biquad::kHighPass : Biquad::kLowPass);
        auto& k = mKatsayi.yazilacak();
        std::copy(std::begin(b[0].fNumerCoeffs), std::end(b[0].fNumerCoeffs), k.pay);
        std::copy(std::begin(b[0].fDenomCoeffs), std::end(b[0].fDenomCoeffs), k.payda);
        mKatsayi.yayinla();
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        uygula();
        for (int k = 0; k < mB.kanal; ++k) {
            mBiquad[static_cast<std::size_t>(k)].Process(giris[k], cikis[k], kare);
        }
    }

    void sifirla() override
    {
        for (auto& b : mBiquad) {
            b.Reset();
        }
    }

    std::int64_t kuyruk() const noexcept override { return static_cast<std::int64_t>(mB.hiz); }

private:
    void uygula() noexcept
    {
        if (!mKatsayi.al()) {
            return;
        }
        const auto& k = mKatsayi.gecerli();
        for (auto& b : mBiquad) {
            std::copy(std::begin(k.pay), std::end(k.pay), b.fNumerCoeffs);
            std::copy(std::begin(k.payda), std::end(k.payda), b.fDenomCoeffs);
        }
    }

    Baglam mB;
    std::vector<Biquad> mBiquad;
    Devir<Katsayi> mKatsayi;
};

Tanim suzgec()
{
    Tanim t;
    t.kimlik = "suzgec";
    t.ad = "Tek süzgeç";
    t.grup = "Renk ver";
    t.kaynak = "Audacity 4.0.2 Biquad.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { secim("tur", "Tür", turler, 0), sayi("frekans", "Kesim frekansı", "Hz", 10, 20000, 1000) };
    t.gecis = Gecis::dogrusal;
    t.canli = [](const Baglam& b) { return std::make_unique<Suzgec>(b); };
    return t;
}

EFEKT_KAYDET(suzgec);
}
