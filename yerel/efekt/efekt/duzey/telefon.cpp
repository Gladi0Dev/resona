#include "../temel/audacity_uyar.h"

#include <algorithm>
#include <cmath>
#include <string>

#include "effects/builtin_collection/dtmfgen/dtmfgenerator.h"

using namespace resona::efekt;

namespace {
const char* const ekler[] { "Yok", "*", "#" };

enum Sira {
    Numara,
    Hane,
    Onek,
    Sonek,
    Doluluk,
    Genlik,
    TamGecis
};

std::string diziYap(const std::vector<double>& d)
{
    const char* const ek[] { "", "*", "#" };
    const auto hane = static_cast<std::size_t>(d[Hane]);
    auto s = std::to_string(static_cast<long long>(d[Numara]));
    if (s.size() < hane) {
        s.insert(0, hane - s.size(), '0');
    }
    return ek[static_cast<int>(d[Onek])] + s + ek[static_cast<int>(d[Sonek])];
}

class TamTus final : public au::effects::DtmfGenerator
{
public:
    std::shared_ptr<EffectInstance> MakeInstance() const override { return std::make_shared<TamOrnek>(*this, mT0); }

private:
    struct TamOrnek final : DtmfGenerator::Instance
    {
        using DtmfGenerator::Instance::Instance;

        bool ProcessInitialize(EffectSettings& ayar, double hiz, ChannelNames kanallar) override
        {
            if (!DtmfGenerator::Instance::ProcessInitialize(ayar, hiz, kanallar)) {
                return false;
            }
            veri.assign(numSamplesSequence.as_size_t(), 0.0f);
            yer = 0;
            float* c[] { veri.data() };
            return veri.empty() || DtmfGenerator::Instance::ProcessBlock(ayar, nullptr, c, veri.size()) == veri.size();
        }

        size_t ProcessBlock(EffectSettings&, const float* const*, float* const* cikis, size_t kare) override
        {
            const auto n = std::min(kare, veri.size() - yer);
            std::copy_n(veri.data() + yer, n, cikis[0]);
            std::fill(cikis[0] + n, cikis[0] + kare, 0.0f);
            yer += n;
            return kare;
        }

        std::vector<float> veri;
        std::size_t yer = 0;
    };
};

class Telefon final : public Parca
{
public:
    explicit Telefon(const Baglam& b) : mB(b)
    {
        mParcali.yap = yapici<au::effects::DtmfGenerator>();
        mParcali.hazirla = [](::Effect&, EffectSettings& ayar, const std::vector<double>& d) {
            auto& s = au::effects::DtmfGenerator::GetSettings(ayar);
            s.dtmfSequence = diziYap(d);
            s.dtmfDutyCycle = d[Doluluk];
            s.dtmfAmplitude = d[Genlik];
            s.Recalculate(ayar);
        };
        mTam = mParcali;
        mTam.yap = yapici<TamTus>();
    }

    int isle(const Ses& ses, const std::vector<double>& d, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        return audacityCalistir(d[TamGecis] >= 0.5 ? mTam : mParcali, mB, ses, d, ilerleme, sonuc);
    }

private:
    Baglam mB;
    AudacityEfekti mParcali;
    AudacityEfekti mTam;
};

Tanim telefon()
{
    Tanim t;
    t.kimlik = "telefon-tusu";
    t.ad = "Telefon tuşu sesi";
    t.grup = "Üret";
    t.kaynak = "Audacity 4.0.2 dtmfgenerator.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { tam("numara", "Numara", "", 0, 999999999999999.0, 5550123),
                       tam("hane", "Hane sayısı (başa sıfır ekler)", "", 1, 15, 7),
                       secim("onek", "Başta", ekler, 0), secim("sonek", "Sonda", ekler, 0),
                       sayi("doluluk", "Ses payı", "%", 0, 100, 55), sayi("genlik", "Genlik", "", 0, 1, 0.8),
                       duzeltme(acKapa("tam-gecis", "Uzun dizide de tuş başını ve sonunu yumuşat", true)) };
    t.parca = [](const Baglam& b) { return std::make_unique<Telefon>(b); };
    return t;
}

EFEKT_KAYDET(telefon);
}
