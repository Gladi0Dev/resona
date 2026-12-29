#include "resona_qt.h"

QString QString::yerlestir(const QString& deger) const
{
    int enaz = 100;
    const auto oku = [this](size_t i, size_t& uzunluk) {
        int n = 0;
        uzunluk = 1;
        while (uzunluk < 3 && i + uzunluk < m.size() && m[i + uzunluk] >= L'0' && m[i + uzunluk] <= L'9') {
            n = n * 10 + (m[i + uzunluk] - L'0');
            ++uzunluk;
        }
        return uzunluk > 1 ? n : 100;
    };
    size_t uzunluk = 0;
    for (size_t i = 0; i < m.size(); ++i) {
        if (m[i] == L'%') {
            enaz = std::min(enaz, oku(i, uzunluk));
        }
    }
    if (enaz == 100) {
        return *this;
    }
    std::wstring c;
    for (size_t i = 0; i < m.size();) {
        if (m[i] == L'%' && oku(i, uzunluk) == enaz) {
            c += deger.m;
            i += uzunluk;
        } else {
            c += m[i++];
        }
    }
    return QString(std::move(c));
}
