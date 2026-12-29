#include "yardimci.h"

#include "ozgun_audacity.h"

#ifdef OZGUN_GURULTU
#define OZGUN_VAR 1
#define NoiseReductionEffect OzgunNoiseReductionEffect
#define NoiseReductionSettings OzgunNoiseReductionSettings
#define MyTransformer OzgunMyTransformer
#include OZGUN_GURULTU
#undef NoiseReductionEffect
#undef NoiseReductionSettings
#undef MyTransformer
#else
#define OZGUN_VAR 0
#endif

using namespace resona::efekt;

namespace temizlikSinama {
bool ozgunVar()
{
    return OZGUN_VAR != 0;
}

#if OZGUN_VAR
sinama::Kanallar ozgunGurultuAzalt(const sinama::Kanallar& profil, const sinama::Kanallar& ses, double hiz,
                                   const GurultuAyari& ayar, std::int64_t bas, std::int64_t son)
{
    using Efekt = au::effects::OzgunNoiseReductionEffect;
    const auto efekt = std::make_shared<Efekt>();
    bool ogrenme = true;
    AudacityEfekti a;
    a.yap = [efekt] { return efekt; };
    a.hazirla = [&](::Effect&, EffectSettings& s, const std::vector<double>&) {
        auto& y = Efekt::GetSettings(s);
        y.mDoProfile = ogrenme;
        y.mNoiseGain = ayar.azaltma;
        y.mNewSensitivity = ayar.duyarlilik;
        y.mFreqSmoothingBands = ayar.yumusatma;
        y.mNoiseReductionChoice = ayar.cikis;
    };
    const auto calistir = [&](const sinama::Kanallar& k, std::int64_t b, std::int64_t e) {
        const auto n = static_cast<std::int64_t>(k[0].size());
        const Baglam baglam { hiz, static_cast<int>(k.size()), 512 };
        Ses s { k, n, b, e > b ? e : n };
        Ilerleme i(nullptr, nullptr);
        Sonuc c;
        BEKLE(audacityCalistir(a, baglam, s, {}, i, c) == EFEKT_TAMAM);
        return c.kanallar;
    };
    calistir(profil, 0, 0);
    ogrenme = false;
    return calistir(ses, bas, son);
}
#else
sinama::Kanallar ozgunGurultuAzalt(const sinama::Kanallar&, const sinama::Kanallar&, double, const GurultuAyari&,
                                   std::int64_t, std::int64_t)
{
    return {};
}
#endif
}
