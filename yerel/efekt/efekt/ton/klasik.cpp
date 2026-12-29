#include "../temel/audacity_uyar.h"
#include "../temel/devir.h"

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>

#include "au3-builtin-effects/ScienFilterBase.h"

using namespace resona::efekt;

namespace {
enum Sira : int { tur, yon, derece, frekans, dalgalanma, bastirma };

const char* const turler[] { "Butterworth", "Chebyshev I", "Chebyshev II" };
const char* const yonler[] { "Alçak geçiren", "Yüksek geçiren" };

constexpr std::size_t encokBolum = (Biquad::MAX_Order + 1) / 2;

class KlasikSuzgec : public ScienFilterBase
{
public:
    bool Init() override
    {
        if (!ScienFilterBase::Init()) {
            return false;
        }
        CalcFilter();
        return true;
    }
};

struct Katsayi
{
    std::array<std::array<double, 3>, encokBolum> pay {};
    std::array<std::array<double, 2>, encokBolum> payda {};
    std::size_t bolum = 0;
};

class KlasikCanli final : public Canli
{
public:
    explicit KlasikCanli(const Baglam& b)
        : mB(b), mGecisBoyu(static_cast<int>(b.hiz * 0.03) + 1), mAra(static_cast<std::size_t>(b.encokKare))
    {
        for (auto& t : mTakim) {
            t.suzgec.resize(static_cast<std::size_t>(b.kanal));
        }
    }

    void planla(const std::vector<double>& d) override
    {
        const int n = static_cast<int>(d[derece]);
        const int y = d[yon] >= 0.5 ? Biquad::kHighPass : Biquad::kLowPass;
        const double nyquist = mB.hiz / 2;
        const float kesim = static_cast<float>(d[frekans]);
        const int t = static_cast<int>(d[tur]);
        const auto b = t == 0 ? Biquad::CalcButterworthFilter(n, nyquist, kesim, y)
                       : t == 1 ? Biquad::CalcChebyshevType1Filter(n, nyquist, kesim, static_cast<float>(d[dalgalanma]), y)
                       : Biquad::CalcChebyshevType2Filter(n, nyquist, kesim, static_cast<float>(d[bastirma]), y);
        auto& k = mKatsayi.yazilacak();
        k.bolum = static_cast<std::size_t>((n + 1) / 2);
        double kare = 0;
        for (std::size_t i = 0; i < k.bolum; ++i) {
            std::copy(std::begin(b[i].fNumerCoeffs), std::end(b[i].fNumerCoeffs), k.pay[i].begin());
            std::copy(std::begin(b[i].fDenomCoeffs), std::end(b[i].fDenomCoeffs), k.payda[i].begin());
            const double r = std::max(std::sqrt(std::abs(k.payda[i][1])), k.payda[i][1] == 0 ? std::abs(k.payda[i][0]) : 0);
            kare = std::max(kare, r > 0 && r < 1 ? -9.21 / std::log(r) : 0);
        }
        mKuyruk.store(static_cast<std::int64_t>(std::min(kare * 1.5, mB.hiz * 10)));
        mKatsayi.yayinla();
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        if (mGecis == 0 && mKatsayi.al()) {
            if (mBasladi) {
                yukle(mTakim[mAktif ^ 1u]);
                mGecis = mGecisBoyu;
            } else {
                yukle(mTakim[mAktif]);
            }
        }
        mBasladi = true;
        const int n = std::min(kare, mGecis);
        for (std::size_t k = 0; k < static_cast<std::size_t>(mB.kanal); ++k) {
            if (n > 0) {
                mTakim[mAktif].isle(k, giris[k], mAra.data(), n);
                mTakim[mAktif ^ 1u].isle(k, giris[k], cikis[k], n);
                for (int i = 0; i < n; ++i) {
                    const float eski = static_cast<float>(mGecis - i) / static_cast<float>(mGecisBoyu);
                    cikis[k][i] += (mAra[static_cast<std::size_t>(i)] - cikis[k][i]) * eski;
                }
            }
            if (n < kare) {
                mTakim[mGecis > 0 ? mAktif ^ 1u : mAktif].isle(k, giris[k] + n, cikis[k] + n, kare - n);
            }
        }
        if (n > 0) {
            mGecis -= n;
            mAktif ^= mGecis == 0 ? 1u : 0u;
        }
    }

    void sifirla() override
    {
        mAktif ^= mGecis > 0 ? 1u : 0u;
        mGecis = 0;
        mBasladi = false;
        mTakim[mAktif].sifirla();
    }

    std::int64_t kuyruk() const noexcept override { return mKuyruk.load(); }

private:
    struct Takim
    {
        std::vector<std::array<Biquad, encokBolum>> suzgec;
        std::size_t bolum = 0;

        void isle(std::size_t kanal, const float* giris, float* cikis, int kare) noexcept
        {
            for (std::size_t i = 0; i < bolum; ++i) {
                suzgec[kanal][i].Process(giris, cikis, kare);
                giris = cikis;
            }
        }

        void sifirla() noexcept
        {
            for (auto& s : suzgec) {
                for (auto& b : s) {
                    b.Reset();
                }
            }
        }
    };

    void yukle(Takim& t) noexcept
    {
        const auto& k = mKatsayi.gecerli();
        for (auto& s : t.suzgec) {
            for (std::size_t i = 0; i < k.bolum; ++i) {
                std::copy(k.pay[i].begin(), k.pay[i].end(), s[i].fNumerCoeffs);
                std::copy(k.payda[i].begin(), k.payda[i].end(), s[i].fDenomCoeffs);
            }
        }
        t.bolum = k.bolum;
        t.sifirla();
    }

    Baglam mB;
    int mGecisBoyu;
    int mGecis = 0;
    std::vector<float> mAra;
    std::array<Takim, 2> mTakim;
    unsigned mAktif = 0;
    bool mBasladi = false;
    Devir<Katsayi> mKatsayi;
    std::atomic<std::int64_t> mKuyruk { 0 };
};

Tanim klasik()
{
    AudacityEfekti a;
    a.yap = yapici<KlasikSuzgec>();
    a.baglantilar = { { L"FilterType" }, { L"FilterSubtype" }, { L"Order" }, { L"Cutoff" }, { L"PassbandRipple" },
                      { L"StopbandRipple" } };
    Tanim t;
    t.kimlik = "klasik-suzgec";
    t.ad = "Alçak ve yüksek geçiren";
    t.grup = "Renk ver";
    t.kaynak = "Audacity 4.0.2 ScienFilterBase.cpp, Biquad.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { secim("tur", "Süzgeç türü", turler, 0), secim("yon", "Yön", yonler, 0),
                       tam("derece", "Derece", "", 1, Biquad::MAX_Order, 1),
                       sayi("frekans", "Kesim frekansı", "Hz", 10, 20000, 1000),
                       sayi("dalgalanma", "Geçen bant dalgalanması", "dB", 0, 100, 1),
                       sayi("bastirma", "Durdurma bandı bastırması", "dB", 0, 100, 30) };
    t.gecis = Gecis::dogrusal;
    t.canli = [](const Baglam& b) { return std::make_unique<KlasikCanli>(b); };
    t.parca = [a](const Baglam& b) { return audacityParca(a, b); };
    return t;
}

EFEKT_KAYDET(klasik);
}
