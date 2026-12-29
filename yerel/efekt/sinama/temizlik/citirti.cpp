#include "yardimci.h"

#include <algorithm>
#include <cstring>
#include <random>

#include "effects/builtin_collection/clickremoval/clickremovaleffect.h"

using namespace sinama;
using namespace temizlikSinama;
using namespace resona::efekt;

namespace {
Kanallar audacityKos(const Kanallar& ses, double hiz, int esik, int genislik)
{
    AudacityEfekti a;
    a.yap = [=] {
        auto e = std::make_shared<au::effects::ClickRemovalEffect>();
        e->mThresholdLevel = esik;
        e->mClickWidth = genislik;
        return e;
    };
    const auto n = static_cast<std::int64_t>(ses[0].size());
    Ilerleme i(nullptr, nullptr);
    Sonuc c;
    const int h = audacityCalistir(a, { hiz, static_cast<int>(ses.size()), 512 }, Ses { ses, n, 0, n }, {}, i, c);
    if (h == EFEKT_HATA_ISLEM) {
        BEKLE(std::strstr(efekt_son_hata(), "not effective") != nullptr);
        return ses;
    }
    return c.kanallar;
}

ParcaSonucu bizimki(const Kanallar& ses, double hiz, bool tam, int esik = 200, int genislik = 20, int encok = 512,
                    std::int64_t bas = 0, std::int64_t son = 0)
{
    Ornek o("citirti-temizle", hiz, static_cast<int>(ses.size()), encok);
    BEKLE(efekt_ayarla(o, "esik", esik) == EFEKT_TAMAM);
    BEKLE(efekt_ayarla(o, "genislik", genislik) == EFEKT_TAMAM);
    BEKLE(efekt_ayarla(o, "tam-tara", tam ? 1 : 0) == EFEKT_TAMAM);
    return parcaKos(o, ses, bas, son);
}

void tikla(std::vector<float>& v, std::size_t yer)
{
    for (std::size_t i = 0; i < 4 && yer + i < v.size(); ++i) {
        v[yer + i] += i % 2 ? -0.8f : 0.8f;
    }
}

double artik(const std::vector<float>& a, const std::vector<float>& b, std::size_t yer)
{
    double f = 0;
    for (std::size_t i = yer > 40 ? yer - 40 : 0; i < std::min(a.size(), yer + 44); ++i) {
        f = std::max(f, std::abs(static_cast<double>(a[i]) - b[i]));
    }
    return f;
}

struct Sayim
{
    int bulunan = 0;
    int toplam = 0;
};

Sayim say(const Kanallar& temiz, const Kanallar& cikan, const std::vector<std::size_t>& yerler, std::size_t kanal)
{
    Sayim s;
    for (const auto y : yerler) {
        ++s.toplam;
        s.bulunan += artik(temiz[kanal], cikan[kanal], y) < 0.1 ? 1 : 0;
    }
    return s;
}
}

SINAMA("citirti-temizle: kapaliyken Audacity ile birebir")
{
    int kosan = 0;
    std::mt19937 r(3);
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2, 3 }) {
            const std::size_t n = kosan == 0 ? 1300000 : 90001;
            auto ses = topla(sinus(kanal, static_cast<int>(n), hiz, 200, 0.1f), gauss(kanal, n, 0.003, 4));
            for (int i = 0; i < 60; ++i) {
                tikla(ses[r() % static_cast<unsigned>(kanal)], r() % n);
            }
            for (const auto& [e, g] : { std::pair { 200, 20 }, { 50, 40 }, { 900, 7 }, { 0, 20 }, { 200, 0 } }) {
                const auto c = bizimki(ses, hiz, false, e, g);
                BEKLE(c.kod == EFEKT_TAMAM);
                BEKLE(birebir(c.ses, audacityKos(ses, hiz, e, g)));
                ++kosan;
            }
        }
    }
    olc("birebir ayni cikan durum", kosan, "adet");
}

SINAMA("citirti-temizle: tek tik ve tiksiz ses")
{
    const auto temiz = sinus(1, 48000, 48000, 200, 0.1f);
    auto ses = temiz;
    tikla(ses[0], 20000);
    for (const bool tam : { false, true }) {
        const auto c = bizimki(ses, 48000, tam);
        BEKLE(c.kod == EFEKT_TAMAM && c.araliklar.size() == 1);
        BEKLE(!c.araliklar.empty() && c.araliklar[0].bas <= 20000 && c.araliklar[0].son >= 20004);
        olc("tik sonrasi en buyuk hata", db(enBuyukFark(c.ses, temiz)), "dBFS");
        BEKLE(db(enBuyukFark(c.ses, temiz)) < -50);
        const auto d = bizimki(temiz, 48000, tam);
        BEKLE(d.kod == EFEKT_TAMAM && d.araliklar.empty() && birebir(d.ses, temiz));
    }
}

SINAMA("citirti-temizle: taranmayan yerler, Audacity ve duzeltme")
{
#ifdef EFEKT_DENETIM
    constexpr std::size_t n = 48000 * 25;
#else
    constexpr std::size_t n = 48000 * 50;
#endif
    const auto temiz = topla(sinus(2, n, 48000, 200, 0.1f), gauss(2, n, 0.002, 5));
    auto ses = temiz;
    std::mt19937 r(9);
    std::vector<std::size_t> yerler;
    for (std::size_t y = 500; y + 200 < n; y += 5000 + r() % 1000) {
        yerler.push_back(y);
        tikla(ses[0], y);
        tikla(ses[1], y);
    }
    const auto eski = audacityKos(ses, 48000, 200, 20);
    const auto yeni = bizimki(ses, 48000, true);
    BEKLE(yeni.kod == EFEKT_TAMAM);
    for (std::size_t k = 0; k < 2; ++k) {
        const auto a = say(temiz, eski, yerler, k);
        const auto b = say(temiz, yeni.ses, yerler, k);
        std::printf("    kanal %zu: Audacity %d/%d, duzeltme %d/%d tik temizlendi\n", k + 1, a.bulunan, a.toplam,
                    b.bulunan, b.toplam);
        BEKLE(b.bulunan > a.bulunan);
        BEKLE(b.bulunan >= b.toplam * 98 / 100);
    }
    std::printf("    Audacity'nin atladigi tik yerleri (1. kanal):");
    for (const auto y : yerler) {
        if (artik(temiz[0], eski[0], y) >= 0.1) {
            std::printf(" %zu", y);
        }
    }
    std::printf("\n    duzeltmenin atladigi (1. kanal):");
    for (const auto y : yerler) {
        if (artik(temiz[0], yeni.ses[0], y) >= 0.1) {
            std::printf(" %zu", y);
        }
    }
    std::printf("\n");
    for (const std::size_t yer : { std::size_t(1500), std::size_t(5500) }) {
        auto cift = temiz;
        tikla(cift[0], yer);
        tikla(cift[1], yer);
        const auto a = audacityKos(cift, 48000, 200, 20);
        std::printf("    iki kanalda ayni anda tik, %zu. ornek: Audacity hatasi sol %.3f, sag %.3f\n", yer,
                    artik(temiz[0], a[0], yer), artik(temiz[1], a[1], yer));
    }
    for (const std::size_t yer : { std::size_t(0), std::size_t(3), std::size_t(300), std::size_t(5500), std::size_t(1048576),
                                   n - 300, n - 5 }) {
        auto tek = temiz;
        tikla(tek[0], yer);
        const auto a = audacityKos(tek, 48000, 200, 20);
        const auto b = bizimki(tek, 48000, true);
        std::printf("    tik %8zu. ornekte: Audacity hatasi %.3f, duzeltme %.3f\n", yer, artik(temiz[0], a[0], yer),
                    artik(temiz[0], b.ses[0], yer));
        BEKLE(artik(temiz[0], b.ses[0], yer) < 0.1);
    }
}

SINAMA("citirti-temizle: kisa secim ve secim disi")
{
    const auto temiz = sinus(1, 30000, 48000, 200, 0.1f);
    auto ses = temiz;
    tikla(ses[0], 10100);
    tikla(ses[0], 25000);
    const auto a = bizimki(ses, 48000, false, 200, 20, 512, 10000, 10300);
    BEKLE(a.kod == EFEKT_HATA_ISLEM);
    const auto b = bizimki(ses, 48000, true, 200, 20, 512, 10000, 10300);
    BEKLE(b.kod == EFEKT_TAMAM && b.araliklar.size() == 1);
    BEKLE(artik(temiz[0], b.ses[0], 10100) < 0.01);
    BEKLE(std::equal(b.ses[0].begin(), b.ses[0].begin() + 10000, ses[0].begin()));
    BEKLE(std::equal(b.ses[0].begin() + 10300, b.ses[0].end(), ses[0].begin() + 10300));
    auto genis = temiz;
    std::fill(genis[0].begin() + 15000, genis[0].begin() + 15015, 0.9f);
    BEKLE(artik(temiz[0], bizimki(genis, 48000, true, 200, 20).ses[0], 15000) < 0.1);
    BEKLE(artik(temiz[0], bizimki(genis, 48000, true, 200, 4).ses[0], 15000) > 0.5);
    BEKLE(birebir(bizimki(ses, 48000, true, 0, 20).ses, ses));
    BEKLE(birebir(bizimki(ses, 48000, true, 200, 0).ses, ses));
    auto hafif = temiz;
    for (std::size_t i = 0; i < 4; ++i) {
        hafif[0][15000 + i] = 0.25f;
    }
    BEKLE(bizimki(hafif, 48000, true, 50).araliklar.size() == 1);
    BEKLE(bizimki(hafif, 48000, true, 200).araliklar.empty());
}

SINAMA("citirti-temizle: blok boyu sonucu degistirmez, uzun ses, iptal")
{
    auto ses = topla(sinus(2, 2200000, 48000, 200, 0.1f), gauss(2, 2200000, 0.002, 6));
    for (std::size_t y = 1000; y < 2199000; y += 47111) {
        tikla(ses[y % 2], y);
    }
    for (const bool tam : { false, true }) {
        const auto ilk = bizimki(ses, 48000, tam, 200, 20, 1);
        BEKLE(ilk.kod == EFEKT_TAMAM);
        for (const int blok : { 64, 480, 4096 }) {
            BEKLE(birebir(ilk.ses, bizimki(ses, 48000, tam, 200, 20, blok).ses));
        }
    }
    Ornek o("citirti-temizle", 48000, 2, 512);
    int sayac = 0;
    double son = 0;
    struct Durum { int* sayac; double* son; } d { &sayac, &son };
    const auto tamam = parcaKos(o, ses, 0, 0, [](void* k, double x) {
        auto& u = *static_cast<Durum*>(k);
        const bool artan = x >= *u.son - 0.01;
        *u.son = x;
        *u.sayac += artan ? 1 : -100000;
        return 1;
    }, &d);
    BEKLE(tamam.kod == EFEKT_TAMAM && sayac > 3 && son > 0.95);
    int kalan = 3;
    const auto c = parcaKos(o, ses, 0, 0, [](void* k, double) { return --*static_cast<int*>(k) > 0 ? 1 : 0; }, &kalan);
    BEKLE(c.kod == EFEKT_IPTAL && c.ses.empty());
}

SINAMA("citirti-temizle: hiz")
{
    for (const double hiz : { 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2 }) {
            const auto g = gauss(kanal, static_cast<std::size_t>(hiz * 20), 0.01, 81);
            const double t = saniye();
            BEKLE(bizimki(g, hiz, true).kod == EFEKT_TAMAM);
            const std::string ad = std::to_string(static_cast<int>(hiz)) + " Hz, " + std::to_string(kanal) + " kanal";
            olc(ad.c_str(), 20 / (saniye() - t), "x gercek zaman");
        }
    }
}
