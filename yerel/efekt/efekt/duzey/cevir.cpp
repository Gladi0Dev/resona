#include "../temel/audacity_uyar.h"

#include "effects/builtin_collection/invert/inverteffect.h"
#include "effects/builtin_collection/reverse/reverseeffect.h"

using namespace resona::efekt;

namespace {
Tanim fazCevir()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::InvertEffect>();
    Tanim t;
    t.kimlik = "faz-cevir";
    t.ad = "Fazı ters çevir";
    t.grup = "Kanal";
    t.kaynak = "Audacity 4.0.2 inverteffect.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.gecis = Gecis::dogrusal;
    t.canli = [a](const Baglam& b) { return audacityCanli(a, b); };
    t.parca = [a](const Baglam& b) { return audacityParca(a, b); };
    return t;
}

Tanim tersCal()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::ReverseEffect>();
    Tanim t;
    t.kimlik = "ters-cal";
    t.ad = "Tersten çal";
    t.grup = "Kurgu";
    t.kaynak = "Audacity 4.0.2 reverseeffect.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parca = [a](const Baglam& b) { return audacityParca(a, b); };
    return t;
}

EFEKT_KAYDET(fazCevir);
EFEKT_KAYDET(tersCal);
}
