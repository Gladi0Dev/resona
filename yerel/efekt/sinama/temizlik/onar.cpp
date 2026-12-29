#include "yardimci.h"

#include <algorithm>
#include <cstdlib>
#include <cstring>

#include "au3-math/InterpolateAudio.h"

using namespace sinama;
using namespace temizlikSinama;

namespace {
Kanallar harmonik(int kanal, int kare, double hiz)
{
    Kanallar c(static_cast<std::size_t>(kanal), std::vector<float>(static_cast<std::size_t>(kare)));
    for (int h = 1; h <= 10; ++h) {
        c = topla(c, sinus(kanal, kare, hiz, 150 * h, 0.2f / static_cast<float>(h)));
    }
    return c;
}

Kanallar bozuk(Kanallar c, std::size_t bas, std::size_t n)
{
    for (auto& k : c) {
        std::fill(k.begin() + static_cast<std::ptrdiff_t>(bas), k.begin() + static_cast<std::ptrdiff_t>(bas + n), 0.0f);
    }
    return c;
}

double goreliHata(const Kanallar& temiz, const Kanallar& c, std::size_t bas, std::size_t n)
{
    const auto fark = topla(c, temiz, -1);
    return db(etkinDeger(fark[0], bas, bas + n) / etkinDeger(temiz[0], bas, bas + n));
}
}

SINAMA("onar: Audacity InterpolateAudio ile birebir")
{
    int kosan = 0;
#ifdef EFEKT_DENETIM
    const std::vector<double> hizlar { 48000.0 };
#else
    const std::vector<double> hizlar { 44100.0, 48000.0, 96000.0 };
#endif
    for (const double hiz : hizlar) {
        for (const int kanal : { 1, 2 }) {
            for (const int n : { 1, 8, 32, 100, 128 }) {
                for (const int bas : { 0, 1, 5000, 20000 - n }) {
                    if (n == 100 && hiz != 48000) {
                        continue;
                    }
                    const auto g = bozuk(topla(harmonik(kanal, 20000, hiz), gauss(kanal, 20000, 0.001, 7)),
                                         static_cast<std::size_t>(bas), static_cast<std::size_t>(n));
                    Ornek o("onar", hiz, kanal, 512);
                    const auto c = parcaKos(o, g, bas, bas + n);
                    BEKLE(c.kod == EFEKT_TAMAM);
                    const int pay = std::max(2 * n, 128);
                    const int a = std::max(0, bas - pay), z = std::min(20000, bas + n + pay);
                    auto b = g;
                    std::srand(1);
                    for (auto& k : b) {
                        std::vector<float> t(k.begin() + a, k.begin() + z);
                        InterpolateAudio(t.data(), t.size(), static_cast<std::size_t>(bas - a), static_cast<std::size_t>(n));
                        std::copy_n(t.begin() + (bas - a), n, k.begin() + bas);
                    }
                    BEKLE(birebir(c.ses, b));
                    ++kosan;
                }
            }
        }
    }
    olc("birebir ayni cikan durum", kosan, "adet");
}

SINAMA("onar: onarim dogrulugu")
{
    const auto temiz = harmonik(1, 20000, 48000);
    const double sinir[] { -35, -30, -5 };
    int i = 0;
    for (const std::size_t n : { 8, 32, 128 }) {
        const auto g = bozuk(temiz, 9000, n);
        Ornek o("onar", 48000, 1, 512);
        const auto c = parcaKos(o, g, 9000, 9000 + static_cast<std::int64_t>(n));
        const double h = goreliHata(temiz, c.ses, 9000, n);
        olc((std::to_string(n) + " ornek bosluk, goreli hata").c_str(), h, "dB");
        BEKLE(h < sinir[i++]);
    }
}

SINAMA("onar: ayni istek hep ayni sonucu verir")
{
    const auto g = bozuk(harmonik(2, 9000, 48000), 4000, 60);
    Ornek o("onar", 48000, 2, 1);
    const auto ilk = parcaKos(o, g, 4000, 4060);
    BEKLE(birebir(ilk.ses, parcaKos(o, g, 4000, 4060).ses));
    for (const int blok : { 64, 480, 4096 }) {
        std::rand();
        Ornek y("onar", 48000, 2, blok);
        BEKLE(birebir(ilk.ses, parcaKos(y, g, 4000, 4060).ses));
    }
}

SINAMA("onar: sinirlar")
{
    const auto g = gurultu(1, 1000, 0.3f);
    Ornek o("onar", 48000, 1, 512);
    BEKLE(parcaKos(o, g, 100, 228).kod == EFEKT_TAMAM);
    BEKLE(parcaKos(o, g, 100, 229).kod == EFEKT_HATA_ISLEM);
    BEKLE(std::strstr(efekt_son_hata(), "128") != nullptr);
    BEKLE(parcaKos(o, gurultu(1, 100, 0.3f)).kod == EFEKT_HATA_ISLEM);
    BEKLE(std::strstr(efekt_son_hata(), "sağlam") != nullptr);
    for (const int kare : { 2, 3, 4, 5, 6, 7, 8, 11, 12, 17, 60, 129, 130, 131, 140 }) {
        const auto k = gurultu(1, kare, 0.3f);
        for (int bas = 0; bas < kare; bas += kare > 12 ? kare / 4 : 1) {
            for (int son = bas + 1; son <= kare; son += kare > 12 ? kare / 3 : 1) {
                const int iyi = bas + kare - son;
                const auto c = parcaKos(o, k, bas, son);
                BEKLE(c.kod == (iyi < 2 || son - bas > 128 ? static_cast<int>(EFEKT_HATA_ISLEM) : 0));
            }
        }
    }
}

SINAMA("onar: hiz")
{
    const auto g = harmonik(2, 48000, 48000);
    Ornek o("onar", 48000, 2, 512);
    const double t = saniye();
    for (int i = 0; i < 5; ++i) {
        BEKLE(parcaKos(o, g, 9000, 9128).kod == EFEKT_TAMAM);
    }
    olc("128 ornek, 2 kanal, bir onarim", (saniye() - t) * 200, "ms");
}
