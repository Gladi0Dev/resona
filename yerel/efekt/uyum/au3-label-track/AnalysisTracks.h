#pragma once

#include <memory>

#include "LabelTrack.h"
#include "au3-effects/Effect.h"

class AddedAnalysisTrack
{
public:
    explicit AddedAnalysisTrack(LabelTrack* t) : mIz(t) {}
    LabelTrack* get() const { return mIz; }
    void Commit() {}
private:
    LabelTrack* mIz;
};

using ModifiedAnalysisTrack = AddedAnalysisTrack;

inline std::shared_ptr<AddedAnalysisTrack> AddAnalysisTrack(Effect& e, const wxString& ad = {})
{
    auto iz = std::make_shared<LabelTrack>();
    iz->SetName(ad);
    return std::make_shared<AddedAnalysisTrack>(e.mTracks->Add(iz));
}

inline ModifiedAnalysisTrack ModifyAnalysisTrack(Effect&, const LabelTrack& iz, const wxString& = {})
{
    return ModifiedAnalysisTrack(const_cast<LabelTrack*>(&iz));
}
