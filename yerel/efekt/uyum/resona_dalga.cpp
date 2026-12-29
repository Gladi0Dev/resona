/* Declarations derived from Audacity 4.0.2 (Copyright the Audacity Team, GPL-2.0-or-later). Modified for Resona, 2026-12-29: reduced to a single in-memory track. */
#include <algorithm>
#include <cmath>
#include <limits>

#include "au3-exceptions/InconsistencyException.h"
#include "au3-math/Dither.h"
#include "au3-wave-track/WaveChannelUtilities.h"
#include "au3-wave-track/WaveClip.h"
#include "au3-wave-track/WaveTrack.h"
#include "au3-wave-track/WaveTrackUtilities.h"

bool WaveChannel::DoGet(size_t iChannel, size_t nBuffers, const samplePtr buffers[], sampleFormat format,
                        sampleCount start, size_t len, bool backwards, fillFormat fill, bool mayThrow,
                        sampleCount* pNumWithinClips) const
{
    return mIz.DoGet(mKanal + iChannel, std::min<size_t>(nBuffers, 1), buffers, format, start, len, backwards, fill,
                     mayThrow, pNumWithinClips);
}

double WaveChannel::GetStartTime() const { return mIz.GetStartTime(); }
double WaveChannel::GetEndTime() const { return mIz.GetEndTime(); }
double WaveChannel::GetRate() const { return mIz.GetRate(); }
size_t WaveChannel::GetBestBlockSize(sampleCount t) const { return mIz.GetBestBlockSize(t); }
size_t WaveChannel::GetMaxBlockSize() const { return mIz.GetMaxBlockSize(); }
sampleFormat WaveChannel::GetSampleFormat() const { return mIz.GetSampleFormat(); }

IteratorRange<std::vector<std::shared_ptr<const WaveClip>>::const_iterator> WaveChannel::Intervals() const
{
    return static_cast<const WaveTrack&>(mIz).Intervals();
}

bool WaveChannel::Set(constSamplePtr buffer, sampleFormat format, sampleCount start, size_t len, sampleFormat)
{
    const long long s = start.as_long_long();
    const long long a = std::max(s, mIz.bas());
    const long long b = std::min(s + static_cast<long long>(len), mIz.bas() + mIz.boy());
    if (a >= b) {
        return true;
    }
    auto& v = mIz.yazilir(mKanal);
    if (v.size() < static_cast<size_t>(mIz.boy())) {
        v.resize(static_cast<size_t>(mIz.boy()), 0.0f);
    }
    CopySamples(buffer + static_cast<size_t>(a - s) * SAMPLE_SIZE(format), format,
                reinterpret_cast<samplePtr>(v.data() + (a - mIz.bas())), floatSample,
                static_cast<size_t>(b - a), DitherType::none);
    return true;
}

AudioGraph::ChannelType WaveChannel::GetChannelType() const
{
    return mIz.NChannels() == 1 ? AudioGraph::MonoChannel
           : mKanal == 0 ? AudioGraph::LeftChannel : AudioGraph::RightChannel;
}

bool WaveChannel::Append(constSamplePtr buffer, sampleFormat format, size_t len)
{
    return mIz.Append(mKanal, buffer, format, len);
}

bool WaveChannel::AppendBuffer(constSamplePtr buffer, sampleFormat format, size_t len, unsigned stride, sampleFormat)
{
    return mIz.Append(mKanal, buffer, format, len, stride);
}

WaveTrack::WaveTrack(size_t kanal, double hiz, sampleFormat bicim)
    : mKesit(std::make_shared<WaveClip>(*this)), mHiz(hiz), mBicim(bicim)
{
    for (size_t k = 0; k < kanal; ++k) {
        kanal_ekle();
    }
    mKesitler.push_back(mKesit);
    mSabitKesitler.push_back(mKesit);
}

void WaveTrack::kanal_ekle()
{
    mVeri.push_back(std::make_shared<std::vector<float>>());
    mKanallar.push_back(std::make_shared<WaveChannel>(*this, mKanallar.size()));
    mSabitKanallar.push_back(mKanallar.back());
}

std::vector<float>& WaveTrack::yazilir(size_t k)
{
    if (mVeri[k].use_count() > 1) {
        mVeri[k] = std::make_shared<std::vector<float>>(*mVeri[k]);
    }
    return *mVeri[k];
}

long long WaveTrack::boy() const
{
    size_t n = 0;
    for (const auto& v : mVeri) {
        n = std::max(n, v->size());
    }
    return static_cast<long long>(n);
}

double WaveTrack::GetStartTime() const
{
    return boy() == 0 ? 0.0 : static_cast<double>(mBas) / mHiz;
}

double WaveTrack::GetEndTime() const
{
    const auto n = boy();
    return n == 0 ? 0.0 : static_cast<double>(mBas + n) / mHiz;
}

bool WaveTrack::DoGet(size_t iChannel, size_t nBuffers, const samplePtr buffers[], sampleFormat format,
                      sampleCount start, size_t len, bool backwards, fillFormat, bool, sampleCount* pNumWithinClips) const
{
    const long long s = start.as_long_long() - (backwards ? static_cast<long long>(len) : 0);
    long long icinde = 0;
    for (size_t i = 0; i < nBuffers; ++i) {
        ClearSamples(buffers[i], format, 0, len);
        if (iChannel + i >= mVeri.size()) {
            continue;
        }
        const auto& v = *mVeri[iChannel + i];
        const long long a = std::max(s, mBas);
        const long long b = std::min(s + static_cast<long long>(len), mBas + static_cast<long long>(v.size()));
        if (a < b) {
            CopySamples(reinterpret_cast<constSamplePtr>(v.data() + (a - mBas)), floatSample,
                        buffers[i] + static_cast<size_t>(a - s) * SAMPLE_SIZE(format), format,
                        static_cast<size_t>(b - a), DitherType::none);
            icinde = std::max(icinde, b - a);
        }
        if (backwards) {
            ReverseSamples(buffers[i], format, 0, static_cast<int>(len));
        }
    }
    if (pNumWithinClips) {
        *pNumWithinClips = icinde;
    }
    return true;
}

bool WaveTrack::SetFloats(const float* const* buffers, sampleCount start, size_t len, sampleFormat etkin)
{
    bool tamam = true;
    for (size_t k = 0; k < mKanallar.size(); ++k) {
        tamam = mKanallar[k]->SetFloats(buffers[k], start, len, etkin) && tamam;
    }
    return tamam;
}

bool WaveTrack::Append(size_t iChannel, constSamplePtr buffer, sampleFormat format, size_t len, unsigned stride,
                       sampleFormat)
{
    if (iChannel >= mVeri.size()) {
        return false;
    }
    if (len == 0) {
        return true;
    }
    auto& v = yazilir(iChannel);
    const auto eski = v.size();
    v.resize(eski + len);
    CopySamples(buffer, format, reinterpret_cast<samplePtr>(v.data() + eski), floatSample, len, DitherType::none, stride);
    return true;
}

void WaveTrack::Flush()
{
    const auto n = static_cast<size_t>(boy());
    for (size_t k = 0; k < mVeri.size(); ++k) {
        if (mVeri[k]->size() < n) {
            yazilir(k).resize(n, 0.0f);
        }
    }
}

size_t WaveTrack::GetBestBlockSize(sampleCount t) const
{
    const long long n = boy();
    const long long i = t.as_long_long() - mBas;
    if (i < 0 || i >= n) {
        return enBuyukBlok;
    }
    constexpr long long blok = enBuyukBlok;
    const long long son = std::min((i / blok + 1) * blok, n);
    long long c = son - i;
    if (c < static_cast<long long>(enKucukBlok) && son < n && n - son + c <= blok) {
        c = n - i;
    }
    return static_cast<size_t>(c);
}

Track::Holder WaveTrack::Duplicate(DuplicateOptions) const
{
    auto y = Create(NChannels(), mHiz, mBicim);
    y->mVeri = mVeri;
    y->mBas = mBas;
    y->SetName(GetName());
    y->SetSelected(GetSelected());
    return y;
}

Track::Holder WaveTrack::Copy(double t0, double t1, bool) const
{
    if (t1 < t0) {
        THROW_INCONSISTENCY_EXCEPTION;
    }
    auto y = std::static_pointer_cast<WaveTrack>(Duplicate());
    const long long a = TimeToLongSamples(t0).as_long_long();
    const long long b = TimeToLongSamples(t1).as_long_long();
    y->sil(b, std::max(b, mBas + boy()));
    if (y->boy() > 0 && mBas < a) {
        const auto bas0 = y->mBas;
        y->sil(bas0, a);
    }
    y->mBas = y->boy() == 0 ? 0 : std::max(mBas, a) - a;
    return y;
}

void WaveTrack::sil(long long a, long long b)
{
    const long long n = boy();
    const long long i = std::clamp(a - mBas, 0LL, n);
    const long long j = std::clamp(b - mBas, 0LL, n);
    if (i >= j) {
        return;
    }
    Flush();
    for (size_t k = 0; k < mVeri.size(); ++k) {
        auto& v = yazilir(k);
        v.erase(v.begin() + i, v.begin() + j);
    }
}

void WaveTrack::Clear(double t0, double t1, bool moveClips)
{
    if (t1 < t0) {
        THROW_INCONSISTENCY_EXCEPTION;
    }
    const long long a = TimeToLongSamples(t0).as_long_long();
    const long long b = TimeToLongSamples(t1).as_long_long();
    const long long son = mBas + boy();
    if (a >= son) {
        return;
    }
    if (b <= mBas) {
        if (moveClips) {
            mBas -= b - a;
        }
        return;
    }
    const long long eski = mBas;
    sil(a, b);
    if (boy() == 0) {
        mBas = 0;
    } else if (a < eski) {
        mBas = a;
    }
}

void WaveTrack::SplitDelete(double t0, double t1)
{
    if (t1 < t0) {
        THROW_INCONSISTENCY_EXCEPTION;
    }
    const long long a = TimeToLongSamples(t0).as_long_long();
    const long long b = TimeToLongSamples(t1).as_long_long();
    const long long son = mBas + boy();
    if (a <= mBas) {
        const long long yeni = std::clamp(b, mBas, son);
        sil(a, b);
        mBas = boy() == 0 ? 0 : yeni;
    } else if (b >= son) {
        sil(a, b);
    } else {
        Flush();
        for (size_t k = 0; k < mVeri.size(); ++k) {
            auto& v = yazilir(k);
            std::fill(v.begin() + (a - mBas), v.begin() + (b - mBas), 0.0f);
        }
    }
}

void WaveTrack::Trim(double t0, double t1)
{
    if (t0 >= t1) {
        return;
    }
    if (GetEndTime() > t1) {
        SplitDelete(t1, GetEndTime());
    }
    if (GetStartTime() < t0) {
        SplitDelete(GetStartTime(), t0);
    }
}

void WaveTrack::Silence(double t0, double t1, ProgressReporter)
{
    if (t1 < t0) {
        THROW_INCONSISTENCY_EXCEPTION;
    }
    const long long n = boy();
    const long long i = std::clamp(TimeToLongSamples(t0).as_long_long() - mBas, 0LL, n);
    const long long j = std::clamp(TimeToLongSamples(t1).as_long_long() - mBas, 0LL, n);
    Flush();
    for (size_t k = 0; i < j && k < mVeri.size(); ++k) {
        auto& v = yazilir(k);
        std::fill(v.begin() + i, v.begin() + j, 0.0f);
    }
}

void WaveTrack::sifir_ekle(long long yer, long long n)
{
    if (n <= 0) {
        return;
    }
    if (boy() == 0) {
        mBas = yer;
        for (size_t k = 0; k < mVeri.size(); ++k) {
            yazilir(k).assign(static_cast<size_t>(n), 0.0f);
        }
        return;
    }
    if (yer <= mBas) {
        mBas += n;
        return;
    }
    if (yer >= mBas + boy()) {
        return;
    }
    Flush();
    for (size_t k = 0; k < mVeri.size(); ++k) {
        auto& v = yazilir(k);
        v.insert(v.begin() + (yer - mBas), static_cast<size_t>(n), 0.0f);
    }
}

void WaveTrack::InsertSilence(double t, double len)
{
    if (len == 0) {
        return;
    }
    if (!(len > 0)) {
        THROW_INCONSISTENCY_EXCEPTION;
    }
    sifir_ekle(TimeToLongSamples(t).as_long_long(), TimeToLongSamples(len).as_long_long());
}

void WaveTrack::ekle(long long yer, const WaveTrack& src)
{
    const long long ek = src.mBas + src.boy();
    const long long son = mBas + boy();
    const bool bos = boy() == 0;
    const long long yeniBas = bos || yer <= mBas ? yer + src.mBas : mBas;
    const long long bosluk = !bos && yer > son ? yer - son : 0;
    Flush();
    for (size_t k = 0; k < mVeri.size(); ++k) {
        const auto& kaynak = *src.mVeri[std::min(k, src.mVeri.size() - 1)];
        std::vector<float> parca;
        parca.reserve(static_cast<size_t>(ek + bosluk));
        const bool basta = bos || yer <= mBas;
        parca.assign(static_cast<size_t>(basta ? 0 : bosluk + src.mBas), 0.0f);
        parca.insert(parca.end(), kaynak.begin(), kaynak.end());
        if (!bos && yer < mBas) {
            parca.insert(parca.end(), static_cast<size_t>(mBas - yer), 0.0f);
        }
        if (bos) {
            mVeri[k] = std::make_shared<std::vector<float>>(std::move(parca));
        } else {
            auto& v = yazilir(k);
            const long long i = std::clamp(yer - mBas, 0LL, static_cast<long long>(v.size()));
            v.insert(v.begin() + i, parca.begin(), parca.end());
        }
    }
    mBas = yeniBas;
}

void WaveTrack::Paste(double t0, const Track& src, bool)
{
    const auto* w = dynamic_cast<const WaveTrack*>(&src);
    if (!w || w->NChannels() == 0 || w->boy() == 0) {
        return;
    }
    const long long yer = TimeToLongSamples(t0).as_long_long();
    ekle(yer, *w);
}

void WaveTrack::ClearAndPaste(double t0, double t1, const WaveTrack& src, bool, bool, const TimeWarper*, bool)
{
    const double sure = std::min(t1 - t0, src.GetEndTime());
    if (sure == 0.0 && src.GetEndTime() == 0.0) {
        return;
    }
    const long long yer = TimeToLongSamples(t0).as_long_long();
    Clear(t0, t1, true);
    if (src.boy() > 0) {
        ekle(yer, src);
    }
}

void WaveTrack::MakeMono()
{
    if (mVeri.size() > 1) {
        mVeri.resize(1);
        mKanallar.resize(1);
        mSabitKanallar.resize(1);
    }
}

void WaveTrack::ZipClips(bool)
{
    const auto sahip = GetOwner();
    if (!sahip || NChannels() != 1) {
        return;
    }
    bool sonraki = false;
    for (auto* iz : sahip->Any<WaveTrack>()) {
        if (sonraki) {
            if (iz->NChannels() == 1) {
                kanal_ekle();
                mVeri[1] = iz->mVeri[0];
                sahip->Remove(*iz);
            }
            return;
        }
        sonraki = iz == this;
    }
}

bool WaveTrack::IsEmpty(double t0, double t1) const
{
    return boy() == 0 || t1 <= GetStartTime() || t0 >= GetEndTime();
}

WaveTrack::IntervalHolders WaveTrack::SortedIntervalArray()
{
    return NIntervals() == 0 ? IntervalHolders {} : mKesitler;
}

WaveTrack::IntervalConstHolders WaveTrack::SortedIntervalArray() const
{
    return NIntervals() == 0 ? IntervalConstHolders {} : mSabitKesitler;
}

IteratorRange<WaveTrack::IntervalHolders::const_iterator> WaveTrack::Intervals()
{
    return { mKesitler.begin(), mKesitler.begin() + static_cast<std::ptrdiff_t>(NIntervals()) };
}

IteratorRange<WaveTrack::IntervalConstHolders::const_iterator> WaveTrack::Intervals() const
{
    return { mSabitKesitler.begin(), mSabitKesitler.begin() + static_cast<std::ptrdiff_t>(NIntervals()) };
}

WaveTrack::Holder WaveTrackUtilities::EmptyCopy(const WaveTrack& iz, size_t kanal, RealtimeEffectsCopy,
                                                const SampleBlockFactoryPtr&)
{
    auto y = WaveTrack::Create(kanal, iz.GetRate(), iz.GetSampleFormat());
    y->SetName(iz.GetName());
    y->SetSelected(iz.GetSelected());
    return y;
}

WaveTrack::Holder WaveTrackUtilities::EmptyCopy(const WaveTrack& iz, RealtimeEffectsCopy k,
                                                const SampleBlockFactoryPtr& f)
{
    return EmptyCopy(iz, iz.NChannels(), k, f);
}

bool WaveTrackUtilities::Reverse(WaveTrack& iz, sampleCount bas, sampleCount boy, const ProgressReport& ilerleme)
{
    const long long a = std::max(bas.as_long_long(), iz.bas()) - iz.bas();
    const long long b = std::min((bas + boy).as_long_long(), iz.bas() + iz.boy()) - iz.bas();
    iz.Flush();
    for (size_t k = 0; a < b && k < iz.NChannels(); ++k) {
        auto& v = iz.yazilir(k);
        std::reverse(v.begin() + a, v.begin() + b);
        if (ilerleme && !ilerleme(static_cast<double>(k + 1) / static_cast<double>(iz.NChannels()))) {
            return false;
        }
    }
    return true;
}

namespace {
struct Aralik
{
    bool kesisir;
    size_t a;
    size_t b;
};

Aralik aralik(const WaveChannel& kanal, double t0, double t1)
{
    const auto& iz = kanal.GetTrack();
    const long long n = static_cast<long long>(iz.veri(kanal.GetChannelIndex()).size());
    if (iz.boy() == 0 || t1 < iz.GetStartTime() || t0 > iz.GetEndTime()) {
        return { false, 0, 0 };
    }
    const long long a = std::clamp(iz.TimeToLongSamples(t0).as_long_long() - iz.bas(), 0LL, n);
    const long long b = std::clamp(iz.TimeToLongSamples(t1).as_long_long() - iz.bas(), a, n);
    return { true, static_cast<size_t>(a), static_cast<size_t>(b) };
}
}

std::pair<float, float> WaveChannelUtilities::GetMinMax(const WaveChannel& kanal, double t0, double t1, bool mayThrow)
{
    std::pair<float, float> c { std::numeric_limits<float>::max(), std::numeric_limits<float>::lowest() };
    if (t0 > t1) {
        if (mayThrow) {
            THROW_INCONSISTENCY_EXCEPTION;
        }
        return c;
    }
    if (t0 == t1) {
        return c;
    }
    const auto r = aralik(kanal, t0, t1);
    if (!r.kesisir || r.a == r.b) {
        return { 0.0f, 0.0f };
    }
    const auto& v = kanal.GetTrack().veri(kanal.GetChannelIndex());
    for (size_t i = r.a; i < r.b; ++i) {
        c.first = std::min(c.first, v[i]);
        c.second = std::max(c.second, v[i]);
    }
    return c;
}

float WaveChannelUtilities::GetRMS(const WaveChannel& kanal, double t0, double t1, bool mayThrow)
{
    if (t0 > t1) {
        if (mayThrow) {
            THROW_INCONSISTENCY_EXCEPTION;
        }
        return 0.0f;
    }
    const auto r = aralik(kanal, t0, t1);
    if (t0 == t1 || !r.kesisir || r.a == r.b) {
        return 0.0f;
    }
    const auto& v = kanal.GetTrack().veri(kanal.GetChannelIndex());
    double toplam = 0;
    for (size_t i = r.a; i < r.b; ++i) {
        toplam += static_cast<double>(v[i]) * v[i];
    }
    return static_cast<float>(std::sqrt(toplam / static_cast<double>(r.b - r.a)));
}
