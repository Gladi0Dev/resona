#pragma once

class TrackList;

class AudacityProject
{
public:
    explicit AudacityProject(double hiz = 48000.0) : hiz(hiz) {}
    double hiz;
    TrackList* izler = nullptr;
    double t0 = 0;
    double t1 = 0;
};
