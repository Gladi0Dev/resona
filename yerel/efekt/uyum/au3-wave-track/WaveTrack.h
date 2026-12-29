/* Declarations derived from Audacity 4.0.2 (Copyright the Audacity Team, GPL-2.0-or-later). Modified for Resona, 2026-12-29: reduced to a single in-memory track. */
#pragma once

#include <functional>
#include <memory>
#include <optional>
#include <vector>

#include "au3-math/SampleCount.h"
#include "au3-math/SampleFormat.h"
#include "au3-mixer/WideSampleSequence.h"
#include "au3-preferences/Prefs.h"
#include "au3-sample-track/SampleTrack.h"
#include "au3-utility/IteratorX.h"

class TimeWarper;
class WaveClip;
class WaveTrack;

struct SampleBlockFactory {};
using SampleBlockFactoryPtr = std::shared_ptr<SampleBlockFactory>;
using TimeInterval = std::pair<double, double>;

class WaveChannel final : public WideSampleSequence
{
public:
    WaveChannel(WaveTrack& iz, size_t kanal) : mIz(iz), mKanal(kanal) {}

    WaveTrack& GetTrack() { return mIz; }
    const WaveTrack& GetTrack() const { return mIz; }
    size_t GetChannelIndex() const { return mKanal; }

    AudioGraph::ChannelType GetChannelType() const override;
    size_t NChannels() const override { return 1; }
    float GetChannelVolume(int) const override { return 1.0f; }
    bool DoGet(size_t iChannel, size_t nBuffers, const samplePtr buffers[], sampleFormat format, sampleCount start,
               size_t len, bool backwards, fillFormat fill = FillFormat::fillZero, bool mayThrow = true,
               sampleCount* pNumWithinClips = nullptr) const override;
    double GetStartTime() const override;
    double GetEndTime() const override;
    double GetRate() const override;
    bool HasTrivialEnvelope() const override { return true; }
    void GetEnvelopeValues(double* buffer, size_t bufferLen, double, bool) const override
    {
        std::fill(buffer, buffer + bufferLen, 1.0);
    }
    sampleFormat WidestEffectiveFormat() const override { return floatSample; }

    using WideSampleSequence::GetFloats;
    bool GetFloats(float* buffer, sampleCount start, size_t len, fillFormat fill = FillFormat::fillZero,
                   bool mayThrow = true, sampleCount* pNumWithinClips = nullptr) const
    {
        return GetFloats(0, 1, &buffer, start, len, false, fill, mayThrow, pNumWithinClips);
    }
    bool Set(constSamplePtr buffer, sampleFormat format, sampleCount start, size_t len,
             sampleFormat = widestSampleFormat);
    bool SetFloats(const float* buffer, sampleCount start, size_t len, sampleFormat etkin = widestSampleFormat)
    {
        return Set(reinterpret_cast<constSamplePtr>(buffer), floatSample, start, len, etkin);
    }
    bool Append(constSamplePtr buffer, sampleFormat format, size_t len);
    bool AppendBuffer(constSamplePtr buffer, sampleFormat format, size_t len, unsigned stride, sampleFormat);

    size_t GetBestBlockSize(sampleCount t) const;
    size_t GetMaxBlockSize() const;
    size_t GetIdealBlockSize() const { return GetMaxBlockSize(); }
    sampleFormat GetSampleFormat() const;
    IteratorRange<std::vector<std::shared_ptr<const WaveClip>>::const_iterator> Intervals() const;

private:
    WaveTrack& mIz;
    size_t mKanal;
};

class WaveTrack final : public WritableSampleTrack
{
public:
    using Holder = std::shared_ptr<WaveTrack>;
    using Interval = WaveClip;
    using IntervalHolder = std::shared_ptr<WaveClip>;
    using IntervalHolders = std::vector<IntervalHolder>;
    using IntervalConstHolder = std::shared_ptr<const WaveClip>;
    using IntervalConstHolders = std::vector<IntervalConstHolder>;
    using Veri = std::shared_ptr<std::vector<float>>;

    struct Region
    {
        Region() = default;
        Region(double a, double b) : start(a), end(b) {}
        double start = 0;
        double end = 0;
        bool operator<(const Region& b) const { return start < b.start; }
    };
    using Regions = std::vector<Region>;

    static constexpr size_t enBuyukBlok = 262144;
    static constexpr size_t enKucukBlok = 131072;

    WaveTrack(size_t kanal, double hiz, sampleFormat bicim = floatSample);
    WaveTrack(const WaveTrack&) = delete;
    WaveTrack& operator=(const WaveTrack&) = delete;

    static Holder Create(size_t kanal, double hiz, sampleFormat bicim = floatSample)
    {
        return std::make_shared<WaveTrack>(kanal, hiz, bicim);
    }
    static wxString GetDefaultAudioTrackNamePreference() { return L"Audio"; }

    size_t NChannels() const override { return mVeri.size(); }
    WaveTrack* dalga() override { return this; }
    std::shared_ptr<WaveChannel> GetChannel(size_t i) { return i < mKanallar.size() ? mKanallar[i] : nullptr; }
    std::shared_ptr<const WaveChannel> GetChannel(size_t i) const { return i < mKanallar.size() ? mKanallar[i] : nullptr; }
    IteratorRange<std::vector<std::shared_ptr<WaveChannel>>::const_iterator> Channels()
    {
        return { mKanallar.begin(), mKanallar.end() };
    }
    IteratorRange<std::vector<std::shared_ptr<const WaveChannel>>::const_iterator> Channels() const
    {
        return { mSabitKanallar.begin(), mSabitKanallar.end() };
    }

    AudioGraph::ChannelType GetChannelType() const override
    {
        return NChannels() == 1 ? AudioGraph::MonoChannel : AudioGraph::LeftChannel;
    }
    float GetChannelVolume(int) const override { return 1.0f; }
    double GetStartTime() const override;
    double GetEndTime() const override;
    double GetRate() const override { return mHiz; }
    void SetRate(double hiz) { mHiz = hiz; }
    sampleFormat GetSampleFormat() const override { return mBicim; }
    sampleFormat WidestEffectiveFormat() const override { return floatSample; }
    bool HasTrivialEnvelope() const override { return true; }
    void GetEnvelopeValues(double* buffer, size_t bufferLen, double, bool) const override
    {
        std::fill(buffer, buffer + bufferLen, 1.0);
    }
    void ConvertToSampleFormat(sampleFormat bicim, const std::function<void (size_t)>& = {}) { mBicim = bicim; }

    using WideSampleSequence::GetFloats;
    bool DoGet(size_t iChannel, size_t nBuffers, const samplePtr buffers[], sampleFormat format, sampleCount start,
               size_t len, bool backwards, fillFormat fill = FillFormat::fillZero, bool mayThrow = true,
               sampleCount* pNumWithinClips = nullptr) const override;
    bool SetFloats(const float* const* buffers, sampleCount start, size_t len, sampleFormat = widestSampleFormat);
    bool Append(size_t iChannel, constSamplePtr buffer, sampleFormat format, size_t len, unsigned stride = 1,
                sampleFormat = widestSampleFormat);
    void Flush();

    size_t GetBestBlockSize(sampleCount t) const;
    size_t GetMaxBlockSize() const { return enBuyukBlok; }
    size_t GetIdealBlockSize() const { return enBuyukBlok; }
    sampleCount GetVisibleSampleCount() const { return boy(); }

    Track::Holder Duplicate(DuplicateOptions = {}) const override;
    Track::Holder Copy(double t0, double t1, bool = true) const;
    using Track::Paste;
    void Clear(double t0, double t1, bool moveClips) override;
    void Paste(double t0, const Track& src, bool moveClips) override;
    void Silence(double t0, double t1, ProgressReporter = {}) override;
    void InsertSilence(double t, double len) override;
    void ClearAndPaste(double t0, double t1, const WaveTrack& src, bool = true, bool = true,
                       const TimeWarper* = nullptr, bool = false);
    void SplitDelete(double t0, double t1);
    void Trim(double t0, double t1);
    void MakeMono();
    void ZipClips(bool = true);
    void ApplyPitchAndSpeed(std::optional<TimeInterval>, ProgressReporter) {}
    bool IsEmpty() const { return boy() == 0; }
    bool IsEmpty(double t0, double t1) const;

    IntervalHolders SortedIntervalArray();
    IntervalConstHolders SortedIntervalArray() const;
    IteratorRange<IntervalHolders::const_iterator> Intervals();
    IteratorRange<IntervalConstHolders::const_iterator> Intervals() const;
    size_t NIntervals() const { return boy() == 0 ? 0 : 1; }
    int GetNumClips() const { return static_cast<int>(NIntervals()); }

    long long bas() const { return mBas; }
    long long boy() const;
    const std::vector<float>& veri(size_t k) const { return *mVeri[k]; }
    std::vector<float>& yazilir(size_t k);
    void kur(size_t k, std::vector<float>&& v) { *mVeri[k] = std::move(v); }

private:
    void kanal_ekle();
    void sil(long long a, long long b);
    void ekle(long long yer, const WaveTrack& src);
    void sifir_ekle(long long yer, long long n);

    std::vector<Veri> mVeri;
    std::vector<std::shared_ptr<WaveChannel>> mKanallar;
    std::vector<std::shared_ptr<const WaveChannel>> mSabitKanallar;
    std::shared_ptr<WaveClip> mKesit;
    IntervalHolders mKesitler;
    IntervalConstHolders mSabitKesitler;
    long long mBas = 0;
    double mHiz;
    sampleFormat mBicim;
};

class WaveTrackFactory
{
public:
    explicit WaveTrackFactory(double hiz) : mHiz(hiz) {}
    WaveTrack::Holder Create() const { return WaveTrack::Create(1, mHiz); }
    WaveTrack::Holder Create(sampleFormat bicim, double hiz) const { return WaveTrack::Create(1, hiz, bicim); }
    WaveTrack::Holder Create(size_t kanal) const { return WaveTrack::Create(kanal, mHiz); }
    WaveTrack::Holder Create(size_t kanal, const WaveTrack& ornek) const
    {
        return WaveTrack::Create(kanal, ornek.GetRate(), ornek.GetSampleFormat());
    }
private:
    double mHiz;
};
