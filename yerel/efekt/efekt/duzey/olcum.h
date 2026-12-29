#pragma once

#include <vector>

#include "../temel/cekirdek.h"

namespace resona::efekt::duzey {
class AltIlerleme
{
public:
    AltIlerleme(Ilerleme& ust, double bas, double son) : mUst(ust), mBas(bas), mSon(son), mIc(&ilet, this) {}
    AltIlerleme(const AltIlerleme&) = delete;
    AltIlerleme& operator=(const AltIlerleme&) = delete;
    operator Ilerleme&() { return mIc; }

private:
    static std::int32_t ilet(void* b, double oran);
    Ilerleme& mUst;
    double mBas;
    double mSon;
    Ilerleme mIc;
};

struct Secim
{
    const std::vector<std::vector<float>>& kanallar;
    std::int64_t bas;
    std::int64_t son;
};

struct Yukseklik
{
    bool var = false;
    double guc = 0;
    double lufs = 0;
};

std::vector<double> kanalAgirliklari(std::size_t kanal);
double tepe(const Secim& s);
double tepe(const std::vector<float>& v, std::int64_t bas, std::int64_t son);
double etkin(const std::vector<float>& v, std::int64_t bas, std::int64_t son);
double dbYaz(double oran);
double tasmayanOlcek(const Secim& s, double hiz);
bool yukseklikOlc(const Secim& s, double hiz, double olcek, Ilerleme& ilerleme, Yukseklik& y);
}
