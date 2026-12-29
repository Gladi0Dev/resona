#pragma once

#include <utility>

class WaveChannel;

namespace WaveChannelUtilities {
std::pair<float, float> GetMinMax(const WaveChannel& kanal, double t0, double t1, bool mayThrow = true);
float GetRMS(const WaveChannel& kanal, double t0, double t1, bool mayThrow = true);
}
