#include "ortak.h"

#include "effects/builtin_collection/removedcoffset/removedcoffseteffect.h"

using namespace resona::efekt;

namespace {
Tanim dcGider()
{
    AudacityEfekti a;
    a.yap = yapici<au::effects::RemoveDCOffsetEffect>();
    Tanim t;
    t.kimlik = "dc-gider";
    t.ad = "DC kaymasını gider";
    t.grup = "Temizle";
    t.kaynak = "Audacity 4.0.2 removedcoffseteffect.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parca = [a](const Baglam& b) { return audacityParca(a, b); };
    return t;
}

EFEKT_KAYDET(dcGider);
}
