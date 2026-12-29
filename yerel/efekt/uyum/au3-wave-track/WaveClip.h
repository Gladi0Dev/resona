#pragma once

#include "WaveTrack.h"

class WaveClip
{
public:
    explicit WaveClip(const WaveTrack& iz) : mIz(&iz) {}
    double Start() const { return mIz->GetStartTime(); }
    double End() const { return mIz->GetEndTime(); }
    double GetPlayStartTime() const { return mIz->GetStartTime(); }
    double GetPlayEndTime() const { return mIz->GetEndTime(); }
    sampleCount GetPlayStartSample() const { return mIz->bas(); }
    sampleCount GetPlayEndSample() const { return mIz->bas() + mIz->boy(); }
    sampleCount GetVisibleSampleCount() const { return mIz->boy(); }
    bool HasPitchOrSpeed() const { return false; }
    bool IntersectsPlayRegion(double t0, double t1) const { return t0 < GetPlayEndTime() && t1 > GetPlayStartTime(); }
    bool WithinPlayRegion(double t) const { return t >= GetPlayStartTime() && t < GetPlayEndTime(); }
    int GetRate() const { return static_cast<int>(mIz->GetRate()); }
    wxString GetName() const { return {}; }
    void SetName(const wxString&) {}
private:
    const WaveTrack* mIz;
};
