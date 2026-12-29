#pragma once

#include "resona_qt.h"

#include <cmath>

namespace muse {
inline bool is_equal(double a, double b)
{
    if (a == b) {
        return true;
    }
    return std::abs(a - b) * 1000000000000.0 <= std::min(std::abs(a), std::abs(b));
}

inline bool is_equal(float a, float b)
{
    if (a == b) {
        return true;
    }
    return std::abs(a - b) * 100000.0f <= std::min(std::abs(a), std::abs(b));
}

inline bool is_zero(double a)
{
    return std::abs(a) <= 0.000000000001;
}

template<typename T>
inline bool RealIsEqual(T a, T b)
{
    return is_equal(a, b);
}

template<typename A, typename B>
inline bool RealIsEqualOrLess(A a, B b)
{
    using T = std::common_type_t<A, B>;
    return static_cast<T>(a) < static_cast<T>(b) || is_equal(static_cast<T>(a), static_cast<T>(b));
}

template<typename A, typename B>
inline bool RealIsEqualOrMore(A a, B b)
{
    return RealIsEqualOrLess(b, a);
}

template<typename T, int Etiket = 0>
class number_t
{
public:
    constexpr number_t() = default;
    constexpr number_t(T v) : m(v) {}
    constexpr operator T() const { return m; }
    constexpr T raw() const { return m; }
    constexpr double to_double() const { return static_cast<double>(m); }
    constexpr float to_float() const { return static_cast<float>(m); }
private:
    T m {};
};

using ratio_t = number_t<double, 1>;
using db_t = number_t<float, 2>;
using secs_t = number_t<double>;

inline QString qtrc(const char*, const char* s)
{
    return QString(s);
}

inline std::string trc(const char*, const char* s)
{
    return s;
}

class String
{
public:
    String() = default;
    static String fromStdString(const std::string& s) { String c; c.m = s; return c; }
    std::string toStdString() const { return m; }
    bool empty() const { return m.empty(); }
    friend bool operator==(const String& a, const String& b) { return a.m == b.m; }
private:
    std::string m;
};

using TranslatableString = String;

struct GunlukYut
{
    template<typename T> GunlukYut& operator<<(const T&) { return *this; }
};
}

#define LOGE() if (true) {} else ::muse::GunlukYut {}
#define LOGW() LOGE()
#define LOGI() LOGE()
#define LOGD() LOGE()
#define IF_ASSERT_FAILED(x) if (!(x))
#define DO_ASSERT(x) assert(x)
#define UNREACHABLE assert(false)
