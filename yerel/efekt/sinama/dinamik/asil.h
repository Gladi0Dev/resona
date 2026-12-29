#pragma once

#include <memory>
#include <vector>

#include "au3-dynamic-range-processor/DynamicRangeProcessorTypes.h"

namespace asil {
struct Durum
{
    float giris;
    float kazanc;
};

class Islemci
{
public:
    Islemci(const DynamicRangeProcessorSettings& a, int hiz, int kanal, int blok);
    ~Islemci();
    Durum isle(const std::vector<std::vector<float>>& g, std::vector<std::vector<float>>& c, int blok);

private:
    struct Ic;
    std::unique_ptr<Ic> mIc;
};
}
