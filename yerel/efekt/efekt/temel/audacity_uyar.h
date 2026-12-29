#pragma once

#include <functional>
#include <memory>
#include <string>
#include <type_traits>
#include <vector>

#include "cekirdek.h"

#include "au3-components/EffectInterface.h"
#include "au3-effects/Effect.h"
#include "au3-effects/StatefulEffectBase.h"
#include "au3-wave-track/WaveTrack.h"

namespace resona::efekt {
struct Baglanti
{
    const wchar_t* anahtar;
    double (*cevir)(double) = nullptr;
};

struct AudacityEfekti
{
    std::function<std::shared_ptr<::Effect>()> yap;
    std::vector<Baglanti> baglantilar;
    std::function<void(::Effect&, EffectSettings&, const std::vector<double>&)> hazirla;
    std::function<void(::Effect&, TrackList&, Sonuc&)> topla;
};

double dbdenOrana(double db);
double yuzdedenOrana(double yuzde);

bool degerYaz(::Effect& e, EffectSettings& s, const wchar_t* anahtar, double deger);
bool degerOku(const ::Effect& e, const EffectSettings& s, const wchar_t* anahtar, double& deger);

std::unique_ptr<Canli> audacityCanli(const AudacityEfekti& a, const Baglam& b);
std::unique_ptr<Parca> audacityParca(const AudacityEfekti& a, const Baglam& b);
int audacityCalistir(const AudacityEfekti& a, const Baglam& b, const Ses& ses, const std::vector<double>& degerler,
                     Ilerleme& ilerleme, Sonuc& sonuc);

template<typename E>
class Somut final : public E
{
public:
    std::shared_ptr<EffectInstance> MakeInstance() const override
    {
        return std::make_shared<typename E::Instance>(*this);
    }
};

template<typename E>
std::function<std::shared_ptr<::Effect>()> yapici()
{
    if constexpr (std::is_abstract_v<E>) {
        return [] { return std::make_shared<Somut<E>>(); };
    } else {
        return [] { return std::make_shared<E>(); };
    }
}

struct Izler
{
    std::shared_ptr<TrackList> liste;
    std::vector<int> kanalSayisi;
};

Izler izlereCevir(const Ses& ses, const Baglam& b, AudacityProject& proje);
void izlerdenAl(TrackList& liste, std::vector<std::vector<float>>& kanallar);
}
