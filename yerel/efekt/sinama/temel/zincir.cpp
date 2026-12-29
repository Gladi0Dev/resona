#include "../sinama.h"

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cstring>
#include <limits>
#include <stdexcept>
#include <thread>

using namespace sinama;

namespace {
struct Halka
{
    const char* kimlik;
    std::vector<std::pair<const char*, double>> ayar;
    bool etkin = true;
    double karisim = 1;
};

int siraBul(const char* kimlik, const char* parametre)
{
    const auto* t = efekt_bul(kimlik);
    for (int i = 0; t && i < t->parametre_sayisi; ++i) {
        if (std::strcmp(t->parametreler[i].kimlik, parametre) == 0) {
            return i;
        }
    }
    throw std::runtime_error(std::string("parametre yok: ") + parametre);
}

std::vector<double> degerler(const Halka& h)
{
    const auto* t = efekt_bul(h.kimlik);
    std::vector<double> d;
    for (int i = 0; i < t->parametre_sayisi; ++i) {
        d.push_back(t->parametreler[i].varsayilan);
    }
    for (const auto& a : h.ayar) {
        d[static_cast<std::size_t>(siraBul(h.kimlik, a.first))] = a.second;
    }
    return d;
}

struct Zincir
{
    Zincir(const std::vector<Halka>& l, double hiz, int kanal, int encok)
    {
        std::vector<std::vector<double>> v;
        std::vector<efekt_dugum> d;
        for (const auto& h : l) {
            v.push_back(degerler(h));
        }
        for (std::size_t i = 0; i < l.size(); ++i) {
            d.push_back({ l[i].kimlik, v[i].data(), static_cast<int32_t>(v[i].size()), l[i].etkin ? 1 : 0, l[i].karisim });
        }
        int32_t hata = 0;
        z = efekt_zincir_olustur(d.data(), static_cast<int32_t>(d.size()), hiz, kanal, encok, &hata);
        if (!z) {
            throw std::runtime_error(std::string("zincir olusmadi: ") + efekt_son_hata());
        }
    }
    ~Zincir() { efekt_zincir_sil(z); }
    Zincir(const Zincir&) = delete;
    Zincir& operator=(const Zincir&) = delete;
    operator efekt_zincir*() const { return z; }
    efekt_zincir* z;
};

template<typename F>
Kanallar kos(efekt_zincir* z, const Kanallar& g, int blok, const F& once, const std::vector<float>* denetim = nullptr)
{
    const int kare = static_cast<int>(g[0].size());
    Kanallar c(g.size(), std::vector<float>(g[0].size()));
    std::vector<const float*> gu(g.size());
    std::vector<float*> cu(g.size());
    for (int i = 0; i < kare; i += blok) {
        const int n = std::min(blok, kare - i);
        once(i);
        for (std::size_t k = 0; k < g.size(); ++k) {
            gu[k] = g[k].data() + i;
            cu[k] = c[k].data() + i;
        }
        const auto t = tahsisSayisi();
        const int h = efekt_zincir_isle(z, gu.data(), denetim ? denetim->data() + i : nullptr, cu.data(), n);
        if (h < 0 || tahsisSayisi() != t) {
            throw std::runtime_error(h < 0 ? "zincir islemedi" : "zincir bellek ayirdi");
        }
    }
    return c;
}

Kanallar kos(efekt_zincir* z, const Kanallar& g, int blok)
{
    return kos(z, g, blok, [](int) {});
}

Kanallar kaydir(const Kanallar& c, std::size_t geri)
{
    Kanallar s;
    for (const auto& k : c) {
        s.emplace_back(k.begin() + static_cast<std::ptrdiff_t>(geri), k.end());
    }
    return s;
}

Kanallar uzat(Kanallar g, std::size_t ek)
{
    for (auto& k : g) {
        k.resize(k.size() + ek);
    }
    return g;
}

Kanallar kes(Kanallar g, std::size_t kare)
{
    for (auto& k : g) {
        k.resize(kare);
    }
    return g;
}

double basamak(const std::vector<float>& v, std::size_t bas, std::size_t son)
{
    double e = 0;
    for (std::size_t i = std::max<std::size_t>(bas, 3); i < son; ++i) {
        e = std::max(e, std::abs(static_cast<double>(v[i]) - 3.0 * v[i - 1] + 3.0 * v[i - 2] - v[i - 3]) / 3.0);
    }
    return e;
}

double tepe(const std::vector<float>& v, std::size_t bas, std::size_t son)
{
    double e = 0;
    for (std::size_t i = bas; i < son; ++i) {
        e = std::max(e, std::abs(static_cast<double>(v[i])));
    }
    return e;
}

Kanallar yumusakSinus(int kanal, int kare, double hiz)
{
    auto g = sinus(kanal, kare, hiz, 220, 0.25f);
    const int n = static_cast<int>(hiz * 0.3);
    for (auto& k : g) {
        for (int i = 0; i < n; ++i) {
            k[static_cast<std::size_t>(i)] *= static_cast<float>(0.5 - 0.5 * std::cos(3.14159265358979 * i / n));
        }
    }
    return g;
}

std::vector<const efekt_tanim*> canlilar()
{
    std::vector<const efekt_tanim*> l;
    for (int e = 0; e < efekt_sayisi(); ++e) {
        const auto* t = efekt_tanimi(e);
        if ((t->yetenek & EFEKT_YETENEK_CANLI) && std::strncmp(t->kimlik, "sinama-", 7) != 0) {
            l.push_back(t);
        }
    }
    return l;
}

const std::vector<Halka> dublaj { { "gurultu-kapisi", { { "esik", -60 } } }, { "klasik-suzgec", { { "frekans", 80 } } },
                                  { "grafik-eq", { { "uzunluk", 1001 } } }, { "kompresor", {} },
                                  { "yanki", {} }, { "limiter", {} } };
}

SINAMA("zincir: bos zincir ve kapali dugumler sesi degistirmez")
{
    const auto g = gurultu(2, 20000, 0.5f);
    Zincir bos({}, 48000, 2, 512);
    BEKLE(efekt_zincir_gecikme(bos) == 0 && birebir(kos(bos, g, 512), g));
    Zincir kapali({ { "kompresor", {}, false }, { "grafik-eq", {}, false }, { "yanki", {}, false }, { "otomatik-kisma", {}, false } },
                  48000, 2, 512);
    const auto l = static_cast<std::size_t>(efekt_zincir_gecikme(kapali));
    BEKLE(l == 144 + 5119 + 48004);
    BEKLE(birebir(kes(kaydir(kos(kapali, uzat(g, l), 512), l), 20000), g));
}

SINAMA("zincir: sirayla islemekle birebir, her blok boyunda ayni")
{
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2 }) {
            const auto g = gurultu(kanal, 30000, 0.4f, 9);
            auto beklenen = g;
            int gecikme = 0;
            for (const auto& h : dublaj) {
                Ornek o(h.kimlik, hiz, kanal, 512);
                const auto d = degerler(h);
                BEKLE(efekt_ayarla_toplu(o, d.data(), static_cast<int32_t>(d.size())) == EFEKT_TAMAM);
                efekt_sifirla(o);
                beklenen = canliKos(o, beklenen, 512);
                gecikme += efekt_gecikme(o);
            }
            for (const int blok : { 1, 64, 480, 4096 }) {
                Zincir z(dublaj, hiz, kanal, 512);
                BEKLE(efekt_zincir_gecikme(z) == gecikme);
                BEKLE(enBuyukFark(kos(z, g, blok), beklenen) < 1e-12);
                if (blok == 480) {
                    BEKLE(efekt_zincir_sifirla(z) == EFEKT_TAMAM);
                    BEKLE(enBuyukFark(kos(z, g, blok), beklenen) < 1e-12);
                }
            }
            if (hiz == 48000 && kanal == 2) {
                olc("dublaj zincirinin gecikmesi", gecikme, "ornek");
            }
        }
    }
}

SINAMA("zincir: telafi edilen canli ses parca islemiyle ayni yerde")
{
    const std::vector<std::vector<Halka>> liste {
        { { "kompresor", {} } }, { { "limiter", {} } }, { { "gurultu-kapisi", {} } }, { { "klasik-suzgec", {} } },
        { { "bas-tiz", { { "bas", 6 } } } }, { { "yanki", {} } }, { { "eko", {} } }, { { "grafik-eq", {} } },
        { { "kompresor", {} }, { "bas-tiz", { { "tiz", 4 } } }, { "yanki", {} }, { "limiter", {} } }, dublaj };
    auto g = gurultu(2, 60000, 0.3f, 4);
    double enBuyuk = 0;
    for (const auto& l : liste) {
        auto parca = g;
        for (const auto& x : l) {
            Ornek o(x.kimlik, 48000, 2, 512);
            const auto d = degerler(x);
            efekt_ayarla_toplu(o, d.data(), static_cast<int32_t>(d.size()));
            parca = parcaKos(o, parca).ses;
        }
        Zincir z(l, 48000, 2, 480);
        const auto gecikme = static_cast<std::size_t>(efekt_zincir_gecikme(z));
        const double f = enBuyukFark(kes(kaydir(kos(z, uzat(g, gecikme), 480), gecikme), 60000), parca);
        enBuyuk = std::max(enBuyuk, f);
        BEKLE(f < 2e-5);
    }
    olc("en buyuk fark", enBuyuk, "");
}

SINAMA("zincir: calarken her parametre bir uctan otekine atlar, citirti yok")
{
    constexpr int hiz = 48000;
    constexpr int kare = 3 * hiz;
    auto g = yumusakSinus(1, kare, hiz);
    double enKotu = 0;
    double enKotuDogrudan = 0;
    int durum = 0;
    int gecikmeli = 0;
    for (const auto* t : canlilar()) {
        double efektinEnKotusu = 0;
        double dogrudan = 0;
        for (int p = 0; p < t->parametre_sayisi; ++p) {
            if (std::strcmp(t->kimlik, "egri-eq") == 0 && p > 7) {
                break;
            }
            if (std::strcmp(t->kimlik, "grafik-eq") == 0 && p % 5 != 0 && p < 30) {
                continue;
            }
            const auto& q = t->parametreler[p];
            for (const double hedef : { q.enaz, q.encok }) {
                if (hedef == q.varsayilan) {
                    continue;
                }
                ++durum;
                Zincir z({ { t->kimlik, {} } }, hiz, 1, 480);
                bool takildi = false;
                const auto c = kos(z, g, 480, [&](int i) {
                    if (i == hiz) {
                        takildi = efekt_zincir_ayarla(z, 0, p, hedef) == EFEKT_UYARI_GECIKME;
                    } else {
                        efekt_zincir_bakim(z);
                    }
                }, &g[0]);
                gecikmeli += takildi ? 1 : 0;
                const double duragan = std::max(basamak(c[0], hiz - 9600, hiz), basamak(c[0], kare - 9600, kare));
                const double seviye = std::max({ 1.0, tepe(c[0], hiz - 9600, hiz), tepe(c[0], kare - 9600, kare) });
                const double fazla = std::max(0.0, basamak(c[0], hiz, kare - 9600) - 2 * duragan) / seviye;
                if (fazla > 1e-4) {
                    std::printf("      %s/%s -> %g: %.1f dB\n", t->kimlik, q.kimlik, hedef, db(fazla));
                }
                BEKLE(fazla <= 1e-4);
                efektinEnKotusu = std::max(efektinEnKotusu, fazla);

                Ornek o(t->kimlik, hiz, t->yetenek & EFEKT_YETENEK_DENETIM_KANALI ? 2 : 1, 480);
                Kanallar d(1);
                const Kanallar gg(t->yetenek & EFEKT_YETENEK_DENETIM_KANALI ? 2 : 1, g[0]);
                const auto a = canliKos(o, kes(gg, hiz), 480);
                efekt_ayarla_sira(o, p, hedef);
                const auto b = canliKos(o, kaydir(gg, hiz), 480);
                d[0] = a[0];
                d[0].insert(d[0].end(), b[0].begin(), b[0].end());
                const double dDuragan = std::max(basamak(d[0], hiz - 9600, hiz), basamak(d[0], kare - 9600, kare));
                const double dSeviye = std::max({ 1.0, tepe(d[0], hiz - 9600, hiz), tepe(d[0], kare - 9600, kare) });
                dogrudan = std::max(dogrudan, (basamak(d[0], hiz, kare - 9600) - 2 * dDuragan) / dSeviye);
            }
        }
        std::printf("    %s: zincirde en buyuk basamak %.1f dB, efekte dogrudan yazinca %.1f dB\n", t->kimlik,
                    db(std::max(efektinEnKotusu, 1e-9)), db(std::max(dogrudan, 1e-9)));
        enKotu = std::max(enKotu, efektinEnKotusu);
        enKotuDogrudan = std::max(enKotuDogrudan, dogrudan);
    }
    olc("denenen degisim", durum, "");
    olc("gecikmeyi buyuttugu icin yeniden kurma isteyen", gecikmeli, "");
    olc("zincirde en buyuk basamak", db(std::max(enKotu, 1e-9)), "dB");
    olc("dogrudan yazinca en buyuk basamak", db(enKotuDogrudan), "dB");
    BEKLE(enKotuDogrudan > 1e-2);
}

SINAMA("zincir: acma ve kapama citirtisiz, zaman kaymaz")
{
    constexpr int hiz = 48000;
    const auto g = yumusakSinus(2, 4 * hiz, hiz);
    for (const auto* t : canlilar()) {
        Zincir z({ { t->kimlik, {} } }, hiz, 2, 256);
        const auto gecikme = static_cast<std::size_t>(efekt_zincir_gecikme(z));
        const auto c = kos(z, g, 256, [&](int i) {
            if (i / 256 == hiz / 256) {
                efekt_zincir_etkin(z, 0, 0);
            } else if (i / 256 == 3 * hiz / 256) {
                efekt_zincir_etkin(z, 0, 1);
            } else {
                efekt_zincir_bakim(z);
            }
        });
        BEKLE(efekt_zincir_gecikme(z) == static_cast<int>(gecikme));
        const double duragan = std::max(basamak(c[1], hiz - 4800, hiz), basamak(c[1], 4 * hiz - 4800, 4 * hiz));
        const double b = std::max(0.0, basamak(c[1], hiz, 4 * hiz) - 2 * duragan);
        std::printf("    %s: basamak %.1f dB\n", t->kimlik, db(std::max(b, 1e-9)));
        BEKLE(b <= 1e-4);
        if (std::strcmp(t->kimlik, "yanki") != 0 && std::strcmp(t->kimlik, "eko") != 0) {
            double f = 0;
            for (std::size_t i = 3 * hiz - 2400; i < 3 * hiz - 256; ++i) {
                f = std::max(f, std::abs(static_cast<double>(c[0][i]) - g[0][i - gecikme]));
            }
            BEKLE(f < 1e-4);
        }
    }
}

SINAMA("zincir: karisim, kuru ve islenmis ses hizali")
{
    const auto g = gurultu(2, 24000, 0.4f, 6);
    for (const auto& h : dublaj) {
        Zincir bir({ h }, 48000, 2, 480);
        const auto l = static_cast<std::size_t>(efekt_zincir_gecikme(bir));
        const auto islak = kos(bir, g, 480);
        Zincir sifir({ { h.kimlik, h.ayar, true, 0.0 } }, 48000, 2, 480);
        const auto kuru = kos(sifir, g, 480);
        BEKLE(birebir(kaydir(kuru, l), kes(g, 24000 - l)));
        Zincir yari({ { h.kimlik, h.ayar, true, 0.5 } }, 48000, 2, 480);
        auto beklenen = islak;
        for (std::size_t k = 0; k < 2; ++k) {
            for (std::size_t i = 0; i < 24000; ++i) {
                beklenen[k][i] = 0.5f * islak[k][i] + 0.5f * kuru[k][i];
            }
        }
        BEKLE(enBuyukFark(kos(yari, g, 480), beklenen) < 1e-6);
        const auto s = yumusakSinus(2, 96000, 48000);
        Zincir z({ h }, 48000, 2, 480);
        const auto c = kos(z, s, 480, [&](int i) {
            if (i >= 48000 && i < 57600) {
                efekt_zincir_karisim(z, 0, (i / 480) % 2 ? 0.0 : 1.0);
            }
        });
        const double duragan = std::max(basamak(c[0], 38400, 48000), basamak(c[0], 86400, 96000));
        BEKLE(basamak(c[0], 48000, 96000) <= 2 * duragan + 1e-4);
    }
}

SINAMA("zincir: gecikmeyi buyuten ayar calani bozmaz, yeniden kurulmasini ister")
{
    const auto g = gurultu(2, 48000, 0.4f, 2);
    Zincir a({ { "kompresor", {} }, { "limiter", {} } }, 48000, 2, 480);
    Zincir b({ { "kompresor", {} }, { "limiter", {} } }, 48000, 2, 480);
    int kod = 0;
    const auto ses = kos(a, g, 480, [&](int i) {
        if (i == 9600) {
            kod = efekt_zincir_ayarla(a, 0, siraBul("kompresor", "on-bakis"), 50);
        }
    });
    BEKLE(kod == EFEKT_UYARI_GECIKME && efekt_zincir_bakim(a) == EFEKT_UYARI_GECIKME);
    BEKLE(birebir(ses, kos(b, g, 480)));
    BEKLE(efekt_zincir_sifirla(a) == EFEKT_UYARI_GECIKME);
    BEKLE(efekt_zincir_sifirla(b) == EFEKT_TAMAM);
    BEKLE(birebir(kos(a, g, 480), kos(b, g, 480)));
    BEKLE(efekt_zincir_ayarla(a, 0, siraBul("kompresor", "on-bakis"), 1) == EFEKT_TAMAM);
    BEKLE(efekt_zincir_gecikme(a) == efekt_zincir_gecikme(b));
}

SINAMA("zincir: surgu surukleme, sonunda son ayarin sesi")
{
    constexpr int hiz = 48000;
    const auto g = yumusakSinus(2, 8 * hiz, hiz);
    struct Deneme { const char* kimlik; const char* parametre; double bas; double son; };
    for (const auto& d : { Deneme { "kazanc", "kazanc", -20, 12 }, { "bas-tiz", "bas", -15, 15 }, { "klasik-suzgec", "frekans", 60, 4000 },
                           { "yanki", "oda", 5, 95 }, { "eko", "azalma", 0, 0.7 }, { "kompresor", "esik", -40, -5 },
                           { "limiter", "esik", -25, -1 }, { "grafik-eq", "b8", 0, 0 } }) {
        const bool eq = std::strcmp(d.kimlik, "grafik-eq") == 0;
        const int p = eq ? 10 : siraBul(d.kimlik, d.parametre);
        const double bas = eq ? -12 : d.bas;
        const double son = eq ? 12 : d.son;
        const Halka ilk { d.kimlik, std::strcmp(d.kimlik, "eko") == 0 ? decltype(Halka::ayar) { { "gecikme", 0.15 } } : decltype(Halka::ayar) {} };
        Zincir z({ ilk }, hiz, 2, 240);
        const auto c = kos(z, g, 240, [&](int i) {
            if (i >= hiz && i < 2 * hiz) {
                efekt_zincir_ayarla(z, 0, p, bas + (son - bas) * (i - hiz) / hiz);
            } else if (i >= 2 * hiz) {
                efekt_zincir_ayarla(z, 0, p, son);
            }
        });
        std::vector<double> v = degerler(ilk);
        v[static_cast<std::size_t>(p)] = son;
        Ornek o(d.kimlik, hiz, 2, 240);
        efekt_ayarla_toplu(o, v.data(), static_cast<int32_t>(v.size()));
        efekt_sifirla(o);
        const auto ref = canliKos(o, g, 240);
        const double fark = enBuyukFark(kaydir(c, 7 * hiz), kaydir(ref, 7 * hiz));
        double duragan = std::max(basamak(c[0], hiz / 2, hiz), basamak(c[0], 7 * hiz, 8 * hiz));
        for (int i = 0; i <= 4; ++i) {
            v[static_cast<std::size_t>(p)] = bas + (son - bas) * i / 4;
            Ornek sabit(d.kimlik, hiz, 2, 240);
            efekt_ayarla_toplu(sabit, v.data(), static_cast<int32_t>(v.size()));
            efekt_sifirla(sabit);
            duragan = std::max(duragan, basamak(canliKos(sabit, kes(g, 2 * hiz), 240)[0], hiz, 2 * hiz));
        }
        const double b = std::max(0.0, basamak(c[0], hiz, 7 * hiz) - 2 * duragan);
        std::printf("    %s/%s: basamak %.1f dB, son ayardan fark %.2g\n", d.kimlik, eq ? "bant" : d.parametre, db(std::max(b, 1e-9)), fark);
        BEKLE(b <= 1e-4);
        BEKLE(fark < 2e-3);
    }
}

SINAMA("zincir: konusma kanali onceki efektlerin gecikmesiyle hizali")
{
    constexpr int kare = 5 * 48000;
    const auto muzik = gurultu(2, kare, 0.3f, 5);
    std::vector<float> konusma(kare);
    for (int i = 96000; i < 144000; ++i) {
        konusma[static_cast<std::size_t>(i)] = muzik[0][static_cast<std::size_t>(i)];
    }
    Zincir z({ { "kompresor", {} }, { "otomatik-kisma", {} } }, 48000, 2, 480);
    const auto c = kos(z, muzik, 480, [](int) {}, &konusma);
    Ornek k("kompresor", 48000, 2, 480);
    auto ara = canliKos(k, muzik, 480);
    const int l = efekt_gecikme(k);
    std::vector<float> geciken(static_cast<std::size_t>(l));
    geciken.insert(geciken.end(), konusma.begin(), konusma.end() - l);
    ara.push_back(geciken);
    Ornek a("otomatik-kisma", 48000, 3, 480);
    auto beklenen = canliKos(a, ara, 480);
    beklenen.pop_back();
    BEKLE(birebir(c, beklenen));
    BEKLE(!birebir(c, [&] { Zincir y({ { "kompresor", {} }, { "otomatik-kisma", {} } }, 48000, 2, 480); return kos(y, muzik, 480); }()));
}

SINAMA("zincir: ses islenirken baska is parcacigindan ayar")
{
    Zincir z(dublaj, 48000, 2, 256);
    std::atomic<bool> dur { false };
    std::atomic<int> sayi { 0 };
    std::atomic<bool> saglam { true };
    std::thread t([&] {
        while (!dur) {
            const int i = sayi++;
            const bool iyi = efekt_zincir_ayarla(z, 3, 0, -5 - i % 40) >= 0 && efekt_zincir_ayarla(z, 1, siraBul("klasik-suzgec", "frekans"), 60 + i % 900) >= 0
                             && efekt_zincir_ayarla(z, 4, 0, i % 100) >= 0 && efekt_zincir_etkin(z, i % 6, i % 13 != 0) >= 0
                             && efekt_zincir_bakim(z) >= 0;
            efekt_olcer m {};
            efekt_zincir_olcer_oku(z, 3, &m);
            saglam = saglam && iyi;
        }
    });
    const auto g = gurultu(2, 48000 * 8, 0.3f);
    const auto c = kos(z, g, 256);
    dur = true;
    t.join();
    BEKLE(saglam && sayi > 10);
    BEKLE(std::all_of(c[0].begin(), c[0].end(), [](float x) { return std::isfinite(x) && std::abs(x) < 10; }));
    olc("ayarlayan is parcaciginin turu", sayi, "");
}

SINAMA("zincir: bozuk istek ve bozuk girdi")
{
    int32_t h = 0;
    const efekt_dugum yok { "boyle-efekt-yok", nullptr, 0, 1, 1 };
    const efekt_dugum parcali { "normalize", nullptr, 0, 1, 1 };
    const double nan = std::numeric_limits<double>::quiet_NaN();
    const efekt_dugum nanli { "kompresor", &nan, 1, 1, 1 };
    const efekt_dugum cok { "kazanc", &nan, 9, 1, 1 };
    const efekt_dugum iyi { "kompresor", nullptr, 0, 1, 1 };
    BEKLE(!efekt_zincir_olustur(&yok, 1, 48000, 1, 64, &h) && h == EFEKT_HATA_BULUNAMADI);
    BEKLE(!efekt_zincir_olustur(&parcali, 1, 48000, 1, 64, &h) && h == EFEKT_HATA_DESTEK_YOK);
    BEKLE(!efekt_zincir_olustur(&nanli, 1, 48000, 1, 64, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_zincir_olustur(&cok, 1, 48000, 1, 64, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_zincir_olustur(nullptr, 1, 48000, 1, 64, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_zincir_olustur(&iyi, EFEKT_ENCOK_DUGUM + 1, 48000, 1, 64, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_zincir_olustur(&iyi, 1, 48000, 0, 64, &h) && h == EFEKT_HATA_ARGUMAN);
    BEKLE(!efekt_zincir_olustur(&iyi, 1, 48000, 1, 0, nullptr));
    BEKLE(efekt_zincir_isle(nullptr, nullptr, nullptr, nullptr, 1) == EFEKT_HATA_ARGUMAN);
    BEKLE(efekt_zincir_bakim(nullptr) == EFEKT_HATA_ARGUMAN && efekt_zincir_sifirla(nullptr) == EFEKT_HATA_ARGUMAN);
    BEKLE(efekt_zincir_gecikme(nullptr) == 0 && efekt_zincir_kuyruk(nullptr) == 0);
    efekt_zincir_sil(nullptr);
    for (const int kanal : { 1, 2, 3, 8 }) {
        Zincir z(dublaj, 48000, kanal, 128);
        BEKLE(efekt_zincir_isle(z, nullptr, nullptr, nullptr, 0) == EFEKT_TAMAM);
        BEKLE(efekt_zincir_isle(z, nullptr, nullptr, nullptr, 1) == EFEKT_HATA_ARGUMAN);
        BEKLE(efekt_zincir_isle(z, nullptr, nullptr, nullptr, -1) == EFEKT_HATA_ARGUMAN);
        BEKLE(efekt_zincir_ayarla(z, 99, 0, 0) == EFEKT_HATA_ARGUMAN && efekt_zincir_ayarla(z, 0, 99, 0) == EFEKT_HATA_ARGUMAN);
        BEKLE(efekt_zincir_ayarla(z, 0, 0, nan) == EFEKT_HATA_ARGUMAN && efekt_zincir_etkin(z, -1, 0) == EFEKT_HATA_ARGUMAN);
        BEKLE(efekt_zincir_karisim(z, 0, nan) == EFEKT_HATA_ARGUMAN && efekt_zincir_karisim(z, 6, 1) == EFEKT_HATA_ARGUMAN);
        auto g = gurultu(kanal, 3001, 0.5f);
        g[0][5] = std::numeric_limits<float>::quiet_NaN();
        g[0][9] = std::numeric_limits<float>::infinity();
        g[0][11] = std::numeric_limits<float>::max();
        Korumali k(g);
        k.yalnizOkunur();
        Korumali y(kanal, 3001, 0);
        BEKLE(efekt_zincir_isle(z, k.oku(), nullptr, y.yaz(), 3001) & EFEKT_UYARI_BOZUK_GIRIS);
        const auto c = y.al();
        BEKLE(std::all_of(c[0].begin(), c[0].end(), [](float x) { return std::isfinite(x); }));
    }
    Zincir z(dublaj, 48000, 2, 128);
    auto g = gurultu(2, 4000, 0.3f);
    const auto ayri = kos(z, g, 128);
    efekt_zincir_sifirla(z);
    float* uc[] { g[0].data(), g[1].data() };
    BEKLE(efekt_zincir_isle(z, uc, nullptr, uc, 4000) == EFEKT_TAMAM);
    BEKLE(birebir(g, ayri));
}

SINAMA("zincir: hiz")
{
    const auto g = gurultu(2, 48000 * 10, 0.3f);
    for (const double hiz : { 48000.0, 192000.0 }) {
        Zincir z(dublaj, hiz, 2, 512);
        const auto t = std::chrono::steady_clock::now();
        kos(z, g, 512);
        const double sn = std::chrono::duration<double>(std::chrono::steady_clock::now() - t).count();
        olc(hiz == 48000 ? "alti efektli zincir, 48 kHz stereo" : "alti efektli zincir, 192 kHz stereo", 480000 / hiz / sn, "x gercek zaman");
        BEKLE(480000 / hiz / sn > 1);
    }
}
