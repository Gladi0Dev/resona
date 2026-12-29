#pragma once

#include <initializer_list>
#include <vector>

#include "au3-components/ComponentInterfaceSymbol.h"
#include "../resona_wx.h"

namespace audacity {
class BasicSettings : public wxFileConfig
{
public:
    template<typename T, typename U>
    bool Read(const wxString&, T* d, const U& yoksa) const
    {
        *d = static_cast<T>(yoksa);
        return false;
    }

    template<typename T>
    bool Read(const wxString&, T*) const { return false; }

    template<typename T>
    T Read(const wxString&, const T& yoksa) const { return yoksa; }

    template<typename T>
    bool Write(const wxString&, const T&) { return false; }

    bool Flush() { return true; }
};
}

extern audacity::BasicSettings* gPrefs;

template<typename T>
class Setting
{
public:
    Setting(const wxString& yol, const T& yoksa) : mYol(yol), mYoksa(yoksa) {}
    T Read() const { return mYoksa; }
    T ReadWithDefault(const T& d) const { return d; }
    const T& GetDefault() const { return mYoksa; }
    bool Write(const T&) { return false; }
    const wxString& GetPath() const { return mYol; }
private:
    wxString mYol;
    T mYoksa;
};

using BoolSetting = Setting<bool>;
using IntSetting = Setting<int>;
using DoubleSetting = Setting<double>;
using StringSetting = Setting<wxString>;

template<typename E>
class EnumSetting
{
public:
    EnumSetting(const wxString&, std::initializer_list<EnumValueSymbol>, long sira,
                std::initializer_list<E> degerler, const wxString& = {})
        : mYoksa(degerler.begin()[sira]) {}
    E ReadEnum() const { return mYoksa; }
private:
    E mYoksa;
};
