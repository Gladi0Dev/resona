/**********************************************************************

  Audacity 4.0.2, share/nyquist-plug-ins/adjustable-fade.ny

  Author: Steve Daulton
  GNU General Public License v2.0 or later
  http://www.gnu.org/licenses/old-licenses/gpl-2.0.html

  Modified for Resona, 2026-12-29: Nyquist'ten C++'a tasindi

**********************************************************************/
#pragma once

#include <cmath>
#include <numbers>

namespace resona::efekt::duzey {
enum class Egri {
    Dogrusal,
    Ustel,
    Logaritmik,
    Yuvarlak,
    Kosinus,
    S,
    Ayarli,
    AyarliS
};

struct FadeAyari
{
    Egri egri = Egri::Dogrusal;
    bool acilis = true;
    double bukum = 0;
    double az = 0;
    double cok = 1;
};

inline double linear(bool acilis, double t)
{
    return acilis ? t : 1.0 - t;
}

inline double cosineCurve(bool acilis, double t)
{
    const double a = t * std::numbers::pi / 2;
    return acilis ? std::sin(a) : std::cos(a);
}

inline double raisedCosin(bool acilis, double t)
{
    const double c = std::cos(t * std::numbers::pi);
    return 0.5 * (acilis ? 1.0 - c : 1.0 + c);
}

inline double expScaleMid(double x)
{
    const double e = std::exp(1.0);
    return (std::exp(1.0 - x) - e) / (1.0 - e);
}

inline double logExpCurve(double db, bool acilis, double t)
{
    const double x = std::pow(10.0, db / 20.0);
    const double env = std::pow(x, acilis ? 1.0 - t : t);
    return (env - x) / (1.0 - x);
}

inline double curveAdjust(double pow, double env)
{
    return pow == 1.0 ? env : std::pow(env, pow);
}

inline double simple(bool acilis, double oran, double t)
{
    if (oran > 0 && oran < 0.5) {
        const double c = oran * 2;
        return linear(acilis, t) * (1.0 - c) + cosineCurve(acilis, t) * c;
    }
    if (oran > 0) {
        return curveAdjust(1.5 - oran, cosineCurve(acilis, t));
    }
    return curveAdjust(1.0 - 2.0 * oran, linear(acilis, t));
}

inline double raisedCos(bool acilis, double oran, double t)
{
    const double c = expScaleMid((oran > 0 ? 2.0 : 1.63) * oran);
    const double us = acilis ? 1.0 - c * t : 1.0 - c * (1.0 - t);
    return std::pow(raisedCosin(acilis, t), us);
}

inline double fadeKazanci(const FadeAyari& a, double t)
{
    switch (a.egri) {
    case Egri::Ustel:
        return logExpCurve(-60, a.acilis, t);
    case Egri::Logaritmik:
        return logExpCurve(15.311, a.acilis, t);
    case Egri::Yuvarlak:
        return curveAdjust(0.5, linear(a.acilis, t));
    case Egri::Kosinus:
        return cosineCurve(a.acilis, t);
    case Egri::S:
        return raisedCos(a.acilis, 0.0, t);
    case Egri::Ayarli:
        return a.az == a.cok ? a.az : a.az + (a.cok - a.az) * simple(a.acilis, a.bukum, t);
    case Egri::AyarliS:
        return a.az == a.cok ? a.az : a.az + (a.cok - a.az) * raisedCos(a.acilis, a.bukum, t);
    default:
        return linear(a.acilis, t);
    }
}
}
