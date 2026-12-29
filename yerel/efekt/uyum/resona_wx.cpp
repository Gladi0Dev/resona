#include "resona_wx.h"

#include <charconv>
#include <cwctype>

namespace resona {
namespace {
void nokta_ekle(std::string& c, char32_t k)
{
    if (k < 0x80) {
        c += static_cast<char>(k);
    } else if (k < 0x800) {
        c += static_cast<char>(0xC0 | (k >> 6));
        c += static_cast<char>(0x80 | (k & 0x3F));
    } else if (k < 0x10000) {
        c += static_cast<char>(0xE0 | (k >> 12));
        c += static_cast<char>(0x80 | ((k >> 6) & 0x3F));
        c += static_cast<char>(0x80 | (k & 0x3F));
    } else {
        c += static_cast<char>(0xF0 | (k >> 18));
        c += static_cast<char>(0x80 | ((k >> 12) & 0x3F));
        c += static_cast<char>(0x80 | ((k >> 6) & 0x3F));
        c += static_cast<char>(0x80 | (k & 0x3F));
    }
}

void nokta_ekle(std::wstring& c, char32_t k)
{
    if constexpr (sizeof(wchar_t) == 2) {
        if (k >= 0x10000) {
            k -= 0x10000;
            c += static_cast<wchar_t>(0xD800 + (k >> 10));
            c += static_cast<wchar_t>(0xDC00 + (k & 0x3FF));
            return;
        }
    }
    c += static_cast<wchar_t>(k);
}
}

std::string utf8e(std::wstring_view s)
{
    std::string c;
    c.reserve(s.size());
    for (size_t i = 0; i < s.size(); ++i) {
        char32_t k = static_cast<char32_t>(s[i]);
        if (k >= 0xD800 && k < 0xDC00 && i + 1 < s.size()
            && static_cast<char32_t>(s[i + 1]) >= 0xDC00 && static_cast<char32_t>(s[i + 1]) < 0xE000) {
            k = 0x10000 + ((k - 0xD800) << 10) + (static_cast<char32_t>(s[++i]) - 0xDC00);
        } else if ((k >= 0xD800 && k < 0xE000) || k > 0x10FFFF) {
            k = 0xFFFD;
        }
        nokta_ekle(c, k);
    }
    return c;
}

std::wstring utf8den(std::string_view s)
{
    std::wstring c;
    c.reserve(s.size());
    size_t i = 0;
    while (i < s.size()) {
        const auto b = static_cast<unsigned char>(s[i]);
        size_t n = b < 0x80 ? 1 : (b >> 5) == 6 ? 2 : (b >> 4) == 14 ? 3 : (b >> 3) == 30 ? 4 : 0;
        char32_t k = n == 1 ? b : n == 2 ? (b & 0x1F) : n == 3 ? (b & 0x0F) : (b & 0x07);
        bool gecerli = n > 0 && i + n <= s.size();
        for (size_t j = 1; gecerli && j < n; ++j) {
            const auto d = static_cast<unsigned char>(s[i + j]);
            gecerli = (d & 0xC0) == 0x80;
            k = (k << 6) | (d & 0x3F);
        }
        if (gecerli && k <= 0x10FFFF && !(k >= 0xD800 && k < 0xE000)) {
            nokta_ekle(c, k);
            i += n;
        } else {
            nokta_ekle(c, 0xFFFD);
            ++i;
        }
    }
    return c;
}
}

wxString wxString::Bicimle(const wchar_t* bicim, ...)
{
    std::vector<wchar_t> alan(1024);
    va_list l;
    va_start(l, bicim);
    const int n = std::vswprintf(alan.data(), alan.size(), bicim, l);
    va_end(l);
    return n < 0 ? wxString() : wxString(alan.data(), static_cast<size_t>(n));
}

wxString wxString::Bicimle(const char* bicim, ...)
{
    std::vector<char> alan(1024);
    va_list l;
    va_start(l, bicim);
    const int n = std::vsnprintf(alan.data(), alan.size(), bicim, l);
    va_end(l);
    return n < 0 ? wxString() : wxString(std::string(alan.data()));
}

bool wxString::StartsWith(const wxString& on, wxString* kalan) const
{
    if (m.compare(0, on.m.size(), on.m) != 0) {
        return false;
    }
    if (kalan) {
        *kalan = Mid(on.m.size());
    }
    return true;
}

bool wxString::EndsWith(const wxString& son, wxString* kalan) const
{
    if (son.m.size() > m.size() || m.compare(m.size() - son.m.size(), npos, son.m) != 0) {
        return false;
    }
    if (kalan) {
        *kalan = Left(m.size() - son.m.size());
    }
    return true;
}

wxString& wxString::Trim(bool sagdan)
{
    const auto bosluk = [](wchar_t c) { return std::iswspace(c) != 0; };
    if (sagdan) {
        while (!m.empty() && bosluk(m.back())) {
            m.pop_back();
        }
    } else {
        m.erase(m.begin(), std::find_if_not(m.begin(), m.end(), bosluk));
    }
    return *this;
}

size_t wxString::Replace(const wxString& eski, const wxString& yeni, bool hepsi)
{
    if (eski.empty()) {
        return 0;
    }
    size_t adet = 0;
    size_t k = 0;
    while ((k = m.find(eski.m, k)) != npos) {
        m.replace(k, eski.m.size(), yeni.m);
        k += yeni.m.size();
        ++adet;
        if (!hepsi) {
            break;
        }
    }
    return adet;
}

wxString wxString::Lower() const
{
    auto s = m;
    std::transform(s.begin(), s.end(), s.begin(), [](wchar_t c) { return static_cast<wchar_t>(std::towlower(c)); });
    return wxString(std::move(s));
}

wxString wxString::Upper() const
{
    auto s = m;
    std::transform(s.begin(), s.end(), s.begin(), [](wchar_t c) { return static_cast<wchar_t>(std::towupper(c)); });
    return wxString(std::move(s));
}

namespace {
template<typename T, typename... Ek>
bool sayi_oku(const std::string& s, T* d, Ek... ek)
{
    const char* b = s.data();
    const char* e = b + s.size();
    if (b != e && *b == '+') {
        ++b;
    }
    T x {};
    const auto r = std::from_chars(b, e, x, ek...);
    if (b == e || r.ec != std::errc() || r.ptr != e) {
        return false;
    }
    *d = x;
    return true;
}
}

bool wxString::ToDouble(double* d) const
{
    return sayi_oku(ToStdString(), d);
}

bool wxString::ToLong(long* d, int taban) const
{
    return sayi_oku(ToStdString(), d, taban);
}

bool wxString::ToULong(unsigned long* d, int taban) const
{
    return sayi_oku(ToStdString(), d, taban);
}

int wxArrayString::Index(const wxString& s) const
{
    const auto i = std::find(begin(), end(), s);
    return i == end() ? wxNOT_FOUND : static_cast<int>(i - begin());
}

wxArrayString wxSplit(const wxString& s, wchar_t ayrac, wchar_t kacis)
{
    wxArrayString c;
    std::wstring parca;
    const auto& m = s.ToStdWstring();
    for (size_t i = 0; i < m.size(); ++i) {
        if (kacis != L'\0' && m[i] == kacis && i + 1 < m.size() && m[i + 1] == ayrac) {
            parca += m[++i];
        } else if (m[i] == ayrac) {
            c.push_back(parca);
            parca.clear();
        } else {
            parca += m[i];
        }
    }
    if (!parca.empty() || (!m.empty() && m.back() == ayrac)) {
        c.push_back(parca);
    }
    return c;
}

wxStringTokenizer::wxStringTokenizer(const wxString& s, const wxString& ayraclar)
{
    std::wstring parca;
    for (const wchar_t c : s.ToStdWstring()) {
        if (ayraclar.Find(c) != wxNOT_FOUND) {
            if (!parca.empty()) {
                mParcalar.push_back(parca);
                parca.clear();
            }
        } else {
            parca += c;
        }
    }
    if (!parca.empty()) {
        mParcalar.push_back(parca);
    }
}

bool wxFileConfig::HasGroup(const wxString&) const
{
    return false;
}

bool wxFileConfig::HasEntry(const wxString& ad) const
{
    return std::any_of(mGirdiler.begin(), mGirdiler.end(), [&](const auto& g) { return g.first == ad; });
}

bool wxFileConfig::DoReadString(const wxString& ad, wxString* d) const
{
    for (const auto& g : mGirdiler) {
        if (g.first == ad) {
            *d = g.second;
            return true;
        }
    }
    return false;
}

bool wxFileConfig::DoReadLong(const wxString& ad, long* d) const
{
    wxString s;
    return DoReadString(ad, &s) && s.ToLong(d);
}

bool wxFileConfig::DoReadDouble(const wxString& ad, double* d) const
{
    wxString s;
    return DoReadString(ad, &s) && s.ToDouble(d);
}

bool wxFileConfig::DoWriteString(const wxString& ad, const wxString& d)
{
    for (auto& g : mGirdiler) {
        if (g.first == ad) {
            g.second = d;
            return true;
        }
    }
    mGirdiler.emplace_back(ad, d);
    return true;
}

bool wxFileConfig::DoWriteLong(const wxString& ad, long d)
{
    return DoWriteString(ad, wxString(std::to_wstring(d)));
}

bool wxFileConfig::DoWriteDouble(const wxString& ad, double d)
{
    return DoWriteString(ad, wxString::Format(L"%.17g", d));
}

bool wxFileConfig::Read(const wxString& ad, int* d) const
{
    long x = 0;
    if (!DoReadLong(ad, &x)) {
        return false;
    }
    *d = static_cast<int>(x);
    return true;
}

bool wxFileConfig::Read(const wxString& ad, bool* d) const
{
    long x = 0;
    if (!DoReadLong(ad, &x)) {
        return false;
    }
    *d = x != 0;
    return true;
}

bool wxFileConfig::Read(const wxString& ad, float* d) const
{
    double x = 0;
    if (!DoReadDouble(ad, &x)) {
        return false;
    }
    *d = static_cast<float>(x);
    return true;
}

bool wxFileConfig::GetFirstEntry(wxString& ad, long& sira) const
{
    sira = 0;
    return GetNextEntry(ad, sira);
}

bool wxFileConfig::GetNextEntry(wxString& ad, long& sira) const
{
    if (sira < 0 || static_cast<size_t>(sira) >= mGirdiler.size()) {
        return false;
    }
    ad = mGirdiler[static_cast<size_t>(sira++)].first;
    return true;
}

wxArrayString wxCmdLineParser::ConvertStringToArgs(const wxString& s)
{
    wxArrayString c;
    std::wstring parca;
    bool tirnak = false;
    bool var = false;
    const auto& m = s.ToStdWstring();
    for (size_t i = 0; i < m.size(); ++i) {
        const wchar_t k = m[i];
        if (k == L'\\' && i + 1 < m.size() && (m[i + 1] == L'"' || m[i + 1] == L'\\')) {
            parca += k;
            parca += m[++i];
            var = true;
        } else if (k == L'"') {
            tirnak = !tirnak;
            var = true;
        } else if (!tirnak && std::iswspace(k)) {
            if (var) {
                c.push_back(parca);
                parca.clear();
                var = false;
            }
        } else {
            parca += k;
            var = true;
        }
    }
    if (var) {
        c.push_back(parca);
    }
    return c;
}
