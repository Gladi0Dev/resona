#include "../temel/audacity_uyar.h"

#include <cstdlib>

#include "effects/builtin_collection/noisegen/noisegenerator.h"
#include "effects/builtin_collection/silencegen/silencegenerator.h"
#include "effects/builtin_collection/tonegen/chirpeffect.h"
#include "effects/builtin_collection/tonegen/toneeffect.h"

using namespace resona::efekt;

namespace {
const char* const dalgalar[] { "Sinüs", "Kare", "Testere", "Kare (örtüşmesiz)", "Üçgen" };
const char* const gecisler[] { "Doğrusal", "Logaritmik" };
const char* const gurultuler[] { "Beyaz", "Pembe", "Kahverengi" };

class TonParcasi final : public Parca
{
public:
    TonParcasi(AudacityEfekti a, const Baglam& b, int frekansSayisi)
        : mA(std::move(a)), mB(b), mFrekansSayisi(frekansSayisi) {}

    int isle(const Ses& ses, const std::vector<double>& d, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        for (int i = 0; i < mFrekansSayisi; ++i) {
            if (d[static_cast<std::size_t>(i)] > mB.hiz / 2) {
                hataYaz("Frekans, örnekleme hızının yarısından büyük olamaz");
                return EFEKT_HATA_ISLEM;
            }
        }
        return audacityCalistir(mA, mB, ses, d, ilerleme, sonuc);
    }

private:
    AudacityEfekti mA;
    Baglam mB;
    int mFrekansSayisi;
};

Tanim ton()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::ToneEffect>();
    a.baglantilar = { { L"Frequency" }, { L"Amplitude" }, { L"Waveform" } };
    Tanim t;
    t.kimlik = "ton";
    t.ad = "Ton (bip)";
    t.grup = "Üret";
    t.kaynak = "Audacity 4.0.2 toneeffect.cpp, ToneGenBase.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { sayi("frekans", "Frekans", "Hz", 1, 20000, 440), sayi("genlik", "Genlik", "", 0, 1, 0.8),
                       secim("dalga", "Dalga", dalgalar, 0) };
    t.parca = [a](const Baglam& b) { return std::make_unique<TonParcasi>(a, b, 1); };
    return t;
}

Tanim kayanTon()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::ChirpEffect>();
    a.baglantilar = { { L"StartFreq" }, { L"EndFreq" }, { L"StartAmp" }, { L"EndAmp" }, { L"Waveform" },
                      { L"Interpolation" } };
    Tanim t;
    t.kimlik = "kayan-ton";
    t.ad = "Kayan ton";
    t.grup = "Üret";
    t.kaynak = "Audacity 4.0.2 chirpeffect.cpp, ToneGenBase.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { sayi("bas-frekans", "Baş frekans", "Hz", 1, 20000, 440),
                       sayi("son-frekans", "Son frekans", "Hz", 1, 20000, 1320),
                       sayi("bas-genlik", "Baş genlik", "", 0, 1, 0.8), sayi("son-genlik", "Son genlik", "", 0, 1, 0.1),
                       secim("dalga", "Dalga", dalgalar, 0), secim("gecis", "Geçiş", gecisler, 0) };
    t.parca = [a](const Baglam& b) { return std::make_unique<TonParcasi>(a, b, 2); };
    return t;
}

Tanim gurultuUret()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::NoiseGenerator>();
    a.baglantilar = { { L"Type" }, { L"Amplitude" }, { nullptr } };
    a.hazirla = [](::Effect&, EffectSettings&, const std::vector<double>& d) {
        std::srand(static_cast<unsigned>(d[2]));
    };
    Tanim t;
    t.kimlik = "gurultu-uret";
    t.ad = "Gürültü üret";
    t.grup = "Üret";
    t.kaynak = "Audacity 4.0.2 noisegenerator.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { secim("tur", "Tür", gurultuler, 0), sayi("genlik", "Genlik", "", 0, 1, 0.8),
                       tam("tohum", "Rastgelelik tohumu", "", 0, 1000000, 1) };
    t.parca = [a](const Baglam& b) { return audacityParca(a, b); };
    return t;
}

Tanim sessizlikUret()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::SilenceGenerator>();
    Tanim t;
    t.kimlik = "sessizlik-uret";
    t.ad = "Sessizlik üret";
    t.grup = "Üret";
    t.kaynak = "Audacity 4.0.2 silencegenerator.cpp, SilenceBase.cpp, Generator.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parca = [a](const Baglam& b) { return audacityParca(a, b); };
    return t;
}

EFEKT_KAYDET(ton);
EFEKT_KAYDET(kayanTon);
EFEKT_KAYDET(gurultuUret);
EFEKT_KAYDET(sessizlikUret);
}
