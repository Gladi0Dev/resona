#include "ortak.h"

#include <cmath>
#include <cstring>
#include <optional>

#include "effects/builtin_collection/noisereduction/noisereductioneffect.h"

using namespace resona::efekt;

namespace {
using Efekt = au::effects::NoiseReductionEffect;
using Istatistik = Efekt::Statistics;

struct ProfilBasi
{
    char im[8];
    double hiz;
    std::uint32_t pencere;
    std::uint32_t sayi;
};

constexpr char profilImi[8] { 'R', 'S', 'N', 'G', 'P', '0', '1', '\0' };

constexpr const char* cikislar[] { "Gürültüsü azaltılmış ses", "Yalnız ayrılan gürültü" };

class GurultuAzalt final : public Parca
{
public:
    explicit GurultuAzalt(const Baglam& b) : mB(b)
    {
        mA.baglantilar = { { L"Noise Gain" }, { L"Sensitivity" }, { L"Frequency Smoothing Bands" },
                           { L"Noise Reduction Choice" }, { nullptr } };
    }

    int ogren(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme) override
    {
        const auto efekt = std::make_shared<Efekt>();
        Sonuc bos;
        const int h = calistir(efekt, true, ses, degerler, ilerleme, bos);
        if (h != EFEKT_TAMAM) {
            return h;
        }
        if (!efekt->mStatistics || efekt->mStatistics->mTotalWindows == 0) {
            hataYaz("Gürültü örneği çok kısa: en az 2048 örnek seçin");
            return EFEKT_HATA_ISLEM;
        }
        mProfil = *efekt->mStatistics;
        return EFEKT_TAMAM;
    }

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        if (!mProfil) {
            hataYaz("Önce yalnız gürültü olan bir yer seçip profil alın");
            return EFEKT_HATA_PROFIL_YOK;
        }
        const auto efekt = std::make_shared<Efekt>();
        efekt->mStatistics = std::make_unique<Istatistik>(*mProfil);
        return calistir(efekt, false, ses, degerler, ilerleme, sonuc);
    }

    std::vector<std::uint8_t> profil() const override
    {
        if (!mProfil) {
            return {};
        }
        ProfilBasi bas {};
        std::memcpy(bas.im, profilImi, sizeof bas.im);
        bas.hiz = mProfil->mRate;
        bas.pencere = static_cast<std::uint32_t>(mProfil->mWindowSize);
        bas.sayi = mProfil->mTotalWindows;
        const auto veri = mProfil->mMeans.size() * sizeof(float);
        std::vector<std::uint8_t> c(sizeof bas + veri);
        std::memcpy(c.data(), &bas, sizeof bas);
        std::memcpy(c.data() + sizeof bas, mProfil->mMeans.data(), veri);
        return c;
    }

    int profil(const std::uint8_t* alan, std::size_t boy) override
    {
        const au::effects::NoiseReductionSettings ayar;
        Istatistik y(ayar.SpectrumSize(), mB.hiz);
        ProfilBasi bas {};
        const auto veri = y.mMeans.size() * sizeof(float);
        if (boy != sizeof bas + veri) {
            return bozuk();
        }
        std::memcpy(&bas, alan, sizeof bas);
        if (std::memcmp(bas.im, profilImi, sizeof bas.im) != 0 || bas.pencere != ayar.WindowSize() || bas.sayi == 0) {
            return bozuk();
        }
        if (bas.hiz != mB.hiz) {
            hataYaz("Gürültü profili başka bir örnekleme hızında alınmış; profili yeniden alın");
            return EFEKT_HATA_ARGUMAN;
        }
        std::memcpy(y.mMeans.data(), alan + sizeof bas, veri);
        for (const float x : y.mMeans) {
            if (!std::isfinite(x) || x < 0) {
                return bozuk();
            }
        }
        y.mTotalWindows = bas.sayi;
        mProfil = std::move(y);
        return EFEKT_TAMAM;
    }

private:
    static int bozuk()
    {
        hataYaz("Gürültü profili bozuk ya da tanınmıyor");
        return EFEKT_HATA_ARGUMAN;
    }

    int calistir(const std::shared_ptr<Efekt>& efekt, bool ogrenme, const Ses& ses, const std::vector<double>& degerler,
                 Ilerleme& ilerleme, Sonuc& sonuc) const
    {
        auto a = mA;
        a.yap = [efekt] { return efekt; };
        a.hazirla = [ogrenme](::Effect&, EffectSettings& s, const std::vector<double>& d) {
            auto& ayar = Efekt::GetSettings(s);
            ayar.mDoProfile = ogrenme;
            ayar.mKeepDetectedSignal = d.back() >= 0.5;
        };
        const int h = audacityCalistir(a, mB, ses, degerler, ilerleme, sonuc);
        if (h == EFEKT_HATA_ISLEM) {
            temizlik::hatayiTurkceYaz();
        }
        return h;
    }

    AudacityEfekti mA;
    Baglam mB;
    std::optional<Istatistik> mProfil;
};

Tanim gurultuAzalt()
{
    Tanim t;
    t.kimlik = "gurultu-azalt";
    t.ad = "Gürültü azaltma";
    t.grup = "Temizle";
    t.kaynak = "Audacity 4.0.2 noisereductioneffect.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { tam("azaltma", "Azaltma", "dB", 0, 48, 6),
                       sayi("duyarlilik", "Duyarlılık", "", 0.01, 24, 6),
                       tam("yumusatma", "Frekans yumuşatma", "bant", 0, 12, 6),
                       secim("cikis", "Çıkış", cikislar, 0),
                       duzeltme(acKapa("tizi-koru", "Tizleri koru", true)) };
    t.parca = [](const Baglam& b) { return std::make_unique<GurultuAzalt>(b); };
    t.ekYetenek = EFEKT_YETENEK_OGRENIR;
    return t;
}

EFEKT_KAYDET(gurultuAzalt);
}
