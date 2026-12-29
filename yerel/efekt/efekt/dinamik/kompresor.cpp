#include "../temel/cekirdek.h"
#include "../temel/olcer.h"

#include <atomic>

#include "au3-dynamic-range-processor/CompressorProcessor.h"

using namespace resona::efekt;

namespace {
template<typename Ayar>
struct Duzen;

template<>
struct Duzen<CompressorSettings>
{
    static constexpr double CompressorSettings::* alanlar[] {
        &CompressorSettings::thresholdDb, &CompressorSettings::makeupGainDb, &CompressorSettings::kneeWidthDb,
        &CompressorSettings::compressionRatio, &CompressorSettings::lookaheadMs, &CompressorSettings::attackMs,
        &CompressorSettings::releaseMs
    };
    static constexpr double encokOnBakis = compressorMaxLookaheadMs;
};

template<>
struct Duzen<LimiterSettings>
{
    static constexpr double LimiterSettings::* alanlar[] {
        &LimiterSettings::thresholdDb, &LimiterSettings::makeupTargetDb, &LimiterSettings::kneeWidthDb,
        &LimiterSettings::lookaheadMs, &LimiterSettings::releaseMs
    };
    static constexpr double encokOnBakis = limiterMaxLookaheadMs;
};

template<typename Ayar>
class Sikistirici final : public Canli, public OlcerKaynagi
{
public:
    explicit Sikistirici(const Baglam& b) : mB(b) { kur(); }

    void planla(const std::vector<double>& d) override
    {
        Ayar a;
        for (std::size_t i = 0; i < adet; ++i) {
            a.*Duzen<Ayar>::alanlar[i] = d[i];
        }
        const float saniye = a.lookaheadMs / 1000;
        mGecikme.store(static_cast<int>(saniye * static_cast<double>(static_cast<int>(mB.hiz))));
    }

    void ayarla(int sira, double deger) noexcept override
    {
        if (static_cast<std::size_t>(sira) < adet) {
            mAyar.*Duzen<Ayar>::alanlar[sira] = deger;
            mIslemci->ApplySettingsIfNeeded(mAyar);
        } else {
            mBagimsiz = deger >= 0.5;
            mIslemci->SetBlockIndependent(mBagimsiz);
        }
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        mIslemci->Process(giris, cikis, kare);
        const auto& o = mIslemci->GetLastFrameStats();
        const float makyaj = CompressorProcessor::GetMakeupGainDb(mIslemci->GetSettings());
        const float hedef = mIslemci->EvaluateTransferFunction(o.maxInputSampleDb) - o.maxInputSampleDb - makyaj;
        mOlcer.yaz({ o.dbGainOfMaxInputSample, hedef, o.maxInputSampleDb,
                     o.maxInputSampleDb + o.dbGainOfMaxInputSample + makyaj });
    }

    void sifirla() override
    {
        kur();
        mOlcer.sifirla();
    }

    int gecikme() const noexcept override { return mGecikme.load(); }
    Olcum olcumAl() noexcept override { return mOlcer.al(); }

private:
    static constexpr std::size_t adet = std::size(Duzen<Ayar>::alanlar);

    void kur()
    {
        Ayar a;
        a.lookaheadMs = Duzen<Ayar>::encokOnBakis;
        mIslemci = std::make_unique<CompressorProcessor>(a);
        mIslemci->Init(static_cast<int>(mB.hiz), mB.kanal, mB.encokKare);
        mIslemci->SetBlockIndependent(mBagimsiz);
        mIslemci->ApplySettingsIfNeeded(mAyar);
    }

    Baglam mB;
    Ayar mAyar;
    bool mBagimsiz = true;
    std::unique_ptr<CompressorProcessor> mIslemci;
    std::atomic<int> mGecikme { 0 };
    OlcerDeposu mOlcer;
};

efekt_parametre bagimsiz()
{
    return duzeltme(acKapa("blok-bagimsiz", "Blok boyundan bağımsız ön bakış", true));
}

Tanim kompresor()
{
    Tanim t;
    t.kimlik = "kompresor";
    t.ad = "Kompresör";
    t.grup = "Dengele";
    t.kaynak = "Audacity 4.0.2 CompressorProcessor.cpp, SimpleCompressor";
    t.lisans = "GPL-3.0-only";
    t.parametreler = { sayi("esik", "Eşik", "dB", -60, 0, compressorThresholdDbDefault),
                       sayi("makyaj", "Çıkış kazancı", "dB", -30, 30, compressorMakeupGainDbDefault),
                       sayi("diz", "Diz genişliği", "dB", 0, 30, compressorKneeWidthDbDefault),
                       sayi("oran", "Oran", ":1", 1, 100, compressorCompressionRatioDefault),
                       sayi("on-bakis", "Ön bakış", "ms", 0, compressorMaxLookaheadMs, compressorLookaheadMsDefault),
                       sayi("atak", "Atak", "ms", 0, 200, compressorAttackMsDefault),
                       sayi("birakma", "Bırakma", "ms", 0, 1000, compressorReleaseMsDefault),
                       bagimsiz() };
    t.canli = [](const Baglam& b) { return std::make_unique<Sikistirici<CompressorSettings>>(b); };
    return t;
}

Tanim limiter()
{
    Tanim t;
    t.kimlik = "limiter";
    t.ad = "Sınırlayıcı";
    t.grup = "Dengele";
    t.kaynak = "Audacity 4.0.2 CompressorProcessor.cpp, SimpleCompressor";
    t.lisans = "GPL-3.0-only";
    t.parametreler = { sayi("esik", "Eşik", "dB", -30, 0, limiterThresholdDbDefault),
                       sayi("tavan", "Tavan", "dB", -30, 0, limiterMakeupTargetDbDefault),
                       sayi("diz", "Diz genişliği", "dB", 0, 10, limiterKneeWidthDbDefault),
                       sayi("on-bakis", "Ön bakış", "ms", 0, limiterMaxLookaheadMs, limiterLookaheadMsDefault),
                       sayi("birakma", "Bırakma", "ms", 0, 1000, limiterReleaseMsDefault),
                       bagimsiz() };
    t.canli = [](const Baglam& b) { return std::make_unique<Sikistirici<LimiterSettings>>(b); };
    return t;
}

EFEKT_KAYDET(kompresor);
EFEKT_KAYDET(limiter);
}
