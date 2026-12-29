#include "../temel/audacity_uyar.h"
#include "canlidan.h"

#include <array>
#include <stdexcept>

#include "au3-math/Biquad.h"
#include "effects/builtin_collection/basstreble/basstrebleeffect.h"

using namespace resona::efekt;

namespace {
enum Sira : int { bas, tiz, kazanc, inceHesap };

using Asil = BassTrebleBase::Instance;

class BasTizCanli final : public Canli
{
public:
    BasTizCanli(const AudacityEfekti& a, const Baglam& b)
        : mB(b), mAsil(audacityCanli(a, b)), mInce(static_cast<std::size_t>(b.kanal)), mAra(static_cast<std::size_t>(b.encokKare))
    {
        au::effects::BassTrebleEffect e;
        auto s = e.MakeSettings();
        Asil::InstanceInit(s, mSabit, static_cast<float>(b.hiz));
    }

    void ayarla(int sira, double deger) noexcept override
    {
        if (sira == inceHesap) {
            mInceAcik = deger >= 0.5;
            return;
        }
        mAsil->ayarla(sira, deger);
        if (sira == kazanc) {
            mKazanc = DB_TO_LINEAR(deger);
        } else {
            katsayi(sira, deger);
        }
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        mAsil->isle(giris, cikis, kare);
        for (std::size_t k = 0; k < mInce.size(); ++k) {
            mInce[k][bas].Process(giris[k], mAra.data(), kare);
            mInce[k][tiz].Process(mAra.data(), mAra.data(), kare);
            for (int i = 0; mInceAcik && i < kare; ++i) {
                cikis[k][i] = static_cast<float>(mAra[static_cast<std::size_t>(i)] * mKazanc);
            }
        }
    }

    void sifirla() override
    {
        mAsil->sifirla();
        for (auto& k : mInce) {
            k[bas].Reset();
            k[tiz].Reset();
        }
    }

private:
    void katsayi(int sira, double db) noexcept
    {
        double a0, a1, a2, b0, b1, b2;
        Asil::Coefficients(sira == bas ? mSabit.hzBass : mSabit.hzTreble, mSabit.slope, db, mSabit.samplerate,
                           sira == bas ? kBass : kTreble, a0, a1, a2, b0, b1, b2);
        for (auto& k : mInce) {
            auto& s = k[static_cast<std::size_t>(sira)];
            s.fNumerCoeffs[Biquad::B0] = b0 / a0;
            s.fNumerCoeffs[Biquad::B1] = b1 / a0;
            s.fNumerCoeffs[Biquad::B2] = b2 / a0;
            s.fDenomCoeffs[Biquad::A1] = a1 / a0;
            s.fDenomCoeffs[Biquad::A2] = a2 / a0;
        }
    }

    Baglam mB;
    std::unique_ptr<Canli> mAsil;
    BassTrebleState mSabit {};
    std::vector<std::array<Biquad, 2>> mInce;
    std::vector<float> mAra;
    double mKazanc = 1;
    bool mInceAcik = false;
};

class BasTizParca final : public Parca
{
public:
    BasTizParca(AudacityEfekti a, const Baglam& b) : mA(std::move(a)), mB(b) {}

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        if (degerler[inceHesap] < 0.5) {
            return audacityCalistir(mA, mB, ses, degerler, ilerleme, sonuc);
        }
        BasTizCanli c(mA, ton::parcaBaglami(mB));
        return ton::canlidanIsle(c, degerler, ses, ilerleme, sonuc);
    }

private:
    AudacityEfekti mA;
    Baglam mB;
};

void hizDenetle(const Baglam& b)
{
    if (b.hiz < 8000) {
        throw std::runtime_error("Bas ve tiz için örnekleme hızı en az 8000 Hz olmalı");
    }
}

Tanim basTiz()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::BassTrebleEffect>();
    a.baglantilar = { { L"Bass" }, { L"Treble" }, { L"Gain" } };
    Tanim t;
    t.kimlik = "bas-tiz";
    t.ad = "Bas ve tiz";
    t.grup = "Renk ver";
    t.kaynak = "Audacity 4.0.2 BassTrebleBase.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { sayi("bas", "Bas", "dB", -30, 30, 0), sayi("tiz", "Tiz", "dB", -30, 30, 0),
                       sayi("kazanc", "Kazanç", "dB", -30, 30, 0),
                       duzeltme(acKapa("ince-hesap", "Yüksek hızda düşük gürültülü hesap", false)) };
    t.gecis = Gecis::dogrusal;
    t.canli = [a](const Baglam& b) {
        hizDenetle(b);
        return std::make_unique<BasTizCanli>(a, b);
    };
    t.parca = [a](const Baglam& b) {
        hizDenetle(b);
        return std::make_unique<BasTizParca>(a, b);
    };
    return t;
}

EFEKT_KAYDET(basTiz);
}
