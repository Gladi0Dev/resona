#include "ortak.h"

using namespace sinama;
using namespace sinama::ton;

SINAMA("kuyruk: cok kanalli, kisa ve secimli parcalar")
{
#ifdef EFEKT_DENETIM
    constexpr int kareler[] { 1, 17 };
#else
    constexpr int kareler[] { 1, 2, 3, 17, 5000 };
#endif
    for (const char* kimlik : { "yanki", "eko" }) {
        for (const int kanal : { 1, 2, 8 }) {
            for (const int kare : kareler) {
                Ornek o(kimlik, 48000, kanal, 512);
                const auto* t = efekt_bul(kimlik);
                for (int i = 0; i < t->parametre_sayisi; ++i) {
                    efekt_ayarla_sira(o, i, t->parametreler[i].encok);
                }
                BEKLE(efekt_kuyruk(o) > 0 && efekt_kuyruk(o) <= 60 * 48000);
                const auto g = gurultu(kanal, kare, 0.2f);
                const auto c = parcaKos(o, g);
                BEKLE(c.kod >= 0 && c.ses.size() == g.size());
                BEKLE(static_cast<std::int64_t>(c.ses[0].size()) == kare + efekt_kuyruk(o));
                if (kare > 3) {
                    const auto d = parcaKos(o, g, 1, kare - 1);
                    BEKLE(d.kod >= 0 && d.ses[0][0] == g[0][0]);
                    BEKLE(static_cast<std::int64_t>(d.ses[0].size()) == kare - 1 + efekt_kuyruk(o));
                }
            }
        }
    }
}
