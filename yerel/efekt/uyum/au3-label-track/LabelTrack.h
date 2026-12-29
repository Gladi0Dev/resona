#pragma once

#include <vector>

#include "au3-time-frequency-selection/ViewInfo.h"
#include "au3-track/Track.h"

class TimeWarper;

class LabelStruct
{
public:
    double getT0() const { return selectedRegion.t0(); }
    double getT1() const { return selectedRegion.t1(); }
    SelectedRegion selectedRegion;
    wxString title;
};

class LabelTrack final : public Track
{
public:
    Track::Holder Duplicate(DuplicateOptions = {}) const override { return std::make_shared<LabelTrack>(*this); }
    double GetStartTime() const override { return mEtiketler.empty() ? 0 : mEtiketler.front().getT0(); }
    double GetEndTime() const override;
    size_t NChannels() const override { return 1; }
    LabelTrack* etiket() override { return this; }
    using Track::Paste;
    void Clear(double, double, bool) override {}
    void Paste(double, const Track&, bool) override {}
    void Silence(double, double, ProgressReporter = {}) override {}
    void InsertSilence(double, double) override {}
    int AddLabel(const SelectedRegion& bolge, const wxString& baslik = {});
    int GetNumLabels() const { return static_cast<int>(mEtiketler.size()); }
    const LabelStruct* GetLabel(int i) const;
    void WarpLabels(const TimeWarper&) {}
    bool PasteOver(double, const Track&) { return true; }
    void ChangeLabelsOnReverse(double, double) {}
    bool Repeat(double, double, int) { return true; }
private:
    std::vector<LabelStruct> mEtiketler;
};
