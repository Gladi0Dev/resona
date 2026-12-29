#pragma once

#include "resona_wx.h"

#include <type_traits>

class QChar
{
public:
    constexpr QChar(char c) : m(static_cast<unsigned char>(c)) {}
    constexpr QChar(wchar_t c) : m(c) {}
    constexpr QChar(int c) : m(static_cast<wchar_t>(c)) {}
    constexpr wchar_t unicode() const { return m; }
    friend constexpr bool operator==(QChar a, QChar b) { return a.m == b.m; }
private:
    wchar_t m;
};

using QLatin1Char = QChar;

class QLatin1String
{
public:
    explicit QLatin1String(const char* s) : m(s) {}
    const char* data() const { return m; }
private:
    const char* m;
};

class QByteArray
{
public:
    QByteArray(std::string s) : m(std::move(s)) {}
    const char* constData() const { return m.c_str(); }
    const char* data() const { return m.c_str(); }
    std::string toStdString() const { return m; }
private:
    std::string m;
};

class QString
{
public:
    QString() = default;
    QString(const char* s) : m(resona::utf8den(s ? s : "")) {}
    QString(QLatin1String s) : QString(s.data()) {}
    QString(const wxString& s) : m(s.ToStdWstring()) {}
    QString(QChar c) : m(1, c.unicode()) {}
    explicit QString(std::wstring s) : m(std::move(s)) {}

    static QString fromUtf8(const char* s) { return QString(s); }
    static QString fromStdString(const std::string& s) { return QString(resona::utf8den(s)); }
    static QString fromStdWString(const std::wstring& s) { return QString(s); }
    static QString fromWCharArray(const wchar_t* s) { return QString(std::wstring(s ? s : L"")); }
    static QString number(double d) { return QString(wxString::Format(L"%g", d).ToStdWstring()); }

    bool isEmpty() const { return m.empty(); }
    int size() const { return static_cast<int>(m.size()); }
    int length() const { return size(); }
    void reserve(int n) { m.reserve(static_cast<size_t>(n)); }
    QChar at(int i) const { return QChar(m[static_cast<size_t>(i)]); }
    void chop(int n) { m.resize(m.size() - std::min(m.size(), static_cast<size_t>(n))); }
    bool endsWith(const QString& s) const { return m.size() >= s.m.size() && m.compare(m.size() - s.m.size(), s.m.size(), s.m) == 0; }

    QByteArray toUtf8() const { return QByteArray(resona::utf8e(m)); }
    std::string toStdString() const { return resona::utf8e(m); }
    std::wstring toStdWString() const { return m; }

    template<typename... T>
    QString arg(const T&... a) const
    {
        QString c = *this;
        ((c = c.yerlestir(metne(a))), ...);
        return c;
    }

    QString& operator+=(const QString& s) { m += s.m; return *this; }
    friend QString operator+(QString a, const QString& b) { return a += b; }
    friend bool operator==(const QString& a, const QString& b) { return a.m == b.m; }
    friend bool operator<(const QString& a, const QString& b) { return a.m < b.m; }

private:
    template<typename T>
    static QString metne(const T& t)
    {
        if constexpr (std::is_same_v<T, bool> || std::is_integral_v<T>) {
            return QString(std::to_wstring(t));
        } else if constexpr (std::is_floating_point_v<T>) {
            return number(t);
        } else {
            return QString(t);
        }
    }

    QString yerlestir(const QString& deger) const;

    std::wstring m;
};

inline size_t qHash(const QString& s)
{
    return std::hash<std::string> {}(s.toStdString());
}

struct QCoreApplication
{
    static QString translate(const char*, const char* s, const char* = nullptr, int = -1) { return QString(s); }
};
