#include "ortak.h"

#include <immintrin.h>

#include "au3-builtin-effects/ScienFilterBase.h"

using namespace sinama;
using namespace sinama::ton;

namespace {
class Olcer final : public ScienFilterBase
{
public:
    Olcer(double hiz, int tur, int yon, int derece, float kesim)
    {
        mNyquist = hiz / 2;
        mFilterType = tur;
        mFilterSubtype = yon;
        mOrder = derece;
        mCutoff = kesim;
        mRipple = 1;
        mStopbandRipple = 30;
        CalcFilter();
    }
    double beklenenDb(double f) { return db(std::max(1e-12, static_cast<double>(FilterMagnAtFreq(static_cast<float>(f))))); }
    std::vector<float> dogrudan(const std::vector<float>& g)
    {
        std::vector<float> c(g.size());
        const float* gu[] { g.data() };
        float* cu[] { c.data() };
        EffectSettings s;
        ProcessInitialize(s, mNyquist * 2, nullptr);
        ProcessBlock(s, gu, cu, g.size());
        return c;
    }
};

Ayarlar ayar(int tur, int yon, int derece, double kesim)
{
    return { { "tur", tur }, { "yon", yon }, { "derece", derece }, { "frekans", kesim } };
}
}

SINAMA("klasik-suzgec: Audacity ile birebir, canli ve parca ayni, blok boyundan bagimsiz")
{
    for (const double hiz : hizlar) {
        for (const int kanal : { 1, 2 }) {
            const auto g = gurultu(kanal, karsilastirmaKare, 0.2f);
            for (int tur = 0; tur < 3; ++tur) {
                const int yon = tur % 2;
                const int derece = 5 + tur;
                Kanallar bek;
                for (const auto& k : g) {
                    bek.push_back(Olcer(hiz, tur, yon, derece, 300).dogrudan(k));
                }
                for (const int blok : bloklar) {
                    Ornek o("klasik-suzgec", hiz, kanal, blok);
                    ver(o, ayar(tur, yon, derece, 300));
                    BEKLE(birebir(canliKos(o, g, blok), bek));
                    if (blok == 480) {
                        BEKLE(birebir(parcaKos(o, g).ses, bek));
                    }
                }
            }
        }
    }
}

SINAMA("klasik-suzgec: frekans yaniti Audacity'nin kendi egrisiyle ayni")
{
    for (int tur = 0; tur < 3; ++tur) {
        double enCok = 0;
        for (int yon = 0; yon < 2; ++yon) {
            for (int derece = 1; derece <= 10; ++derece) {
                Olcer q(48000, tur, yon, derece, 1000);
                Ornek o("klasik-suzgec", 48000, 1, 512);
                ver(o, ayar(tur, yon, derece, 1000));
                const auto h = parcaKos(o, darbe(1, 24000)).ses[0];
                for (const double f : { 100.0, 500.0, 900.0, 1000.0, 1200.0, 2000.0, 8000.0 }) {
                    const double b = q.beklenenDb(f);
                    if (b > -90) {
                        enCok = std::max(enCok, std::abs(yanitDb(h, 48000, f) - b));
                    }
                }
            }
        }
        olc((std::string("tur ") + std::to_string(tur) + ", 1-10. derece, iki yon: en buyuk sapma").c_str(), enCok, "dB");
        BEKLE(enCok < 0.05);
    }
}

SINAMA("klasik-suzgec: islemci denormal sayilari sifirlarken uc ayar")
{
    const unsigned eski = _mm_getcsr();
    for (const auto& [kesim, derece] : std::initializer_list<std::pair<double, int>> { { 10, 10 }, { 20, 10 }, { 80, 10 }, { 80, 4 } }) {
        Ornek o("klasik-suzgec", 192000, 1, 4096);
        ver(o, ayar(0, 0, derece, kesim));
        const auto g = sinus(1, 192000 * 4, 192000, kesim / 2, 0.5f);
        Kanallar c(1, std::vector<float>(g[0].size()));
        _mm_setcsr(eski | 0x8040u);
        for (std::size_t i = 0; i < g[0].size(); i += 4000) {
            const float* gu[] { g[0].data() + i };
            float* cu[] { c[0].data() + i };
            efekt_isle(o, gu, cu, 4000);
        }
        _mm_setcsr(eski);
        const auto n = c[0].size();
        std::printf("    192 kHz, %d. derece, kesim %.0f Hz, kesim/2: %.3f dB\n", derece, kesim,
                    db(etkinDeger(c[0], n / 2, n) / etkinDeger(g[0], n / 2, n) + 1e-12));
    }
}

SINAMA("klasik-suzgec: uc ayarlar")
{
    for (const double hiz : { 48000.0, 192000.0 }) {
        for (const double kesim : { 10.0, 20.0, 80.0 }) {
            for (int tur = 0; tur < 3; ++tur) {
                Olcer q(hiz, tur, 0, 10, static_cast<float>(kesim));
                Ornek o("klasik-suzgec", hiz, 1, 4096);
                ver(o, ayar(tur, 0, 10, kesim));
                const auto g = sinus(1, static_cast<int>(hiz) * 4, hiz, kesim / 2, 0.5f);
                const auto c = canliKos(o, g, 4096);
                const auto n = c[0].size();
                std::printf("    %.0f Hz, tur %d, 10. derece, kesim %.0f Hz, kesim/2: olculen %.3f dB, beklenen %.3f dB\n", hiz,
                            tur, kesim, db(etkinDeger(c[0], n / 2, n) / etkinDeger(g[0], n / 2, n) + 1e-12),
                            q.beklenenDb(kesim / 2));
            }
        }
    }
}

SINAMA("klasik-suzgec: calarken derece degisir")
{
    Ornek o("klasik-suzgec", 48000, 2, 512);
    double enCok = 0;
    for (int i = 0; i < 60; ++i) {
        ver(o, ayar(i % 3, i % 2, 1 + i % 10, 50 + 300 * (i % 7)));
        for (const auto& k : canliKos(o, gurultu(2, 700, 0.2f, 3), 512)) {
            for (const float x : k) {
                enCok = std::max(enCok, static_cast<double>(std::abs(x)));
            }
        }
    }
    olc("en yuksek ornek (giris 0,2)", enCok, "");
    BEKLE(enCok < 5);
    BEKLE(efekt_kuyruk(o) > 0);
}

SINAMA("klasik-suzgec: ayar degisip oturunca Audacity ile ayni")
{
    Ornek o("klasik-suzgec", 48000, 1, 512);
    ver(o, ayar(1, 0, 10, 60));
    canliKos(o, gurultu(1, 9000, 0.2f), 512);
    ver(o, ayar(0, 1, 4, 80));
    const auto g = gurultu(1, 96000, 0.2f, 5);
    const auto c = canliKos(o, g, 512);
    const auto b = Olcer(48000, 0, 1, 4, 80).dogrudan(g[0]);
    double son = 0;
    for (std::size_t i = 48000; i < 96000; ++i) {
        son = std::max(son, std::abs(static_cast<double>(c[0][i]) - b[i]));
    }
    olc("1 sn sonra en buyuk fark", son, "");
    BEKLE(son < 1e-6);
}

SINAMA("klasik-suzgec: parametreler ve hiz")
{
    parametrelerEtkili("klasik-suzgec", ayar(1, 0, 4, 1000),
                       { { "tur", 0 }, { "yon", 1 }, { "derece", 7 }, { "frekans", 500 }, { "dalgalanma", 3 } }, 3000);
    parametrelerEtkili("klasik-suzgec", ayar(2, 0, 4, 1000), { { "bastirma", 60 } }, 3000);
    hizOlc("klasik-suzgec", ayar(0, 1, 4, 80));
}
