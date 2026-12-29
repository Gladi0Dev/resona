#include "../sinama.h"

#include "au3-wave-track/WaveTrack.h"
#include "au3-wave-track/WaveTrackUtilities.h"
#include "au3-wave-track/WaveChannelUtilities.h"

using namespace sinama;

namespace {
WaveTrack::Holder iz(std::vector<float> v)
{
    auto w = WaveTrack::Create(1, 1.0);
    w->kur(0, std::move(v));
    return w;
}

std::vector<float> oku(const WaveTrack& w)
{
    std::vector<float> v(static_cast<std::size_t>(w.boy()));
    w.GetFloats(0, 1, std::vector<float*> { v.data() }.data(), w.bas(), v.size());
    return v;
}

using V = std::vector<float>;
}

SINAMA("temel: WaveTrack kes, yapistir, sustur")
{
    auto w = iz({ 1, 2, 3, 4, 5, 6 });
    const auto kopya = std::static_pointer_cast<WaveTrack>(w->Copy(1, 3));
    BEKLE(oku(*kopya) == (V { 2, 3 }));
    w->Clear(1, 3, true);
    BEKLE(oku(*w) == (V { 1, 4, 5, 6 }));
    w->Paste(4, *kopya, true);
    BEKLE(oku(*w) == (V { 1, 4, 5, 6, 2, 3 }));
    w->Paste(1, *kopya, true);
    BEKLE(oku(*w) == (V { 1, 2, 3, 4, 5, 6, 2, 3 }));
    w->Silence(1, 3);
    BEKLE(oku(*w) == (V { 1, 0, 0, 4, 5, 6, 2, 3 }));
    w->InsertSilence(1, 2);
    BEKLE(oku(*w) == (V { 1, 0, 0, 0, 0, 4, 5, 6, 2, 3 }));
    w->ClearAndPaste(0, 5, *iz({ 9, 8 }));
    BEKLE(oku(*w) == (V { 9, 8, 4, 5, 6, 2, 3 }));
    BEKLE(oku(*kopya) == (V { 2, 3 }));
}

SINAMA("temel: WaveTrack kopyasi ozgunu bozmaz")
{
    auto w = iz({ 1, 2, 3, 4 });
    const auto k = std::static_pointer_cast<WaveTrack>(w->Duplicate());
    const float yeni[] { 7, 7 };
    BEKLE(k->GetChannel(0)->SetFloats(yeni, 1, 2));
    BEKLE(oku(*w) == (V { 1, 2, 3, 4 }));
    BEKLE(oku(*k) == (V { 1, 7, 7, 4 }));
}

SINAMA("temel: WaveTrack sinir disi okuma sifir verir")
{
    const auto w = iz({ 1, 2, 3 });
    V v(7, 99.0f);
    float* u[] { v.data() };
    sampleCount icinde = 0;
    w->GetFloats(0, 1, u, -2, 7, false, FillFormat::fillZero, true, &icinde);
    BEKLE(v == (V { 0, 0, 1, 2, 3, 0, 0 }));
    BEKLE(icinde == 3);
    const float yaz[] { 5, 5, 5, 5, 5 };
    w->GetChannel(0)->SetFloats(yaz, 2, 5);
    BEKLE(oku(*w) == (V { 1, 2, 5 }));
    const auto mm = WaveChannelUtilities::GetMinMax(*w->GetChannel(0), 0, 3);
    BEKLE(mm.first == 1 && mm.second == 5);
}
