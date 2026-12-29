#include "ortak.h"

#include <mutex>
#include <thread>

using namespace sinama;
using namespace sinama::ton;

namespace {
const Ayarlar grafik { { "b63", -20 }, { "b1000", 9 }, { "b4000", -6 }, { "b12500", 5 } };
const Ayarlar egri { { "nokta", 4 }, { "f1", 80 }, { "d1", -40 }, { "f2", 200 }, { "d2", 0 },
                     { "f3", 3000 }, { "d3", 6 }, { "f4", 12000 }, { "d4", -10 } };
constexpr int kare = karsilastirmaKare;

void karsilastir(const char* kimlik, const Ayarlar& ayar)
{
    double enCok = 0;
    for (const double hiz : hizlar) {
        for (const int kanal : { 1, 2 }) {
            const auto g = gurultu(kanal, kare, 0.2f);
            Ornek p(kimlik, hiz, kanal, 512);
            ver(p, ayar);
            const auto parca = parcaKos(p, g).ses;
            const int gecikme = efekt_gecikme(p);
            const auto uzun = uzat(g, kare + gecikme);
            Kanallar ilk;
            for (const int blok : bloklar) {
                Ornek o(kimlik, hiz, kanal, blok);
                ver(o, ayar);
                const auto c = kaydir(canliKos(o, uzun, blok), gecikme, kare);
                if (ilk.empty()) {
                    ilk = c;
                    enCok = std::max(enCok, enBuyukFark(c, parca));
                }
                BEKLE(birebir(c, ilk));
            }
        }
    }
    olc((std::string(kimlik) + ": canli ile parca arasi en buyuk fark").c_str(), enCok, "");
    BEKLE(enCok < 2e-6);
}

std::vector<float> yanit(const char* kimlik, double hiz, const Ayarlar& ayar)
{
    Ornek o(kimlik, hiz, 1, 512);
    ver(o, ayar);
    return parcaKos(o, darbe(1, 16384, 8192)).ses[0];
}
}

SINAMA("esitleyici: grafik-eq canli ve parca ayni, blok boyundan bagimsiz") { karsilastir("grafik-eq", grafik); }
SINAMA("esitleyici: egri-eq canli ve parca ayni, blok boyundan bagimsiz") { karsilastir("egri-eq", egri); }

SINAMA("esitleyici: gecikme ve kuyruk")
{
    Ornek o("grafik-eq", 48000, 1, 512);
    BEKLE(efekt_gecikme(o) == 1024 + 4095 && efekt_kuyruk(o) == 4095);
    const auto c = canliKos(o, darbe(1, 12000, 100), 512)[0];
    const auto tepe = std::max_element(c.begin(), c.end()) - c.begin();
    BEKLE(tepe == 100 + 5119);
    olc("duz egri, tepe", *std::max_element(c.begin(), c.end()), "");
    efekt_ayarla(o, "uzunluk", 1000);
    BEKLE(efekt_gecikme(o) == 1024 + 500);
    olc("gecikme, uzunluk 8191, 48 kHz", 5119 / 48.0, "ms");
    olc("gecikme, uzunluk 1001, 48 kHz", 1524 / 48.0, "ms");
}

SINAMA("esitleyici: grafik-eq frekans yaniti")
{
    for (int e = 0; e < 3; ++e) {
        for (const double hiz : { 44100.0, 48000.0, 96000.0, 192000.0 }) {
            const auto h = yanit("grafik-eq", hiz, { { "b1000", 12 }, { "egri", e } });
            Ayarlar hepsi { { "egri", e } };
            const char* const adlar[] { "b20", "b25", "b31", "b40", "b50", "b63", "b80", "b100", "b125", "b160", "b200",
                                        "b250", "b315", "b400", "b500", "b630", "b800", "b1000", "b1250", "b1600", "b2000",
                                        "b2500", "b3150", "b4000", "b5000", "b6300", "b8000", "b10000", "b12500", "b16000",
                                        "b20000" };
            for (const char* a : adlar) {
                hepsi.push_back({ a, -6 });
            }
            const auto d = yanit("grafik-eq", hiz, hepsi);
            double sapma = 0;
            for (const double f : { 100.0, 300.0, 1000.0, 3000.0, 10000.0 }) {
                sapma = std::max(sapma, std::abs(yanitDb(d, hiz, f) + 6));
            }
            std::printf("    egri %d, %.0f Hz: 1 kHz bandi +12 -> 1 kHz'te %.2f dB, 1,25 kHz'te %.2f dB, 2 kHz'te %.2f dB; "
                        "hepsi -6 -> en buyuk sapma %.3f dB\n",
                        e, hiz, yanitDb(h, hiz, 1000), yanitDb(h, hiz, 1250), yanitDb(h, hiz, 2000), sapma);
            BEKLE(std::abs(yanitDb(h, hiz, 1000) - (e == 0 ? 9 : 12)) < (hiz > 48000 ? 0.5 : 0.3));
            BEKLE(sapma < 0.1);
        }
    }
}

SINAMA("esitleyici: kubik egri dusuk hizda")
{
    for (const double hiz : { 8000.0, 16000.0, 22050.0, 32000.0, 40000.0, 44100.0 }) {
        for (int e = 0; e < 3; ++e) {
            const auto h = yanit("grafik-eq", hiz, { { "b1000", 12 }, { "egri", e } });
            std::printf("    %.0f Hz, egri %d: 500 Hz %.2f dB, 1 kHz %.2f dB, 3 kHz %.2f dB\n", hiz, e, yanitDb(h, hiz, 500),
                        yanitDb(h, hiz, 1000), yanitDb(h, hiz, 3000));
            BEKLE(std::abs(yanitDb(h, hiz, 1000) - (e == 0 ? 9 : 12)) < 0.3);
        }
    }
}

SINAMA("esitleyici: egri-eq frekans yaniti")
{
    for (const double hiz : hizlar) {
        const auto h = yanit("egri-eq", hiz, egri);
        double sapma = 0;
        for (const auto& [f, d] : std::initializer_list<std::pair<double, double>> { { 200, 0 }, { 3000, 6 }, { 12000, -10 } }) {
            sapma = std::max(sapma, std::abs(yanitDb(h, hiz, f) - d));
        }
        olc((std::to_string(static_cast<int>(hiz)) + " Hz: noktalarda en buyuk sapma").c_str(), sapma, "dB");
        BEKLE(sapma < (hiz > 48000 ? 1.0 : 0.5));
        const auto t = yanit("egri-eq", hiz, { { "hazir", 7 } });
        double ts = 0;
        for (const auto& [f, d] : std::initializer_list<std::pair<double, double>> {
                 { 250, -7.243 }, { 315, -2.245 }, { 1000, 0 }, { 3150, -0.874 }, { 4000, -3.992 }, { 5000, -9.993 } }) {
            ts = std::max(ts, std::abs(yanitDb(t, hiz, f) - d));
        }
        olc((std::to_string(static_cast<int>(hiz)) + " Hz: Telefon egrisi, Audacity noktalarindan sapma").c_str(), ts, "dB");
        BEKLE(ts < 0.5);
    }
    for (int i = 1; i <= 10; ++i) {
        const auto h = yanit("egri-eq", 48000, { { "hazir", i } });
        std::printf("    hazir %d: 50 Hz %.1f, 100 Hz %.1f, 1 kHz %.1f, 5 kHz %.1f, 12 kHz %.1f dB\n", i, yanitDb(h, 48000, 50),
                    yanitDb(h, 48000, 100), yanitDb(h, 48000, 1000), yanitDb(h, 48000, 5000), yanitDb(h, 48000, 12000));
    }
}

SINAMA("esitleyici: yuksek hizda alt frekans ayrintisi")
{
    double taban = 0;
    for (const double hiz : { 48000.0, 96000.0, 192000.0 }) {
        for (const int acik : { 0, 1 }) {
            Ornek o("egri-eq", hiz, 1, 512);
            ver(o, { { "hazir", 5 }, { "yuksek-hiz", acik } });
            const auto h = parcaKos(o, darbe(1, 65536, 32768)).ses[0];
            std::printf("    %.0f Hz, duzeltme %d, 'Konusma icin alt kesme': 50 Hz %.1f dB, 65 Hz %.1f dB, 100 Hz %.2f dB\n", hiz, acik,
                        yanitDb(h, hiz, 50), yanitDb(h, hiz, 65), yanitDb(h, hiz, 100));
            if (hiz == 48000) {
                taban = yanitDb(h, hiz, 65);
            } else if (acik) {
                BEKLE(std::abs(yanitDb(h, hiz, 65) - taban) < 0.5 && yanitDb(h, hiz, 50) < -60);
            }
        }
    }
    for (const double hiz : { 96000.0, 192000.0 }) {
        const auto g = gurultu(2, kare, 0.2f);
        Ornek p("grafik-eq", hiz, 2, 512);
        ver(p, grafik);
        efekt_ayarla(p, "yuksek-hiz", 1);
        const auto parca = parcaKos(p, g).ses;
        for (const int blok : { 64, 4096 }) {
            Ornek o("grafik-eq", hiz, 2, blok);
            ver(o, grafik);
            efekt_ayarla(o, "yuksek-hiz", 1);
            efekt_sifirla(o);
            const int gecikme = efekt_gecikme(o);
            BEKLE(gecikme == (1024 + 4095) * (hiz > 100000 ? 4 : 2));
            BEKLE(birebir(kaydir(canliKos(o, uzat(g, kare + gecikme), blok), gecikme, kare), parca));
        }
    }
}

SINAMA("esitleyici: calarken degisim tiklamaz")
{
    for (const double seviye : { -20.0, 20.0 }) {
        Ornek o("grafik-eq", 48000, 1, 480);
        const auto g = sinus(1, 96000, 48000, 1000, 0.05f);
        auto once = canliKos(o, { { g[0].begin(), g[0].begin() + 48000 } }, 480)[0];
        ver(o, { { "b800", seviye }, { "b1000", seviye }, { "b1250", seviye } });
        const auto sonra = canliKos(o, { { g[0].begin() + 48000, g[0].end() } }, 480)[0];
        once.insert(once.end(), sonra.begin(), sonra.end());
        const double w = 2 * std::cos(2 * pi * 1000 / 48000);
        double enCok = 0;
        for (std::size_t i = 20002; i < once.size(); ++i) {
            enCok = std::max(enCok, std::abs(static_cast<double>(once[i]) - w * once[i - 1] + once[i - 2]));
        }
        olc("degisim sirasinda 1 kHz disinda kalan en buyuk artik", db(enCok), "dBFS");
        olc("son duzey degisimi", db(etkinDeger(once, 80000, 96000) / etkinDeger(once, 30000, 46000)), "dB");
        BEKLE(db(enCok) < -60);
    }
}

SINAMA("esitleyici: calarken uzunluk ve egri degisir")
{
    Ornek o("egri-eq", 48000, 2, 512);
    for (int i = 0; i < 30; ++i) {
        ver(o, { { "hazir", i % 11 }, { "uzunluk", 21 + i * 281 }, { "dogrusal", i % 2 } });
        canliKos(o, gurultu(2, 1500, 0.2f), 512);
    }
    const auto g = gurultu(2, kare, 0.2f);
    efekt_sifirla(o);
    const int gecikme = efekt_gecikme(o);
    BEKLE(enBuyukFark(kaydir(canliKos(o, uzat(g, kare + gecikme), 512), gecikme, kare), parcaKos(o, g).ses) < 2e-6);
}

SINAMA("esitleyici: birkac is parcacigi ayni anda ayarlar")
{
    const auto g = gurultu(1, 6000, 0.2f);
    const Ayarlar a { { "egri", 2 }, { "b1000", 9 }, { "b100", -9 } };
    Ornek ref("grafik-eq", 48000, 1, 512);
    ver(ref, a);
    const auto bek = parcaKos(ref, g).ses;
    std::vector<Kanallar> c(4);
    std::vector<std::thread> t;
    for (auto& s : c) {
        t.emplace_back([&] {
            for (int i = 0; i < 5; ++i) {
                int32_t h = 0;
                auto* o = efekt_olustur("grafik-eq", 48000, 1, 512, &h);
                for (const auto& [k, d] : a) {
                    efekt_ayarla(o, k, d);
                }
                const float* gu[] { g[0].data() };
                const efekt_parca p { gu, 6000, 0, 0 };
                efekt_sonuc* r = nullptr;
                efekt_parca_isle(o, &p, nullptr, nullptr, &r);
                s = { { efekt_sonuc_veri(r, 0), efekt_sonuc_veri(r, 0) + 6000 } };
                efekt_sonuc_sil(r);
                efekt_sil(o);
            }
        });
    }
    for (auto& x : t) {
        x.join();
    }
    for (const auto& s : c) {
        BEKLE(birebir(s, bek));
    }
}

SINAMA("esitleyici: parametreler ve hiz")
{
    parametrelerEtkili("grafik-eq", grafik,
                       { { "b20", 9 }, { "b500", 9 }, { "b20000", 9 }, { "egri", 1 }, { "egri", 2 }, { "uzunluk", 501 } }, 9000);
    parametrelerEtkili("egri-eq", egri,
                       { { "hazir", 3 }, { "dogrusal", 1 }, { "uzunluk", 501 }, { "nokta", 2 }, { "f1", 50 }, { "d1", -3 },
                         { "f4", 9000 }, { "d4", 4 } },
                       9000);
    Ornek o("grafik-eq", 48000, 1, 512);
    olc("bir bant degisince yeni egri hesabi", sureSn([&] { efekt_ayarla(o, "b1000", 3); }) * 1000, "ms");
    hizOlc("grafik-eq", grafik);
    hizOlc("egri-eq", egri);
    hizOlc("grafik-eq", grafik, 192000);
    hizOlc("grafik-eq", { { "b1000", 6 }, { "yuksek-hiz", 1 } }, 192000);
}

SINAMA("esitleyici: kisa parca uzun parcanin basiyla ayni")
{
    for (const char* kimlik : { "grafik-eq", "egri-eq" }) {
        for (const int n : { 1, 17, 1000, 4000, 4095, 4096, 8190, 8193, 8194, 9000 }) {
            Ornek o(kimlik, 48000, 2, 512);
            ver(o, kimlik[0] == 'g' ? grafik : egri);
            const auto g = gurultu(2, n, 0.2f);
            const auto kisa = parcaKos(o, g).ses;
            const auto uzun = kaydir(parcaKos(o, uzat(g, 30000)).ses, 0, n);
            olc((std::to_string(n) + " kare, fark").c_str(), enBuyukFark(kisa, uzun), "");
            BEKLE(enBuyukFark(kisa, uzun) == 0);
        }
    }
}

SINAMA("esitleyici: cok kanalli uc ve rastgele ayar")
{
    for (const char* kimlik : { "egri-eq", "grafik-eq" }) {
        const auto* t = efekt_bul(kimlik);
        for (const int kanal : { 3, 8 }) {
            for (const double hiz : { 1000.0, 48000.0, 192000.0 }) {
                for (int tarz = 0; tarz < 3; ++tarz) {
                    Ornek o(kimlik, hiz, kanal, 512);
                    for (int i = 0; i < t->parametre_sayisi; ++i) {
                        const auto& p = t->parametreler[i];
                        const double oran = tarz == 2 ? std::fmod(0.37 * (i + 1) * (kanal + 1), 1.0) : tarz;
                        efekt_ayarla_sira(o, i, p.enaz + oran * (p.encok - p.enaz));
                    }
                    efekt_sifirla(o);
                    for (const int n : { 1, 17, 5000 }) {
                        const auto g = gurultu(kanal, n, 0.5f);
                        canliKos(o, g, 512);
                        BEKLE(parcaKos(o, g).kod == EFEKT_TAMAM);
                    }
                }
            }
        }
    }
}
