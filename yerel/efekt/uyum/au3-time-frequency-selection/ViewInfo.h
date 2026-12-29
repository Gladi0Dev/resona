/* Declarations derived from Audacity 4.0.2 (Copyright the Audacity Team, GPL-2.0-or-later). Modified for Resona, 2026-12-29: reduced to a single in-memory track. */
#pragma once

#include "au3-project/Project.h"

class SelectedRegion
{
public:
    SelectedRegion() = default;
    SelectedRegion(double a, double b) { setTimes(a, b); }
    static constexpr double UndefinedFrequency = -1.0;
    double t0() const { return mT0; }
    double t1() const { return mT1; }
    double f0() const { return mF0; }
    double f1() const { return mF1; }
    double duration() const { return mT1 - mT0; }
    bool isPoint() const { return mT1 <= mT0; }
    bool setTimes(double a, double b)
    {
        mT0 = a < b ? a : b;
        mT1 = a < b ? b : a;
        return a <= b;
    }
    void setFrequencies(double a, double b) { mF0 = a; mF1 = b; }
private:
    double mT0 = 0;
    double mT1 = 0;
    double mF0 = UndefinedFrequency;
    double mF1 = UndefinedFrequency;
};

class NotifyingSelectedRegion : public SelectedRegion
{
};

struct ViewInfo
{
    SelectedRegion selectedRegion;
    static ViewInfo& Get(const AudacityProject& p)
    {
        thread_local ViewInfo v;
        v.selectedRegion.setTimes(p.t0, p.t1);
        return v;
    }
};
