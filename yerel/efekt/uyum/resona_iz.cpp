#include "au3-components/ComponentInterface.h"
#include "au3-label-track/LabelTrack.h"
#include "au3-preferences/Prefs.h"
#include "au3-track/Track.h"

namespace {
audacity::BasicSettings sTercihler;
}

audacity::BasicSettings* gPrefs = &sTercihler;

TrackListHolder TrackList::Temporary(AudacityProject* sahip, const Track::Holder& iz)
{
    auto l = Create(sahip);
    if (iz) {
        l->ekle(iz);
    }
    return l;
}

void TrackList::ekle(const Track::Holder& iz)
{
    iz->mSahip = weak_from_this();
    mIzler.push_back(iz);
}

std::vector<Track::Holder>::iterator TrackList::bul(const Track& iz)
{
    return std::find_if(mIzler.begin(), mIzler.end(), [&](const auto& i) { return i.get() == &iz; });
}

void TrackList::Clear(bool)
{
    for (auto& i : mIzler) {
        i->mSahip.reset();
    }
    mIzler.clear();
}

Track::Holder TrackList::Remove(Track& iz)
{
    const auto i = bul(iz);
    if (i == mIzler.end()) {
        return {};
    }
    auto t = *i;
    mIzler.erase(i);
    t->mSahip.reset();
    return t;
}

Track::Holder TrackList::DetachFirst()
{
    return mIzler.empty() ? Track::Holder {} : Remove(*mIzler.front());
}

Track::Holder TrackList::ReplaceOne(Track& eski, TrackList&& yeni)
{
    const auto i = bul(eski);
    auto y = yeni.DetachFirst();
    if (i == mIzler.end() || !y) {
        return {};
    }
    auto t = *i;
    t->mSahip.reset();
    y->mSahip = weak_from_this();
    *i = y;
    return t;
}

void TrackList::AppendOne(TrackList&& liste)
{
    if (auto t = liste.DetachFirst()) {
        ekle(t);
    }
}

void TrackList::Append(TrackList&& liste, bool)
{
    while (!liste.empty()) {
        AppendOne(std::move(liste));
    }
}

void TrackList::Swap(TrackList& o)
{
    mIzler.swap(o.mIzler);
    for (auto& i : mIzler) {
        i->mSahip = weak_from_this();
    }
    for (auto& i : o.mIzler) {
        i->mSahip = o.weak_from_this();
    }
}

double LabelTrack::GetEndTime() const
{
    double t = 0;
    for (const auto& e : mEtiketler) {
        t = std::max(t, e.getT1());
    }
    return t;
}

int LabelTrack::AddLabel(const SelectedRegion& bolge, const wxString& baslik)
{
    LabelStruct e;
    e.selectedRegion = bolge;
    e.title = baslik;
    const auto yer = std::upper_bound(mEtiketler.begin(), mEtiketler.end(), e,
                                      [](const auto& a, const auto& b) { return a.getT0() < b.getT0(); });
    return static_cast<int>(mEtiketler.insert(yer, e) - mEtiketler.begin());
}

const LabelStruct* LabelTrack::GetLabel(int i) const
{
    return i >= 0 && i < GetNumLabels() ? &mEtiketler[static_cast<size_t>(i)] : nullptr;
}

TranslatableString ComponentInterface::GetName() const
{
    return GetSymbol().Msgid();
}
