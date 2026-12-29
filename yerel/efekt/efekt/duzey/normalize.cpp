#include "../temel/audacity_uyar.h"
#include "olcum.h"

#include <algorithm>
#include <cmath>

#include "effects/builtin_collection/normalize/normalizeeffect.h"

using namespace resona::efekt;
using namespace resona::efekt::duzey;

namespace {
enum Sira {
    Hedef,
    Uygula,
    DcTemizle,
    Ayri
};

class Normalize final : public Parca
{
public:
    explicit Normalize(const Baglam& b) : mB(b)
    {
        mA.yap = yapici<au::effects::NormalizeEffect>();
        mA.baglantilar = { { L"PeakLevel" }, { L"ApplyVolume" }, { L"RemoveDcOffset" }, { L"StereoIndependent" } };
    }

    int isle(const Ses& ses, const std::vector<double>& d, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        const bool bagli = mB.kanal > 2 && d[Uygula] >= 0.5 && d[Ayri] < 0.5;
        const int h = bagli ? bagliIsle(ses, d, ilerleme, sonuc) : audacityCalistir(mA, mB, ses, d, ilerleme, sonuc);
        if (h == EFEKT_TAMAM) {
            sonuc.olcumler["onceki-tepe-dbfs"] = dbYaz(tepe({ ses.kanallar, ses.bas, ses.son }));
            sonuc.olcumler["sonuc-tepe-dbfs"] = dbYaz(tepe({ sonuc.kanallar, ses.bas, ses.son }));
        }
        return h;
    }

private:
    int bagliIsle(const Ses& ses, const std::vector<double>& d, Ilerleme& ilerleme, Sonuc& sonuc)
    {
        if (d[DcTemizle] >= 0.5) {
            auto yalnizDc = d;
            yalnizDc[Uygula] = 0;
            if (const int h = audacityCalistir(mA, mB, ses, yalnizDc, ilerleme, sonuc); h != EFEKT_TAMAM) {
                return h;
            }
        } else {
            sonuc.kanallar = ses.kanallar;
        }
        const auto enBuyuk = static_cast<float>(tepe({ sonuc.kanallar, ses.bas, ses.son }));
        if (!(enBuyuk > 0)) {
            return EFEKT_TAMAM;
        }
        const float oran = static_cast<float>(std::pow(10.0, d[Hedef] / 20.0));
        const float carpan = oran / enBuyuk;
        for (auto& k : sonuc.kanallar) {
            for (auto i = ses.bas; i < ses.son; ++i) {
                k[static_cast<std::size_t>(i)] *= carpan;
            }
        }
        return EFEKT_TAMAM;
    }

    Baglam mB;
    AudacityEfekti mA;
};

Tanim normalize()
{
    Tanim t;
    t.kimlik = "normalize";
    t.ad = "Tepeye göre yükselt";
    t.grup = "Dengele";
    t.kaynak = "Audacity 4.0.2 normalizeeffect.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { sayi("tepe", "Tepe düzeyi", "dB", -145, 0, -1), acKapa("yukselt", "Tepeyi bu düzeye getir", true),
                       acKapa("dc", "DC kaymasını gider", true), acKapa("ayri", "Kanalları ayrı ayrı işle", false) };
    t.parca = [](const Baglam& b) { return std::make_unique<Normalize>(b); };
    return t;
}

EFEKT_KAYDET(normalize);
}
