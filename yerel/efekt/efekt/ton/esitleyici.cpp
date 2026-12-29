#include "../temel/audacity_uyar.h"
#include "../temel/devir.h"
#include "canlidan.h"

#include <algorithm>
#include <atomic>
#include <cmath>
#include <mutex>
#include <optional>

#include "effects/builtin_collection/filtercurveeq/filtercurveeq.h"
#include "effects/builtin_collection/graphiceq/equalizationbandsliders.h"
#include "effects/builtin_collection/graphiceq/graphiceq.h"

using namespace resona::efekt;

namespace {
constexpr std::size_t temelPencere = EqualizationFilter::windowSize;
constexpr std::size_t temelAdim = 1024;
constexpr int bantSayisi = NUMBER_OF_BANDS;
constexpr int noktaSayisi = 16;

std::mutex& planKilidi()
{
    static std::mutex k;
    return k;
}

template<typename E>
class Acik final : public E
{
public:
    using E::mParameters;
};

size_t tekBoy(double deger, std::size_t kat)
{
    return ((static_cast<size_t>(deger) | 1u) - 1) * kat + 1;
}

std::size_t hizKati(double hiz, bool acik)
{
    return !acik || hiz < 88200 ? 1 : hiz < 176400 ? 2 : 4;
}

void boyutla(EqualizationFilter& f, std::size_t pencere)
{
    f.mWindowSize = pencere;
    f.hFFT = GetFFT(pencere);
    f.mFFTBuffer.reinit(pencere);
    f.mFilterFuncR.reinit(pencere);
    f.mFilterFuncI.reinit(pencere);
}

class GrafikPlan
{
public:
    using Efekt = Acik<au::effects::GraphicEq>;
    enum Sira { egri = bantSayisi, uzunluk, yuksekHiz };

    GrafikPlan(Efekt& e, double hiz) : mE(e), mBantlar(e.mCurvesList)
    {
        mE.mParameters.mDrawMode = false;
        mE.mParameters.mLin = false;
        mE.mParameters.mHiFreq = hiz / 2;
        mBantlar.Init();
        mBantlar.ErrMin();
    }

    void kur(const std::vector<double>& d, std::size_t kat)
    {
        auto& p = mE.mParameters;
        const int istenen = static_cast<int>(d[egri]);
        const bool bolunemez = istenen == EqualizationParameters::kCubic && p.mHiFreq == EqualizationBandSliders::kThirdOct[bantSayisi - 1];
        const int yeni = bolunemez ? static_cast<int>(EqualizationParameters::kCosine) : istenen;
        bool yenile = p.mInterp != yeni;
        p.mInterp = yeni;
        p.mM = tekBoy(d[uzunluk], kat);
        for (int i = 0; i < bantSayisi; ++i) {
            const double v = d[static_cast<std::size_t>(i)];
            if (mBantlar.GetSliderValue(i) != v || (yenile && i == bantSayisi - 1)) {
                mBantlar.SetSliderValue(i, v);
                yenile = false;
            }
        }
        mE.mCurvesList.setCurve(0);
    }

private:
    Efekt& mE;
    EqualizationBandSliders mBantlar;
};

class EgriPlan
{
public:
    using Efekt = Acik<au::effects::FilterCurveEq>;
    enum Sira { hazir, dogrusal, uzunluk, nokta, ilkNokta, yuksekHiz = ilkNokta + 2 * noktaSayisi };

    EgriPlan(Efekt& e, double hiz) : mE(e), mAyar(e.MakeSettings())
    {
        mE.mParameters.mDrawMode = true;
        mE.mParameters.mHiFreq = hiz / 2;
    }

    void kur(const std::vector<double>& d, std::size_t kat)
    {
        auto& p = mE.mParameters;
        auto& noktalar = mE.mCurvesList.mCurves[0].points;
        if (d[hazir] >= 0.5) {
            mE.LoadFactoryPreset(static_cast<int>(d[hazir]) - 1, mAyar);
        } else {
            noktalar.clear();
            for (std::size_t i = 0; i < static_cast<std::size_t>(d[nokta]); ++i) {
                noktalar.emplace_back(d[ilkNokta + 2 * i], d[ilkNokta + 2 * i + 1]);
            }
        }
        p.mDrawMode = true;
        p.mLin = d[dogrusal] >= 0.5;
        p.mM = tekBoy(d[uzunluk], kat);
        mE.mCurvesList.setCurve(0);
    }

private:
    Efekt& mE;
    EffectSettings mAyar;
};

struct Katsayi
{
    explicit Katsayi(std::size_t pencere) : r(pencere / 2 + 1), i(pencere / 2 + 1) {}
    std::vector<float> r;
    std::vector<float> i;
    std::size_t m = 1;
};

template<typename Plan>
class EsitleyiciCanli final : public Canli
{
public:
    explicit EsitleyiciCanli(const Baglam& b)
        : mB(b), mPlan(mEfekt, b.hiz), mSimdi(mEfekt.GetDefinition()), mYeni(mEfekt.GetDefinition())
    {
        katVer(1);
    }

    void planla(const std::vector<double>& d) override
    {
        const std::lock_guard<std::mutex> kilit(planKilidi());
        if (d != mPlanlanan) {
            mPlanlanan = d;
            hesapla();
        }
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        for (int i = 0; i < kare;) {
            const int n = std::min(kare - i, static_cast<int>(mAdim - mDolu));
            for (std::size_t k = 0; k < mGiris.size(); ++k) {
                std::copy_n(giris[k] + i, n, mGiris[k].data() + mDolu);
                std::copy_n(mToplam[k].data() + mYer + mDolu, n, cikis[k] + i);
            }
            mDolu += static_cast<std::size_t>(n);
            i += n;
            if (mDolu == mAdim) {
                adimIsle();
                mDolu = 0;
            }
        }
    }

    void sifirla() override
    {
        const std::lock_guard<std::mutex> kilit(planKilidi());
        const auto kat = hizKati(mB.hiz, !mPlanlanan.empty() && mPlanlanan[Plan::yuksekHiz] >= 0.5);
        if (kat != mKat) {
            katVer(kat);
            hesapla();
        }
        for (auto& t : mToplam) {
            std::fill(t.begin(), t.end(), 0.0f);
        }
        mYer = 0;
        mDolu = 0;
        mBasladi = false;
        mKatsayi->al();
        yukle(mSimdi);
    }

    int gecikme() const noexcept override { return static_cast<int>(mAdim) + (mUzunluk.load() - 1) / 2; }
    std::int64_t kuyruk() const noexcept override { return (mUzunluk.load() - 1) / 2; }

private:
    void katVer(std::size_t kat)
    {
        mKat = kat;
        mPencere = temelPencere * kat;
        mAdim = temelAdim * kat;
        boyutla(mEfekt.mParameters, mPencere);
        boyutla(mSimdi, mPencere);
        boyutla(mYeni, mPencere);
        mCalisma.assign(mPencere, 0.0f);
        mGiris.assign(static_cast<std::size_t>(mB.kanal), std::vector<float>(mAdim));
        mToplam.assign(static_cast<std::size_t>(mB.kanal), std::vector<float>(mPencere));
        mKatsayi.emplace(Katsayi(mPencere));
    }

    void hesapla()
    {
        mPlan.kur(mPlanlanan, mKat);
        auto& f = mEfekt.mParameters;
        f.CalcFilter();
        auto& k = mKatsayi->yazilacak();
        std::copy_n(f.mFilterFuncR.get(), k.r.size(), k.r.begin());
        std::copy_n(f.mFilterFuncI.get(), k.i.size(), k.i.begin());
        k.m = f.mM;
        mUzunluk.store(static_cast<int>(f.mM));
        mKatsayi->yayinla();
    }

    void yukle(EqualizationFilter& f) noexcept
    {
        const auto& k = mKatsayi->gecerli();
        std::copy(k.r.begin(), k.r.end(), f.mFilterFuncR.get());
        std::copy(k.i.begin(), k.i.end(), f.mFilterFuncI.get());
        f.mM = k.m;
    }

    void adimIsle() noexcept
    {
        for (auto& t : mToplam) {
            std::fill_n(t.begin() + static_cast<std::ptrdiff_t>(mYer), mAdim, 0.0f);
        }
        mYer = (mYer + mAdim) % mPencere;
        bool gecis = false;
        if (mKatsayi->al()) {
            gecis = mBasladi;
            yukle(mBasladi ? mYeni : mSimdi);
        }
        mBasladi = true;
        for (std::size_t k = 0; k < mGiris.size(); ++k) {
            if (gecis) {
                ekle(mSimdi, k, 1.0f, -1.0f / static_cast<float>(mAdim));
                ekle(mYeni, k, 0.0f, 1.0f / static_cast<float>(mAdim));
            } else {
                ekle(mSimdi, k, 1.0f, 0.0f);
            }
        }
        if (gecis) {
            std::swap(mSimdi.mFilterFuncR, mYeni.mFilterFuncR);
            std::swap(mSimdi.mFilterFuncI, mYeni.mFilterFuncI);
            std::swap(mSimdi.mM, mYeni.mM);
        }
    }

    void ekle(const EqualizationFilter& f, std::size_t kanal, float bas, float egim) noexcept
    {
        const auto& g = mGiris[kanal];
        for (std::size_t i = 0; i < mAdim; ++i) {
            mCalisma[i] = g[i] * (bas + egim * static_cast<float>(i));
        }
        std::fill(mCalisma.begin() + static_cast<std::ptrdiff_t>(mAdim), mCalisma.end(), 0.0f);
        f.Filter(mPencere, mCalisma.data());
        auto& t = mToplam[kanal];
        const std::size_t n = mAdim + f.mM - 1;
        for (std::size_t i = 0; i < n; ++i) {
            t[(mYer + i) & (mPencere - 1)] += mCalisma[i];
        }
    }

    Baglam mB;
    typename Plan::Efekt mEfekt;
    Plan mPlan;
    EqualizationFilter mSimdi;
    EqualizationFilter mYeni;
    std::size_t mKat = 1;
    std::size_t mPencere = temelPencere;
    std::size_t mAdim = temelAdim;
    std::vector<float> mCalisma;
    std::vector<std::vector<float>> mGiris;
    std::vector<std::vector<float>> mToplam;
    std::vector<double> mPlanlanan;
    std::optional<Devir<Katsayi>> mKatsayi;
    std::atomic<int> mUzunluk { 1 };
    std::size_t mYer = 0;
    std::size_t mDolu = 0;
    bool mBasladi = false;
};

template<typename Plan>
std::unique_ptr<Canli> esitleyiciCanli(const Baglam& b)
{
    const std::lock_guard<std::mutex> kilit(planKilidi());
    return std::make_unique<EsitleyiciCanli<Plan>>(b);
}

template<typename Plan>
class EsitleyiciParca final : public Parca
{
public:
    explicit EsitleyiciParca(const Baglam& b) : mB(b)
    {
        mA.yap = yapici<typename Plan::Efekt>();
        mA.hazirla = [hiz = b.hiz](::Effect& e, EffectSettings&, const std::vector<double>& d) {
            const std::lock_guard<std::mutex> kilit(planKilidi());
            Plan(dynamic_cast<typename Plan::Efekt&>(e), hiz).kur(d, 1);
        };
    }

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        if (hizKati(mB.hiz, degerler[Plan::yuksekHiz] >= 0.5) == 1) {
            return ses.son - ses.bas < static_cast<std::int64_t>(temelPencere) ? kisaIsle(ses, degerler, ilerleme, sonuc)
                   : audacityCalistir(mA, mB, ses, degerler, ilerleme, sonuc);
        }
        const auto c = esitleyiciCanli<Plan>(ton::parcaBaglami(mB));
        return ton::canlidanIsle(*c, degerler, ses, ilerleme, sonuc);
    }

private:
    int kisaIsle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) const
    {
        Ses dolgulu;
        dolgulu.kare = static_cast<std::int64_t>(temelPencere);
        dolgulu.son = dolgulu.kare;
        for (const auto& k : ses.kanallar) {
            std::vector<float> v(temelPencere);
            std::copy(k.begin() + ses.bas, k.begin() + ses.son, v.begin());
            dolgulu.kanallar.push_back(std::move(v));
        }
        Sonuc ara;
        if (const int h = audacityCalistir(mA, mB, dolgulu, degerler, ilerleme, ara); h < 0) {
            return h;
        }
        sonuc.kanallar = ses.kanallar;
        for (std::size_t k = 0; k < sonuc.kanallar.size(); ++k) {
            std::copy_n(ara.kanallar.at(k).begin(), ses.son - ses.bas, sonuc.kanallar[k].begin() + ses.bas);
        }
        return EFEKT_TAMAM;
    }

    AudacityEfekti mA;
    Baglam mB;
};

template<typename Plan>
std::unique_ptr<Parca> esitleyiciParca(const Baglam& b)
{
    return std::make_unique<EsitleyiciParca<Plan>>(b);
}

const char* const egriTurleri[] { "B-spline", "Kosinüs", "Kübik" };

const char* const hazirEgriler[] { "Kendi noktalarım", "100 Hz gümbürtü kesme", "AM radyo", "Bas artır", "Bas kes",
                                   "Konuşma için alt kesme", "RIAA", "Telefon", "Tiz artır", "Tiz kes", "Telsiz" };

const char* const bantKimlik[] { "b20", "b25", "b31", "b40", "b50", "b63", "b80", "b100", "b125", "b160", "b200",
                                 "b250", "b315", "b400", "b500", "b630", "b800", "b1000", "b1250", "b1600", "b2000",
                                 "b2500", "b3150", "b4000", "b5000", "b6300", "b8000", "b10000", "b12500", "b16000",
                                 "b20000" };
const char* const bantAd[] { "20 Hz", "25 Hz", "31 Hz", "40 Hz", "50 Hz", "63 Hz", "80 Hz", "100 Hz", "125 Hz",
                             "160 Hz", "200 Hz", "250 Hz", "315 Hz", "400 Hz", "500 Hz", "630 Hz", "800 Hz", "1 kHz",
                             "1,25 kHz", "1,6 kHz", "2 kHz", "2,5 kHz", "3,15 kHz", "4 kHz", "5 kHz", "6,3 kHz",
                             "8 kHz", "10 kHz", "12,5 kHz", "16 kHz", "20 kHz" };
static_assert(std::size(bantKimlik) == bantSayisi && std::size(bantAd) == bantSayisi);
static_assert(std::size(EqualizationBandSliders::kThirdOct) == bantSayisi);

const char* const frekansKimlik[] { "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8",
                                    "f9", "f10", "f11", "f12", "f13", "f14", "f15", "f16" };
const char* const duzeyKimlik[] { "d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8",
                                  "d9", "d10", "d11", "d12", "d13", "d14", "d15", "d16" };
const char* const frekansAd[] { "1. nokta frekansı", "2. nokta frekansı", "3. nokta frekansı", "4. nokta frekansı",
                                "5. nokta frekansı", "6. nokta frekansı", "7. nokta frekansı", "8. nokta frekansı",
                                "9. nokta frekansı", "10. nokta frekansı", "11. nokta frekansı", "12. nokta frekansı",
                                "13. nokta frekansı", "14. nokta frekansı", "15. nokta frekansı", "16. nokta frekansı" };
const char* const duzeyAd[] { "1. nokta düzeyi", "2. nokta düzeyi", "3. nokta düzeyi", "4. nokta düzeyi",
                              "5. nokta düzeyi", "6. nokta düzeyi", "7. nokta düzeyi", "8. nokta düzeyi",
                              "9. nokta düzeyi", "10. nokta düzeyi", "11. nokta düzeyi", "12. nokta düzeyi",
                              "13. nokta düzeyi", "14. nokta düzeyi", "15. nokta düzeyi", "16. nokta düzeyi" };
constexpr double noktaFrekans[] { 20, 40, 80, 160, 315, 630, 1250, 2500, 5000, 10000, 20000, 20000, 20000, 20000, 20000,
                                  20000 };
static_assert(std::size(frekansKimlik) == noktaSayisi && std::size(duzeyKimlik) == noktaSayisi
              && std::size(frekansAd) == noktaSayisi && std::size(duzeyAd) == noktaSayisi
              && std::size(noktaFrekans) == noktaSayisi);

efekt_parametre uzunlukParametresi()
{
    return tam("uzunluk", "Süzgeç uzunluğu", "örnek", 21, 8191, 8191);
}

efekt_parametre yuksekHizParametresi()
{
    return duzeltme(acKapa("yuksek-hiz", "88,2 kHz ve üstünde alt frekans ayrıntısı", false));
}

Tanim grafik()
{
    Tanim t;
    t.kimlik = "grafik-eq";
    t.ad = "Grafik ekolayzer";
    t.grup = "Renk ver";
    t.kaynak = "Audacity 4.0.2 EqualizationBase.cpp, EqualizationFilter.cpp, equalizationbandsliders.cpp";
    t.lisans = "GPL-2.0-or-later";
    for (int i = 0; i < bantSayisi; ++i) {
        t.parametreler.push_back(sayi(bantKimlik[i], bantAd[i], "dB", EqualizationBandSliders::minDbGain,
                                      EqualizationBandSliders::maxDbGain, 0));
    }
    t.parametreler.push_back(secim("egri", "Bantlar arası eğri", egriTurleri, 0));
    t.parametreler.push_back(uzunlukParametresi());
    t.parametreler.push_back(yuksekHizParametresi());
    t.gecis = Gecis::dogrusal;
    t.canli = esitleyiciCanli<GrafikPlan>;
    t.parca = esitleyiciParca<GrafikPlan>;
    return t;
}

Tanim egri()
{
    Tanim t;
    t.kimlik = "egri-eq";
    t.ad = "Eğri ekolayzer";
    t.grup = "Renk ver";
    t.kaynak = "Audacity 4.0.2 EqualizationBase.cpp, EqualizationFilter.cpp, filtercurveeq.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { secim("hazir", "Hazır eğri", hazirEgriler, 0), acKapa("dogrusal", "Doğrusal frekans ekseni", false),
                       uzunlukParametresi(), tam("nokta", "Nokta sayısı", "", 0, noktaSayisi, 11) };
    for (int i = 0; i < noktaSayisi; ++i) {
        t.parametreler.push_back(sayi(frekansKimlik[i], frekansAd[i], "Hz", 10, 48000, noktaFrekans[i]));
        t.parametreler.push_back(sayi(duzeyKimlik[i], duzeyAd[i], "dB", -120, 60, 0));
    }
    t.parametreler.push_back(yuksekHizParametresi());
    t.gecis = Gecis::dogrusal;
    t.canli = esitleyiciCanli<EgriPlan>;
    t.parca = esitleyiciParca<EgriPlan>;
    return t;
}

EFEKT_KAYDET(grafik);
EFEKT_KAYDET(egri);
}
