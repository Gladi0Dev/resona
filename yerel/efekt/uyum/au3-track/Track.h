/* Declarations derived from Audacity 4.0.2 (Copyright the Audacity Team, GPL-2.0-or-later). Modified for Resona, 2026-12-29: reduced to a single in-memory track. */
#pragma once

#include <functional>
#include <list>
#include <memory>
#include <optional>
#include <type_traits>
#include <vector>

#include "au3-project/Project.h"
#include "au3-strings/Identifier.h"
#include "au3-strings/TranslatableString.h"
#include "au3-utility/IteratorX.h"

class LabelTrack;
class NoteTrack;
class TrackList;
class WaveTrack;

using ProgressReporter = std::function<void (double)>;
using TrackListHolder = std::shared_ptr<TrackList>;

class Track;

struct ChannelGroup
{
    template<typename K>
    using ChannelIterator = typename std::vector<std::shared_ptr<K>>::const_iterator;
};

class Track : public ChannelGroup, public std::enable_shared_from_this<Track>
{
public:
    using Holder = std::shared_ptr<Track>;

    struct DuplicateOptions
    {
        DuplicateOptions ShallowCopyAttachments() && { return *this; }
        DuplicateOptions Backup() && { return *this; }
    };

    virtual ~Track() = default;

    virtual Holder Duplicate(DuplicateOptions = {}) const = 0;
    virtual double GetStartTime() const = 0;
    virtual double GetEndTime() const = 0;
    virtual size_t NChannels() const = 0;
    virtual WaveTrack* dalga() { return nullptr; }
    virtual LabelTrack* etiket() { return nullptr; }
    virtual void Clear(double t0, double t1, bool moveClips) = 0;
    virtual void Paste(double t, const Track& src, bool moveClips) = 0;
    virtual void Silence(double t0, double t1, ProgressReporter = {}) = 0;
    virtual void InsertSilence(double t, double len) = 0;
    void Paste(double t, const Track& src) { Paste(t, src, true); }

    const wxString& GetName() const { return mAd; }
    void SetName(const wxString& ad) { mAd = ad; }
    bool GetSelected() const { return mSecili; }
    void SetSelected(bool s) { mSecili = s; }
    bool IsSelected() const { return mSecili; }
    bool Any() const { return true; }
    std::shared_ptr<TrackList> GetOwner() const { return mSahip.lock(); }

    template<typename R = void, typename... V>
    R TypeSwitch(const V&... v);
    template<typename R = void, typename... V>
    R TypeSwitch(const V&... v) const;

    template<typename T = Track>
    std::shared_ptr<T> SharedPointer() { return std::static_pointer_cast<T>(shared_from_this()); }

protected:
    friend class TrackList;
    wxString mAd;
    bool mSecili = true;
    std::weak_ptr<TrackList> mSahip;
};

namespace resona::iz {
template<typename R, typename V, typename... Kalan>
R sec(WaveTrack* w, LabelTrack* e, Track* t, const V& v, const Kalan&... kalan);
}

template<typename R, typename... V>
R Track::TypeSwitch(const V&... v)
{
    return resona::iz::sec<R>(dalga(), etiket(), this, v...);
}

template<typename R, typename... V>
R Track::TypeSwitch(const V&... v) const
{
    return const_cast<Track*>(this)->TypeSwitch<R>(v...);
}

template<typename T>
T track_cast(Track* t)
{
    return dynamic_cast<T>(t);
}

template<typename T>
T track_cast(const Track* t)
{
    return dynamic_cast<T>(t);
}

template<typename T>
class TrackIter
{
public:
    using iterator_category = std::bidirectional_iterator_tag;
    using value_type = T*;
    using difference_type = std::ptrdiff_t;
    using pointer = void;
    using reference = T* const;
    using Dizi = std::shared_ptr<const std::vector<T*>>;

    TrackIter(Dizi dizi, size_t sira) : mDizi(std::move(dizi)), mSira(sira) {}
    T* operator*() const { return mSira < mDizi->size() ? (*mDizi)[mSira] : nullptr; }
    TrackIter& operator++() { mSira += mSira < mDizi->size() ? 1 : 0; return *this; }
    TrackIter operator++(int) { auto e = *this; ++*this; return e; }
    TrackIter& operator--() { mSira -= mSira > 0 ? 1 : 0; return *this; }
    TrackIter operator--(int) { auto e = *this; --*this; return e; }
    friend bool operator==(const TrackIter& a, const TrackIter& b) { return a.mSira == b.mSira; }
    friend bool operator!=(const TrackIter& a, const TrackIter& b) { return a.mSira != b.mSira; }

private:
    Dizi mDizi;
    size_t mSira;
};

namespace resona::iz {
struct Dusme
{
    void operator()() const {}
};

template<typename V, typename T>
constexpr bool yalniz = std::is_invocable_v<const V&, T&>;

template<typename R, typename V, typename... Kalan>
R sec(WaveTrack* w, LabelTrack* e, Track* t, const V& v, const Kalan&... kalan)
{
    if constexpr (yalniz<V, const Track>) {
        return v(*t);
    } else {
        if constexpr (yalniz<V, WaveTrack>) {
            if (w) {
                return v(*w);
            }
        } else if constexpr (yalniz<V, LabelTrack>) {
            if (e) {
                return v(*e);
            }
        }
        if constexpr (sizeof...(Kalan) > 0) {
            return sec<R>(w, e, t, kalan...);
        } else {
            return R();
        }
    }
}

template<typename V>
bool yolla(const V& v, WaveTrack* w, LabelTrack* e, Track* t)
{
    if constexpr (std::is_invocable_v<const V&, Dusme>) {
        return yolla(v(Dusme {}), w, e, t);
    } else if constexpr (std::is_invocable_v<const V&, Track&>) {
        v(*t);
        return true;
    } else if constexpr (std::is_invocable_v<const V&, WaveTrack&>) {
        if (w) {
            v(*w);
        }
        return w != nullptr;
    } else if constexpr (std::is_invocable_v<const V&, LabelTrack&>) {
        if (e) {
            v(*e);
        }
        return e != nullptr;
    } else {
        return false;
    }
}
}

template<typename T>
struct TrackIterRange : IteratorRange<TrackIter<T>>
{
    using Taban = IteratorRange<TrackIter<T>>;
    using Dizi = typename TrackIter<T>::Dizi;

    explicit TrackIterRange(Dizi d) : Taban(TrackIter<T>(d, 0), TrackIter<T>(d, d->size())), mDizi(std::move(d)) {}

    template<typename F>
    TrackIterRange suz(const F& f) const
    {
        auto yeni = std::make_shared<std::vector<T*>>();
        for (T* t : *mDizi) {
            if (std::invoke(f, t)) {
                yeni->push_back(t);
            }
        }
        return TrackIterRange(yeni);
    }

    template<typename F>
    TrackIterRange operator+(const F& f) const { return suz(f); }

    template<typename F>
    TrackIterRange operator-(const F& f) const
    {
        return suz([&](T* t) { return !std::invoke(f, t); });
    }

    template<typename U>
    TrackIterRange<U> Filter() const
    {
        auto yeni = std::make_shared<std::vector<U*>>();
        for (T* t : *mDizi) {
            if (auto* u = dynamic_cast<U*>(t)) {
                yeni->push_back(u);
            }
        }
        return TrackIterRange<U>(yeni);
    }

    template<typename... V>
    void Visit(const V&... v) const
    {
        bool devam = true;
        VisitWhile(devam, v...);
    }

    template<typename Bayrak, typename... V>
    void VisitWhile(Bayrak& bayrak, const V&... v) const
    {
        for (T* t : *mDizi) {
            if (!bayrak) {
                break;
            }
            auto* iz = const_cast<Track*>(static_cast<const Track*>(t));
            auto* dalga = iz->dalga();
            auto* etiket = iz->etiket();
            (void)(resona::iz::yolla(v, dalga, etiket, iz) || ...);
        }
    }

private:
    Dizi mDizi;
};

class TrackList : public std::enable_shared_from_this<TrackList>
{
public:
    enum class DoAssignId {
        Yes, No
    };

    explicit TrackList(AudacityProject* sahip) : mProje(sahip) {}

    static TrackList& Get(AudacityProject& p) { return *p.izler; }
    static const TrackList& Get(const AudacityProject& p) { return *p.izler; }
    static TrackListHolder Create(AudacityProject* sahip) { return std::make_shared<TrackList>(sahip); }
    static TrackListHolder Temporary(AudacityProject* sahip, const Track::Holder& iz = {});

    AudacityProject* GetOwner() { return mProje; }
    const AudacityProject* GetOwner() const { return mProje; }

    template<typename T>
    T* Add(const std::shared_ptr<T>& iz, DoAssignId = DoAssignId::Yes)
    {
        ekle(iz);
        return iz.get();
    }

    bool empty() const { return mIzler.empty(); }
    size_t Size() const { return mIzler.size(); }
    void Clear(bool = true);
    Track::Holder Remove(Track& iz);
    Track::Holder DetachFirst();
    Track::Holder ReplaceOne(Track& eski, TrackList&& yeni);
    void AppendOne(TrackList&& liste);
    void Append(TrackList&& liste, bool = true);
    void Swap(TrackList& o);
    wxString MakeUniqueTrackName(const wxString& ad) const { return ad; }

    template<typename T = Track>
    auto Any() { return topla<T>([](const Track*) { return true; }); }
    template<typename T = const Track>
    auto Any() const { return topla<std::add_const_t<T>>([](const Track*) { return true; }); }
    template<typename T = Track>
    auto Selected() { return topla<T>([](const Track* t) { return t->GetSelected(); }); }
    template<typename T = const Track>
    auto Selected() const { return topla<std::add_const_t<T>>([](const Track* t) { return t->GetSelected(); }); }
    template<typename T>
    static auto SingletonRange(T* iz)
    {
        return TrackIterRange<T>(std::make_shared<std::vector<T*>>(1, iz));
    }

    auto begin() { return Any().begin(); }
    auto end() { return Any().end(); }
    auto rbegin() { return Any().rbegin(); }
    auto rend() { return Any().rend(); }
    auto begin() const { return Any().begin(); }
    auto end() const { return Any().end(); }

private:
    template<typename T, typename F>
    TrackIterRange<T> topla(F f) const
    {
        auto d = std::make_shared<std::vector<T*>>();
        for (const auto& i : mIzler) {
            if (f(i.get())) {
                if (auto* t = dynamic_cast<T*>(i.get())) {
                    d->push_back(t);
                }
            }
        }
        return TrackIterRange<T>(d);
    }

    void ekle(const Track::Holder& iz);
    std::vector<Track::Holder>::iterator bul(const Track& iz);

    std::vector<Track::Holder> mIzler;
    AudacityProject* mProje;
};
