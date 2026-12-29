#include "kuyruklu.h"

#include <array>
#include <atomic>

#include "au3-math/Reverb_libSoX.h"
#include "effects/builtin_collection/reverb/reverbeffect.h"

using namespace resona::efekt;

namespace {
enum Sira : int { oda, onGecikme, suren, sonum, alt, ust, islak, kuru, genislik, yalnizIslak, kuyrukEkle, genislikDuzelt };

constexpr double encokOnGecikme = 200;
constexpr int icBlok = 512;

std::int64_t yankiKuyrugu(double hiz, const std::vector<double>& d)
{
    reverb_t r {};
    reverb_set_simple_params(&r, hiz, d[islak], d[suren], d[sonum], d[alt], d[ust]);
    const double enUzun = static_cast<double>(comb_lengths[array_length(comb_lengths) - 1] + stereo_adjust) / 44100.0;
    const double tur = ton::kuyrukDb / 20 / -std::log10(static_cast<double>(r.feedback));
    return ton::kuyrukKare(tur * enUzun * (d[oda] / 100 * .9 + .1) + d[onGecikme] / 1000 + 0.2, hiz);
}

class YankiCanli final : public Canli
{
public:
    YankiCanli(const AudacityEfekti& a, const Baglam& b) : mB(b), mSessiz(icBlok), mCop(icBlok)
    {
        Baglam ic = b;
        ic.encokKare = std::max(b.encokKare, icBlok);
        if (b.kanal == 2) {
            mCift = audacityCanli(a, ic);
        }
        ic.kanal = 1;
        for (int k = 0; k < b.kanal; ++k) {
            mTek.push_back(audacityCanli(a, ic));
        }
        mDegerler.fill(0);
    }

    void ayarla(int sira, double deger) noexcept override
    {
        if (sira == genislikDuzelt) {
            mDuzelt = deger >= 0.5;
        }
        if (sira < 0 || sira >= kuyrukEkle) {
            return;
        }
        mDegerler[static_cast<std::size_t>(sira)] = deger;
        if (mCift) {
            mCift->ayarla(sira, deger);
        }
        for (auto& c : mTek) {
            c->ayarla(sira, sira == genislik ? 0 : deger);
        }
    }

    void planla(const std::vector<double>& d) override { mKuyruk.store(yankiKuyrugu(mB.hiz, d)); }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        const Yol yol = yolSec();
        if (yol != mYol) {
            mYol = yol;
            if (yol == tekTek) {
                for (auto& c : mTek) {
                    temizle(*c, 0);
                }
            } else {
                temizle(*mCift, mDegerler[genislik]);
            }
        }
        if (yol != tekTek) {
            mCift->isle(giris, cikis, kare);
            return;
        }
        for (std::size_t k = 0; k < mTek.size(); ++k) {
            mTek[k]->isle(giris + k, cikis + k, kare);
        }
    }

    void sifirla() override
    {
        if (mCift) {
            isit(*mCift, mDegerler[genislik]);
        }
        for (auto& c : mTek) {
            isit(*c, 0);
        }
        mYol = yolSec();
    }

    std::int64_t kuyruk() const noexcept override { return mKuyruk.load(); }

private:
    enum Yol { tekTek, ciftDar, ciftGenis };

    Yol yolSec() const noexcept
    {
        const bool dar = mDegerler[genislik] <= 0;
        return !mCift || (dar && mDuzelt) ? tekTek : dar ? ciftDar : ciftGenis;
    }

    void sessizIsle(Canli& c, int kare) noexcept
    {
        const float* const g[] { mSessiz.data(), mSessiz.data() };
        float* const h[] { mCop.data(), mCop.data() };
        c.isle(g, h, kare);
    }

    void temizle(Canli& c, double hedefGenislik) noexcept
    {
        c.ayarla(genislik, 100);
        c.ayarla(onGecikme, mDegerler[onGecikme] > encokOnGecikme / 2 ? 0 : encokOnGecikme);
        c.ayarla(alt, 0);
        c.ayarla(ust, 100);
        for (int i = 0; i <= static_cast<int>(mB.hiz * 0.006); i += icBlok) {
            sessizIsle(c, icBlok);
        }
        sessizIsle(c, icBlok);
        c.ayarla(alt, mDegerler[alt]);
        c.ayarla(ust, mDegerler[ust]);
        c.ayarla(genislik, hedefGenislik);
        c.ayarla(onGecikme, mDegerler[onGecikme]);
        sessizIsle(c, 1);
    }

    void isit(Canli& c, double hedefGenislik)
    {
        c.sifirla();
        c.ayarla(onGecikme, encokOnGecikme);
        for (int i = 0; i < 24; ++i) {
            sessizIsle(c, icBlok);
        }
        temizle(c, hedefGenislik);
    }

    Baglam mB;
    std::unique_ptr<Canli> mCift;
    std::vector<std::unique_ptr<Canli>> mTek;
    std::array<double, kuyrukEkle> mDegerler;
    std::vector<float> mSessiz;
    std::vector<float> mCop;
    std::atomic<std::int64_t> mKuyruk { 0 };
    Yol mYol = tekTek;
    bool mDuzelt = false;
};

class YankiParca final : public Parca
{
public:
    YankiParca(const AudacityEfekti& a, const Baglam& b)
        : mIc(a, b, static_cast<std::size_t>(kuyrukEkle), yankiKuyrugu),
          mTek(a, { b.hiz, 1, b.encokKare }, static_cast<std::size_t>(kuyrukEkle), yankiKuyrugu)
    {
    }

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        if (degerler[genislikDuzelt] < 0.5 || degerler[genislik] > 0 || ses.kanallar.size() != 2) {
            return mIc.isle(ses, degerler, ilerleme, sonuc);
        }
        for (const auto& k : ses.kanallar) {
            Ses tek { { k }, ses.kare, ses.bas, ses.son };
            Sonuc ara;
            if (const int h = mTek.isle(tek, degerler, ilerleme, ara); h < 0) {
                return h;
            }
            sonuc.kanallar.push_back(std::move(ara.kanallar.at(0)));
        }
        return EFEKT_TAMAM;
    }

private:
    ton::KuyrukluParca mIc;
    ton::KuyrukluParca mTek;
};

Tanim yanki()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::ReverbEffect>();
    a.baglantilar = { { L"RoomSize" }, { L"Delay" }, { L"Reverberance" }, { L"HfDamping" }, { L"ToneLow" },
                      { L"ToneHigh" }, { L"WetGain" }, { L"DryGain" }, { L"StereoWidth" }, { L"WetOnly" } };
    Tanim t;
    t.kimlik = "yanki";
    t.ad = "Yankı (oda)";
    t.grup = "Mekân";
    t.kaynak = "Audacity 4.0.2 reverbeffect.cpp, Reverb_libSoX.h";
    t.lisans = "GPL-2.0-or-later AND LGPL-2.1";
    t.parametreler = { sayi("oda", "Oda boyu", "%", 0, 100, 75),
                       sayi("on-gecikme", "Ön gecikme", "ms", 0, encokOnGecikme, 10),
                       sayi("suren", "Yankı süresi", "%", 0, 100, 50),
                       sayi("sonum", "Tiz sönümü", "%", 0, 100, 50),
                       sayi("alt", "Alt ton", "%", 0, 100, 100),
                       sayi("ust", "Üst ton", "%", 0, 100, 100),
                       sayi("islak", "Yankı düzeyi", "dB", -20, 10, -1),
                       sayi("kuru", "Asıl ses düzeyi", "dB", -20, 10, -1),
                       sayi("genislik", "Stereo genişliği", "%", 0, 100, 100),
                       acKapa("yalniz-islak", "Yalnız yankı", false),
                       duzeltme(acKapa("kuyruk-ekle", "Kuyruğu kesme", false)),
                       duzeltme(acKapa("genislik-duzelt", "Genişlik 0 iken iki kanala da yankı ver", false)) };
    t.gecis = Gecis::dogrusal;
    t.canli = [a](const Baglam& b) { return std::make_unique<YankiCanli>(a, b); };
    t.parca = [a](const Baglam& b) {
        return std::make_unique<YankiParca>(a, b);
    };
    t.ekYetenek = EFEKT_YETENEK_BOY_DEGISTIRIR;
    return t;
}

EFEKT_KAYDET(yanki);
}
