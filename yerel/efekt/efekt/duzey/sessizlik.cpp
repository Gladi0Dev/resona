#include "../temel/audacity_uyar.h"

#include <cmath>
#include <limits>
#include <list>

#include "au3-builtin-effects/TruncSilenceBase.h"
#include "au3-effects/EffectOutputTracks.h"

using Region = WaveTrack::Region;

class RegionList : public std::list<Region>
{
};

using namespace resona::efekt;

namespace {
const char* const eylemler[] { "Yerlerini bildir", "Kısalt", "Sıkıştır" };

enum Sira {
    Eylem,
    Esik,
    EnKisa,
    Kalan,
    Oran
};

double eylemden(double e)
{
    return e >= 1.5 ? 1.0 : 0.0;
}

class SessizlikEfekti final : public TruncSilenceBase
{
public:
    bool yalnizBul = true;
    std::vector<Region> bulunan;

    bool Process(EffectInstance&, EffectSettings&) override
    {
        RegionList liste;
        if (!FindSilences(liste, inputTracks()->Selected<const WaveTrack>())) {
            return false;
        }
        for (const auto& b : liste) {
            if (b.end - b.start >= mInitialAllowedSilence - 0.000000001) {
                bulunan.push_back(b);
            }
        }
        if (yalnizBul) {
            return true;
        }
        EffectOutputTracks cikti { *mTracks, GetType(), { { mT0, mT1 } } };
        double kesilen = 0;
        if (!DoRemoval(liste, cikti.Get().Any(), 0, 1, kesilen)) {
            return false;
        }
        mT1 -= kesilen;
        cikti.Commit();
        return true;
    }
};

class Sessizlik final : public Parca
{
public:
    explicit Sessizlik(const Baglam& b) : mB(b)
    {
        mA.yap = yapici<SessizlikEfekti>();
        mA.baglantilar = { { L"Action", eylemden }, { L"Threshold" }, { L"Minimum" }, { L"Truncate" }, { L"Compress" } };
        mA.hazirla = [](::Effect& e, EffectSettings&, const std::vector<double>& d) {
            dynamic_cast<SessizlikEfekti&>(e).yalnizBul = d[Eylem] < 0.5;
        };
        const double hiz = b.hiz;
        mA.topla = [hiz](::Effect& e, TrackList&, Sonuc& s) {
            double toplam = 0;
            for (const auto& r : dynamic_cast<SessizlikEfekti&>(e).bulunan) {
                const std::int64_t bas = std::llround(r.start * hiz);
                const std::int64_t son = std::llround(r.end * hiz);
                s.araliklar.push_back({ bas, son, "Sessizlik" });
                toplam += static_cast<double>(son - bas);
            }
            s.olcumler["sessizlik-sayisi"] = static_cast<double>(s.araliklar.size());
            s.olcumler["sessizlik-saniye"] = toplam / hiz;
        };
    }

    int isle(const Ses& ses, const std::vector<double>& d, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        const int h = audacityCalistir(mA, mB, ses, d, ilerleme, sonuc);
        if (h == EFEKT_TAMAM) {
            const auto yeni = sonuc.kanallar.empty() ? 0 : static_cast<std::int64_t>(sonuc.kanallar.front().size());
            sonuc.olcumler["kisalma-kare"] = static_cast<double>(ses.kare - yeni);
        }
        return h;
    }

private:
    Baglam mB;
    AudacityEfekti mA;
};

Tanim sessizlik()
{
    Tanim t;
    t.kimlik = "sessizlik";
    t.ad = "Sessizlikleri bul";
    t.grup = "Kurgu";
    t.kaynak = "Audacity 4.0.2 TruncSilenceBase.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { secim("eylem", "Bulunca", eylemler, 0), sayi("esik", "Eşik", "dB", -80, -20, -40),
                       sayi("en-kisa", "En kısa sessizlik", "sn", 0.001, 3600, 0.5),
                       sayi("kalan", "Kısaltınca kalan süre", "sn", 0, 3600, 0.5),
                       sayi("oran", "Sıkıştırınca kalan oran", "%", 0, 99.9, 50) };
    t.parca = [](const Baglam& b) { return std::make_unique<Sessizlik>(b); };
    t.ekYetenek = EFEKT_YETENEK_COZUMLER | EFEKT_YETENEK_BOY_DEGISTIRIR;
    return t;
}

EFEKT_KAYDET(sessizlik);
}
