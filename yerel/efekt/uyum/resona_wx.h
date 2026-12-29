#pragma once

#include <concepts>
#include <type_traits>
#include "resona_makro.h"

#include <algorithm>
#include <atomic>
#include <cassert>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cwchar>
#include <functional>
#include <map>
#include <mutex>
#include <string>
#include <string_view>
#include <vector>

namespace resona {
std::string utf8e(std::wstring_view s);
std::wstring utf8den(std::string_view s);
}

using wxChar = wchar_t;
using wxUniChar = wchar_t;
using wxInt16 = std::int16_t;
using wxInt32 = std::int32_t;
using wxInt64 = std::int64_t;
using wxUint16 = std::uint16_t;
using wxUint32 = std::uint32_t;
using wxUint64 = std::uint64_t;
using wxLongLong = long long;
using wxLongLong_t = long long;
using wxAtomicInt = std::atomic<int>;

#define wxT(x) L ## x
#define wxS(x) L ## x
#define _T(x) L ## x
#define wxNOT_FOUND (-1)
#define wxCONFIG_PATH_SEPARATOR L'/'
#define wxFILE_SEP_PATH L'\\'
#define wxPATH_MKDIR_FULL 1
#define wxCHECK_VERSION(a, b, c) 1
#define wxASSERT(x) assert(x)
#define wxASSERT_MSG(x, m) assert(x)
#define wxFAIL assert(false)
#define wxFAIL_MSG(m) assert(false)
#define WXSIZEOF(a) (sizeof(a) / sizeof((a)[0]))
#define WXUNUSED(x)
#define wxUnusedVar(x) (void)(x)
#define wxFprintf fprintf
#define wxPrintf(...) (void)0
#define wxLogDebug(...) (void)0
#define wxLogError(...) (void)0
#define wxLogMessage(...) (void)0
#define wxLogWarning(...) (void)0

template<typename A, typename B>
constexpr auto wxMax(A a, B b)
{
    using T = std::common_type_t<A, B>;
    return static_cast<T>(a) > static_cast<T>(b) ? static_cast<T>(a) : static_cast<T>(b);
}

template<typename A, typename B>
constexpr auto wxMin(A a, B b)
{
    using T = std::common_type_t<A, B>;
    return static_cast<T>(a) < static_cast<T>(b) ? static_cast<T>(a) : static_cast<T>(b);
}

inline int wxRound(double x)
{
    return static_cast<int>(x < 0 ? x - 0.5 : x + 0.5);
}

inline int wxAtomicInc(wxAtomicInt& x)
{
    return ++x;
}

inline int wxAtomicDec(wxAtomicInt& x)
{
    return --x;
}

struct wxMBConv {};
inline constexpr wxMBConv wxConvUTF8 {};
inline constexpr wxMBConv wxConvISO8859_1 {};

struct wxCharBuffer
{
    std::string metin;
    const char* data() const { return metin.c_str(); }
    size_t length() const { return metin.size(); }
    operator const char*() const { return metin.c_str(); }
};

class wxString
{
public:
    using value_type = wchar_t;
    using iterator = std::wstring::iterator;
    using const_iterator = std::wstring::const_iterator;
    static constexpr size_t npos = std::wstring::npos;

    wxString() = default;
    wxString(const wchar_t* s) : m(s ? s : L"") {}
    wxString(const wchar_t* s, size_t n) : m(s, n) {}
    wxString(const char* s) : m(resona::utf8den(s ? s : "")) {}
    wxString(const char* s, const wxMBConv&) : wxString(s) {}
    wxString(const std::string& s) : m(resona::utf8den(s)) {}
    wxString(std::wstring s) : m(std::move(s)) {}
    wxString(wchar_t c, size_t n = 1) : m(n, c) {}

    static wxString FromUTF8(const char* s) { return wxString(s); }
    static wxString FromUTF8(const char* s, size_t n) { return wxString(std::string(s, n)); }
    static wxString FromUTF8(const std::string& s) { return wxString(s); }
    static wxString Bicimle(const wchar_t* bicim, ...);
    static wxString Bicimle(const char* bicim, ...);
    template<typename... A>
    static wxString Format(const wchar_t* bicim, const A&... a) { return Bicimle(bicim, acik(a)...); }
    template<typename... A>
    static wxString Format(const char* bicim, const A&... a) { return Bicimle(bicim, acik(a)...); }
    template<typename... A>
    int Printf(const wchar_t* bicim, const A&... a) { *this = Format(bicim, a...); return static_cast<int>(m.size()); }
    operator const wchar_t*() const { return m.c_str(); }
    operator std::string() const { return ToStdString(); }

    wxString& operator=(const wchar_t* s) { m = s ? s : L""; return *this; }
    wxString& operator=(const char* s) { m = resona::utf8den(s ? s : ""); return *this; }
    wxString& operator=(const std::string& s) { m = resona::utf8den(s); return *this; }

    bool empty() const { return m.empty(); }
    bool IsEmpty() const { return m.empty(); }
    size_t size() const { return m.size(); }
    size_t length() const { return m.size(); }
    size_t Length() const { return m.size(); }
    void clear() { m.clear(); }
    void Clear() { m.clear(); }
    void swap(wxString& o) { m.swap(o.m); }
    void reserve(size_t n) { m.reserve(n); }
    iterator begin() { return m.begin(); }
    iterator end() { return m.end(); }
    const_iterator begin() const { return m.begin(); }
    const_iterator end() const { return m.end(); }
    template<std::integral I>
    wchar_t operator[](I i) const { return static_cast<size_t>(i) < m.size() ? m[static_cast<size_t>(i)] : L'\0'; }
    wchar_t GetChar(size_t i) const { return (*this)[i]; }

    const wchar_t* c_str() const { return m.c_str(); }
    const wchar_t* wx_str() const { return m.c_str(); }
    const wchar_t* wc_str() const { return m.c_str(); }
    const std::wstring& ToStdWstring() const { return m; }
    std::string ToStdString() const { return resona::utf8e(m); }
    std::string ToStdString(const wxMBConv&) const { return resona::utf8e(m); }
    wxCharBuffer ToUTF8() const { return { resona::utf8e(m) }; }
    wxCharBuffer utf8_str() const { return { resona::utf8e(m) }; }
    wxCharBuffer mb_str() const { return { resona::utf8e(m) }; }

    int Cmp(const wxString& o) const { return m.compare(o.m); }
    int CmpNoCase(const wxString& o) const { return Lower().m.compare(o.Lower().m); }
    bool IsSameAs(const wxString& o, bool buyuk = true) const { return (buyuk ? Cmp(o) : CmpNoCase(o)) == 0; }

    int Find(const wxString& s) const { auto k = m.find(s.m); return k == npos ? wxNOT_FOUND : static_cast<int>(k); }
    int Find(wchar_t c) const { auto k = m.find(c); return k == npos ? wxNOT_FOUND : static_cast<int>(k); }
    bool Contains(const wxString& s) const { return m.find(s.m) != npos; }
    wxString Mid(size_t ilk, size_t n = npos) const { return ilk >= m.size() ? wxString() : wxString(m.substr(ilk, n)); }
    wxString Left(size_t n) const { return wxString(m.substr(0, n)); }
    wxString Right(size_t n) const { return n >= m.size() ? *this : wxString(m.substr(m.size() - n)); }
    wxString BeforeFirst(wchar_t c) const { return wxString(m.substr(0, m.find(c))); }
    wxString AfterFirst(wchar_t c) const { auto k = m.find(c); return k == npos ? wxString() : wxString(m.substr(k + 1)); }
    wxString BeforeLast(wchar_t c) const { auto k = m.rfind(c); return k == npos ? wxString() : wxString(m.substr(0, k)); }
    wxString AfterLast(wchar_t c) const { auto k = m.rfind(c); return k == npos ? *this : wxString(m.substr(k + 1)); }
    bool StartsWith(const wxString& on, wxString* kalan = nullptr) const;
    bool EndsWith(const wxString& son, wxString* kalan = nullptr) const;
    wxString& Trim(bool sagdan = true);
    size_t Replace(const wxString& eski, const wxString& yeni, bool hepsi = true);
    wxString Lower() const;
    wxString Upper() const;
    wxString& MakeLower() { return *this = Lower(); }
    wxString& MakeUpper() { return *this = Upper(); }
    void Append(const wxString& s) { m += s.m; }
    void Remove(size_t ilk) { m.erase(std::min(ilk, m.size())); }

    bool ToDouble(double* d) const;
    bool ToCDouble(double* d) const { return ToDouble(d); }
    bool ToLong(long* d, int taban = 10) const;
    bool ToULong(unsigned long* d, int taban = 10) const;

    wxString& operator+=(const wxString& s) { m += s.m; return *this; }
    wxString& operator+=(const wchar_t* s) { m += s; return *this; }
    wxString& operator+=(const char* s) { m += resona::utf8den(s); return *this; }
    wxString& operator+=(wchar_t c) { m += c; return *this; }
    wxString& operator+=(char c) { m += static_cast<wchar_t>(c); return *this; }
    wxString& operator<<(const wxString& s) { m += s.m; return *this; }
    wxString& operator<<(int s) { m += std::to_wstring(s); return *this; }

    friend wxString operator+(wxString a, const wxString& b) { a.m += b.m; return a; }
    friend wxString operator+(wxString a, const wchar_t* b) { a.m += b; return a; }
    friend wxString operator+(wxString a, const char* b) { a += b; return a; }
    friend wxString operator+(wxString a, wchar_t b) { a.m += b; return a; }
    friend wxString operator+(const wchar_t* a, const wxString& b) { return wxString(a) + b; }
    friend wxString operator+(const char* a, const wxString& b) { return wxString(a) + b; }
    friend wxString operator+(wchar_t a, const wxString& b) { return wxString(a) + b; }

    friend bool operator==(const wxString& a, const wxString& b) { return a.m == b.m; }
    friend bool operator==(const wxString& a, const wchar_t* b) { return a.m == b; }
    friend bool operator==(const wxString& a, const char* b) { return a.m == resona::utf8den(b); }
    friend bool operator<(const wxString& a, const wxString& b) { return a.m < b.m; }
    friend bool operator>(const wxString& a, const wxString& b) { return b.m < a.m; }
    friend bool operator<=(const wxString& a, const wxString& b) { return !(b.m < a.m); }
    friend bool operator>=(const wxString& a, const wxString& b) { return !(a.m < b.m); }

private:
    template<typename A>
    static auto acik(const A& a)
    {
        if constexpr (std::is_same_v<A, wxString>) {
            return a.m.c_str();
        } else {
            return a;
        }
    }
    std::wstring m;
};

inline const wxString wxEmptyString {};

template<> struct std::hash<wxString>
{
    size_t operator()(const wxString& s) const noexcept { return std::hash<std::wstring> {}(s.ToStdWstring()); }
};

class wxArrayString : public std::vector<wxString>
{
public:
    using std::vector<wxString>::vector;
    void Add(const wxString& s) { push_back(s); }
    size_t GetCount() const { return size(); }
    bool IsEmpty() const { return empty(); }
    int Index(const wxString& s) const;
};

wxArrayString wxSplit(const wxString& s, wchar_t ayrac, wchar_t kacis = L'\\');

class wxStringTokenizer
{
public:
    wxStringTokenizer(const wxString& s, const wxString& ayraclar);
    bool HasMoreTokens() const { return mSira < mParcalar.size(); }
    wxString GetNextToken() { return HasMoreTokens() ? mParcalar[mSira++] : wxString(); }
private:
    std::vector<wxString> mParcalar;
    size_t mSira = 0;
};

class wxCriticalSection
{
public:
    void Enter() { mKilit.lock(); }
    void Leave() { mKilit.unlock(); }
private:
    std::recursive_mutex mKilit;
};

class wxCriticalSectionLocker
{
public:
    explicit wxCriticalSectionLocker(wxCriticalSection& k) : mKilit(k) { mKilit.Enter(); }
    ~wxCriticalSectionLocker() { mKilit.Leave(); }
    wxCriticalSectionLocker(const wxCriticalSectionLocker&) = delete;
    wxCriticalSectionLocker& operator=(const wxCriticalSectionLocker&) = delete;
private:
    wxCriticalSection& mKilit;
};

class wxFileConfig
{
public:
    wxFileConfig(const wxString& = {}, const wxString& = {}, const wxString& = {}, const wxString& = {}, long = 0) {}
    virtual ~wxFileConfig() = default;

    void SetExpandEnvVars(bool) {}
    void SetPath(const wxString&) {}
    bool Flush() { return true; }

    virtual bool HasGroup(const wxString& ad) const;
    virtual bool HasEntry(const wxString& ad) const;
    virtual bool DoReadString(const wxString& ad, wxString* d) const;
    virtual bool DoReadLong(const wxString& ad, long* d) const;
    virtual bool DoReadDouble(const wxString& ad, double* d) const;
    virtual bool DoWriteString(const wxString& ad, const wxString& d);
    virtual bool DoWriteLong(const wxString& ad, long d);
    virtual bool DoWriteDouble(const wxString& ad, double d);

    bool Read(const wxString& ad, wxString* d) const { return DoReadString(ad, d); }
    bool Read(const wxString& ad, long* d) const { return DoReadLong(ad, d); }
    bool Read(const wxString& ad, double* d) const { return DoReadDouble(ad, d); }
    bool Read(const wxString& ad, int* d) const;
    bool Read(const wxString& ad, bool* d) const;
    bool Read(const wxString& ad, float* d) const;

    template<typename T, typename U>
    bool Read(const wxString& ad, T* d, const U& yoksa) const
    {
        if (Read(ad, d)) {
            return true;
        }
        *d = static_cast<T>(yoksa);
        return false;
    }

    bool Write(const wxString& ad, const wxString& d) { return DoWriteString(ad, d); }
    bool Write(const wxString& ad, const wchar_t* d) { return DoWriteString(ad, d); }
    bool Write(const wxString& ad, const char* d) { return DoWriteString(ad, d); }
    bool Write(const wxString& ad, long d) { return DoWriteLong(ad, d); }
    bool Write(const wxString& ad, int d) { return DoWriteLong(ad, d); }
    bool Write(const wxString& ad, bool d) { return DoWriteLong(ad, d ? 1 : 0); }
    bool Write(const wxString& ad, double d) { return DoWriteDouble(ad, d); }
    bool Write(const wxString& ad, float d) { return DoWriteDouble(ad, d); }

    bool GetFirstEntry(wxString& ad, long& sira) const;
    bool GetNextEntry(wxString& ad, long& sira) const;

private:
    std::vector<std::pair<wxString, wxString>> mGirdiler;
};

struct wxCmdLineParser
{
    static wxArrayString ConvertStringToArgs(const wxString& s);
};

class wxFileName
{
public:
    wxFileName() = default;
    wxFileName(const wxString& tam) : mTam(tam) {}
    wxFileName(const wxString& dizin, const wxString& ad) : mTam(dizin + L"/" + ad) {}
    wxString GetFullPath() const { return mTam; }
    wxString GetPath() const { return mTam.BeforeLast(L'/'); }
    bool FileExists() const { return false; }
    bool DirExists() const { return false; }
    static bool Mkdir(const wxString&, int = 0777, int = 0) { return false; }
private:
    wxString mTam;
};
