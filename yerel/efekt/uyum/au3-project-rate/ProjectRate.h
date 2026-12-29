#pragma once

#include "au3-project/Project.h"

class ProjectRate
{
public:
    explicit ProjectRate(double h) : mHiz(h) {}
    static ProjectRate Get(const AudacityProject& p) { return ProjectRate(p.hiz); }
    double GetRate() const { return mHiz; }
private:
    double mHiz;
};
