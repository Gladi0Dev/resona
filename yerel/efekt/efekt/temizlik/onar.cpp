#include "ortak.h"

#include <cstdlib>

#include "effects/builtin_collection/repair/repaireffect.h"

using namespace resona::efekt;

namespace {
class Onar final : public Parca
{
public:
    explicit Onar(const Baglam& b) : mB(b) { mA.yap = yapici<Repair>(); }

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        if (ses.bas + (ses.kare - ses.son) == 1) {
            hataYaz("Onarım için bozuk yerin yanında birden çok sağlam örnek olmalı");
            return EFEKT_HATA_ISLEM;
        }
        std::srand(1);
        const int h = audacityCalistir(mA, mB, ses, degerler, ilerleme, sonuc);
        if (h == EFEKT_HATA_ISLEM) {
            temizlik::hatayiTurkceYaz();
        }
        return h;
    }

private:
    AudacityEfekti mA;
    Baglam mB;
};

Tanim onar()
{
    Tanim t;
    t.kimlik = "onar";
    t.ad = "Onarım";
    t.grup = "Temizle";
    t.kaynak = "Audacity 4.0.2 repaireffect.cpp, InterpolateAudio.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parca = [](const Baglam& b) { return std::make_unique<Onar>(b); };
    return t;
}

EFEKT_KAYDET(onar);
}
