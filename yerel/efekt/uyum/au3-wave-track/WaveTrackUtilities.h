#pragma once

#include "WaveTrack.h"

namespace WaveTrackUtilities {
using ProgressReport = std::function<bool (double)>;

enum class RealtimeEffectsCopy {
    Ref, Deep
};

WaveTrack::Holder EmptyCopy(const WaveTrack& iz, size_t kanal, RealtimeEffectsCopy, const SampleBlockFactoryPtr& = {});
WaveTrack::Holder EmptyCopy(const WaveTrack& iz, RealtimeEffectsCopy, const SampleBlockFactoryPtr& = {});
bool Reverse(WaveTrack& iz, sampleCount bas, sampleCount boy, const ProgressReport& ilerleme = {});
}
