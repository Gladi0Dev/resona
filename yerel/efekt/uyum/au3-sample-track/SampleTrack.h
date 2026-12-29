#pragma once

#include "au3-mixer/WideSampleSequence.h"
#include "au3-track/Track.h"

class SampleTrack : public Track, public WideSampleSequence
{
public:
    virtual sampleFormat GetSampleFormat() const = 0;
};

class WritableSampleTrack : public SampleTrack
{
};
