#include "ortak.h"

#include <array>

#include "au3-math/Reverb_libSoX.h"
#include "effects/builtin_collection/reverb/reverbeffect.h"

using namespace sinama;
using namespace sinama::ton;

namespace {
const Ayarlar ayar { { "oda", 40 }, { "on-gecikme", 23 }, { "suren", 70 }, { "sonum", 30 }, { "alt", 60 },
                     { "ust", 80 }, { "islak", -4 }, { "kuru", -2 }, { "genislik", 65 } };

Kanallar dogrudan(const Kanallar& g, double hiz, double genislik, bool duzelt)
{
    const std::size_t n = g[0].size();
    std::vector<reverb_t> r(g.size());
    std::vector<std::array<float*, 2>> islak(g.size());
    for (std::size_t k = 0; k < g.size(); ++k) {
        reverb_create(&r[k], hiz, -4, 40, 70, 30, 23, g.size() == 2 ? genislik : 0, 60, 80, n, islak[k].data());
        std::memcpy(fifo_write(&r[k].input_fifo, n, g[k].data()), g[k].data(), n * sizeof(float));
        reverb_process(&r[k], n);
    }
    const float kuru = static_cast<float>(dB_to_linear(-2.0));
    Kanallar c(g.size(), std::vector<float>(n));
    for (std::size_t k = 0; k < g.size(); ++k) {
        for (std::size_t i = 0; i < n; ++i) {
            if (g.size() == 2 && !(genislik == 0 && duzelt)) {
                c[k][i] = static_cast<float>(kuru * g[k][i] + 0.5 * (islak[0][k][i] + islak[1][k][i]));
            } else {
                c[k][i] = kuru * g[k][i] + islak[k][0][i];
            }
        }
    }
    for (auto& x : r) {
        reverb_delete(&x);
    }
    return c;
}

double sonmeSn(const std::vector<float>& h, double hiz)
{
    std::vector<double> e(h.size() + 1);
    for (std::size_t i = h.size(); i-- > 0;) {
        e[i] = e[i + 1] + static_cast<double>(h[i]) * h[i];
    }
    std::size_t a = 0;
    while (a < h.size() && 10 * std::log10(e[a] / e[0]) > -5) {
        ++a;
    }
    std::size_t b = a;
    while (b < h.size() && 10 * std::log10(e[b] / e[0]) > -35) {
        ++b;
    }
    return 2 * static_cast<double>(b - a) / hiz;
}
}

SINAMA("yanki: libSoX cekirdegini dogrudan cagirmayla ayni, canli ve parca birebir, blok boyundan bagimsiz")
{
    double enCok = 0;
    for (const double hiz : hizlar) {
        for (const int kanal : { 1, 2, 3 }) {
            for (const auto& [genislik, duzelt] : std::initializer_list<std::pair<double, bool>> { { 65, false }, { 0, false }, { 0, true } }) {
                const auto g = gurultu(kanal, karsilastirmaKare, 0.2f);
                Ornek p("yanki", hiz, kanal, 512);
                ver(p, ayar);
                ver(p, { { "genislik", genislik }, { "genislik-duzelt", duzelt } });
                const auto bek = parcaKos(p, g).ses;
                enCok = std::max(enCok, enBuyukFark(bek, dogrudan(g, hiz, genislik, duzelt)));
                for (const int blok : bloklar) {
                    Ornek o("yanki", hiz, kanal, blok);
                    ver(o, ayar);
                    ver(o, { { "genislik", genislik }, { "genislik-duzelt", duzelt } });
                    BEKLE(birebir(canliKos(o, g, blok), bek));
                    efekt_sifirla(o);
                    BEKLE(birebir(canliKos(o, g, blok), bek));
                }
            }
        }
    }
    olc("dogrudan cagirmaya gore en buyuk fark", enCok, "");
    BEKLE(enCok < 1e-6);
}

SINAMA("yanki: calarken ayar degisince temiz baslar")
{
    for (const int duzelt : { 0, 1 }) {
        Ornek o("yanki", 48000, 2, 512);
        ver(o, ayar);
        efekt_ayarla(o, "genislik-duzelt", duzelt);
        const auto g = gurultu(2, 9000, 0.2f);
        const auto bek = parcaKos(o, g).ses;
        efekt_ayarla(o, "genislik", 0);
        const auto bekDar = parcaKos(o, g).ses;
        efekt_ayarla(o, "genislik", 65);
        double enCok = 0;
        for (int i = 0; i < 3; ++i) {
            canliKos(o, g, 512);
            efekt_ayarla(o, "genislik", 0);
            enCok = std::max(enCok, enBuyukFark(canliKos(o, g, 512), bekDar));
            efekt_ayarla(o, "genislik", 65);
            enCok = std::max(enCok, enBuyukFark(canliKos(o, g, 512), bek));
        }
        olc("temiz baslangica gore en buyuk fark", enCok, "");
        BEKLE(enCok < 1e-5);
    }
}

SINAMA("yanki: ayar degisirken bellek ayrilmaz")
{
    Ornek o("yanki", 96000, 3, 4096);
    for (int i = 0; i < 40; ++i) {
        efekt_ayarla(o, "on-gecikme", (i * 53) % 201);
        efekt_ayarla(o, "oda", (i * 37) % 101);
        efekt_ayarla(o, "genislik", (i % 3) * 50);
        efekt_ayarla(o, "islak", i % 10);
        canliKos(o, gurultu(3, 6000, 0.1f), i % 2 ? 4096 : 333);
    }
    BEKLE(true);
}

SINAMA("yanki: Audacity'nin iki kusuru")
{
    using R = au::effects::ReverbEffect;
    R e;
    auto s = e.MakeSettings();
    auto& r = R::GetSettings(s);
    r.mWetOnly = true;
    r.mStereoWidth = 0;
    const auto kos = [&](bool durdur) {
        const auto i = e.MakeInstance();
        i->RealtimeInitialize(s, 48000, 512);
        i->RealtimeAddProcessor(s, nullptr, 2, 48000);
        if (durdur) {
            i->RealtimeSuspend();
            i->RealtimeResume();
        }
        const auto g = darbe(2, 9600);
        Kanallar c(2, std::vector<float>(9600));
        for (std::size_t k = 0; k < 9600; k += 480) {
            const float* gu[] { g[0].data() + k, g[1].data() + k };
            float* cu[] { c[0].data() + k, c[1].data() + k };
            i->RealtimeProcess(0, s, gu, cu, 480);
        }
        return c;
    };
    const auto sifir = kos(false);
    olc("genislik 0, sol etkin", db(etkinDeger(sifir[0], 0, 9600) + 1e-12), "dBFS");
    olc("genislik 0, sag etkin", db(etkinDeger(sifir[1], 0, 9600) + 1e-12), "dBFS");
    Ornek o("yanki", 48000, 2, 480);
    ver(o, { { "genislik", 0 }, { "yalniz-islak", 1 }, { "genislik-duzelt", 1 } });
    const auto bizim = canliKos(o, darbe(2, 9600), 480);
    olc("genislik 0, duzeltme acik, sag etkin", db(etkinDeger(bizim[1], 0, 9600) + 1e-12), "dBFS");
    r.mStereoWidth = 100;
    r.mPreDelay = 200;
    const auto ilk = [](const Kanallar& c) {
        return static_cast<double>(std::find_if(c[0].begin(), c[0].end(), [](float x) { return x != 0; }) - c[0].begin()) / 48;
    };
    r.mRoomSize = 0;
    olc("on gecikme 200 ms, ilk yanki", ilk(kos(false)), "ms");
    olc("on gecikme 200 ms, durdurup surdurunce ilk yanki", ilk(kos(true)), "ms");
}

SINAMA("yanki: sonme suresi ve kuyruk")
{
    for (const double suren : { 0.0, 50.0, 100.0 }) {
        Ornek o("yanki", 48000, 1, 512);
        ver(o, { { "suren", suren }, { "yalniz-islak", 1 }, { "sonum", 0 } });
        const auto kuyruk = static_cast<int>(efekt_kuyruk(o));
        const auto h = canliKos(o, darbe(1, kuyruk + 4800), 4096)[0];
        double tepe = 0;
        for (std::size_t i = 0; i + 480 < h.size(); i += 480) {
            tepe = std::max(tepe, etkinDeger(h, i, i + 480));
        }
        std::printf("    yanki suresi %%%.0f: RT60 %.2f sn, bildirilen kuyruk %.2f sn, kuyruk sonunda tepeye gore %.1f dB\n", suren,
                    sonmeSn(h, 48000), kuyruk / 48000.0,
                    db(etkinDeger(h, static_cast<std::size_t>(kuyruk), h.size()) / tepe + 1e-12));
        BEKLE(etkinDeger(h, static_cast<std::size_t>(kuyruk), h.size()) < tepe * 0.001);
    }
    Ornek o("yanki", 48000, 2, 512);
    const auto g = gurultu(2, 20000, 0.2f);
    const auto kapali = parcaKos(o, g, 1000, 9000).ses;
    BEKLE(kapali[0].size() == 20000);
    efekt_ayarla(o, "kuyruk-ekle", 1);
    const auto acik = parcaKos(o, g, 1000, 9000).ses;
    BEKLE(static_cast<std::int64_t>(acik[0].size()) == 9000 + efekt_kuyruk(o));
    BEKLE(std::equal(acik[0].begin(), acik[0].begin() + 9000, kapali[0].begin()));
    BEKLE(etkinDeger(acik[0], 20000, 24000) > 0.001);
}

SINAMA("yanki: parametreler ve hiz")
{
    parametrelerEtkili("yanki", { { "genislik", 0 } }, { { "genislik-duzelt", 1 } }, 9000);
    parametrelerEtkili("yanki", ayar,
                       { { "oda", 90 }, { "on-gecikme", 5 }, { "suren", 20 }, { "sonum", 90 }, { "alt", 0 }, { "ust", 10 },
                         { "islak", 3 }, { "kuru", -9 }, { "genislik", 10 }, { "yalniz-islak", 1 } },
                       9000);
    hizOlc("yanki", {});
}
