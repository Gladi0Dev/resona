/*
 * Audacity: A Digital Audio Editor
 * AutoDuckBase.cpp by Markus Meyer (Audacity 4.0.2), GPL-2.0-or-later.
 * Modified for Resona, 2026-12-29: detection and fade calculation adapted for block processing.
 */

#include "../temel/arayuz.h"
#include "../temel/audacity_uyar.h"
#include "../temel/olcer.h"

#include <algorithm>
#include <atomic>
#include <cmath>

#include "au3-builtin-effects/AutoDuckBase.h"
#include "au3-project/Project.h"
#include "au3-time-frequency-selection/ViewInfo.h"
#include "au3-utility/MemoryX.h"

using namespace resona::efekt;

namespace {
enum { MIKTAR, IC_INIS, IC_CIKIS, DIS_INIS, DIS_CIKIS, ESIK, DURAKLAMA };

constexpr const wchar_t* anahtarlar[] { L"DuckAmountDb", L"InnerFadeDownLen", L"InnerFadeUpLen", L"OuterFadeDownLen",
                                        L"OuterFadeUpLen", L"ThresholdDb", L"MaximumPause" };
constexpr double encokGecis = 3;
constexpr double enazDuraklama = 0.1;
constexpr double encokDuraklama = 5;
constexpr int pencere = 100;

struct Sure
{
    std::int64_t duraklama = 0;
    int gecikme = 0;
};

double enUzunDuraklama(const double* d)
{
    return std::max(d[DURAKLAMA], d[DIS_INIS] + d[DIS_CIKIS]);
}

std::int64_t ornege(double saniye, double hiz)
{
    return static_cast<std::int64_t>(std::floor(saniye * hiz + 0.5));
}

Sure sureHesapla(const double* d, double hiz)
{
    const auto p = ornege(enUzunDuraklama(d), hiz);
    return { p, static_cast<int>(p + ornege(d[IC_CIKIS], hiz) + 4) };
}

class KisCanli final : public Canli, public OlcerKaynagi
{
public:
    explicit KisCanli(const Baglam& b) : mB(b), mKanal(static_cast<std::size_t>(b.kanal))
    {
        const double enUzun = std::max(encokDuraklama, 2 * encokGecis) + encokGecis;
        mHalka.assign(mKanal, std::vector<float>(static_cast<std::size_t>(ornege(enUzun, b.hiz) + 5 + b.encokKare)));
        mBolgeler.resize(static_cast<std::size_t>(enUzun / enazDuraklama) + 4);
    }

    void planla(const std::vector<double>& d) override { mGecikme.store(sureHesapla(d.data(), mB.hiz).gecikme); }

    void ayarla(int sira, double deger) noexcept override
    {
        mDeger[sira] = deger;
        mSure = sureHesapla(mDeger, mB.hiz);
        const double esik = DB_TO_LINEAR(mDeger[ESIK]);
        mEsik = esik * esik * pencere;
        mInis = std::max<std::int64_t>(1, ornege(mDeger[DIS_INIS] + mDeger[IC_INIS], mB.hiz));
        mCikis = std::max<std::int64_t>(1, ornege(mDeger[DIS_CIKIS] + mDeger[IC_CIKIS], mB.hiz));
        mInisAdim = static_cast<float>(mDeger[MIKTAR] / static_cast<double>(mInis));
        mCikisAdim = static_cast<float>(mDeger[MIKTAR] / static_cast<double>(mCikis));
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        const auto boy = static_cast<std::int64_t>(mHalka[0].size());
        const std::int64_t ilk = mSayac;
        for (std::size_t c = 0; c < mKanal; ++c) {
            for (int i = 0; i < kare; ++i) {
                mHalka[c][static_cast<std::size_t>((ilk + i) % boy)] = giris[c][i];
            }
        }
        const std::size_t muzik = mKanal - 1;
        float enaz = 0;
        float girisTepe = 0;
        float cikisTepe = 0;
        for (int i = 0; i < kare; ++i) {
            if (muzik > 0) {
                dinle(giris[muzik][i], ilk + i);
            }
            const std::int64_t t = ilk + i - mSure.gecikme;
            if (t < 0) {
                for (std::size_t c = 0; c < mKanal; ++c) {
                    cikis[c][i] = 0;
                }
                continue;
            }
            const auto oku = static_cast<std::size_t>(t % boy);
            float db = 0;
            const bool kisilir = kazancDb(t, db);
            const double oran = kisilir ? DB_TO_LINEAR(db) : 1.0;
            enaz = std::min(enaz, db);
            for (std::size_t c = 0; c < mKanal; ++c) {
                const float x = mHalka[c][oku];
                cikis[c][i] = kisilir && c < muzik ? static_cast<float>(x * oran) : x;
                if (c < muzik) {
                    girisTepe = std::max(girisTepe, std::abs(x));
                    cikisTepe = std::max(cikisTepe, std::abs(cikis[c][i]));
                }
            }
        }
        mSayac += kare;
        mOlcer.yaz({ enaz, enaz, olcerDb(girisTepe), olcerDb(cikisTepe) });
    }

    void sifirla() override
    {
        for (auto& h : mHalka) {
            std::fill(h.begin(), h.end(), 0.0f);
        }
        std::fill(std::begin(mPencere), std::end(mPencere), 0.0f);
        mPencereYeri = 0;
        mToplam = 0;
        mSayac = 0;
        mBas = 0;
        mAdet = 0;
        mAcik = false;
        mOlcer.sifirla();
    }

    int gecikme() const noexcept override { return mGecikme.load(); }
    Olcum olcumAl() noexcept override { return mOlcer.al(); }

private:
    struct Bolge
    {
        std::int64_t bas = 0;
        std::int64_t son = 0;
        bool bitti = false;
    };

    Bolge& bolge(std::size_t i) noexcept { return mBolgeler[(mBas + i) % mBolgeler.size()]; }

    void dinle(float x, std::int64_t n) noexcept
    {
        mToplam -= mPencere[mPencereYeri];
        mPencere[mPencereYeri] = x * x;
        mToplam += mPencere[mPencereYeri];
        mPencereYeri = (mPencereYeri + 1) % pencere;
        if (mToplam > mEsik) {
            if (!mAcik) {
                mAcik = true;
                if (mAdet == mBolgeler.size()) {
                    mBas = (mBas + 1) % mBolgeler.size();
                    --mAdet;
                }
                ++mAdet;
                bolge(mAdet - 1) = { n, n, false };
            }
            bolge(mAdet - 1).son = n;
        } else if (mAcik && n - bolge(mAdet - 1).son >= mSure.duraklama) {
            bolge(mAdet - 1).bitti = true;
            mAcik = false;
        }
    }

    bool kazancDb(std::int64_t t, float& db) noexcept
    {
        while (mAdet > 0) {
            const auto& b = bolge(0);
            const auto bas = ornege(static_cast<double>(b.bas) / mB.hiz - mDeger[DIS_INIS], mB.hiz);
            const auto son = ornege(static_cast<double>(b.son) / mB.hiz + mDeger[DIS_CIKIS], mB.hiz);
            if (b.bitti && t >= son) {
                mBas = (mBas + 1) % mBolgeler.size();
                --mAdet;
                continue;
            }
            if (t < bas) {
                return false;
            }
            const float inis = mInisAdim * static_cast<float>(t - bas);
            const float cikis = mCikisAdim * static_cast<float>(son - t);
            const float g = b.bitti ? std::max(inis, cikis) : inis;
            db = g < mDeger[MIKTAR] ? static_cast<float>(mDeger[MIKTAR]) : g;
            return true;
        }
        return false;
    }

    Baglam mB;
    std::size_t mKanal;
    double mDeger[7] { -12, 0, 0, 0.5, 0.5, -30, 1 };
    Sure mSure;
    double mEsik = 0;
    std::int64_t mInis = 1;
    std::int64_t mCikis = 1;
    float mInisAdim = 0;
    float mCikisAdim = 0;
    std::vector<std::vector<float>> mHalka;
    std::vector<Bolge> mBolgeler;
    std::size_t mBas = 0;
    std::size_t mAdet = 0;
    bool mAcik = false;
    float mPencere[pencere] {};
    int mPencereYeri = 0;
    double mToplam = 0;
    std::int64_t mSayac = 0;
    std::atomic<int> mGecikme { 0 };
    OlcerDeposu mOlcer;
};

class KisParca final : public Parca
{
public:
    explicit KisParca(const Baglam& b) : mB(b) {}

    int isle(const Ses& ses, const std::vector<double>& d, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        if (!ilerleme.bildir(0.0)) {
            return EFEKT_IPTAL;
        }
        if (ses.kanallar.size() < 2) {
            hataYaz("Kısma için son kanalda konuşma (denetim sesi) gerekir");
            return EFEKT_HATA_ISLEM;
        }
        if (static_cast<double>(ses.son - ses.bas) / mB.hiz <= d[DIS_INIS] + d[DIS_CIKIS]) {
            hataYaz("Seçim, dış iniş ve çıkış sürelerinin toplamından uzun olmalı");
            return EFEKT_HATA_ISLEM;
        }
        ArayuzBagi bag(&ilerleme);
        AudacityProject proje(mB.hiz);
        proje.t0 = static_cast<double>(ses.bas) / mB.hiz;
        proje.t1 = static_cast<double>(ses.son) / mB.hiz;
        WaveTrackFactory fabrika(mB.hiz);
        const auto liste = TrackList::Create(&proje);
        for (std::size_t k = 0; k < ses.kanallar.size(); ++k) {
            auto iz = WaveTrack::Create(1, mB.hiz);
            iz->kur(0, std::vector<float>(ses.kanallar[k]));
            iz->SetSelected(k + 1 < ses.kanallar.size());
            liste->Add(iz);
        }
        proje.izler = liste.get();
        const auto efekt = yapici<AutoDuckBase>()();
        auto ayar = efekt->MakeSettings();
        ayar.extra.SetDuration(proje.t1 - proje.t0);
        for (std::size_t i = 0; i < std::size(anahtarlar); ++i) {
            degerYaz(*efekt, ayar, anahtarlar[i], d[i]);
        }
        NotifyingSelectedRegion secim;
        secim.setTimes(proje.t0, proje.t1);
        const bool tamam = efekt->DoEffect(ayar, EffectBase::DefaultInstanceFinder(*efekt), mB.hiz, liste.get(), &fabrika,
                                           secim, 0, nullptr);
        if (ilerleme.iptal()) {
            return EFEKT_IPTAL;
        }
        if (!tamam) {
            hataYaz(bag.mesaj.empty() ? "Kısma sonuç vermedi" : bag.mesaj);
            return EFEKT_HATA_ISLEM;
        }
        izlerdenAl(*liste, sonuc.kanallar);
        for (auto& k : sonuc.kanallar) {
            k.resize(ses.kanallar[0].size());
        }
        return EFEKT_TAMAM;
    }

private:
    Baglam mB;
};

Tanim kisma()
{
    Tanim t;
    t.kimlik = "otomatik-kisma";
    t.ad = "Konuşunca müziği kıs";
    t.grup = "Dengele";
    t.kaynak = "Audacity 4.0.2 AutoDuckBase.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { sayi("miktar", "Kısma miktarı", "dB", -24, 0, -12), sayi("ic-inis", "İç iniş", "sn", 0, encokGecis, 0),
                       sayi("ic-cikis", "İç çıkış", "sn", 0, encokGecis, 0),
                       sayi("dis-inis", "Dış iniş", "sn", 0, encokGecis, 0.5),
                       sayi("dis-cikis", "Dış çıkış", "sn", 0, encokGecis, 0.5),
                       sayi("esik", "Konuşma eşiği", "dB", -100, 0, -30),
                       sayi("duraklama", "En uzun duraklama", "sn", enazDuraklama, encokDuraklama, 1) };
    t.ekYetenek = EFEKT_YETENEK_DENETIM_KANALI;
    t.canli = [](const Baglam& b) { return std::make_unique<KisCanli>(b); };
    t.parca = [](const Baglam& b) { return std::make_unique<KisParca>(b); };
    return t;
}

EFEKT_KAYDET(kisma);
}
