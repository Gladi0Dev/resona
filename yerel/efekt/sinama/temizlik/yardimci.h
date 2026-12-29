#pragma once

#include <memory>

#include "../sinama.h"
#include "efekt/temel/audacity_uyar.h"

namespace temizlikSinama {
struct GurultuAyari
{
    int azaltma = 6;
    double duyarlilik = 6;
    int yumusatma = 6;
    int cikis = 0;
};

bool ozgunVar();
sinama::Kanallar ozgunGurultuAzalt(const sinama::Kanallar& profil, const sinama::Kanallar& ses, double hiz,
                                   const GurultuAyari& ayar, std::int64_t bas = 0, std::int64_t son = 0);

int ogret(efekt_ornek* o, const sinama::Kanallar& profil, std::int64_t bas = 0, std::int64_t son = 0);
void ayarla(efekt_ornek* o, const GurultuAyari& a, bool tiziKoru);
sinama::Kanallar gauss(int kanal, std::size_t kare, double seviye, unsigned tohum);
sinama::Kanallar topla(sinama::Kanallar a, const sinama::Kanallar& b, float kat = 1);
double tonSeviyesi(const std::vector<float>& v, std::size_t bas, std::size_t son, double hiz, double frekans);
double saniye();
}
