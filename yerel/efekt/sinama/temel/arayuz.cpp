#include "../sinama.h"

#include <algorithm>
#include <atomic>
#include <cstring>
#include <limits>
#include <stdexcept>
#include <thread>

#include "efekt/temel/cekirdek.h"
#include "efekt/temel/devir.h"

using namespace sinama;
using namespace resona::efekt;

namespace {
class Geciken final : public Canli
{
public:
    explicit Geciken(const Baglam& b) : mKanal(b.kanal) { sifirla(); }
    void isle(const float* const* g, float* const* c, int n) noexcept override
    {
        for (int k = 0; k < mKanal; ++k) {
            auto& h = mHat[static_cast<std::size_t>(k)];
            std::size_t y = mYer;
            for (int i = 0; i < n; ++i) {
                c[k][i] = h[y];
                h[y] = g[k][i];
                y = (y + 1) % h.size();
            }
        }
        mYer = (mYer + static_cast<std::size_t>(n)) % 100;
    }
    void sifirla() override
    {
        mHat.assign(static_cast<std::size_t>(mKanal), std::vector<float>(100));
        mYer = 0;
    }
    int gecikme() const noexcept override { return 100; }
    std::int64_t kuyruk() const noexcept override { return 50; }
private:
    int mKanal;
    std::size_t mYer = 0;
    std::vector<std::vector<float>> mHat;
};

class Bozan final : public Canli
{
public:
    explicit Bozan(const Baglam& b) : mKanal(b.kanal) {}
    void isle(const float* const*, float* const* c, int n) noexcept override
    {
        for (int k = 0; k < mKanal; ++k) {
            std::fill(c[k], c[k] + n, std::numeric_limits<float>::quiet_NaN());
        }
    }
    void sifirla() override {}
private:
    int mKanal;
};

class Ogrenen final : public Parca
{
public:
    int ogren(const Ses& s, const std::vector<double>&, Ilerleme& il) override
    {
        float t = 0;
        for (std::int64_t i = s.bas; i < s.son; ++i) {
            t = std::max(t, std::abs(s.kanallar[0][static_cast<std::size_t>(i)]));
        }
        if (!il.bildir(1)) {
            return EFEKT_IPTAL;
        }
        mTepe = t;
        mVar = true;
        return EFEKT_TAMAM;
    }
    std::vector<std::uint8_t> profil() const override
    {
        std::vector<std::uint8_t> v(mVar ? sizeof mTepe : 0);
        std::memcpy(v.data(), &mTepe, v.size());
        return v;
    }
    int profil(const std::uint8_t* v, std::size_t n) override
    {
        if (n != sizeof mTepe) {
            return EFEKT_HATA_ARGUMAN;
        }
        std::memcpy(&mTepe, v, n);
        mVar = true;
        return EFEKT_TAMAM;
    }
    int isle(const Ses& s, const std::vector<double>& d, Ilerleme& il, Sonuc& c) override
    {
        if (!mVar) {
            return EFEKT_HATA_PROFIL_YOK;
        }
        if (d[0] > 0.5) {
            throw std::runtime_error("bilerek");
        }
        for (int i = 1; i <= 10; ++i) {
            if (!il.bildir(i / 10.0)) {
                return EFEKT_IPTAL;
            }
        }
        c.kanallar.assign(s.kanallar.size(), { mTepe, mTepe });
        c.kanallar[0].push_back(mTepe);
        c.araliklar = { { 3, 9, "bir" } };
        c.olcumler["tepe"] = mTepe;
        return EFEKT_TAMAM;
    }
private:
    float mTepe = 0;
    bool mVar = false;
};

Tanim temelTanim(const char* kimlik)
{
    Tanim t {};
    t.kimlik = kimlik;
    t.ad = "Sınama";
    t.grup = "Sınama";
    t.kaynak = "Resona";
    t.lisans = "GPL-3.0-only";
    return t;
}

Tanim geciken()
{
    auto t = temelTanim("sinama-geciken");
    t.canli = [](const Baglam& b) { return std::make_unique<Geciken>(b); };
    return t;
}

Tanim bozan()
{
    auto t = temelTanim("sinama-bozan");
    t.canli = [](const Baglam& b) { return std::make_unique<Bozan>(b); };
    return t;
}

Tanim ogrenen()
{
    auto t = temelTanim("sinama-ogrenen");
    t.parametreler = { acKapa("firlat", "Fırlat", false) };
    t.parca = [](const Baglam&) { return std::make_unique<Ogrenen>(); };
    t.ekYetenek = EFEKT_YETENEK_OGRENIR | EFEKT_YETENEK_COZUMLER | EFEKT_YETENEK_BOY_DEGISTIRIR;
    return t;
}

EFEKT_KAYDET(geciken);
EFEKT_KAYDET(bozan);
EFEKT_KAYDET(ogrenen);
}

SINAMA("temel: parca islemi gecikmeyi telafi eder")
{
    Ornek o("sinama-geciken", 48000, 2, 64);
    const auto g = gurultu(2, 9001, 0.5f);
    BEKLE(birebir(parcaKos(o, g).ses, g));
    BEKLE(birebir(parcaKos(o, g, 100, 5000).ses, g));
}

SINAMA("temel: canli gecikme ve bosaltma")
{
    Ornek o("sinama-geciken", 48000, 1, 64);
    const auto g = gurultu(1, 1000, 0.5f);
    auto c = canliKos(o, g, 77);
    BEKLE(efekt_gecikme(o) == 100 && efekt_kuyruk(o) == 50);
    Korumali y(1, 60, 9.0f);
    int n = 0;
    while ((n = efekt_bosalt(o, y.yaz(), 60)) > 0) {
        const auto p = y.al()[0];
        c[0].insert(c[0].end(), p.begin(), p.begin() + n);
    }
    BEKLE(c[0].size() == 1150);
    BEKLE(std::equal(g[0].begin(), g[0].end(), c[0].begin() + 100));
}

SINAMA("temel: bozuk cikis sifirlanir ve bildirilir")
{
    Ornek o("sinama-bozan", 48000, 2, 64);
    int uyari = 0;
    const auto c = canliKos(o, gurultu(2, 100, 0.5f), 64, &uyari);
    BEKLE(uyari == EFEKT_UYARI_BOZUK_CIKIS);
    BEKLE(birebir(c, Kanallar(2, std::vector<float>(100))));
    BEKLE(parcaKos(o, gurultu(2, 100, 0.5f)).kod == EFEKT_UYARI_BOZUK_CIKIS);
}

SINAMA("temel: ogrenme, profil, aralik, olcum, hata")
{
    Ornek o("sinama-ogrenen", 48000, 2, 64);
    const auto g = Kanallar(2, { 0.1f, -0.7f, 0.2f });
    BEKLE(parcaKos(o, g).kod == EFEKT_HATA_PROFIL_YOK);
    BEKLE(efekt_isle(o, nullptr, nullptr, 1) == EFEKT_HATA_DESTEK_YOK);
    BEKLE(efekt_profil_al(o, nullptr, 0) == 0);
    Korumali k(g);
    const efekt_parca p { k.oku(), 3, 0, 0 };
    BEKLE(efekt_ogren(o, &p, [](void*, double) { return 0; }, nullptr) == EFEKT_IPTAL);
    BEKLE(efekt_ogren(o, &p, nullptr, nullptr) == EFEKT_TAMAM);
    std::uint8_t profil[4] {};
    BEKLE(efekt_profil_al(o, profil, 4) == 4);
    Ornek b("sinama-ogrenen", 48000, 2, 64);
    BEKLE(efekt_profil_ver(b, profil, 3) == EFEKT_HATA_ARGUMAN);
    BEKLE(efekt_profil_ver(b, profil, 4) == EFEKT_TAMAM);

    std::vector<double> oranlar;
    efekt_sonuc* s = nullptr;
    const auto topla = [](void* v, double x) { static_cast<std::vector<double>*>(v)->push_back(x); return 1; };
    BEKLE(efekt_parca_isle(b, &p, topla, &oranlar, &s) == EFEKT_TAMAM);
    BEKLE(oranlar.size() == 11 && std::is_sorted(oranlar.begin(), oranlar.end()) && oranlar.back() == 1.0);
    BEKLE(efekt_sonuc_kare(s) == 3 && efekt_sonuc_kanal(s) == 2);
    BEKLE(efekt_sonuc_veri(s, 1)[1] == 0.7f && efekt_sonuc_veri(s, 1)[2] == 0.0f);
    efekt_aralik a {};
    BEKLE(efekt_sonuc_aralik(s, 0, &a) == EFEKT_TAMAM && a.bas == 3 && a.son == 9 && !std::strcmp(a.etiket, "bir"));
    BEKLE(efekt_sonuc_aralik(s, 1, &a) == EFEKT_HATA_ARGUMAN);
    double tepe = 0;
    BEKLE(efekt_sonuc_olcum(s, "tepe", &tepe) == EFEKT_TAMAM && std::abs(tepe - 0.7) < 1e-6);
    BEKLE(efekt_sonuc_olcum(s, "yok", &tepe) == EFEKT_HATA_BULUNAMADI);
    efekt_sonuc_sil(s);

    int sayac = 0;
    const auto yarida = [](void* v, double) { return ++*static_cast<int*>(v) < 5 ? 1 : 0; };
    BEKLE(parcaKos(b, g, 0, 0, yarida, &sayac).kod == EFEKT_IPTAL && sayac == 5);
    efekt_ayarla(b, "firlat", 1);
    BEKLE(parcaKos(b, g).kod == EFEKT_HATA_ISLEM && !std::strcmp(efekt_son_hata(), "bilerek"));
}

SINAMA("temel: devir tutarli deger tasir")
{
    struct Iki { long long a = 0; long long b = 0; };
    Devir<Iki> d;
    std::atomic<bool> bitti { false };
    std::thread yazan([&] {
        for (long long i = 1; i <= 200000; ++i) {
            auto& x = d.yazilacak();
            x.a = i;
            x.b = -i;
            d.yayinla();
        }
        bitti = true;
    });
    bool saglam = true;
    long long son = 0;
    while (!bitti) {
        if (d.al()) {
            saglam = saglam && d.gecerli().a == -d.gecerli().b && d.gecerli().a > son;
            son = d.gecerli().a;
        }
    }
    yazan.join();
    d.al();
    BEKLE(saglam);
    BEKLE(d.gecerli().a == 200000);
}

SINAMA("temel: calarken baska is parcacigindan ayar")
{
    for (const char* kimlik : { "kazanc", "suzgec" }) {
        Ornek o(kimlik, 48000, 2, 256);
        std::atomic<bool> dur { false };
        std::thread ayarlayan([&] {
            for (int i = 0; !dur; ++i) {
                efekt_ayarla_sira(o, 0, i % 7);
                efekt_ayarla(o, "frekans", 100 + i % 5000);
            }
        });
        const auto c = canliKos(o, gurultu(2, 200000, 0.3f), 256);
        dur = true;
        ayarlayan.join();
        BEKLE(std::all_of(c[0].begin(), c[0].end(), [](float x) { return std::isfinite(x) && std::abs(x) < 50; }));
    }
}
