#include "kuyruklu.h"

#include <atomic>

#include "au3-builtin-effects/EchoBase.h"

using namespace resona::efekt;

namespace {
enum Sira : int { gecikmeSn, azalma, kuyrukEkle };

constexpr double encokGecikme = 5;

std::int64_t ekoKuyrugu(double hiz, const std::vector<double>& d)
{
    if (d[azalma] <= 0) {
        return 0;
    }
    return ton::kuyrukKare(std::ceil(ton::kuyrukDb / 20 / -std::log10(d[azalma])) * d[gecikmeSn], hiz);
}

class EkoCanli final : public Canli
{
public:
    explicit EkoCanli(const Baglam& b) : mB(b)
    {
        for (int k = 0; k < b.kanal; ++k) {
            mOrnekler.push_back(std::make_unique<EchoBase::Instance>(mEfekt));
        }
        mAyar = mEfekt.MakeSettings();
    }

    void planla(const std::vector<double>& d) override { mKuyruk.store(ekoKuyrugu(mB.hiz, d)); }

    void ayarla(int sira, double deger) noexcept override
    {
        auto& s = EchoBase::GetSettings(mAyar);
        if (sira == azalma) {
            s.decay = deger;
        } else if (sira == gecikmeSn && deger != s.delay) {
            s.delay = deger;
            boyVer();
        }
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        for (std::size_t k = 0; k < mOrnekler.size(); ++k) {
            mOrnekler[k]->ProcessBlock(mAyar, giris + k, cikis + k, static_cast<std::size_t>(kare));
        }
    }

    void sifirla() override
    {
        auto& s = EchoBase::GetSettings(mAyar);
        const double gercek = s.delay;
        s.delay = encokGecikme;
        for (auto& o : mOrnekler) {
            if (!o->ProcessInitialize(mAyar, mB.hiz, nullptr)) {
                throw std::bad_alloc();
            }
        }
        mHazir = true;
        s.delay = gercek;
        boyVer();
    }

    std::int64_t kuyruk() const noexcept override { return mKuyruk.load(); }

private:
    void boyVer() noexcept
    {
        if (!mHazir) {
            return;
        }
        const auto boy = std::max<std::size_t>(1, static_cast<std::size_t>(mB.hiz * EchoBase::GetSettings(mAyar).delay));
        for (auto& o : mOrnekler) {
            o->histLen = boy;
            o->histPos = 0;
            std::fill_n(o->history.get(), boy, 0.0f);
        }
    }

    Baglam mB;
    Somut<EchoBase> mEfekt;
    EffectSettings mAyar;
    std::vector<std::unique_ptr<EchoBase::Instance>> mOrnekler;
    std::atomic<std::int64_t> mKuyruk { 0 };
    bool mHazir = false;
};

Tanim eko()
{
    AudacityEfekti a;
    a.yap = yapici<EchoBase>();
    a.baglantilar = { { L"Delay" }, { L"Decay" } };
    Tanim t;
    t.kimlik = "eko";
    t.ad = "Eko (tekrar)";
    t.grup = "Mekân";
    t.kaynak = "Audacity 4.0.2 EchoBase.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { sayi("gecikme", "Tekrar aralığı", "sn", 0.001, encokGecikme, 1),
                       sayi("azalma", "Tekrar oranı", "", 0, 0.99, 0.5),
                       duzeltme(acKapa("kuyruk-ekle", "Kuyruğu kesme", false)) };
    t.gecis = Gecis::dogrusal;
    t.canli = [](const Baglam& b) { return std::make_unique<EkoCanli>(b); };
    t.parca = [a](const Baglam& b) {
        return std::make_unique<ton::KuyrukluParca>(a, b, static_cast<std::size_t>(kuyrukEkle), ekoKuyrugu);
    };
    t.ekYetenek = EFEKT_YETENEK_BOY_DEGISTIRIR;
    return t;
}

EFEKT_KAYDET(eko);
}
