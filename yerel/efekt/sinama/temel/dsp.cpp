#include "../sinama.h"

#include <algorithm>
#include <numeric>

#include "au3-fft/FFT.h"
#include "au3-fft/RealFFTf.h"
#include "au3-fft/SpectrumTransformer.h"
#include "au3-math/EBUR128.h"
#include "au3-math/InterpolateAudio.h"
#include "au3-utility/MathApprox.h"

using namespace sinama;

namespace {
class Gecirgen final : public SpectrumTransformer
{
public:
    Gecirgen() : SpectrumTransformer(true, eWinFuncHann, eWinFuncHann, 2048, 4, true, true) {}
    std::vector<float> cikan;
private:
    void DoOutput(const float* v, size_t n) override { cikan.insert(cikan.end(), v, v + n); }
};

double lufs(int kanal, double hiz, double sn, float seviye)
{
    const auto s = sinus(1, static_cast<int>(hiz * sn), hiz, 997, seviye)[0];
    EBUR128 olcer(hiz, static_cast<size_t>(kanal));
    for (const float x : s) {
        for (int k = 0; k < kanal; ++k) {
            olcer.ProcessSampleFromChannel(x, static_cast<size_t>(k));
        }
        olcer.NextSample();
    }
    return olcer.IntegrativeLoudnessToLUFS(olcer.IntegrativeLoudness());
}
}

SINAMA("temel: FFT sinusu dogru kutuda bulur ve geri doner")
{
    constexpr int n = 1024;
    const auto g = sinus(1, n, n, 37, 1.0f)[0];
    std::vector<float> re(n);
    std::vector<float> im(n);
    std::vector<float> geri(n);
    RealFFT(n, g.data(), re.data(), im.data());
    int tepe = 0;
    for (int i = 0; i <= n / 2; ++i) {
        tepe = std::hypot(re[i], im[i]) > std::hypot(re[tepe], im[tepe]) ? i : tepe;
    }
    BEKLE(tepe == 37);
    BEKLE(std::abs(std::hypot(re[37], im[37]) - n / 2.0) < 0.01);
    InverseRealFFT(n, re.data(), im.data(), geri.data());
    const double fark = enBuyukFark({ g }, { geri });
    olc("RealFFT gidis donus farki", fark, "");
    BEKLE(fark < 1e-5);
}

SINAMA("temel: RealFFTf gidis donus")
{
    constexpr int n = 2048;
    const auto g = gurultu(1, n, 0.8f)[0];
    const auto h = GetFFT(n);
    auto v = g;
    RealFFTf(v.data(), h.get());
    std::vector<float> re(n);
    std::vector<float> im(n);
    ReorderToFreq(h.get(), v.data(), re.data(), im.data());
    const double toplam = std::accumulate(g.begin(), g.end(), 0.0);
    BEKLE(std::abs(re[0] - toplam) < 1e-2);
    for (int i = 1; i < n / 2; ++i) {
        v[2 * i] = re[i];
        v[2 * i + 1] = im[i];
    }
    v[0] = re[0];
    v[1] = re[n / 2];
    InverseRealFFTf(v.data(), h.get());
    std::vector<float> geri(n);
    ReorderToTime(h.get(), v.data(), geri.data());
    const double fark = enBuyukFark({ g }, { geri });
    olc("RealFFTf gidis donus farki", fark, "");
    BEKLE(fark < 1e-5);
}

SINAMA("temel: SpectrumTransformer dokunulmayan sesi aynen verir")
{
    const auto g = gurultu(1, 50000, 0.5f)[0];
    Gecirgen d;
    const auto islem = [](SpectrumTransformer&) { return true; };
    BEKLE(d.Start(1));
    BEKLE(d.ProcessSamples(islem, g.data(), g.size()));
    BEKLE(d.Finish(islem));
    BEKLE(d.cikan.size() >= g.size());
    d.cikan.resize(g.size());
    const double fark = enBuyukFark({ g }, { d.cikan });
    olc("fark", fark, "");
    BEKLE(fark < 1e-5);
}

SINAMA("temel: EBUR128 bilinen duzeyler")
{
    for (const double hiz : { 44100.0, 48000.0 }) {
        const double tek = lufs(1, hiz, 5, 1.0f);
        const double cift = lufs(2, hiz, 5, 0.1f);
        olc("997 Hz 0 dBFS tek kanal (beklenen -3.01)", tek, "LUFS");
        olc("997 Hz -20 dBFS cift kanal (beklenen -20)", cift, "LUFS");
        BEKLE(std::abs(tek + 3.01) < 0.1);
        BEKLE(std::abs(cift + 20.0) < 0.1);
    }
}

SINAMA("temel: InterpolateAudio kisa boslugu doldurur")
{
    auto v = sinus(1, 400, 48000, 300, 0.5f)[0];
    const auto g = v;
    std::fill(v.begin() + 190, v.begin() + 206, 0.0f);
    InterpolateAudio(v.data(), v.size(), 190, 16);
    const double fark = enBuyukFark({ g }, { v });
    olc("16 kare boslukta en buyuk fark", fark, "");
    BEKLE(fark < 0.01);
}

SINAMA("temel: FastLog2 yaklasikligi")
{
    double enCok = 0;
    for (float x = 1e-6f; x < 10; x *= 1.01f) {
        enCok = std::max(enCok, std::abs(static_cast<double>(FastLog2(x)) - std::log2(x)));
    }
    olc("en buyuk sapma", enCok, "log2");
    BEKLE(enCok < 0.01);
}
