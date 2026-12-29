#define CompressorProcessor AsilCompressorProcessor
#include "asil/CompressorProcessor.cpp"
#undef CompressorProcessor

#include "asil.h"

struct asil::Islemci::Ic
{
    explicit Ic(const DynamicRangeProcessorSettings& a) : p(a) {}
    AsilCompressorProcessor p;
};

asil::Islemci::Islemci(const DynamicRangeProcessorSettings& a, int hiz, int kanal, int blok)
    : mIc(std::make_unique<Ic>(a))
{
    mIc->p.Init(hiz, kanal, blok);
}

asil::Islemci::~Islemci() = default;

asil::Durum asil::Islemci::isle(const std::vector<std::vector<float>>& g, std::vector<std::vector<float>>& c, int blok)
{
    c = g;
    const int n = static_cast<int>(g[0].size());
    std::vector<const float*> gu(g.size());
    std::vector<float*> cu(g.size());
    for (int i = 0; i < n; i += blok) {
        for (std::size_t k = 0; k < g.size(); ++k) {
            gu[k] = g[k].data() + i;
            cu[k] = c[k].data() + i;
        }
        mIc->p.Process(gu.data(), cu.data(), std::min(blok, n - i));
    }
    const auto& s = mIc->p.GetLastFrameStats();
    return { s.maxInputSampleDb, s.dbGainOfMaxInputSample };
}
