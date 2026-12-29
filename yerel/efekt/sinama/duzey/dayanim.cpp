#include "ortak.h"

#include <algorithm>
#include <cstring>

using namespace sinama;
using namespace duzey_sinama;

namespace {
const char* const kimlikler[] { "ses-yuksekligi", "ses-yuksekligi-olc", "normalize", "sessizlik", "fade", "ters-cal",
                                "faz-cevir", "ton", "kayan-ton", "gurultu-uret", "sessizlik-uret", "telefon-tusu" };

struct Izleyici
{
    int sayi = 0;
    int durdur = 0;
    double son = 0;
    bool artan = true;
};

int32_t izle(void* k, double oran)
{
    auto& i = *static_cast<Izleyici*>(k);
    i.artan = i.artan && oran >= i.son - 1e-9 && oran <= 1.0 + 1e-9;
    i.son = oran;
    ++i.sayi;
    return i.durdur == 0 || i.sayi < i.durdur ? 1 : 0;
}
}

SINAMA("duzey: ilerleme geri gitmez, ortada iptal edilir")
{
    const auto g = gurultu(2, 1500000, 0.3f);
    for (const char* kimlik : kimlikler) {
        for (const int tarz : { 0, 1 }) {
            Ornek o(kimlik, 48000, 2, 512);
            if (tarz == 1) {
                efekt_ayarla(o, "egri", 5);
                efekt_ayarla(o, "eylem", 1);
                efekt_ayarla(o, "esik", -20);
                efekt_ayarla(o, "yontem", 1);
            }
            Izleyici i;
            BEKLE(parcaKos(o, g, 0, 0, izle, &i).kod == EFEKT_TAMAM);
            if (!i.artan) {
                std::printf("    %s tarz %d: ilerleme geri gitti\n", kimlik, tarz);
            }
            BEKLE(i.artan);
            int denenen = 0;
            for (int d = 2; d <= i.sayi; d += std::max(1, i.sayi / 4)) {
                Izleyici j;
                j.durdur = d;
                const auto t = parcaKos(o, g, 0, 0, izle, &j);
                BEKLE(t.kod == EFEKT_IPTAL && t.ses.empty());
                ++denenen;
            }
            std::printf("    %s tarz %d: %d bildirim, %d yerde iptal denendi\n", kimlik, tarz, i.sayi, denenen);
        }
    }
}

SINAMA("duzey: uc ornekleme hizlari ve 32 kanal")
{
    for (const char* kimlik : kimlikler) {
        for (const double hiz : { 1000.0, 3999.0, 4000.0, 11025.0, 192000.0, 768000.0 }) {
            for (const int kanal : { 1, 2, 32 }) {
                Ornek o(kimlik, hiz, kanal, 512);
                const auto t = parcaKos(o, gurultu(kanal, 30000, 0.3f));
                const bool dusuk = hiz < 4000 && std::strncmp(kimlik, "ses-yuksekligi", 14) == 0;
                const bool frekans = hiz < 2000 && std::strcmp(kimlik, "kayan-ton") == 0;
                BEKLE(dusuk || frekans ? t.kod == EFEKT_HATA_ISLEM : t.kod >= 0 && t.ses.size() == static_cast<std::size_t>(kanal));
                bool saglam = true;
                for (const auto& k : t.ses) {
                    saglam = saglam && std::all_of(k.begin(), k.end(), [](float x) { return std::isfinite(x) && std::fabs(x) < 100; });
                }
                BEKLE(saglam);
            }
        }
    }
}

SINAMA("duzey: uzun ses, uzak secim")
{
    constexpr int kare = 20000003;
    Kanallar g(1, std::vector<float>(kare, 0.25f));
    std::fill(g[0].begin() + 17000001, g[0].begin() + 18000002, 0.0f);
    Ornek s("sessizlik", 44100, 1, 512);
    const auto t = kos(s, g);
    BEKLE(t.araliklar.size() == 1 && t.araliklar[0].bas == 17000001 && t.araliklar[0].son == 18000002);
    for (const char* kimlik : { "ton", "telefon-tusu", "sessizlik-uret", "normalize", "fade" }) {
        Ornek o(kimlik, 44100, 1, 512);
        const auto y = kos(o, g, {}, 19000001, 19400004);
        BEKLE(y.kod == EFEKT_TAMAM && y.ses[0].size() == g[0].size());
        BEKLE(y.ses[0].size() == g[0].size() && std::equal(g[0].begin(), g[0].begin() + 19000001, y.ses[0].begin())
              && std::equal(g[0].begin() + 19400004, g[0].end(), y.ses[0].begin() + 19400004));
    }
}

SINAMA("duzey: her parametre sonucu degistirir")
{
    struct Durum
    {
        const char* kimlik;
        const char* parametre;
        double deger;
        std::vector<std::pair<const char*, double>> on;
    };
    const std::vector<Durum> liste {
        { "ses-yuksekligi", "hedef", -16, {} }, { "ses-yuksekligi", "yontem", 1, {} },
        { "ses-yuksekligi", "hedef-rms", -30, { { "yontem", 1 } } }, { "ses-yuksekligi", "ayri", 1, {} },
        { "normalize", "tepe", -6, {} }, { "normalize", "yukselt", 0, {} }, { "normalize", "dc", 0, {} },
        { "normalize", "ayri", 1, {} }, { "sessizlik", "eylem", 1, {} }, { "sessizlik", "eylem", 2, {} },
        { "sessizlik", "esik", -80, { { "eylem", 1 } } }, { "sessizlik", "en-kisa", 5, { { "eylem", 1 } } },
        { "sessizlik", "kalan", 0.1, { { "eylem", 1 } } }, { "sessizlik", "oran", 10, { { "eylem", 2 } } },
        { "fade", "yon", 1, {} }, { "fade", "egri", 3, {} }, { "fade", "bukum", 40, { { "egri", 6 } } },
        { "fade", "bir-uc", 20, { { "egri", 6 } } }, { "fade", "obur-uc", 70, { { "egri", 7 } } },
        { "ton", "frekans", 880, {} }, { "ton", "genlik", 0.2, {} }, { "ton", "dalga", 4, {} },
        { "kayan-ton", "bas-frekans", 100, {} }, { "kayan-ton", "son-frekans", 900, {} },
        { "kayan-ton", "bas-genlik", 0.3, {} }, { "kayan-ton", "son-genlik", 0.5, {} }, { "kayan-ton", "dalga", 1, {} },
        { "kayan-ton", "gecis", 1, {} }, { "gurultu-uret", "tur", 2, {} }, { "gurultu-uret", "genlik", 0.1, {} },
        { "gurultu-uret", "tohum", 5, {} }, { "telefon-tusu", "numara", 1, {} }, { "telefon-tusu", "hane", 9, {} },
        { "telefon-tusu", "onek", 1, {} }, { "telefon-tusu", "sonek", 2, {} }, { "telefon-tusu", "doluluk", 80, {} },
        { "telefon-tusu", "genlik", 0.2, {} }
    };
    auto g = gurultu(2, 144000, 0.3f);
    for (std::size_t i = 0; i < 144000; ++i) {
        g[1][i] = g[1][i] * 0.4f + 0.02f;
        if (i >= 48000 && i < 110000) {
            g[0][i] = g[1][i] = 0.001f;
        }
    }
    for (const auto& d : liste) {
        Ornek o(d.kimlik, 48000, 2, 512);
        for (const auto& a : d.on) {
            BEKLE(efekt_ayarla(o, a.first, a.second) == EFEKT_TAMAM);
        }
        const auto once = kos(o, g);
        BEKLE(efekt_ayarla(o, d.parametre, d.deger) == EFEKT_TAMAM);
        const auto sonra = kos(o, g);
        const bool degisti = once.kod == EFEKT_TAMAM && sonra.kod == EFEKT_TAMAM && !birebir(once.ses, sonra.ses);
        if (!degisti) {
            std::printf("    %s %s sonucu degistirmedi\n", d.kimlik, d.parametre);
        }
        BEKLE(degisti);
    }
}
