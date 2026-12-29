#include "cekirdek.h"

#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstring>
#include <exception>
#include <mutex>
#include <stdexcept>
#include <new>

#include "koru.h"
#include "olcer.h"

#include "au3-fft/FFT.h"

using namespace resona::efekt;

namespace resona::efekt {
namespace {
const Kayit* sBas = nullptr;
thread_local std::string tHata;

struct Defter
{
    std::vector<std::unique_ptr<Tanim>> tanimlar;
    std::vector<efekt_tanim> c;
    int hata = 0;

    Defter()
    {
        const float bos[8] {};
        float gercek[8];
        float sanal[8];
        FFT(8, false, bos, nullptr, gercek, sanal);
        for (const Kayit* k = sBas; k; k = k->sonraki) {
            auto t = std::make_unique<Tanim>(k->yap());
            if (gecerli(*t)) {
                tanimlar.push_back(std::move(t));
            } else {
                ++hata;
            }
        }
        std::sort(tanimlar.begin(), tanimlar.end(), [](const auto& a, const auto& b) {
            return std::strcmp(a->kimlik, b->kimlik) < 0;
        });
        for (std::size_t i = 1; i < tanimlar.size();) {
            if (std::strcmp(tanimlar[i - 1]->kimlik, tanimlar[i]->kimlik) == 0) {
                tanimlar.erase(tanimlar.begin() + static_cast<std::ptrdiff_t>(i));
                ++hata;
            } else {
                ++i;
            }
        }
        for (const auto& t : tanimlar) {
            const std::uint32_t y = (t->canli ? EFEKT_YETENEK_CANLI : 0u) | EFEKT_YETENEK_PARCA | t->ekYetenek;
            c.push_back({ t->kimlik, t->ad, t->grup, t->kaynak, t->lisans, y,
                          static_cast<std::int32_t>(t->parametreler.size()), t->parametreler.data() });
        }
    }

    static bool gecerli(const Tanim& t)
    {
        if (!t.kimlik || !*t.kimlik || !t.ad || !t.grup || !t.kaynak || !t.lisans || (!t.canli && !t.parca)) {
            return false;
        }
        for (std::size_t i = 0; i < t.parametreler.size(); ++i) {
            const auto& p = t.parametreler[i];
            if (!p.kimlik || !p.ad || !p.birim || !(p.enaz <= p.varsayilan) || !(p.varsayilan <= p.encok)
                || !std::isfinite(p.enaz) || !std::isfinite(p.encok)
                || (p.tur == EFEKT_PARAMETRE_SECIM && !p.secenekler)) {
                return false;
            }
            for (std::size_t j = 0; j < i; ++j) {
                if (std::strcmp(t.parametreler[j].kimlik, p.kimlik) == 0) {
                    return false;
                }
            }
        }
        return true;
    }
};

const Defter& defter()
{
    static const Defter d;
    return d;
}

float temizle(float x, bool& bozuk)
{
    if (!std::isfinite(x)) {
        bozuk = true;
        return 0.0f;
    }
    if (std::abs(x) > 1.0e6f) {
        bozuk = true;
        return x > 0 ? 1.0e6f : -1.0e6f;
    }
    return x;
}

bool ortusur(const float* a, const float* b, std::int64_t n)
{
    const auto x = reinterpret_cast<std::uintptr_t>(a);
    const auto y = reinterpret_cast<std::uintptr_t>(b);
    const auto m = static_cast<std::uintptr_t>(n) * sizeof(float);
    return x < y + m && y < x + m;
}
}

Kayit::Kayit(Tanim (*y)()) noexcept : yap(y), sonraki(sBas)
{
    sBas = this;
}

const Tanim* tanimBul(const char* kimlik)
{
    if (!kimlik) {
        return nullptr;
    }
    for (const auto& t : defter().tanimlar) {
        if (std::strcmp(t->kimlik, kimlik) == 0) {
            return t.get();
        }
    }
    return nullptr;
}

double sinirla(const efekt_parametre& p, double deger)
{
    const double d = std::clamp(deger, p.enaz, p.encok);
    return p.tur == EFEKT_PARAMETRE_SAYI ? d : std::round(d);
}

void hataYaz(std::string s)
{
    tHata = std::move(s);
}

bool Ilerleme::bildir(double oran)
{
    if (!mIptal && mF && mF(mKullanici, std::isfinite(oran) ? std::clamp(oran, 0.0, 1.0) : 0.0) == 0) {
        mIptal = true;
    }
    return !mIptal;
}
}

struct efekt_ornek
{
    const Tanim* tanim = nullptr;
    Baglam baglam {};
    std::unique_ptr<Canli> canli;
    std::unique_ptr<Parca> parca;
    std::unique_ptr<std::atomic<double>[]> hedef;
    std::vector<double> uygulanan;
    std::vector<std::vector<float>> giris;
    std::vector<std::vector<float>> cikis;
    std::vector<const float*> girisUc;
    std::vector<float*> cikisUc;
    std::int64_t bosaltKalan = -1;
    std::mutex planKilidi;

    void parametreUygula(bool hepsi) noexcept
    {
        for (std::size_t i = 0; i < uygulanan.size(); ++i) {
            const double d = hedef[i].load(std::memory_order_relaxed);
            if (hepsi || d != uygulanan[i]) {
                uygulanan[i] = d;
                canli->ayarla(static_cast<int>(i), d);
            }
        }
    }

    int blok(const float* const* g, float* const* c, int yer, int n) noexcept
    {
        bool bozukGiris = false;
        bool bozukCikis = false;
        for (int k = 0; k < baglam.kanal; ++k) {
            float* h = giris[static_cast<std::size_t>(k)].data();
            if (g) {
                for (int i = 0; i < n; ++i) {
                    h[i] = temizle(g[k][yer + i], bozukGiris);
                }
            } else {
                std::fill(h, h + n, 0.0f);
            }
        }
        canli->isle(girisUc.data(), cikisUc.data(), n);
        for (int k = 0; k < baglam.kanal; ++k) {
            const float* h = cikis[static_cast<std::size_t>(k)].data();
            for (int i = 0; i < n; ++i) {
                const bool saglam = std::isfinite(h[i]);
                bozukCikis = bozukCikis || !saglam;
                c[k][yer + i] = saglam ? h[i] : 0.0f;
            }
        }
        return (bozukGiris ? EFEKT_UYARI_BOZUK_GIRIS : 0) | (bozukCikis ? EFEKT_UYARI_BOZUK_CIKIS : 0);
    }

    void planla()
    {
        const std::lock_guard<std::mutex> kilit(planKilidi);
        canli->planla(degerler());
    }

    std::vector<double> degerler() const
    {
        std::vector<double> d(uygulanan.size());
        for (std::size_t i = 0; i < d.size(); ++i) {
            d[i] = hedef[i].load(std::memory_order_relaxed);
        }
        return d;
    }
};

struct efekt_sonuc
{
    Sonuc s;
};

namespace {
class CanlidanParca final : public Parca
{
public:
    CanlidanParca(const Tanim& t, Baglam b) : mTanim(t), mBaglam(b) { mBaglam.encokKare = blok; }

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        auto canli = mTanim.canli(mBaglam);
        if (!canli) {
            return EFEKT_HATA_DESTEK_YOK;
        }
        canli->planla(degerler);
        for (std::size_t i = 0; i < degerler.size(); ++i) {
            canli->ayarla(static_cast<int>(i), degerler[i]);
        }
        canli->sifirla();
        sonuc.kanallar = ses.kanallar;
        const auto kanal = ses.kanallar.size();
        const std::int64_t gecikme = std::max(0, canli->gecikme());
        const std::int64_t n = ses.son - ses.bas;
        std::vector<std::vector<float>> g(kanal, std::vector<float>(blok));
        std::vector<std::vector<float>> c(kanal, std::vector<float>(blok));
        std::vector<const float*> gu(kanal);
        std::vector<float*> cu(kanal);
        for (std::size_t k = 0; k < kanal; ++k) {
            gu[k] = g[k].data();
            cu[k] = c[k].data();
        }
        for (std::int64_t i = 0; i < n + gecikme; i += blok) {
            const int m = static_cast<int>(std::min<std::int64_t>(blok, n + gecikme - i));
            for (std::size_t k = 0; k < kanal; ++k) {
                for (int j = 0; j < m; ++j) {
                    g[k][static_cast<std::size_t>(j)]
                        = i + j < n ? ses.kanallar[k][static_cast<std::size_t>(ses.bas + i + j)] : 0.0f;
                }
            }
            canli->isle(gu.data(), cu.data(), m);
            for (std::size_t k = 0; k < kanal; ++k) {
                for (int j = 0; j < m; ++j) {
                    const auto hedef = i + j - gecikme;
                    if (hedef >= 0 && hedef < n) {
                        sonuc.kanallar[k][static_cast<std::size_t>(ses.bas + hedef)] = c[k][static_cast<std::size_t>(j)];
                    }
                }
            }
            if (!ilerleme.bildir(static_cast<double>(i + m) / static_cast<double>(n + gecikme))) {
                return EFEKT_IPTAL;
            }
        }
        return EFEKT_TAMAM;
    }

private:
    static constexpr int blok = 4096;
    const Tanim& mTanim;
    Baglam mBaglam;
};

int sesKur(const efekt_ornek& o, const efekt_parca* p, Ses& s, bool& bozuk)
{
    hataYaz("Ses ya da secim gecersiz");
    if (!p || p->kare < 0 || (p->kare > 0 && !p->kanallar)) {
        return EFEKT_HATA_ARGUMAN;
    }
    for (int k = 0; p->kare > 0 && k < o.baglam.kanal; ++k) {
        if (!p->kanallar[k]) {
            return EFEKT_HATA_ARGUMAN;
        }
    }
    s.kare = p->kare;
    s.bas = std::clamp<std::int64_t>(p->secim_bas, 0, p->kare);
    s.son = std::clamp<std::int64_t>(p->secim_son, 0, p->kare);
    if (s.son <= s.bas) {
        if (p->secim_bas != 0 || p->secim_son != 0) {
            return EFEKT_HATA_ARGUMAN;
        }
        s.bas = 0;
        s.son = p->kare;
    }
    s.kanallar.resize(static_cast<std::size_t>(o.baglam.kanal));
    for (int k = 0; k < o.baglam.kanal; ++k) {
        auto& v = s.kanallar[static_cast<std::size_t>(k)];
        v.resize(static_cast<std::size_t>(p->kare));
        for (std::int64_t i = 0; i < p->kare; ++i) {
            v[static_cast<std::size_t>(i)] = temizle(p->kanallar[k][i], bozuk);
        }
    }
    hataYaz({});
    return EFEKT_TAMAM;
}

int parcaHazirla(efekt_ornek& o)
{
    if (!o.parca) {
        o.parca = o.tanim->parca ? o.tanim->parca(o.baglam) : std::make_unique<CanlidanParca>(*o.tanim, o.baglam);
    }
    return o.parca ? EFEKT_TAMAM : EFEKT_HATA_DESTEK_YOK;
}
}

int32_t efekt_surum(void)
{
    return EFEKT_SURUM;
}

int32_t efekt_sayisi(void)
{
    return static_cast<int32_t>(defter().c.size());
}

const efekt_tanim* efekt_tanimi(int32_t sira)
{
    return sira >= 0 && sira < efekt_sayisi() ? &defter().c[static_cast<std::size_t>(sira)] : nullptr;
}

const efekt_tanim* efekt_bul(const char* kimlik)
{
    for (const auto& t : defter().c) {
        if (kimlik && std::strcmp(t.kimlik, kimlik) == 0) {
            return &t;
        }
    }
    return nullptr;
}

int32_t efekt_kayit_hatasi(void)
{
    return defter().hata;
}

efekt_ornek* efekt_olustur(const char* kimlik, double hiz, int32_t kanal, int32_t encok_kare, int32_t* hata)
{
    efekt_ornek* cikan = nullptr;
    const int h = koru([&] {
        if (!(hiz >= EFEKT_ENAZ_HIZ && hiz <= EFEKT_ENCOK_HIZ) || kanal < 1 || kanal > EFEKT_ENCOK_KANAL
            || encok_kare < 1 || encok_kare > EFEKT_ENCOK_BLOK) {
            hataYaz("Hiz, kanal ya da blok boyu sinir disinda");
            return static_cast<int>(EFEKT_HATA_ARGUMAN);
        }
        const Tanim* t = tanimBul(kimlik);
        if (!t) {
            hataYaz("Boyle bir efekt yok");
            return static_cast<int>(EFEKT_HATA_BULUNAMADI);
        }
        auto o = std::make_unique<efekt_ornek>();
        o->tanim = t;
        o->baglam = { hiz, kanal, encok_kare };
        o->hedef = std::make_unique<std::atomic<double>[]>(t->parametreler.size() + 1);
        o->uygulanan.resize(t->parametreler.size());
        for (std::size_t i = 0; i < t->parametreler.size(); ++i) {
            o->hedef[i].store(t->parametreler[i].varsayilan);
        }
        if (t->canli) {
            const auto k = static_cast<std::size_t>(kanal);
            o->giris.assign(k, std::vector<float>(static_cast<std::size_t>(encok_kare)));
            o->cikis = o->giris;
            for (std::size_t i = 0; i < k; ++i) {
                o->girisUc.push_back(o->giris[i].data());
                o->cikisUc.push_back(o->cikis[i].data());
            }
            o->canli = t->canli(o->baglam);
            if (!o->canli) {
                return static_cast<int>(EFEKT_HATA_ISLEM);
            }
            o->planla();
            o->parametreUygula(true);
            o->canli->sifirla();
        }
        cikan = o.release();
        return static_cast<int>(EFEKT_TAMAM);
    });
    if (hata) {
        *hata = h;
    }
    return cikan;
}

void efekt_sil(efekt_ornek* o)
{
    delete o;
}

int32_t efekt_parametre_sirasi(const efekt_ornek* o, const char* kimlik)
{
    if (!o || !kimlik) {
        return -1;
    }
    for (std::size_t i = 0; i < o->tanim->parametreler.size(); ++i) {
        if (std::strcmp(o->tanim->parametreler[i].kimlik, kimlik) == 0) {
            return static_cast<int32_t>(i);
        }
    }
    return -1;
}

int32_t efekt_ayarla(efekt_ornek* o, const char* kimlik, double deger)
{
    if (!o || !kimlik) {
        return EFEKT_HATA_ARGUMAN;
    }
    const int i = efekt_parametre_sirasi(o, kimlik);
    return i < 0 ? static_cast<int32_t>(EFEKT_HATA_BULUNAMADI) : efekt_ayarla_sira(o, i, deger);
}

int32_t efekt_ayarla_sira(efekt_ornek* o, int32_t sira, double deger)
{
    if (!o || sira < 0 || static_cast<std::size_t>(sira) >= o->uygulanan.size() || std::isnan(deger)) {
        return EFEKT_HATA_ARGUMAN;
    }
    o->hedef[static_cast<std::size_t>(sira)].store(sinirla(o->tanim->parametreler[static_cast<std::size_t>(sira)], deger),
                                                   std::memory_order_relaxed);
    if (!o->canli) {
        return EFEKT_TAMAM;
    }
    return koru([&] {
        o->planla();
        return static_cast<int>(EFEKT_TAMAM);
    });
}

int32_t efekt_ayarla_toplu(efekt_ornek* o, const double* degerler, int32_t sayi)
{
    if (!o || sayi < 0 || (sayi > 0 && !degerler) || static_cast<std::size_t>(sayi) > o->uygulanan.size()
        || std::any_of(degerler, degerler + sayi, [](double d) { return std::isnan(d); })) {
        return EFEKT_HATA_ARGUMAN;
    }
    bool degisti = false;
    for (int i = 0; i < sayi; ++i) {
        const double d = sinirla(o->tanim->parametreler[static_cast<std::size_t>(i)], degerler[i]);
        degisti = o->hedef[static_cast<std::size_t>(i)].exchange(d, std::memory_order_relaxed) != d || degisti;
    }
    if (!o->canli || !degisti) {
        return EFEKT_TAMAM;
    }
    return koru([&] {
        o->planla();
        return static_cast<int>(EFEKT_TAMAM);
    });
}

double efekt_deger(const efekt_ornek* o, int32_t sira)
{
    return !o || sira < 0 || static_cast<std::size_t>(sira) >= o->uygulanan.size()
           ? 0.0
           : o->hedef[static_cast<std::size_t>(sira)].load(std::memory_order_relaxed);
}

int32_t efekt_isle(efekt_ornek* o, const float* const* giris, float* const* cikis, int32_t kare)
{
    if (!o || kare < 0) {
        return EFEKT_HATA_ARGUMAN;
    }
    if (!o->canli) {
        return EFEKT_HATA_DESTEK_YOK;
    }
    if (kare == 0) {
        return EFEKT_TAMAM;
    }
    if (!giris || !cikis) {
        return EFEKT_HATA_ARGUMAN;
    }
    const int kanal = o->baglam.kanal;
    for (int k = 0; k < kanal; ++k) {
        if (!giris[k] || !cikis[k]) {
            return EFEKT_HATA_ARGUMAN;
        }
    }
    for (int k = 0; k < kanal; ++k) {
        for (int j = 0; j < kanal; ++j) {
            if (ortusur(giris[k], cikis[j], kare)) {
                return EFEKT_HATA_AYNI_ARABELLEK;
            }
        }
    }
    o->bosaltKalan = -1;
    o->parametreUygula(false);
    int uyari = 0;
    for (int i = 0; i < kare; i += o->baglam.encokKare) {
        uyari |= o->blok(giris, cikis, i, std::min(o->baglam.encokKare, kare - i));
    }
    return uyari;
}

int32_t efekt_gecikme(const efekt_ornek* o)
{
    return o && o->canli ? std::max(0, o->canli->gecikme()) : 0;
}

int64_t efekt_kuyruk(const efekt_ornek* o)
{
    return o && o->canli ? std::max<std::int64_t>(0, o->canli->kuyruk()) : 0;
}

int32_t efekt_bosalt(efekt_ornek* o, float* const* cikis, int32_t kare)
{
    if (!o || kare < 0 || (kare > 0 && !cikis)) {
        return EFEKT_HATA_ARGUMAN;
    }
    if (!o->canli) {
        return EFEKT_HATA_DESTEK_YOK;
    }
    for (int k = 0; kare > 0 && k < o->baglam.kanal; ++k) {
        if (!cikis[k]) {
            return EFEKT_HATA_ARGUMAN;
        }
    }
    if (o->bosaltKalan < 0) {
        o->bosaltKalan = efekt_gecikme(o) + efekt_kuyruk(o);
    }
    const int n = static_cast<int>(std::min<std::int64_t>(kare, o->bosaltKalan));
    for (int i = 0; i < n; i += o->baglam.encokKare) {
        o->blok(nullptr, cikis, i, std::min(o->baglam.encokKare, n - i));
    }
    o->bosaltKalan -= n;
    return n;
}

int32_t efekt_sifirla(efekt_ornek* o)
{
    if (!o) {
        return EFEKT_HATA_ARGUMAN;
    }
    return koru([&] {
        o->bosaltKalan = -1;
        if (o->canli) {
            o->planla();
            o->parametreUygula(true);
            o->canli->sifirla();
        }
        return static_cast<int>(EFEKT_TAMAM);
    });
}

int32_t efekt_olcer_oku(efekt_ornek* o, efekt_olcer* olcer)
{
    if (!o || !olcer) {
        return EFEKT_HATA_ARGUMAN;
    }
    auto* k = dynamic_cast<OlcerKaynagi*>(o->canli.get());
    if (!k) {
        return EFEKT_HATA_DESTEK_YOK;
    }
    const auto m = k->olcumAl();
    *olcer = { m.azaltmaDb, m.hedefDb, m.girisDb, m.cikisDb };
    return EFEKT_TAMAM;
}

int32_t efekt_ogren(efekt_ornek* o, const efekt_parca* p, efekt_ilerleme ilerleme, void* kullanici)
{
    if (!o) {
        return EFEKT_HATA_ARGUMAN;
    }
    return koru([&] {
        Ses s;
        bool bozuk = false;
        if (const int h = sesKur(*o, p, s, bozuk); h != EFEKT_TAMAM) {
            return h;
        }
        if (const int h = parcaHazirla(*o); h != EFEKT_TAMAM) {
            return h;
        }
        Ilerleme i(ilerleme, kullanici);
        const int h = o->parca->ogren(s, o->degerler(), i);
        return h == EFEKT_TAMAM && bozuk ? static_cast<int>(EFEKT_UYARI_BOZUK_GIRIS) : h;
    });
}

int64_t efekt_profil_al(const efekt_ornek* o, uint8_t* alan, int64_t boy)
{
    if (!o || boy < 0) {
        return EFEKT_HATA_ARGUMAN;
    }
    if (!o->parca) {
        return 0;
    }
    std::int64_t n = 0;
    const int h = koru([&] {
        const auto p = o->parca->profil();
        n = static_cast<std::int64_t>(p.size());
        if (alan && boy >= n && n > 0) {
            std::memcpy(alan, p.data(), p.size());
        }
        return static_cast<int>(EFEKT_TAMAM);
    });
    return h == EFEKT_TAMAM ? n : h;
}

int32_t efekt_profil_ver(efekt_ornek* o, const uint8_t* alan, int64_t boy)
{
    if (!o || !alan || boy <= 0) {
        return EFEKT_HATA_ARGUMAN;
    }
    return koru([&] {
        const int h = parcaHazirla(*o);
        return h == EFEKT_TAMAM ? o->parca->profil(alan, static_cast<std::size_t>(boy)) : h;
    });
}

int32_t efekt_parca_isle(efekt_ornek* o, const efekt_parca* p, efekt_ilerleme ilerleme, void* kullanici,
                         efekt_sonuc** sonuc)
{
    if (!o || !sonuc) {
        return EFEKT_HATA_ARGUMAN;
    }
    *sonuc = nullptr;
    return koru([&] {
        Ses s;
        bool bozuk = false;
        if (const int h = sesKur(*o, p, s, bozuk); h != EFEKT_TAMAM) {
            return h;
        }
        if (const int h = parcaHazirla(*o); h != EFEKT_TAMAM) {
            return h;
        }
        auto c = std::make_unique<efekt_sonuc>();
        c->s.uyari = bozuk ? EFEKT_UYARI_BOZUK_GIRIS : 0;
        Ilerleme i(ilerleme, kullanici);
        if (s.kare == 0) {
            c->s.kanallar = s.kanallar;
            *sonuc = c.release();
            return static_cast<int>(EFEKT_TAMAM);
        }
        if (!i.bildir(0.0)) {
            return static_cast<int>(EFEKT_IPTAL);
        }
        const int h = o->parca->isle(s, o->degerler(), i, c->s);
        if (i.iptal()) {
            return static_cast<int>(EFEKT_IPTAL);
        }
        if (h < 0) {
            return h;
        }
        if (c->s.kanallar.empty()) {
            c->s.kanallar.resize(static_cast<std::size_t>(o->baglam.kanal));
        }
        std::size_t enUzun = 0;
        for (const auto& k : c->s.kanallar) {
            enUzun = std::max(enUzun, k.size());
        }
        for (auto& k : c->s.kanallar) {
            k.resize(enUzun, 0.0f);
            for (auto& x : k) {
                if (!std::isfinite(x)) {
                    x = 0.0f;
                    c->s.uyari |= EFEKT_UYARI_BOZUK_CIKIS;
                }
            }
        }
        const int uyari = c->s.uyari;
        *sonuc = c.release();
        return uyari;
    });
}

int64_t efekt_sonuc_kare(const efekt_sonuc* s)
{
    return s && !s->s.kanallar.empty() ? static_cast<int64_t>(s->s.kanallar.front().size()) : 0;
}

int32_t efekt_sonuc_kanal(const efekt_sonuc* s)
{
    return s ? static_cast<int32_t>(s->s.kanallar.size()) : 0;
}

const float* efekt_sonuc_veri(const efekt_sonuc* s, int32_t kanal)
{
    return kanal >= 0 && kanal < efekt_sonuc_kanal(s) ? s->s.kanallar[static_cast<std::size_t>(kanal)].data() : nullptr;
}

int32_t efekt_sonuc_aralik_sayisi(const efekt_sonuc* s)
{
    return s ? static_cast<int32_t>(s->s.araliklar.size()) : 0;
}

int32_t efekt_sonuc_aralik(const efekt_sonuc* s, int32_t sira, efekt_aralik* aralik)
{
    if (!aralik || sira < 0 || sira >= efekt_sonuc_aralik_sayisi(s)) {
        return EFEKT_HATA_ARGUMAN;
    }
    const auto& a = s->s.araliklar[static_cast<std::size_t>(sira)];
    *aralik = { a.bas, a.son, a.etiket.c_str() };
    return EFEKT_TAMAM;
}

int32_t efekt_sonuc_olcum(const efekt_sonuc* s, const char* kimlik, double* deger)
{
    if (!s || !kimlik || !deger) {
        return EFEKT_HATA_ARGUMAN;
    }
    const auto i = s->s.olcumler.find(kimlik);
    if (i == s->s.olcumler.end()) {
        return EFEKT_HATA_BULUNAMADI;
    }
    *deger = i->second;
    return EFEKT_TAMAM;
}

int32_t efekt_sonuc_olcum_sayisi(const efekt_sonuc* s)
{
    return s ? static_cast<int32_t>(s->s.olcumler.size()) : 0;
}

const char* efekt_sonuc_olcum_adi(const efekt_sonuc* s, int32_t sira)
{
    if (sira < 0 || sira >= efekt_sonuc_olcum_sayisi(s)) {
        return nullptr;
    }
    return std::next(s->s.olcumler.begin(), sira)->first.c_str();
}

int32_t efekt_sonuc_uyari(const efekt_sonuc* s)
{
    return s ? s->s.uyari : 0;
}

void efekt_sonuc_sil(efekt_sonuc* s)
{
    delete s;
}

const char* efekt_son_hata(void)
{
    return tHata.c_str();
}
