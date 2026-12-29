#pragma once

#include "WaveTrack.h"

namespace TimeStretching {
inline const TranslatableString defaultStretchRenderingTitle {};
inline bool HasPitchOrSpeed(const WaveTrack&, double, double) { return false; }
inline void WithClipRenderingProgress(std::function<void (const ProgressReporter&)> is, TranslatableString = {})
{
    is([](double) {});
}
}
