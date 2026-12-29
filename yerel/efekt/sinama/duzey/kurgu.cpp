#include "ortak.h"

#include <algorithm>
#include <random>

#include "au3-builtin-effects/TruncSilenceBase.h"
#include "au3-components/EffectInterface.h"
#include "efekt/temel/audacity_uyar.h"
#include "effects/builtin_collection/fade/fadeeffect.h"
#include "effects/builtin_collection/invert/inverteffect.h"

using namespace sinama;
using namespace duzey_sinama;

namespace {
Kanallar tonSessizTon(double hiz, int kanal)
{
    Kanallar g = sinus(kanal, static_cast<int>(5 * hiz), hiz, 440, 0.5f);
    for (auto& k : g) {
        for (std::size_t i = 0; i < k.size(); ++i) {
            const double t = static_cast<double>(i) / hiz;
            k[i] = t >= 1 && t < 4 ? 0.0f : (k[i] >= 0 ? 0.5f : -0.5f);
        }
    }
    return g;
}

std::vector<std::pair<std::int64_t, std::int64_t>> duzTarama(const Kanallar& g, double esikDb, std::int64_t enKisa)
{
    const double esik = std::pow(10.0, esikDb / 20);
    std::vector<std::pair<std::int64_t, std::int64_t>> c;
    std::int64_t bas = -1;
    const auto n = static_cast<std::int64_t>(g[0].size());
    for (std::int64_t i = 0; i <= n; ++i) {
        const bool sessiz = i < n && std::all_of(g.begin(), g.end(), [&](const auto& k) {
            return std::fabs(k[static_cast<std::size_t>(i)]) < esik;
        });
        if (sessiz && bas < 0) {
            bas = i;
        } else if (!sessiz && bas >= 0) {
            if (i - bas >= enKisa) {
                c.emplace_back(bas, i);
            }
            bas = -1;
        }
    }
    return c;
}

struct AcikFade : au::effects::FadeEffectBase
{
    AcikFade(bool acilis, long long boy) : FadeEffectBase(acilis) { mSampleCnt = boy; }
    ComponentInterfaceSymbol GetSymbol() const override { return {}; }
};
}

SINAMA("sessizlik: varsayilan yalniz yer bildirir, ses degismez")
{
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2, 6 }) {
            const auto g = tonSessizTon(hiz, kanal);
            Ornek o("sessizlik", hiz, kanal, 512);
            const auto t = kos(o, g, { "sessizlik-sayisi", "sessizlik-saniye", "kisalma-kare" });
            BEKLE(t.kod == EFEKT_TAMAM);
            BEKLE(birebir(t.ses, g));
            BEKLE(t.araliklar.size() == 1);
            BEKLE(t.araliklar.size() == 1 && t.araliklar[0].bas == std::llround(hiz)
                  && t.araliklar[0].son == std::llround(4 * hiz));
            BEKLE(t.olcum.at("sessizlik-sayisi") == 1 && t.olcum.at("kisalma-kare") == 0);
            BEKLE(std::fabs(t.olcum.at("sessizlik-saniye") - 3) < 1e-9);
        }
    }
}

SINAMA("sessizlik: rastgele seste duz taramayla ayni yerler")
{
    std::mt19937 r(11);
    for (int tur = 0; tur < 12; ++tur) {
        const int kanal = tur % 3 + 1;
        auto g = gurultu(kanal, 700000, 0.5f, static_cast<unsigned>(tur + 1));
        for (auto& k : g) {
            for (std::size_t i = 0; i < k.size();) {
                const std::size_t boy = 500 + r() % 60000;
                const bool sus = r() % 3 != 0;
                for (std::size_t j = i; sus && j < std::min(i + boy, k.size()); ++j) {
                    k[j] *= 0.005f;
                }
                i += boy;
            }
        }
        Ornek o("sessizlik", 48000, kanal, 512);
        efekt_ayarla(o, "en-kisa", 0.05);
        const auto t = kos(o, g);
        const auto b = duzTarama(g, -40, 2400);
        bool ayni = t.araliklar.size() == b.size();
        for (std::size_t i = 0; ayni && i < b.size(); ++i) {
            ayni = t.araliklar[i].bas == b[i].first && t.araliklar[i].son == b[i].second;
        }
        BEKLE(ayni);
        BEKLE(!b.empty());
    }
}

SINAMA("sessizlik: kisaltma ve sikistirma suresi, kanallar ayni kalir")
{
    const auto g = tonSessizTon(48000, 2);
    Ornek o("sessizlik", 48000, 2, 512);
    efekt_ayarla(o, "eylem", 1);
    auto t = kos(o, g, { "kisalma-kare" });
    BEKLE(t.ses[0].size() == 120000 && t.olcum.at("kisalma-kare") == 120000);
    BEKLE(t.araliklar.size() == 1 && t.araliklar[0].son == 192000);
    Kanallar b(2);
    for (std::size_t k = 0; k < 2; ++k) {
        b[k].assign(g[k].begin(), g[k].begin() + 48000);
        b[k].resize(72000);
        b[k].insert(b[k].end(), g[k].begin() + 192000, g[k].end());
    }
    BEKLE(birebir(t.ses, b));
    efekt_ayarla(o, "eylem", 2);
    t = kos(o, g);
    BEKLE(t.ses[0].size() == 180000);
    efekt_ayarla(o, "oran", 0);
    BEKLE(kos(o, g).ses[0].size() == 120000);
    efekt_ayarla(o, "en-kisa", 3.5);
    t = kos(o, g);
    BEKLE(t.araliklar.empty() && birebir(t.ses, g));

    auto farkli = gurultu(6, 480000, 0.5f);
    for (std::size_t k = 0; k < 6; ++k) {
        std::fill(farkli[k].begin() + 100000 + k * 5000, farkli[k].begin() + 300000, 0.0f);
    }
    Ornek a("sessizlik", 48000, 6, 512);
    efekt_ayarla(a, "eylem", 1);
    t = kos(a, farkli);
    BEKLE(t.araliklar.size() == 1 && t.araliklar[0].bas == 125000 && t.araliklar[0].son == 300000);
    BEKLE(t.ses[0].size() == 480000 - 175000 + 24000);
    bool kuyruk = true;
    for (std::size_t k = 0; k < 6; ++k) {
        kuyruk = kuyruk && std::equal(farkli[k].end() - 170000, farkli[k].end(), t.ses[k].end() - 170000);
    }
    BEKLE(kuyruk);
}

SINAMA("sessizlik: kisaltma Audacity'nin kendi islem yoluyla birebir")
{
    namespace e = resona::efekt;
    for (int tur = 0; tur < 8; ++tur) {
        const int kanal = tur % 4 + 1;
        auto g = gurultu(kanal, 600000, 0.5f, static_cast<unsigned>(tur + 20));
        for (auto& k : g) {
            for (std::size_t i = 0; i < k.size(); ++i) {
                k[i] *= (i / (30000 + 1000 * static_cast<std::size_t>(tur))) % 2 ? 0.01f : 1.0f;
            }
        }
        e::AudacityEfekti a;
        a.yap = e::yapici<TruncSilenceBase>();
        a.baglantilar = { { L"Action" }, { L"Threshold" }, { L"Minimum" }, { L"Truncate" }, { L"Compress" } };
        e::Ses ses { g, 600000, 1000, 555555 };
        e::Ilerleme i(nullptr, nullptr);
        e::Sonuc s;
        const double eylem = tur / 4;
        BEKLE(e::audacityCalistir(a, { 48000, kanal, 512 }, ses, { eylem, -35, 0.3, 0.123, 40 }, i, s) == EFEKT_TAMAM);
        Ornek o("sessizlik", 48000, kanal, 512);
        efekt_ayarla(o, "eylem", eylem + 1);
        efekt_ayarla(o, "esik", -35);
        efekt_ayarla(o, "en-kisa", 0.3);
        efekt_ayarla(o, "kalan", 0.123);
        efekt_ayarla(o, "oran", 40);
        const auto t = kos(o, g, {}, 1000, 555555);
        BEKLE(birebir(t.ses, s.kanallar));
        BEKLE(t.ses[0].size() < 600000 && t.araliklar.size() > 5);
    }
}

SINAMA("sessizlik: esik ve secim")
{
    auto g = gurultu(1, 480000, 0.03f);
    Ornek o("sessizlik", 48000, 1, 512);
    BEKLE(kos(o, g).araliklar.empty());
    efekt_ayarla(o, "esik", -30);
    BEKLE(kos(o, g).araliklar.size() == 1);
    const auto t = kos(o, g, {}, 100003, 200001);
    BEKLE(t.araliklar.size() == 1 && t.araliklar[0].bas == 100003 && t.araliklar[0].son == 200001);
    efekt_ayarla(o, "eylem", 1);
    BEKLE(kos(o, g, {}, 100003, 200001).ses[0].size() == 480000 - 99998 + 24000);
}

SINAMA("normalize: Audacity formuluyle birebir")
{
    for (const double hiz : { 44100.0, 48000.0, 96000.0 }) {
        for (const int kanal : { 1, 2, 3, 6 }) {
            for (const bool dc : { false, true }) {
                for (const bool ayri : { false, true }) {
                    auto g = gurultu(kanal, 600001, 0.2f, 8);
                    for (std::size_t k = 0; k < g.size(); ++k) {
                        for (auto& x : g[k]) {
                            x = x * (0.3f + 0.1f * static_cast<float>(k)) + 0.05f;
                        }
                    }
                    Ornek o("normalize", hiz, kanal, 512);
                    efekt_ayarla(o, "tepe", -3);
                    efekt_ayarla(o, "dc", dc);
                    efekt_ayarla(o, "ayri", ayri);
                    const auto t = kos(o, g);
                    BEKLE(t.kod == EFEKT_TAMAM);
                    auto b = g;
                    std::vector<float> uc;
                    for (auto& k : b) {
                        double toplam = 0;
                        for (const float x : k) {
                            toplam += x;
                        }
                        const float kayma = dc ? static_cast<float>(-toplam / static_cast<double>(k.size())) : 0.0f;
                        float u = 0;
                        for (auto& x : k) {
                            x = x + kayma;
                            u = std::max(u, std::fabs(x));
                        }
                        uc.push_back(u);
                    }
                    const float enBuyuk = *std::max_element(uc.begin(), uc.end());
                    const float oran = static_cast<float>(std::pow(10.0, -3.0 / 20));
                    for (std::size_t k = 0; k < b.size(); ++k) {
                        const float c = oran / (ayri ? uc[k] : enBuyuk);
                        for (auto& x : b[k]) {
                            x = x * c;
                        }
                    }
                    BEKLE(birebir(t.ses, b));
                }
            }
        }
    }
}

SINAMA("normalize: sessiz ses, kapali ayarlar, secim")
{
    Ornek o("normalize", 48000, 2, 512);
    const Kanallar sessiz(2, std::vector<float>(5000));
    BEKLE(birebir(kos(o, sessiz).ses, sessiz));
    const auto g = gurultu(2, 5000, 0.2f);
    const auto t = kos(o, g, { "sonuc-tepe-dbfs" }, 1000, 3000);
    BEKLE(std::equal(g[0].begin(), g[0].begin() + 1000, t.ses[0].begin()));
    BEKLE(std::equal(g[1].begin() + 3000, g[1].end(), t.ses[1].begin() + 3000));
    BEKLE(std::fabs(t.olcum.at("sonuc-tepe-dbfs") + 1) < 1e-4);
    efekt_ayarla(o, "yukselt", 0);
    efekt_ayarla(o, "dc", 0);
    BEKLE(birebir(kos(o, g).ses, g));
}

SINAMA("fade: dogrusal egri Audacity formuluyle birebir")
{
    for (const int kanal : { 1, 2, 3 }) {
        for (const int boy : { 1, 2, 100, 600011 }) {
            for (const int yon : { 0, 1 }) {
                Ornek o("fade", 48000, kanal, 512);
                efekt_ayarla(o, "yon", yon);
                const auto g = gurultu(kanal, boy, 0.5f, 2);
                auto b = g;
                for (auto& k : b) {
                    for (int i = 0; i < boy; ++i) {
                        auto& x = k[static_cast<std::size_t>(i)];
                        x = x * static_cast<float>(yon == 0 ? i : boy - 1 - i) / static_cast<float>(boy);
                    }
                }
                BEKLE(birebir(kos(o, g).ses, b));
            }
        }
    }
}

SINAMA("fade: egrilerin bas, orta ve son degerleri")
{
    const Kanallar bir(1, std::vector<float>(1000, 1.0f));
    const auto egri = [&](int no, int yon, double bukum = 0, double az = 0, double cok = 100) {
        Ornek o("fade", 48000, 1, 512);
        efekt_ayarla(o, "yon", yon);
        efekt_ayarla(o, "egri", no);
        efekt_ayarla(o, "bukum", bukum);
        efekt_ayarla(o, "bir-uc", az);
        efekt_ayarla(o, "obur-uc", cok);
        return kos(o, bir).ses[0];
    };
    const double x = std::pow(10.0, 15.311 / 20);
    const double orta[] { 0.5, (std::pow(10.0, -1.5) - 0.001) / 0.999, (std::sqrt(x) - x) / (1 - x), std::sqrt(0.5),
                          std::sqrt(0.5), 0.5, 0.5, 0.5 };
    for (int no = 1; no < 8; ++no) {
        const auto a = egri(no, 0);
        const auto k = egri(no, 1);
        BEKLE(std::fabs(a[0]) < 1e-7 && std::fabs(a[999] - 1) < 0.01);
        BEKLE(std::fabs(k[0] - 1) < 1e-7 && std::fabs(k[999]) < 0.04);
        BEKLE(std::fabs(a[500] - orta[no]) < 1e-6 && std::fabs(k[500] - orta[no]) < 1e-6);
        BEKLE(std::is_sorted(a.begin(), a.end()) && std::is_sorted(k.rbegin(), k.rend()));
        bool ayna = true;
        for (std::size_t i = 1; i < 1000; ++i) {
            ayna = ayna && std::fabs(a[i] - k[1000 - i]) < 1e-6f;
        }
        BEKLE(ayna);
    }
    const auto ac = egri(4, 0);
    const auto kap = egri(4, 1);
    double enBuyuk = 0;
    for (std::size_t i = 0; i < 1000; ++i) {
        enBuyuk = std::max(enBuyuk, std::fabs(static_cast<double>(ac[i]) * ac[i] + static_cast<double>(kap[i]) * kap[i] - 1));
    }
    olc("kosinus acilis+kapanis guc toplaminin 1'den sapmasi", enBuyuk, "");
    BEKLE(enBuyuk < 1e-6);
    BEKLE(std::fabs(db(egri(7, 0, 50)[500]) + 3) < 0.05);
    BEKLE(std::fabs(db(egri(7, 0, -50)[500]) + 12) < 0.1);
    olc("S egrisi bukum %50 orta nokta, beklenen -3", db(egri(7, 0, 50)[500]), "dB");
    olc("S egrisi bukum %-50 orta nokta, beklenen -12", db(egri(7, 0, -50)[500]), "dB");
    const auto dar = egri(6, 0, 0, 50, 80);
    BEKLE(std::fabs(dar[0] - 0.5) < 1e-6 && std::fabs(dar[500] - 0.65) < 1e-6);
    BEKLE(egri(6, 0, 30)[500] > egri(6, 0, 0)[500] && egri(6, 0, -30)[500] < egri(6, 0, 0)[500]);
}

SINAMA("ters-cal ve faz-cevir")
{
    for (const int kanal : { 1, 2, 3 }) {
        const auto g = gurultu(kanal, 300001, 0.5f);
        Ornek o("ters-cal", 44100, kanal, 512);
        auto b = g;
        for (auto& k : b) {
            std::reverse(k.begin(), k.end());
        }
        const auto t = kos(o, g).ses;
        BEKLE(birebir(t, b));
        BEKLE(birebir(kos(o, t).ses, g));
        b = g;
        for (auto& k : b) {
            std::reverse(k.begin() + 7, k.begin() + 1234);
        }
        BEKLE(birebir(kos(o, g, {}, 7, 1234).ses, b));
        Ornek f("faz-cevir", 44100, kanal, 4096);
        b = g;
        for (auto& k : b) {
            for (auto& x : k) {
                x = -x;
            }
        }
        BEKLE(birebir(kos(f, g).ses, b));
        for (const int blok : { 64, 480, 4096 }) {
            BEKLE(birebir(canliKos(f, g, blok), b));
        }
        const Kanallar kisa(static_cast<std::size_t>(kanal), std::vector<float>(300, 0.25f));
        BEKLE(birebir(canliKos(f, kisa, 1), Kanallar(static_cast<std::size_t>(kanal), std::vector<float>(300, -0.25f))));
    }
}

SINAMA("fade: Audacity sinifi blok boyundan bagimsiz")
{
    const auto g = gurultu(1, 20000, 0.5f);
    for (const bool acilis : { true, false }) {
        std::vector<std::vector<float>> c;
        for (const std::size_t blok : { 1u, 64u, 480u, 4096u }) {
            AcikFade f(acilis, 20000);
            auto ayar = f.MakeSettings();
            f.ProcessInitialize(ayar, 48000, nullptr);
            std::vector<float> y(20000);
            for (std::size_t i = 0; i < y.size(); i += blok) {
                const float* gi[] { g[0].data() + i };
                float* ci[] { y.data() + i };
                f.ProcessBlock(ayar, gi, ci, std::min(blok, y.size() - i));
            }
            c.push_back(y);
        }
        BEKLE(c[0] == c[1] && c[0] == c[2] && c[0] == c[3]);
    }
}
