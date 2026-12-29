#include "../temel/audacity_uyar.h"
#include "fade_egrisi.h"

#include <algorithm>
#include <cmath>

#include "effects/builtin_collection/fade/fadeeffect.h"

using namespace resona::efekt;
using namespace resona::efekt::duzey;

namespace {
const char* const yonler[] { "Açılış", "Kapanış" };
const char* const egriler[] { "Doğrusal", "Üstel", "Logaritmik", "Yuvarlak", "Kosinüs (eşit güç)", "S eğrisi",
                              "Ayarlı", "Ayarlı S eğrisi" };

enum Sira {
    Yon,
    Egrisi,
    Bukum,
    Bir,
    Iki
};

class Fade final : public Parca
{
public:
    explicit Fade(const Baglam& b) : mB(b)
    {
        mAcilis.yap = yapici<au::effects::FadeInEffect>();
        mKapanis.yap = yapici<au::effects::FadeOutEffect>();
    }

    int isle(const Ses& ses, const std::vector<double>& d, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        FadeAyari a;
        a.acilis = d[Yon] < 0.5;
        a.egri = static_cast<Egri>(static_cast<int>(d[Egrisi] + 0.5));
        a.bukum = d[Bukum] / 100.0;
        a.az = std::min(d[Bir], d[Iki]) / 100.0;
        a.cok = std::max(d[Bir], d[Iki]) / 100.0;
        if (a.egri == Egri::Dogrusal) {
            return audacityCalistir(a.acilis ? mAcilis : mKapanis, mB, ses, {}, ilerleme, sonuc);
        }
        sonuc.kanallar = ses.kanallar;
        const double boy = static_cast<double>(ses.son - ses.bas);
        for (auto i = ses.bas; i < ses.son; ++i) {
            const auto n = i - ses.bas;
            if (n % 65536 == 0 && !ilerleme.bildir(static_cast<double>(n) / boy)) {
                return EFEKT_IPTAL;
            }
            const double k = fadeKazanci(a, static_cast<double>(n) / boy);
            for (auto& v : sonuc.kanallar) {
                auto& x = v[static_cast<std::size_t>(i)];
                x = static_cast<float>(x * k);
            }
        }
        return EFEKT_TAMAM;
    }

private:
    Baglam mB;
    AudacityEfekti mAcilis;
    AudacityEfekti mKapanis;
};

Tanim fade()
{
    Tanim t;
    t.kimlik = "fade";
    t.ad = "Açılış ve kapanış";
    t.grup = "Kurgu";
    t.kaynak = "Audacity 4.0.2 fadeeffect.cpp, adjustable-fade.ny";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { secim("yon", "Yön", yonler, 0), secim("egri", "Eğri", egriler, 0),
                       sayi("bukum", "Orta bükümü", "%", -100, 100, 0), sayi("bir-uc", "Kısık uç", "%", 0, 1000, 0),
                       sayi("obur-uc", "Açık uç", "%", 0, 1000, 100) };
    t.parca = [](const Baglam& b) { return std::make_unique<Fade>(b); };
    return t;
}

EFEKT_KAYDET(fade);
}
