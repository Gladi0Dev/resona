/*
 * Noise gate by Steve Daulton (Audacity 4.0.2, share/nyquist-plug-ins/noisegate.ny).
 * License: GPL v2+
 * http://www.gnu.org/licenses/old-licenses/gpl-2.0.html
 * GATE, LOWPASS8, HIGHPASS8: Nyquist runtime, Copyright (c) 1994-2006 by Roger B. Dannenberg.
 * Modified for Resona, 2026-12-29: ported from Nyquist Lisp to C++.
 */

#include "../temel/cekirdek.h"
#include "../temel/olcer.h"

#include <algorithm>
#include <atomic>
#include <cmath>

#include "au3-math/Biquad.h"

using namespace resona::efekt;

namespace {
const char* const baglar[] { "Kanallar birlikte", "Her kanal ayrı" };

enum { BAG, ESIK, FREKANS, AZALTMA, ATAK, TUTMA, BIRAKMA };

constexpr double pi = 3.14159265358979323846;
constexpr double encokAtakMs = 1000;
constexpr double enazFrekans = 20;
constexpr double kuyrukSn = 0.25;
constexpr double qlar[] { 0.57622191, 0.66045510, 0.94276399, 2.57900101 };

double dogrusal(double db)
{
    return std::exp(std::log(10.0) / 20.0 * db);
}

int ornege(double ms, double hiz)
{
    return static_cast<int>(std::lround(ms / 1000.0 * hiz));
}

class SekizKutup
{
public:
    void ayarla(double hz, double hiz, bool yuksek) noexcept
    {
        const double w = 2.0 * pi * (hz / hiz);
        const double cw = std::cos(w);
        const double sw = std::sin(w);
        for (int i = 0; i < 4; ++i) {
            const double alpha = sw * std::sinh(0.5 / qlar[i]);
            const double a0 = 1.0 + alpha;
            const double b1 = yuksek ? -1.0 - cw : 1.0 - cw;
            const double b0 = yuksek ? -0.5 * b1 : 0.5 * b1;
            auto& b = mB[i];
            b.fNumerCoeffs[Biquad::B0] = b0 / a0;
            b.fNumerCoeffs[Biquad::B1] = b1 / a0;
            b.fNumerCoeffs[Biquad::B2] = b0 / a0;
            b.fDenomCoeffs[Biquad::A1] = -2.0 * cw / a0;
            b.fDenomCoeffs[Biquad::A2] = (1.0 - alpha) / a0;
        }
    }

    void sifirla() noexcept
    {
        for (auto& b : mB) {
            b.Reset();
        }
    }

    float isle(float x) noexcept
    {
        for (auto& b : mB) {
            x = b.ProcessOne(x);
        }
        return x;
    }

private:
    Biquad mB[4];
};

struct Katsayi
{
    double esik = 0;
    double logTaban = 0;
    double taban = 1;
    double dusme = 0;
    int onBakis = 1;
    int tutma = 0;
    double cikar = 0;
    double carp = 1;
};

class Zarf
{
public:
    void kur(std::size_t boy) { mAcik.assign(boy, 0); }

    void sifirla(double taban) noexcept
    {
        std::fill(mAcik.begin(), mAcik.end(), static_cast<unsigned char>(0));
        mSonAsim = yok;
        mSonraki = 0;
        mSonOkunan = 0;
        mDeger = taban;
    }

    void yaz(std::int64_t n, float seviye, const Katsayi& k) noexcept
    {
        if (seviye >= k.esik) {
            mSonAsim = n;
        }
        mAcik[static_cast<std::size_t>(n) % mAcik.size()] = mSonAsim != yok && n - mSonAsim <= k.tutma ? 1 : 0;
    }

    double oku(std::int64_t t, std::int64_t son, const Katsayi& k) noexcept
    {
        mSonraki = t < mSonOkunan ? t : std::max(mSonraki, t);
        mSonOkunan = t;
        while (mSonraki <= son && !mAcik[static_cast<std::size_t>(mSonraki) % mAcik.size()]) {
            ++mSonraki;
        }
        const std::int64_t uzaklik = mSonraki - t;
        if (uzaklik == 0 && mSonraki <= son) {
            mDeger = 1.0;
        } else {
            mDeger = std::max(mDeger * k.dusme, k.taban);
            if (mSonraki <= son && uzaklik < k.onBakis) {
                mDeger = std::max(mDeger, std::exp(k.logTaban * static_cast<double>(uzaklik) / k.onBakis));
            }
        }
        return (std::min(mDeger, 1.0) - k.cikar) * k.carp;
    }

private:
    static constexpr std::int64_t yok = -1;
    std::vector<unsigned char> mAcik;
    std::int64_t mSonAsim = yok;
    std::int64_t mSonraki = 0;
    std::int64_t mSonOkunan = 0;
    double mDeger = 1;
};

class Kapi final : public Canli, public OlcerKaynagi
{
public:
    explicit Kapi(const Baglam& b)
        : mB(b), mKanal(static_cast<std::size_t>(b.kanal)), mZarf(mKanal), mYuksek(mKanal), mAlcak(mKanal)
    {
        const auto boy = static_cast<std::size_t>(ornege(encokAtakMs, b.hiz) + 2);
        mHalka.assign(mKanal, std::vector<float>(boy));
        for (auto& z : mZarf) {
            z.kur(boy);
        }
    }

    void planla(const std::vector<double>& d) override
    {
        mGecikme.store(onBakis(d[ATAK]));
        mKuyruk.store(d[FREKANS] * 1000.0 > enazFrekans ? static_cast<std::int64_t>(mB.hiz * kuyrukSn) : 0);
    }

    void ayarla(int sira, double deger) noexcept override
    {
        mDeger[sira] = deger;
        const double seviye = mDeger[AZALTMA];
        auto& k = mK;
        k.taban = std::max(dogrusal(seviye), 0.00001);
        k.logTaban = std::log(k.taban);
        k.esik = dogrusal(mDeger[ESIK]);
        k.onBakis = onBakis(mDeger[ATAK]);
        k.tutma = ornege(mDeger[TUTMA], mB.hiz);
        k.dusme = std::exp(k.logTaban / (mDeger[BIRAKMA] / 1000.0 * mB.hiz));
        k.cikar = seviye > -96 ? 0.0 : k.taban;
        k.carp = 1.0 / (1.0 - k.cikar);
        if (sira == FREKANS) {
            frekansKur();
        }
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        const auto boy = static_cast<std::int64_t>(mHalka[0].size());
        const bool bagli = mDeger[BAG] < 0.5;
        const std::size_t zarfSayisi = bagli ? 1 : mKanal;
        double enaz = 1;
        double enBuyukGiris = 0;
        double enBuyukCikis = 0;
        for (int i = 0; i < kare; ++i) {
            const std::int64_t n = mSayac++;
            const std::int64_t t = n - mK.onBakis;
            const auto yaz = static_cast<std::size_t>(n % boy);
            float ortak = 0;
            for (std::size_t c = 0; c < mKanal; ++c) {
                const float x = giris[c][i];
                mHalka[c][yaz] = x;
                ortak = std::max(ortak, std::abs(x));
            }
            for (std::size_t z = 0; z < mKanal; ++z) {
                mZarf[z].yaz(n, bagli ? ortak : std::abs(giris[z][i]), mK);
            }
            if (t < 0) {
                for (std::size_t c = 0; c < mKanal; ++c) {
                    cikis[c][i] = 0;
                }
                continue;
            }
            double kazanc = 1;
            const auto oku = static_cast<std::size_t>(t % boy);
            for (std::size_t c = 0; c < mKanal; ++c) {
                if (c < zarfSayisi) {
                    kazanc = mZarf[c].oku(t, n, mK);
                    enaz = std::min(enaz, kazanc);
                }
                const float x = mHalka[c][oku];
                const float y = mBant ? static_cast<float>(mYuksek[c].isle(x) * kazanc) + mAlcak[c].isle(x)
                                : static_cast<float>(x * kazanc);
                cikis[c][i] = y;
                enBuyukGiris = std::max<double>(enBuyukGiris, std::abs(x));
                enBuyukCikis = std::max<double>(enBuyukCikis, std::abs(y));
            }
        }
        const float azaltma = olcerDb(enaz);
        mOlcer.yaz({ azaltma, azaltma, olcerDb(enBuyukGiris), olcerDb(enBuyukCikis) });
    }

    void sifirla() override
    {
        for (auto& h : mHalka) {
            std::fill(h.begin(), h.end(), 0.0f);
        }
        for (auto& z : mZarf) {
            z.sifirla(mK.taban);
        }
        mSayac = 0;
        mBant = false;
        frekansKur();
        mOlcer.sifirla();
    }

    int gecikme() const noexcept override { return mGecikme.load(); }
    std::int64_t kuyruk() const noexcept override { return mKuyruk.load(); }
    Olcum olcumAl() noexcept override { return mOlcer.al(); }

private:
    int onBakis(double atakMs) const noexcept { return std::max(1, ornege(atakMs, mB.hiz)); }

    void frekansKur() noexcept
    {
        const double hz = std::min(mDeger[FREKANS] * 1000.0, mB.hiz * 0.45);
        const bool acik = hz > enazFrekans;
        for (std::size_t c = 0; c < mKanal && acik; ++c) {
            mYuksek[c].ayarla(hz, mB.hiz, true);
            mAlcak[c].ayarla(0.91 * hz, mB.hiz, false);
            if (!mBant) {
                mYuksek[c].sifirla();
                mAlcak[c].sifirla();
            }
        }
        mBant = acik;
    }

    Baglam mB;
    std::size_t mKanal;
    double mDeger[7] { 0, -40, 0, -24, 10, 50, 100 };
    Katsayi mK;
    std::vector<std::vector<float>> mHalka;
    std::vector<Zarf> mZarf;
    std::vector<SekizKutup> mYuksek;
    std::vector<SekizKutup> mAlcak;
    bool mBant = false;
    std::int64_t mSayac = 0;
    std::atomic<int> mGecikme { 1 };
    std::atomic<std::int64_t> mKuyruk { 0 };
    OlcerDeposu mOlcer;
};

class EsikOner final : public Parca
{
public:
    explicit EsikOner(const Baglam& b) : mB(b) {}

    int isle(const Ses& ses, const std::vector<double>&, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        const auto n = std::min<std::int64_t>(ses.son - ses.bas, static_cast<std::int64_t>(mB.hiz / 2.0));
        float tepe = 0;
        for (const auto& k : ses.kanallar) {
            for (std::int64_t i = 0; i < n; ++i) {
                tepe = std::max(tepe, std::abs(k[static_cast<std::size_t>(ses.bas + i)]));
            }
        }
        if (!ilerleme.bildir(1.0)) {
            return EFEKT_IPTAL;
        }
        const double db = olcerDb(tepe);
        sonuc.olcumler["tepe"] = db;
        sonuc.olcumler["onerilen-esik"] = std::clamp(std::round(db + 1.0), -96.0, -6.0);
        sonuc.olcumler["bakilan-sure"] = static_cast<double>(n) / mB.hiz;
        return EFEKT_TAMAM;
    }

private:
    Baglam mB;
};

Tanim kapi()
{
    Tanim t;
    t.kimlik = "gurultu-kapisi";
    t.ad = "Gürültü kapısı";
    t.grup = "Dengele";
    t.kaynak = "Audacity 4.0.2 noisegate.ny (Steve Daulton), nyquist.lsp, dspprims.lsp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { secim("bag", "Kanal bağı", baglar, 0), sayi("esik", "Eşik", "dB", -96, -6, -40),
                       sayi("frekans", "Yalnız şunun üstünü kapat", "kHz", 0, 10, 0),
                       sayi("azaltma", "Kapalıyken azaltma", "dB", -100, 0, -24), sayi("atak", "Atak", "ms", 1, 1000, 10),
                       sayi("tutma", "Tutma", "ms", 0, 2000, 50), sayi("birakma", "Bırakma", "ms", 10, 4000, 100) };
    t.canli = [](const Baglam& b) { return std::make_unique<Kapi>(b); };
    return t;
}

Tanim esikOner()
{
    Tanim t;
    t.kimlik = "kapi-esigi-oner";
    t.ad = "Kapı eşiği öner";
    t.grup = "Ölç";
    t.kaynak = "Audacity 4.0.2 noisegate.ny (Analyze Noise Level)";
    t.lisans = "GPL-2.0-or-later";
    t.parca = [](const Baglam& b) { return std::make_unique<EsikOner>(b); };
    t.ekYetenek = EFEKT_YETENEK_COZUMLER;
    return t;
}

EFEKT_KAYDET(kapi);
EFEKT_KAYDET(esikOner);
}
