#include "../temel/audacity_uyar.h"

#include "effects/builtin_collection/amplify/amplifyeffect.h"

using namespace resona::efekt;

namespace {
Tanim kazanc()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::AmplifyEffect>();
    a.baglantilar = { { L"Ratio", dbdenOrana } };
    Tanim t;
    t.kimlik = "kazanc";
    t.ad = "Kazanç";
    t.grup = "Dengele";
    t.kaynak = "Audacity 4.0.2 amplifyeffect.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { sayi("kazanc", "Kazanç", "dB", -50.0, 50.0, 0.0) };
    t.gecis = Gecis::dogrusal;
    t.canli = [a](const Baglam& b) { return audacityCanli(a, b); };
    t.parca = [a](const Baglam& b) { return audacityParca(a, b); };
    return t;
}

EFEKT_KAYDET(kazanc);
}
