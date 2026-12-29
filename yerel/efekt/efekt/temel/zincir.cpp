#include "koru.h"

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstring>
#include <new>
#include <stdexcept>

#include <immintrin.h>

using namespace resona::efekt;

namespace {
constexpr int encokSes = 4;
constexpr double gecisSn = 0.02;
constexpr double gecmisSn = 0.4;
constexpr double enazKuyrukSn = 0.25;
constexpr int yetismeKati = 8;
constexpr double pi = 3.14159265358979323846;

enum Durum : int { bosta, hazir, calan, sonen, kisilan };

using Tampon = std::vector<std::vector<float>>;

void tamponKur(Tampon& t, std::vector<float*>& uc, int kanal, int kare)
{
    t.assign(static_cast<std::size_t>(kanal), std::vector<float>(static_cast<std::size_t>(kare)));
    uc.clear();
    for (auto& k : t) {
        uc.push_back(k.data());
    }
}

class SifirKipi
{
public:
    SifirKipi() noexcept : mEski(_mm_getcsr()) { _mm_setcsr(mEski | 0x8040u); }
    ~SifirKipi() { _mm_setcsr(mEski); }
    SifirKipi(const SifirKipi&) = delete;
    SifirKipi& operator=(const SifirKipi&) = delete;
private:
    unsigned mEski;
};

class Hat
{
public:
    void kur(int kanal, int encok)
    {
        mVeri.assign(static_cast<std::size_t>(kanal), std::vector<float>(static_cast<std::size_t>(encok)));
        mBoy = encok;
        mYer = 0;
    }

    void ayarla(int boy)
    {
        mBoy = boy;
        mYer = 0;
        for (auto& k : mVeri) {
            std::fill(k.begin(), k.end(), 0.0f);
        }
    }

    int boy() const noexcept { return mBoy; }

    void gecir(float* const* ses, int kare) noexcept
    {
        if (mBoy == 0) {
            return;
        }
        int son = mYer;
        for (std::size_t k = 0; k < mVeri.size(); ++k) {
            float* v = mVeri[k].data();
            int y = mYer;
            for (int i = 0; i < kare; ++i) {
                std::swap(v[y], ses[k][i]);
                y = y + 1 == mBoy ? 0 : y + 1;
            }
            son = y;
        }
        mYer = son;
    }

private:
    std::vector<std::vector<float>> mVeri;
    int mBoy = 0;
    int mYer = 0;
};

class Gecmis
{
public:
    void kur(int kanal, int boy)
    {
        mVeri.assign(static_cast<std::size_t>(kanal), std::vector<float>(static_cast<std::size_t>(boy)));
        mBoy = boy;
        mYazilan = 0;
    }

    void bosalt() noexcept { mYazilan = 0; }
    std::int64_t yazilan() const noexcept { return mYazilan; }

    void yaz(const float* const* ses, int kare) noexcept
    {
        const std::int64_t yer = mYazilan % mBoy;
        const std::int64_t ilk = std::min<std::int64_t>(kare, mBoy - yer);
        for (std::size_t k = 0; k < mVeri.size(); ++k) {
            std::copy(ses[k], ses[k] + ilk, mVeri[k].data() + yer);
            std::copy(ses[k] + ilk, ses[k] + kare, mVeri[k].data());
        }
        mYazilan += kare;
    }

    void oku(std::int64_t geri, float* const* ses, int kare) const noexcept
    {
        const std::int64_t yer = (mYazilan - geri) % mBoy;
        const std::int64_t ilk = std::min<std::int64_t>(kare, mBoy - yer);
        for (std::size_t k = 0; k < mVeri.size(); ++k) {
            const float* v = mVeri[k].data();
            std::copy(v + yer, v + yer + ilk, ses[k]);
            std::copy(v, v + (kare - ilk), ses[k] + ilk);
        }
    }

private:
    std::vector<std::vector<float>> mVeri;
    std::int64_t mBoy = 1;
    std::int64_t mYazilan = 0;
};

struct OrnekSil
{
    void operator()(efekt_ornek* o) const { efekt_sil(o); }
};

struct Seslendiren
{
    std::unique_ptr<efekt_ornek, OrnekSil> ornek;
    bool kuru = false;
    Hat pay;
    std::atomic<int> durum { bosta };
    std::int64_t kalan = 0;
    std::int64_t geride = 0;
    int kisma = 0;
};

struct Ortam
{
    double hiz;
    int kanal;
    int encok;
    int gecisKare;
    const float* yukselen;
    float* const* giris;
    float* const* cikis;
    float* const* atilan;
    float* const* eski;
};

class Dugum
{
public:
    Dugum(const Tanim& t, const efekt_dugum& d, const Ortam& o, int oncekiGecikme)
        : mTanim(t), mO(o), mDenetimli((t.ekYetenek & EFEKT_YETENEK_DENETIM_KANALI) != 0),
          mKanal(o.kanal + (mDenetimli ? 1 : 0))
    {
        for (std::size_t i = 0; i < t.parametreler.size(); ++i) {
            const bool verildi = d.degerler && static_cast<int>(i) < d.deger_sayisi;
            mIstenen.push_back(verildi ? sinirla(t.parametreler[i], d.degerler[i]) : t.parametreler[i].varsayilan);
        }
        mIstenenEtkin = d.etkin != 0;
        mKarisim.store(static_cast<float>(std::clamp(d.karisim, 0.0, 1.0)));
        mKarisimEski = mKarisimYeni = mKarisim.load();
        auto& s = mSesler[0];
        doldur(s);
        mGecikme = efekt_gecikme(s.ornek.get());
        for (auto& v : mSesler) {
            v.pay.kur(o.kanal, mGecikme);
        }
        mKuruHat.kur(o.kanal, mGecikme);
        if (t.gecis == Gecis::durumlu) {
            mGecmisBoy = static_cast<std::int64_t>(gecmisSn * o.hiz) + mGecikme;
            mGecmis.kur(mKanal, static_cast<int>(mGecmisBoy) + o.encok);
        }
        if (mDenetimli) {
            mDenetimHatti.kur(1, oncekiGecikme);
            mDenetim.resize(static_cast<std::size_t>(o.encok));
        }
        yerlestir(s);
        s.durum.store(calan);
        mGecerli = mIstenen;
        mGecerliEtkin = mIstenenEtkin;
    }

    int gecikme() const noexcept { return mGecikme; }

    std::int64_t kuyruk() const noexcept
    {
        const auto& s = mSesler[static_cast<std::size_t>(mCalan.load())];
        return s.kuru ? 0 : efekt_kuyruk(s.ornek.get());
    }

    bool parametreVar(int sira) const noexcept { return sira >= 0 && sira < static_cast<int>(mIstenen.size()); }

    void iste(int sira, double deger)
    {
        const double d = sinirla(mTanim.parametreler[static_cast<std::size_t>(sira)], deger);
        auto& h = mIstenen[static_cast<std::size_t>(sira)];
        mBekleyen = mBekleyen || h != d;
        h = d;
    }

    void etkinIste(bool etkin)
    {
        mBekleyen = mBekleyen || mIstenenEtkin != etkin;
        mIstenenEtkin = etkin;
    }

    void karisimIste(double k) noexcept { mKarisim.store(static_cast<float>(std::clamp(k, 0.0, 1.0)), std::memory_order_relaxed); }

    int bakim()
    {
        if (!mBekleyen) {
            return mTakildi ? EFEKT_UYARI_GECIKME : EFEKT_TAMAM;
        }
        Seslendiren* bos = nullptr;
        for (auto& s : mSesler) {
            const int d = s.durum.load(std::memory_order_acquire);
            if (d == hazir) {
                return mTakildi ? EFEKT_UYARI_GECIKME : EFEKT_TAMAM;
            }
            if (d == bosta && (!bos || (!bos->ornek && s.ornek))) {
                bos = &s;
            }
        }
        if (!bos) {
            mYerAc.store(true, std::memory_order_release);
            return mTakildi ? EFEKT_UYARI_GECIKME : EFEKT_TAMAM;
        }
        doldur(*bos);
        mBekleyen = false;
        mTakildi = !bos->kuru && efekt_gecikme(bos->ornek.get()) > mGecikme;
        if (mTakildi) {
            return EFEKT_UYARI_GECIKME;
        }
        yerlestir(*bos);
        mGecerli = mIstenen;
        mGecerliEtkin = mIstenenEtkin;
        bos->durum.store(hazir, std::memory_order_release);
        return EFEKT_TAMAM;
    }

    int sifirla()
    {
        for (auto& s : mSesler) {
            s.durum.store(bosta);
        }
        auto& s = mSesler[0];
        doldur(s);
        mTakildi = !s.kuru && efekt_gecikme(s.ornek.get()) > mGecikme;
        if (mTakildi) {
            std::swap(mIstenen, mGecerli);
            std::swap(mIstenenEtkin, mGecerliEtkin);
            doldur(s);
            std::swap(mIstenen, mGecerli);
            std::swap(mIstenenEtkin, mGecerliEtkin);
        } else {
            mGecerli = mIstenen;
            mGecerliEtkin = mIstenenEtkin;
        }
        mBekleyen = false;
        yerlestir(s);
        mCalan.store(0);
        mGelen = -1;
        mRampa = 0;
        mYerAc.store(false);
        mGecmis.bosalt();
        mDenetimHatti.ayarla(mDenetimHatti.boy());
        mKuruHat.ayarla(mGecikme);
        mKarisimEski = mKarisimYeni = mKarisim.load();
        mKarisimYeri = 0;
        s.durum.store(calan);
        return mTakildi ? EFEKT_UYARI_GECIKME : EFEKT_TAMAM;
    }

    int olcer(efekt_olcer* o)
    {
        auto& s = mSesler[static_cast<std::size_t>(mCalan.load())];
        return s.kuru ? static_cast<int>(EFEKT_HATA_DESTEK_YOK) : efekt_olcer_oku(s.ornek.get(), o);
    }

    int isle(float* const* giris, float* const* cikis, const float* denetim, int kare) noexcept
    {
        mUyari = 0;
        std::array<float*, EFEKT_ENCOK_KANAL> g {};
        std::copy(giris, giris + mO.kanal, g.begin());
        if (mDenetimli) {
            float* d = mDenetim.data();
            if (denetim) {
                std::copy(denetim, denetim + kare, d);
            } else {
                std::fill(d, d + kare, 0.0f);
            }
            mDenetimHatti.gecir(&d, kare);
            g[static_cast<std::size_t>(mO.kanal)] = d;
        }
        if (mTanim.gecis == Gecis::dogrusal) {
            dogrusalIsle(g.data(), cikis, kare);
        } else {
            durumluIsle(g.data(), cikis, kare);
        }
        karistir(giris, cikis, kare);
        return mUyari;
    }

private:
    void karistir(float* const* kuru, float* const* cikis, int kare) noexcept
    {
        mKuruHat.gecir(kuru, kare);
        const float istenen = mKarisim.load(std::memory_order_relaxed);
        if (mKarisimEski == mKarisimYeni && istenen != mKarisimYeni) {
            mKarisimYeni = istenen;
            mKarisimYeri = 0;
        }
        if (mKarisimEski == 1.0f && mKarisimYeni == 1.0f) {
            return;
        }
        for (int k = 0; k < mO.kanal; ++k) {
            for (int j = 0; j < kare; ++j) {
                const float w = mO.yukselen[std::min(mKarisimYeri + j, mO.gecisKare)];
                const float o = mKarisimEski * (1.0f - w) + mKarisimYeni * w;
                cikis[k][j] = cikis[k][j] * o + kuru[k][j] * (1.0f - o);
            }
        }
        mKarisimYeri = std::min(mKarisimYeri + kare, mO.gecisKare);
        if (mKarisimYeri == mO.gecisKare) {
            mKarisimEski = mKarisimYeni;
        }
    }

    void doldur(Seslendiren& s)
    {
        if (!s.ornek) {
            int32_t h = 0;
            s.ornek.reset(efekt_olustur(mTanim.kimlik, mO.hiz, mKanal, mO.encok, &h));
            if (!s.ornek) {
                if (h == EFEKT_HATA_BELLEK) {
                    throw std::bad_alloc();
                }
                throw std::runtime_error(efekt_son_hata());
            }
        }
        s.kuru = !mIstenenEtkin;
        if (efekt_ayarla_toplu(s.ornek.get(), mIstenen.data(), static_cast<int>(mIstenen.size())) != EFEKT_TAMAM
            || efekt_sifirla(s.ornek.get()) != EFEKT_TAMAM) {
            throw std::runtime_error(efekt_son_hata());
        }
    }

    void yerlestir(Seslendiren& s)
    {
        s.pay.ayarla(mGecikme - (s.kuru ? 0 : efekt_gecikme(s.ornek.get())));
        s.kalan = 0;
        s.geride = 0;
        s.kisma = 0;
    }

    void kos(Seslendiren& s, const float* const* giris, float* const* cikis, int kare) noexcept
    {
        std::array<float*, EFEKT_ENCOK_KANAL> c {};
        std::copy(cikis, cikis + mO.kanal, c.begin());
        if (mDenetimli) {
            c[static_cast<std::size_t>(mO.kanal)] = mO.atilan[mO.kanal];
        }
        if (s.kuru) {
            for (int k = 0; k < mO.kanal; ++k) {
                std::memcpy(cikis[k], giris[k], static_cast<std::size_t>(kare) * sizeof(float));
            }
        } else {
            const int h = efekt_isle(s.ornek.get(), giris, c.data(), kare);
            if (h > 0) {
                mUyari |= h;
            }
        }
        s.pay.gecir(cikis, kare);
    }

    float artan(int i) const noexcept { return mO.yukselen[std::min(mRampa + i, mO.gecisKare)]; }

    int geleniBul() noexcept
    {
        for (int i = 0; i < encokSes; ++i) {
            if (mSesler[static_cast<std::size_t>(i)].durum.load(std::memory_order_acquire) == hazir) {
                mSesler[static_cast<std::size_t>(i)].durum.store(calan, std::memory_order_relaxed);
                return i;
            }
        }
        return -1;
    }

    void yerAc() noexcept
    {
        if (!mYerAc.exchange(false, std::memory_order_acquire)) {
            return;
        }
        Seslendiren* enAz = nullptr;
        for (auto& s : mSesler) {
            const int d = s.durum.load(std::memory_order_relaxed);
            if (d == bosta || d == kisilan) {
                return;
            }
            if (d == sonen && (!enAz || s.kalan < enAz->kalan)) {
                enAz = &s;
            }
        }
        if (enAz) {
            enAz->durum.store(kisilan, std::memory_order_relaxed);
            enAz->kisma = 0;
        }
    }

    void dogrusalIsle(const float* const* giris, float* const* cikis, int kare) noexcept
    {
        int calanSira = mCalan.load(std::memory_order_relaxed);
        if (mGelen < 0) {
            mGelen = geleniBul();
            mRampa = 0;
        }
        yerAc();
        bool ilk = true;
        for (int i = 0; i < encokSes; ++i) {
            auto& s = mSesler[static_cast<std::size_t>(i)];
            const int d = s.durum.load(std::memory_order_relaxed);
            if (d != calan && d != sonen && d != kisilan) {
                continue;
            }
            const float* const* g = giris;
            if (d != calan) {
                for (int k = 0; k < mO.kanal; ++k) {
                    std::fill(mO.giris[k], mO.giris[k] + kare, 0.0f);
                }
                g = mO.giris;
            } else if (mGelen >= 0) {
                for (int k = 0; k < mO.kanal; ++k) {
                    for (int j = 0; j < kare; ++j) {
                        const float w = artan(j);
                        mO.giris[k][j] = giris[k][j] * (i == mGelen ? w : 1.0f - w);
                    }
                }
                g = mO.giris;
            }
            float* const* c = ilk ? cikis : mO.eski;
            kos(s, g, c, kare);
            if (d == kisilan) {
                for (int k = 0; k < mO.kanal; ++k) {
                    for (int j = 0; j < kare; ++j) {
                        c[k][j] *= 1.0f - mO.yukselen[std::min(s.kisma + j, mO.gecisKare)];
                    }
                }
                s.kisma += kare;
            }
            if (!ilk) {
                for (int k = 0; k < mO.kanal; ++k) {
                    for (int j = 0; j < kare; ++j) {
                        cikis[k][j] += c[k][j];
                    }
                }
            }
            ilk = false;
            if (d == sonen) {
                s.kalan -= kare;
                if (s.kalan <= 0) {
                    s.durum.store(kisilan, std::memory_order_relaxed);
                    s.kisma = 0;
                }
            } else if (d == kisilan && s.kisma > mO.gecisKare) {
                s.durum.store(bosta, std::memory_order_release);
            }
        }
        if (mGelen >= 0) {
            mRampa += kare;
            if (mRampa >= mO.gecisKare) {
                auto& s = mSesler[static_cast<std::size_t>(calanSira)];
                s.kalan = mGecikme + (s.kuru ? 0
                                      : std::max(efekt_kuyruk(s.ornek.get()), static_cast<std::int64_t>(enazKuyrukSn * mO.hiz)));
                s.durum.store(sonen, std::memory_order_relaxed);
                mCalan.store(mGelen, std::memory_order_relaxed);
                mGelen = -1;
            }
        }
    }

    bool yetis(Seslendiren& s, int kare) noexcept
    {
        std::int64_t butce = static_cast<std::int64_t>(yetismeKati) * kare;
        while (s.geride > 0 && butce > 0) {
            const int n = static_cast<int>(std::min({ s.geride, butce, static_cast<std::int64_t>(mO.encok) }));
            mGecmis.oku(s.geride + kare, mO.giris, n);
            kos(s, mO.giris, mO.eski, n);
            s.geride -= n;
            butce -= n;
        }
        if (s.geride > 0) {
            s.geride += kare;
            return false;
        }
        return true;
    }

    void durumluIsle(const float* const* giris, float* const* cikis, int kare) noexcept
    {
        const std::int64_t onceki = mGecmis.yazilan();
        mGecmis.yaz(giris, kare);
        const int calanSira = mCalan.load(std::memory_order_relaxed);
        kos(mSesler[static_cast<std::size_t>(calanSira)], giris, cikis, kare);
        if (mGelen < 0) {
            mGelen = geleniBul();
            mRampa = 0;
            if (mGelen >= 0) {
                mSesler[static_cast<std::size_t>(mGelen)].geride = std::min(mGecmisBoy, onceki);
            }
        }
        if (mGelen < 0) {
            return;
        }
        auto& yeni = mSesler[static_cast<std::size_t>(mGelen)];
        if (!yetis(yeni, kare)) {
            return;
        }
        kos(yeni, giris, mO.eski, kare);
        for (int k = 0; k < mO.kanal; ++k) {
            for (int j = 0; j < kare; ++j) {
                const float w = artan(j);
                cikis[k][j] = cikis[k][j] * (1.0f - w) + mO.eski[k][j] * w;
            }
        }
        mRampa += kare;
        if (mRampa >= mO.gecisKare) {
            mCalan.store(mGelen, std::memory_order_relaxed);
            mGelen = -1;
            mSesler[static_cast<std::size_t>(calanSira)].durum.store(bosta, std::memory_order_release);
        }
    }

    const Tanim& mTanim;
    const Ortam& mO;
    bool mDenetimli;
    int mKanal;
    int mGecikme = 0;
    std::vector<double> mIstenen;
    std::vector<double> mGecerli;
    bool mIstenenEtkin = true;
    bool mGecerliEtkin = true;
    bool mBekleyen = false;
    bool mTakildi = false;
    std::array<Seslendiren, encokSes> mSesler;
    std::atomic<int> mCalan { 0 };
    std::atomic<bool> mYerAc { false };
    int mGelen = -1;
    int mRampa = 0;
    int mUyari = 0;
    std::int64_t mGecmisBoy = 0;
    Gecmis mGecmis;
    Hat mDenetimHatti;
    std::vector<float> mDenetim;
    Hat mKuruHat;
    std::atomic<float> mKarisim { 1.0f };
    float mKarisimEski = 1;
    float mKarisimYeni = 1;
    int mKarisimYeri = 0;
};
}

struct efekt_zincir
{
    Ortam ortam {};
    std::vector<float> yukselen;
    std::array<Tampon, 6> tampon;
    std::array<std::vector<float*>, 6> uc;
    std::vector<std::unique_ptr<Dugum>> dugumler;
    int gecikme = 0;
};

efekt_zincir* efekt_zincir_olustur(const efekt_dugum* dugumler, int32_t sayi, double hiz, int32_t kanal,
                                   int32_t encok_kare, int32_t* hata)
{
    std::unique_ptr<efekt_zincir> z;
    const int h = koru([&] {
        if (sayi < 0 || sayi > EFEKT_ENCOK_DUGUM || (sayi > 0 && !dugumler) || !(hiz >= EFEKT_ENAZ_HIZ && hiz <= EFEKT_ENCOK_HIZ)
            || kanal < 1 || kanal > EFEKT_ENCOK_KANAL || encok_kare < 1 || encok_kare > EFEKT_ENCOK_BLOK) {
            hataYaz("Hiz, kanal, blok boyu ya da dugum sayisi sinir disinda");
            return static_cast<int>(EFEKT_HATA_ARGUMAN);
        }
        z = std::make_unique<efekt_zincir>();
        for (std::size_t i = 0; i < z->tampon.size(); ++i) {
            tamponKur(z->tampon[i], z->uc[i], kanal + 1, encok_kare);
        }
        const int gecis = std::max(1, static_cast<int>(gecisSn * hiz));
        z->yukselen.resize(static_cast<std::size_t>(gecis) + 1);
        for (int i = 0; i < gecis; ++i) {
            z->yukselen[static_cast<std::size_t>(i)] = static_cast<float>(0.5 - 0.5 * std::cos(pi * (i + 0.5) / gecis));
        }
        z->yukselen.back() = 1.0f;
        z->ortam = { hiz, kanal, encok_kare, gecis, z->yukselen.data(), z->uc[2].data(), nullptr, z->uc[3].data(),
                     z->uc[4].data() };
        for (int i = 0; i < sayi; ++i) {
            const auto& d = dugumler[i];
            const Tanim* t = tanimBul(d.kimlik);
            if (!t) {
                hataYaz("Boyle bir efekt yok");
                return static_cast<int>(EFEKT_HATA_BULUNAMADI);
            }
            if (!t->canli) {
                hataYaz("Bu efekt canli calismaz");
                return static_cast<int>(EFEKT_HATA_DESTEK_YOK);
            }
            if (d.deger_sayisi < 0 || d.deger_sayisi > static_cast<int>(t->parametreler.size())
                || (d.deger_sayisi > 0 && !d.degerler) || std::isnan(d.karisim)
                || std::any_of(d.degerler, d.degerler + d.deger_sayisi, [](double x) { return std::isnan(x); })
                || ((t->ekYetenek & EFEKT_YETENEK_DENETIM_KANALI) && kanal == EFEKT_ENCOK_KANAL)) {
                hataYaz("Efekt ayarlari gecersiz");
                return static_cast<int>(EFEKT_HATA_ARGUMAN);
            }
            z->dugumler.push_back(std::make_unique<Dugum>(*t, d, z->ortam, z->gecikme));
            z->gecikme += z->dugumler.back()->gecikme();
        }
        return static_cast<int>(EFEKT_TAMAM);
    });
    if (hata) {
        *hata = h;
    }
    return h == EFEKT_TAMAM ? z.release() : nullptr;
}

void efekt_zincir_sil(efekt_zincir* z)
{
    delete z;
}

int32_t efekt_zincir_bakim(efekt_zincir* z)
{
    if (!z) {
        return EFEKT_HATA_ARGUMAN;
    }
    return koru([&] {
        int h = EFEKT_TAMAM;
        for (auto& d : z->dugumler) {
            h |= d->bakim();
        }
        return h;
    });
}

int32_t efekt_zincir_ayarla(efekt_zincir* z, int32_t dugum, int32_t sira, double deger)
{
    if (!z || dugum < 0 || dugum >= static_cast<int32_t>(z->dugumler.size()) || std::isnan(deger)
        || !z->dugumler[static_cast<std::size_t>(dugum)]->parametreVar(sira)) {
        return EFEKT_HATA_ARGUMAN;
    }
    z->dugumler[static_cast<std::size_t>(dugum)]->iste(sira, deger);
    return efekt_zincir_bakim(z);
}

int32_t efekt_zincir_ayarla_toplu(efekt_zincir* z, int32_t dugum, const double* degerler, int32_t sayi)
{
    if (!z || dugum < 0 || dugum >= static_cast<int32_t>(z->dugumler.size()) || sayi < 0 || (sayi > 0 && !degerler)
        || (sayi > 0 && !z->dugumler[static_cast<std::size_t>(dugum)]->parametreVar(sayi - 1))
        || std::any_of(degerler, degerler + sayi, [](double x) { return std::isnan(x); })) {
        return EFEKT_HATA_ARGUMAN;
    }
    for (int i = 0; i < sayi; ++i) {
        z->dugumler[static_cast<std::size_t>(dugum)]->iste(i, degerler[i]);
    }
    return efekt_zincir_bakim(z);
}

int32_t efekt_zincir_etkin(efekt_zincir* z, int32_t dugum, int32_t etkin)
{
    if (!z || dugum < 0 || dugum >= static_cast<int32_t>(z->dugumler.size())) {
        return EFEKT_HATA_ARGUMAN;
    }
    z->dugumler[static_cast<std::size_t>(dugum)]->etkinIste(etkin != 0);
    return efekt_zincir_bakim(z);
}

int32_t efekt_zincir_karisim(efekt_zincir* z, int32_t dugum, double karisim)
{
    if (!z || dugum < 0 || dugum >= static_cast<int32_t>(z->dugumler.size()) || std::isnan(karisim)) {
        return EFEKT_HATA_ARGUMAN;
    }
    z->dugumler[static_cast<std::size_t>(dugum)]->karisimIste(karisim);
    return EFEKT_TAMAM;
}

int32_t efekt_zincir_isle(efekt_zincir* z, const float* const* giris, const float* denetim, float* const* cikis,
                          int32_t kare)
{
    if (!z || kare < 0) {
        return EFEKT_HATA_ARGUMAN;
    }
    if (kare == 0) {
        return EFEKT_TAMAM;
    }
    if (!giris || !cikis) {
        return EFEKT_HATA_ARGUMAN;
    }
    const int kanal = z->ortam.kanal;
    for (int k = 0; k < kanal; ++k) {
        if (!giris[k] || !cikis[k]) {
            return EFEKT_HATA_ARGUMAN;
        }
    }
    const SifirKipi kip;
    int uyari = 0;
    for (int yer = 0; yer < kare; yer += z->ortam.encok) {
        const int n = std::min(z->ortam.encok, kare - yer);
        float* const* a = z->uc[0].data();
        float* const* b = z->uc[1].data();
        for (int k = 0; k < kanal; ++k) {
            for (int i = 0; i < n; ++i) {
                const float x = giris[k][yer + i];
                const bool saglam = std::isfinite(x);
                a[k][i] = saglam ? x : 0.0f;
                uyari |= saglam ? 0 : EFEKT_UYARI_BOZUK_GIRIS;
            }
        }
        if (denetim) {
            std::memcpy(z->uc[5][0], denetim + yer, static_cast<std::size_t>(n) * sizeof(float));
        }
        for (auto& d : z->dugumler) {
            uyari |= d->isle(a, b, denetim ? z->uc[5][0] : nullptr, n);
            std::swap(a, b);
        }
        for (int k = 0; k < kanal; ++k) {
            std::memcpy(cikis[k] + yer, a[k], static_cast<std::size_t>(n) * sizeof(float));
        }
    }
    return uyari;
}

int32_t efekt_zincir_gecikme(const efekt_zincir* z)
{
    return z ? z->gecikme : 0;
}

int64_t efekt_zincir_kuyruk(const efekt_zincir* z)
{
    std::int64_t t = 0;
    if (z) {
        for (const auto& d : z->dugumler) {
            t += d->kuyruk();
        }
    }
    return t;
}

int32_t efekt_zincir_sifirla(efekt_zincir* z)
{
    if (!z) {
        return EFEKT_HATA_ARGUMAN;
    }
    return koru([&] {
        int h = EFEKT_TAMAM;
        for (auto& d : z->dugumler) {
            h |= d->sifirla();
        }
        return h;
    });
}

int32_t efekt_zincir_olcer_oku(efekt_zincir* z, int32_t dugum, efekt_olcer* olcer)
{
    if (!z || !olcer || dugum < 0 || dugum >= static_cast<int32_t>(z->dugumler.size())) {
        return EFEKT_HATA_ARGUMAN;
    }
    return z->dugumler[static_cast<std::size_t>(dugum)]->olcer(olcer);
}
